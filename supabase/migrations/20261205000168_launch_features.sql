-- A batch of launch features.
-- 1. posts get a type (ask · looking for · heads up · opportunity) so a plain post says what it's for
-- 2. page_counts(): which optional pages have anything in them at my school, so empty ones stay out of menus
-- 3. suggestions: "this place is missing", "this deal ended", an idea, for admins and moderators to act on
-- 4. deals: last checked, "did it work?", reports that it ended
-- 5. errors: a watch that tells admins when many people are hitting errors
-- 6. bring a whole club in: invite by email list
-- 7. class chats from your schedule
-- 8. the spring handoff nudge for club owners who are graduating

-- ---------- 1. typed posts ----------
alter table public.posts add column if not exists tag text check (tag is null or tag in ('ask', 'looking', 'headsup', 'opportunity'));
create index if not exists posts_tag on public.posts (school_id, tag, created_at desc) where tag is not null;

-- ---------- 2. which pages have something ----------
create or replace function public.page_counts() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'study', (select count(*) from study_spots where school_id = s),
    'opportunities', (select count(*) from opportunities where school_id = s and (closes_at is null or closes_at >= current_date))
                   + (select count(*) from posts where school_id = s and tag = 'opportunity' and deleted_at is null and created_at > now() - interval '45 days'),
    'services', (select count(*) from services where school_id = s and active),
    'sublets', (select count(*) from listings where school_id = s and kind = 'sublet'),
    'items', (select count(*) from listings where school_id = s and kind = 'item'),
    'deals', (select count(*) from deals where school_id = s and starts_at <= now() and (ends_at is null or ends_at > now())),
    'greek', (select count(*) from orgs where school_id = s and kind = 'greek'),
    'alumni', (select count(*) from profiles where school_id = s and role = 'alum'))
  from (select public.my_school() s) x
$$;
revoke execute on function public.page_counts() from anon, public;
grant execute on function public.page_counts() to authenticated;

-- ---------- 3. suggestions ----------
create table if not exists public.campus_suggestions (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id) on delete cascade,
  user_id    uuid references public.profiles (id) on delete set null,
  kind       text not null check (kind in ('place', 'deal', 'deal_ended', 'idea', 'other')),
  body       text not null check (char_length(body) between 2 and 300),
  ref        uuid,                      -- the deal it's about, when there is one
  status     text not null default 'open' check (status in ('open', 'done', 'dismissed')),
  created_at timestamptz not null default now()
);
alter table public.campus_suggestions enable row level security;   -- only through the functions below
create index if not exists campus_suggestions_open on public.campus_suggestions (school_id, created_at desc) where status = 'open';

