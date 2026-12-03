-- "meet at": where a group gathers before heading to the event (the Union steps, for a hike at Grafton).
alter table public.events add column meet_at text check (char_length(meet_at) <= 60);

-- "how was it?": one tap after an event you went to. no stars and no public score: the host sees the totals, and
-- it helps decide what the feed shows more of.
create table public.event_feedback (
  event_id   uuid not null references public.events (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  score      smallint not null check (score between 0 and 3),   -- 3 loved it, 2 it was ok, 1 not for me, 0 skipped
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
alter table public.event_feedback enable row level security;
create policy event_feedback_mine on public.event_feedback for select to authenticated using (user_id = auth.uid());

-- the one event to ask about: you said going (or checked in), it ended in the last three days, and you haven't answered
create or replace function public.event_to_rate() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', e.id, 'title', e.title, 'cover_path', e.cover_path, 'host', coalesce(o.name, p.full_name))
    from event_rsvps r join events e on e.id = r.event_id
    left join orgs o on o.id = e.org_id left join profiles p on p.id = e.host_user_id
   where r.user_id = auth.uid() and (r.status = 'going' or r.checked_in_at is not null)
     and coalesce(e.ends_at, e.starts_at + interval '2 hours') between now() - interval '3 days' and now()
     and e.host_user_id is distinct from auth.uid()
     and not exists (select 1 from event_feedback f where f.event_id = e.id and f.user_id = auth.uid())
   order by e.starts_at desc limit 1
$$;

create or replace function public.rate_event(e uuid, s int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if s not between 0 and 3 then raise exception 'pick one'; end if;
  if not exists (select 1 from event_rsvps where event_id = e and user_id = auth.uid()) then raise exception 'you weren''t at this one'; end if;
  insert into event_feedback (event_id, user_id, score) values (e, auth.uid(), s)
  on conflict (event_id, user_id) do update set score = excluded.score;
end $$;

-- for the host and the org's officers: the totals, never who said what
create or replace function public.event_feedback_totals(e uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ev public.events;
begin
  select * into ev from events where id = e;
  if ev.id is null or not (ev.host_user_id = auth.uid() or (ev.org_id is not null and public.is_org_officer(ev.org_id)) or public.is_admin()) then return null; end if;
  return (select jsonb_build_object('loved', count(*) filter (where score = 3), 'ok', count(*) filter (where score = 2), 'no', count(*) filter (where score = 1)) from event_feedback where event_id = e);
end $$;

revoke all on function public.event_to_rate(), public.rate_event(uuid, int), public.event_feedback_totals(uuid) from public, anon;
grant execute on function public.event_to_rate(), public.rate_event(uuid, int), public.event_feedback_totals(uuid) to authenticated;
