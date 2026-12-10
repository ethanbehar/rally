-- Officers pick how their org's activity reaches them, each for their own org:
--   now (the default): as it happens, already collapsed (milestones, "x and 4 others commented").
--   daily: none of that during the day; one summary at 6 pm with going, joins, comments and votes.
--   all: every rsvp and every upvote too. Noisy, so it's never the default.
-- Questions people send the org always come right away, whatever the setting.
alter table public.org_members add column if not exists notify_mode text not null default 'now' check (notify_mode in ('now', 'daily', 'all'));

-- which org a notification is about, from its link
create or replace function public.org_of_link(l text) returns uuid language sql stable security definer set search_path = public as $$
  select case
    when l ~ '^/org/(manage/|tools/)?[0-9a-f-]{36}' then substring(l from '([0-9a-f-]{36})')::uuid
    when l ~ '^/event/[0-9a-f-]{36}' then (select org_id from events where id = substring(l from '([0-9a-f-]{36})')::uuid)
    when l ~ '^/post/[0-9a-f-]{36}' then (select org_id from posts where id = substring(l from '([0-9a-f-]{36})')::uuid)
    when l ~ '^/fund/[0-9a-f-]{36}' then (select org_id from fundraisers where id = substring(l from '([0-9a-f-]{36})')::uuid)
  end
$$;

create or replace function public.notifications_respect_switches() returns trigger
language plpgsql security definer set search_path = public as $$
declare muted text[]; o uuid;
begin
  -- an officer on the daily summary: the day's activity on their org waits for 6 pm
  if new.kind in ('org_joined', 'events', 'comment', 'posts', 'going', 'vote') and new.link is not null then
    o := public.org_of_link(new.link);
    if o is not null and exists (select 1 from org_members where org_id = o and user_id = new.user_id and role <> 'member' and status = 'active' and notify_mode = 'daily') then return null; end if;
  end if;
  if public.notif_group(new.kind) = 'system' then return new; end if;
  select muted_kinds into muted from profiles where id = new.user_id;
  if new.kind = any (coalesce(muted, '{}')) or public.notif_group(new.kind) = any (coalesce(muted, '{}')) then return null; end if;
  return new;
end $$;

-- "all": every going and every upvote on the org's things
create or replace function public.org_all_rsvp() returns trigger language plpgsql security definer set search_path = public as $$
declare ev events; who text; u uuid;
begin
  if new.status <> 'going' or (tg_op = 'UPDATE' and old.status = 'going') or coalesce(current_setting('rally.bypass', true), '') = 'on' then return null; end if;
  select * into ev from events where id = new.event_id;
  if ev.org_id is null then return null; end if;
  select split_part(full_name, ' ', 1) into who from profiles where id = new.user_id;
  for u in select user_id from org_members where org_id = ev.org_id and role <> 'member' and status = 'active' and notify_mode = 'all' and user_id <> new.user_id loop
    perform public.notify(u, 'going', coalesce(who, 'someone') || ' is going to ' || ev.title, '/event/' || ev.id);
  end loop;
  return null;
end $$;
drop trigger if exists org_all_rsvp on public.event_rsvps;
create trigger org_all_rsvp after insert or update of status on public.event_rsvps for each row execute function public.org_all_rsvp();

create or replace function public.org_all_vote() returns trigger language plpgsql security definer set search_path = public as $$
declare o uuid; who text; u uuid;
begin
  if coalesce(current_setting('rally.bypass', true), '') = 'on' then return null; end if;
  select org_id into o from posts where id = new.post_id;
  if o is null then return null; end if;
  select split_part(full_name, ' ', 1) into who from profiles where id = new.user_id;
  for u in select user_id from org_members where org_id = o and role <> 'member' and status = 'active' and notify_mode = 'all' and user_id <> new.user_id loop
    perform public.notify(u, 'vote', coalesce(who, 'someone') || ' upvoted your post', '/post/' || new.post_id);
  end loop;
  return null;
end $$;
drop trigger if exists org_all_vote on public.post_votes;
create trigger org_all_vote after insert on public.post_votes for each row execute function public.org_all_vote();

-- 6 pm: one line per org for officers on the daily summary, only if something happened
create or replace function public.org_digest_tick() returns int language plpgsql security definer set search_path = public as $$
declare r record; going int; joins int; cmts int; votes int; parts text[]; n int := 0;
begin
  for r in select m.org_id, m.user_id, g.name from org_members m join orgs g on g.id = m.org_id
           where m.notify_mode = 'daily' and m.role <> 'member' and m.status = 'active' and g.status = 'active' loop
    select count(*) into going from event_rsvps x join events e on e.id = x.event_id where e.org_id = r.org_id and x.status = 'going' and x.updated_at > now() - interval '1 day';
    select count(*) into joins from org_members where org_id = r.org_id and status = 'active' and joined_at > now() - interval '1 day';
    select count(*) into cmts from comments c where c.created_at > now() - interval '1 day' and c.deleted_at is null and (
      (c.target_type = 'event' and c.target_id in (select id from events where org_id = r.org_id)) or (c.target_type = 'post' and c.target_id in (select id from posts where org_id = r.org_id)));
    select count(*) into votes from post_votes v join posts p on p.id = v.post_id where p.org_id = r.org_id and v.created_at > now() - interval '1 day';
    parts := array_remove(array[case when going > 0 then going || ' going' end, case when joins > 0 then joins || ' joined' end,
                                case when cmts > 0 then cmts || case when cmts = 1 then ' comment' else ' comments' end end, case when votes > 0 then votes || case when votes = 1 then ' upvote' else ' upvotes' end end], null);
    if cardinality(parts) > 0 then
      insert into notifications (user_id, kind, title, body, link) values (r.user_id, 'org', left(r.name || ' today: ' || array_to_string(parts, ', '), 140), 'your daily summary · change it in the org''s settings', '/organize/' || r.org_id);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
do $$ begin perform cron.schedule('rally-org-digest', '3 23 * * *', 'select public.org_digest_tick()'); exception when others then null; end $$;   -- 6 pm east coast

create or replace function public.set_org_notify(o uuid, mode_ text) returns void language plpgsql security definer set search_path = public as $$
begin
  if mode_ not in ('now', 'daily', 'all') then raise exception 'pick now, daily or all'; end if;
  update org_members set notify_mode = mode_ where org_id = o and user_id = auth.uid() and role <> 'member' and status = 'active';
  if not found then raise exception 'officers only'; end if;
end $$;
revoke all on function public.org_of_link(text), public.org_digest_tick(), public.set_org_notify(uuid, text) from anon, public;
grant execute on function public.set_org_notify(uuid, text) to authenticated;
