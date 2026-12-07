-- "heard about something?": anyone can pass along an event they heard about (a line, a flyer photo, a link). It goes
-- to rally's team at that school, who post it properly and credit whoever spotted it: "spotted by Maya" on the event,
-- and a count on their profile.
alter table public.events add column if not exists spotted_by uuid references public.profiles (id) on delete set null;
alter table public.events add column if not exists spotted_name text check (char_length(spotted_name) <= 40);
create index if not exists events_spotted_by on public.events (spotted_by) where spotted_by is not null;

create table if not exists public.event_tips (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id) on delete cascade,
  user_id    uuid references public.profiles (id) on delete set null,
  body       text not null check (char_length(body) between 3 and 500),
  image_path text check (char_length(image_path) <= 300),
  link       text check (char_length(link) <= 300),
  status     text not null default 'open' check (status in ('open', 'posted', 'dismissed')),
  event_id   uuid references public.events (id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at  timestamptz
);
create index if not exists event_tips_open on public.event_tips (school_id, created_at desc) where status = 'open';
alter table public.event_tips enable row level security;

create or replace function public.tip_send(body_ text, image_ text default null, link_ text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t uuid;
begin
  if me is null then raise exception 'sign in first'; end if;
  if char_length(btrim(coalesce(body_, ''))) < 3 then raise exception 'say a little more about it'; end if;
  if (select count(*) from event_tips where user_id = me and created_at > now() - interval '1 day') >= 10 then raise exception 'that''s plenty for today. thank you!'; end if;
  insert into event_tips (school_id, user_id, body, image_path, link)
  values (public.my_school(), me, left(btrim(body_), 500), nullif(btrim(coalesce(image_, '')), ''), nullif(left(btrim(coalesce(link_, '')), 300), ''))
  returning id into t;
  return t;
end $$;

create or replace function public.tips_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'body', t.body, 'image_path', t.image_path, 'link', t.link, 'created_at', t.created_at,
      'user_id', t.user_id, 'by', p.full_name, 'avatar_path', p.avatar_path) order by t.created_at), '[]'::jsonb)
    from event_tips t left join profiles p on p.id = t.user_id
    where t.school_id = public.my_school() and t.status = 'open');
end $$;

/** Close a tip. With an event, that event says who spotted it and the spotter is told; without one, it's dismissed. */
create or replace function public.tip_close(t uuid, ev uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare tip event_tips; nm text; title_ text;
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  select * into tip from event_tips where id = t and school_id = public.my_school();
  if tip.id is null then raise exception 'no such tip'; end if;
  if ev is null then
    update event_tips set status = 'dismissed', closed_at = now() where id = t;
    return;
  end if;
  select title into title_ from events where id = ev and school_id = tip.school_id;
  if title_ is null then raise exception 'no such event at this school'; end if;
  -- first name and last initial: the same short name strangers see everywhere else
  select split_part(full_name, ' ', 1) || coalesce(' ' || left(nullif(split_part(full_name, ' ', 2), ''), 1) || '.', '') into nm from profiles where id = tip.user_id;
  perform set_config('rally.bypass', 'on', true);
  update events set spotted_by = tip.user_id, spotted_name = left(nm, 40) where id = ev and tip.user_id is not null;
  update event_tips set status = 'posted', event_id = ev, closed_at = now() where id = t;
  if tip.user_id is not null then
    perform public.notify(tip.user_id, 'event', 'your tip is on rally: ' || title_, '/event/' || ev, 'it says you spotted it. thanks for passing it on');
  end if;
end $$;

create or replace function public.spotted_count(u uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from events where spotted_by = u and status is distinct from 'cancelled'
$$;

revoke execute on function public.tip_send(text, text, text), public.tips_list(), public.tip_close(uuid, uuid), public.spotted_count(uuid) from anon, public;
grant execute on function public.tip_send(text, text, text), public.tips_list(), public.tip_close(uuid, uuid), public.spotted_count(uuid) to authenticated;