create or replace function public.suggest_campus(kind_ text, body_ text, ref_ uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if (select count(*) from campus_suggestions where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then raise exception 'that''s a lot for one day. try again tomorrow'; end if;
  insert into campus_suggestions (school_id, user_id, kind, body, ref) values (public.my_school(), auth.uid(), kind_, trim(body_), ref_);
end $$;

create or replace function public.campus_suggestions_list() returns table (id uuid, kind text, body text, ref uuid, by text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  return query select g.id, g.kind, g.body, g.ref, split_part(p.full_name, ' ', 1), g.created_at
    from campus_suggestions g left join profiles p on p.id = g.user_id
   where g.status = 'open' and g.school_id = public.my_school() order by g.created_at desc limit 100;
end $$;

create or replace function public.campus_suggestion_close(s uuid, done boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  update campus_suggestions set status = case when done then 'done' else 'dismissed' end where id = s and school_id = public.my_school();
end $$;
revoke execute on function public.suggest_campus(text, text, uuid), public.campus_suggestions_list(), public.campus_suggestion_close(uuid, boolean) from anon, public;
grant execute on function public.suggest_campus(text, text, uuid), public.campus_suggestions_list(), public.campus_suggestion_close(uuid, boolean) to authenticated;

-- ---------- 4. deals that stay true ----------
alter table public.deals add column if not exists checked_at timestamptz not null default now();   -- last time someone said it worked, or we checked
alter table public.deals add column if not exists source_url text check (source_url is null or source_url ~* '^https?://');
alter table public.deals add column if not exists standing boolean not null default false;          -- an ordinary student discount the place offers anyway, not one arranged with rally

create table if not exists public.deal_checks (
  deal_id    uuid not null references public.deals (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  tapped_at  timestamptz not null default now(),
  worked     boolean,
  answered_at timestamptz,
  primary key (deal_id, user_id)
);
alter table public.deal_checks enable row level security;

-- "show my card" was tapped on this deal: we ask how it went a few hours later
create or replace function public.deal_tap(d uuid) returns void
language sql security definer set search_path = public as $$
  insert into deal_checks (deal_id, user_id) select d, auth.uid() where auth.uid() is not null and exists (select 1 from deals where id = d and school_id = public.my_school())
  on conflict (deal_id, user_id) do update set tapped_at = now(), worked = null, answered_at = null
    where deal_checks.answered_at is null or deal_checks.answered_at < now() - interval '14 days'
$$;

-- one deal to ask about: tapped at least three hours ago, within the last three days, not answered
create or replace function public.deal_to_check() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', d.id, 'business', d.business, 'title', d.title)
    from deal_checks k join deals d on d.id = k.deal_id
   where k.user_id = auth.uid() and k.answered_at is null and k.tapped_at < now() - interval '3 hours' and k.tapped_at > now() - interval '3 days'
   order by k.tapped_at desc limit 1
$$;

-- worked: null = didn't try it. three people in two weeks saying it didn't work takes the deal down until someone checks it.
create or replace function public.deal_answer(d uuid, worked_ boolean) returns void
language plpgsql security definer set search_path = public as $$
declare x deals; bad int;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select * into x from deals where id = d and school_id = public.my_school(); if x.id is null then return; end if;
  insert into deal_checks (deal_id, user_id, worked, answered_at) values (d, auth.uid(), worked_, now())
  on conflict (deal_id, user_id) do update set worked = worked_, answered_at = now();
  if worked_ then update deals set checked_at = now() where id = d;
  elsif worked_ is false then
    insert into campus_suggestions (school_id, user_id, kind, body, ref) values (x.school_id, auth.uid(), 'deal_ended', x.business || ' · ' || x.title || ' didn''t work', d);
    select count(*) into bad from deal_checks where deal_id = d and worked is false and answered_at > greatest(x.checked_at, now() - interval '14 days');
    if bad >= 3 then update deals set ends_at = now() where id = d and (ends_at is null or ends_at > now()); end if;
  end if;
end $$;
revoke execute on function public.deal_tap(uuid), public.deal_to_check(), public.deal_answer(uuid, boolean) from anon, public;
grant execute on function public.deal_tap(uuid), public.deal_to_check(), public.deal_answer(uuid, boolean) to authenticated;

-- ---------- 5. error watch ----------
create table if not exists public.admin_alerts (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null,
  title      text not null,
  body       text,
  created_at timestamptz not null default now(),
  cleared_at timestamptz,
  emailed_at timestamptz
);
alter table public.admin_alerts enable row level security;

create or replace function public.errors_watch() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare people int; top text; a record;
begin
  select count(distinct coalesce(user_id::text, session)) into people from analytics_events where name = 'error' and at > now() - interval '1 hour';
  if people < 10 then return; end if;
  if exists (select 1 from admin_alerts where kind = 'errors' and created_at > now() - interval '3 hours') then return; end if;
  select left(coalesce(props ->> 'message', '?'), 120) into top from analytics_events where name = 'error' and at > now() - interval '1 hour'
   group by 1 order by count(*) desc limit 1;
  insert into admin_alerts (kind, title, body) values ('errors', people || ' people hit errors in the last hour', top);
  for a in select user_id from admins loop
    insert into notifications (user_id, kind, title, body, link) values (a.user_id, 'system', people || ' people hit errors in the last hour', top, '/admin?tab=errors');
  end loop;
  begin
    perform net.http_post(url := 'https://fvxtnzuaihvntkzqzkko.supabase.co/functions/v1/mailer',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-automod-token', (select v from app_secrets where k = 'automod_token')),
      body := '{}'::jsonb);
  exception when others then null;   -- the in-app alert still went out
  end;
end $$;
revoke execute on function public.errors_watch() from anon, public, authenticated;

-- the banner on home, for admins
create or replace function public.admin_alert() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then (select jsonb_build_object('id', id, 'title', title, 'body', body, 'created_at', created_at)
    from admin_alerts where cleared_at is null and created_at > now() - interval '1 day' order by created_at desc limit 1) end
$$;
create or replace function public.admin_alert_clear(a uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update admin_alerts set cleared_at = now() where id = a;
end $$;
revoke execute on function public.admin_alert(), public.admin_alert_clear(uuid) from anon, public;
grant execute on function public.admin_alert(), public.admin_alert_clear(uuid) to authenticated;

-- ---------- 6. invite a whole club by email ----------
create table if not exists public.org_email_invites (
  org_id     uuid not null references public.orgs (id) on delete cascade,
  email      citext not null,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  emailed_at timestamptz,
  joined_at  timestamptz,
  primary key (org_id, email)
);
alter table public.org_email_invites enable row level security;

-- officers paste their list. people already on rally get an invite right away; the rest are remembered, and the
-- moment they sign up with that email they're in the club
create or replace function public.org_invite_emails(o uuid, emails text[]) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare g orgs; e text; u uuid; here int := 0; later int := 0; already int := 0; bad int := 0; doms text[];
begin
  select * into g from orgs where id = o;
  if g.id is null or not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if coalesce(array_length(emails, 1), 0) > 300 then raise exception 'that''s over 300. send it in two batches'; end if;
  select email_domains into doms from schools where id = g.school_id;
  foreach e in array coalesce(emails, '{}') loop
    e := lower(trim(e));
    if e !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then bad := bad + 1; continue; end if;
    select id into u from profiles where (school_email = e or personal_email = e) and school_id = g.school_id;
    if u is not null then
      if exists (select 1 from org_members where org_id = o and user_id = u and status = 'active') then already := already + 1;
      else
        insert into org_members (org_id, user_id, status) values (o, u, 'invited') on conflict (org_id, user_id) do update set status = 'invited' where org_members.status = 'requested';
        perform public.notify(u, 'org_invite', g.name || ' invited you to join', '/org/' || o, 'tap to accept');
        here := here + 1;
      end if;
    elsif not (split_part(e, '@', 2) = any (coalesce(doms, '{}'))) and not exists (select 1 from unnest(coalesce(doms, '{}')) d where split_part(e, '@', 2) like '%.' || d) then
      bad := bad + 1;   -- not this school's email
    else
      insert into org_email_invites (org_id, email, invited_by) values (o, e, auth.uid()) on conflict do nothing;
      later := later + 1;
    end if;
  end loop;
  if later > 0 then
    begin
      perform net.http_post(url := 'https://fvxtnzuaihvntkzqzkko.supabase.co/functions/v1/mailer',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-automod-token', (select v from app_secrets where k = 'automod_token')),
        body := '{}'::jsonb);
    exception when others then null;
    end;
  end if;
  return jsonb_build_object('invited', here, 'waiting', later, 'already', already, 'skipped', bad);
end $$;

create or replace function public.org_email_invites_list(o uuid) returns table (email text, joined boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  return query select i.email::text, i.joined_at is not null, i.created_at from org_email_invites i where i.org_id = o order by i.created_at desc limit 300;
end $$;
revoke execute on function public.org_invite_emails(uuid, text[]), public.org_email_invites_list(uuid) from anon, public;
grant execute on function public.org_invite_emails(uuid, text[]), public.org_email_invites_list(uuid) to authenticated;

-- signing up with an invited email drops you straight into the club
create or replace function public.org_email_invites_claim() returns trigger
language plpgsql security definer set search_path = public as $$
declare i record;
begin
  for i in select v.org_id from org_email_invites v join orgs g on g.id = v.org_id
            where v.email in (new.school_email, new.personal_email) and v.joined_at is null and g.school_id = new.school_id loop
    insert into org_members (org_id, user_id, status) values (i.org_id, new.id, 'active') on conflict do nothing;
    update org_email_invites set joined_at = now() where org_id = i.org_id and email in (new.school_email, new.personal_email);
  end loop;
  return new;
end $$;
drop trigger if exists profiles_org_email_invites on public.profiles;
create trigger profiles_org_email_invites after insert on public.profiles for each row execute function public.org_email_invites_claim();

-- ---------- 7. class chats ----------
alter table public.threads add column if not exists course text;   -- a class chat: the class name, tidied, e.g. "data structures"
create unique index if not exists threads_course on public.threads (school_id, course) where course is not null;

create or replace function public.course_key(t text) returns text
language sql immutable as $$ select nullif(trim(regexp_replace(lower(coalesce(t, '')), '[^a-z0-9]+', ' ', 'g')), '') $$;

-- my classes, how many other students have each one, and whether its chat exists and i'm in it. students only: no
-- professors, nothing official, just the people in the class
create or replace function public.class_chats() returns table (title text, key text, classmates int, thread_id uuid, joined boolean, members int)
language sql stable security definer set search_path = public as $$
  with mine as (select distinct on (public.course_key(b.title)) b.title, public.course_key(b.title) k from class_blocks b where b.user_id = auth.uid() and not b.busy and public.course_key(b.title) is not null order by public.course_key(b.title), b.created_at)
  select m.title, m.k,
    (select count(distinct b.user_id)::int from class_blocks b join profiles p on p.id = b.user_id
      where public.course_key(b.title) = m.k and not b.busy and p.school_id = public.my_school() and b.user_id <> auth.uid() and p.role = 'student'),
    t.id, exists (select 1 from thread_members tm where tm.thread_id = t.id and tm.user_id = auth.uid()),
    (select count(*)::int from thread_members tm where tm.thread_id = t.id)
  from mine m left join threads t on t.school_id = public.my_school() and t.course = m.k
$$;

create or replace function public.class_chat_join(title_ text) returns uuid
language plpgsql security definer set search_path = public as $$
declare k text := public.course_key(title_); t uuid; s uuid := public.my_school();
begin
  if auth.uid() is null or k is null then raise exception 'which class?'; end if;
  if (select role from profiles where id = auth.uid()) <> 'student' then raise exception 'class chats are for students'; end if;
  if not exists (select 1 from class_blocks where user_id = auth.uid() and not busy and public.course_key(title) = k) then raise exception 'add the class to your schedule first'; end if;
  select id into t from threads where school_id = s and course = k;
  if t is null then
    perform set_config('rally.bypass', 'on', true);
    insert into threads (school_id, kind, name, course, created_by) values (s, 'group', left(trim(title_), 40), k, auth.uid())
    on conflict (school_id, course) where course is not null do nothing returning id into t;
    if t is null then select id into t from threads where school_id = s and course = k; end if;
  end if;
  insert into thread_members (thread_id, user_id) values (t, auth.uid()) on conflict do nothing;
  return t;
end $$;
revoke execute on function public.class_chats(), public.class_chat_join(text) from anon, public;
grant execute on function public.class_chats(), public.class_chat_join(text) to authenticated;

-- ---------- 8. the spring handoff ----------
create or replace function public.handoff_nudge() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select m.user_id, g.id, g.name from org_members m join orgs g on g.id = m.org_id join profiles p on p.id = m.user_id
            where m.role = 'owner' and m.status = 'active' and p.class_year = extract(year from now())::int and coalesce(p.grad_month, 5) <= 6 loop
    perform public.notify(r.user_id, 'officer', 'who runs ' || r.name || ' next year?', '/org/manage/' || r.id || '?handoff=1', 'pass it on before you graduate: the owner role, the notes and how you get paid');
  end loop;
end $$;
revoke execute on function public.handoff_nudge() from anon, public, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-errors-watch', '*/10 * * * *', 'select public.errors_watch()');
    perform cron.schedule('rally-handoff', '0 15 5 4 *', 'select public.handoff_nudge()');   -- april 5th
  end if;
end $$;
