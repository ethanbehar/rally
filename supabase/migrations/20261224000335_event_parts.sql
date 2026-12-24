-- Two ways to come to one event (Dec 24): anyone can still say "i'm going" and just watch, and the host can also open
-- a set number of spots to take part ("pitch", "perform", "play", "volunteer"), with one optional question.
-- Taking a spot also marks you going. The line-up is public to the school; what people wrote is for the host.
alter table public.events add column if not exists part jsonb;   -- {label, spots, ask}
create table if not exists public.event_parts (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id));
alter table public.event_parts enable row level security;   -- reached through the functions below only

create or replace function public.event_part_save(e uuid, label_ text, spots_ int default null, ask_ text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  if nullif(trim(coalesce(label_, '')), '') is null then
    update events set part = null where id = e; delete from event_parts where event_id = e; return;
  end if;
  update events set part = jsonb_build_object('label', lower(left(trim(label_), 24)),
    'spots', case when spots_ is null then null else least(greatest(spots_, 1), 500) end,
    'ask', nullif(left(trim(coalesce(ask_, '')), 80), '')) where id = e;
end $$;

create or replace function public.event_part(e uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ev public.events; host boolean;
begin
  select * into ev from events where id = e and school_id = public.my_school();
  if ev.id is null or ev.part is null then return null; end if;
  host := public.is_event_host(e);
  return ev.part || jsonb_build_object(
    'taken', (select count(*) from event_parts where event_id = e),
    'mine', exists (select 1 from event_parts where event_id = e and user_id = auth.uid()),
    'host', host,
    'closed', ev.starts_at < now() or (ev.signups_close_at is not null and ev.signups_close_at < now()),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'avatar_path', p.avatar_path,
                 'note', case when host or p.id = auth.uid() then x.note end) order by x.created_at), '[]'::jsonb)
               from event_parts x join profiles p on p.id = x.user_id
               where x.event_id = e and (host or not public.is_blocked_between(auth.uid(), p.id))));
end $$;

create or replace function public.part_take(e uuid, note_ text default null) returns void language plpgsql security definer set search_path = public as $$
declare ev public.events; n int; who text;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if public.is_suspended() then raise exception 'your account is paused'; end if;
  select * into ev from events where id = e and school_id = public.my_school() for update;
  if ev.id is null or ev.part is null then raise exception 'event not found'; end if;
  if ev.starts_at < now() or (ev.signups_close_at is not null and ev.signups_close_at < now()) then raise exception 'sign-ups are closed'; end if;
  if exists (select 1 from event_parts where event_id = e and user_id = auth.uid()) then
    update event_parts set note = nullif(left(trim(coalesce(note_, '')), 300), '') where event_id = e and user_id = auth.uid(); return;
  end if;
  select count(*) into n from event_parts where event_id = e;
  if (ev.part ->> 'spots') is not null and n >= (ev.part ->> 'spots')::int then raise exception 'those spots are all taken'; end if;
  insert into event_parts (event_id, user_id, note) values (e, auth.uid(), nullif(left(trim(coalesce(note_, '')), 300), ''));
  -- someone taking part is coming, whatever the room's limit for people watching says
  insert into event_rsvps (event_id, user_id, status) values (e, auth.uid(), 'going')
  on conflict (event_id, user_id) do update set status = 'going', updated_at = now();
  if ev.created_by is not null and ev.created_by <> auth.uid() then
    select split_part(full_name, ' ', 1) into who from profiles where id = auth.uid();
    insert into notifications (user_id, kind, title, body, link)
    values (ev.created_by, 'event_part', coalesce(who, 'someone') || ' signed up to ' || (ev.part ->> 'label'), ev.title, '/event/' || e);
  end if;
end $$;

create or replace function public.part_leave(e uuid, u uuid default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if u is not null and u <> auth.uid() and not public.is_event_host(e) then raise exception 'hosts only'; end if;
  delete from event_parts where event_id = e and user_id = coalesce(u, auth.uid());
end $$;

revoke all on function public.event_part_save(uuid, text, int, text), public.event_part(uuid), public.part_take(uuid, text), public.part_leave(uuid, uuid) from anon, public;
grant execute on function public.event_part_save(uuid, text, int, text), public.event_part(uuid), public.part_take(uuid, text), public.part_leave(uuid, uuid) to authenticated;
