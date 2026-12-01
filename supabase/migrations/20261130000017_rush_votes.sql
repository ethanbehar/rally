-- Greek rush (interest → invited → bid → accepted) and live votes at events.

-- ---------- rush ----------
create table public.rush_interest (
  org_id     uuid not null references public.orgs (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  note       text check (char_length(note) <= 200),
  status     text not null default 'interested' check (status in ('interested', 'invited', 'bid', 'accepted', 'declined')),
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
alter table public.rush_interest enable row level security;
-- you see your own; officers see their chapter's list. Nobody else learns who is rushing where.
create policy rush_read on public.rush_interest for select to authenticated
  using (user_id = auth.uid() or public.is_org_officer(org_id));

create or replace function public.rush_sign_up(o uuid, about text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.orgs where id = o and school_id = public.my_school() and kind = 'greek' and status = 'active') then raise exception 'chapter not found'; end if;
  if public.org_role(o) is not null then raise exception 'you''re already a member'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  insert into public.rush_interest (org_id, user_id, note) values (o, auth.uid(), nullif(trim(about), ''))
  on conflict (org_id, user_id) do update set note = excluded.note, updated_at = now();
end $$;

create or replace function public.rush_withdraw(o uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.rush_interest where org_id = o and user_id = auth.uid() and status <> 'accepted'
$$;

-- officers move someone along: invite to events, or extend a bid
create or replace function public.rush_set(o uuid, uid uuid, new_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if new_status not in ('interested', 'invited', 'bid', 'declined') then raise exception 'not a status officers can set'; end if;
  update public.rush_interest set status = new_status, updated_by = auth.uid(), updated_at = now()
   where org_id = o and user_id = uid and status <> 'accepted';
  if not found then raise exception 'they haven''t signed up'; end if;
  if new_status in ('invited', 'bid') then
    insert into public.notifications (user_id, kind, title, link)
    values (uid, 'rush', case new_status when 'bid' then 'you got a bid from ' else 'you''re invited to rush events at ' end || (select name from public.orgs where id = o), '/org/' || o);
  end if;
end $$;

-- bid day: accepting a bid makes you a member; declining closes it
create or replace function public.rush_respond(o uuid, accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.rush_interest where org_id = o and user_id = me and status = 'bid') then raise exception 'no bid to answer'; end if;
  update public.rush_interest set status = case when accept then 'accepted' else 'declined' end, updated_at = now() where org_id = o and user_id = me;
  if accept then
    insert into public.org_members (org_id, user_id, status) values (o, me, 'active')
    on conflict (org_id, user_id) do update set status = 'active';
    insert into public.thread_members (thread_id, user_id)
    select id, me from public.threads where org_id = o and not officers_only on conflict do nothing;
    insert into public.posts (school_id, author_id, org_id, kind, body)
    select school_id, me, o, 'text', (select full_name from public.profiles where id = me) || ' accepted a bid' from public.orgs where id = o and listed;
  end if;
end $$;

-- ---------- live votes ----------
create table public.live_votes (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  question   text not null check (char_length(question) between 2 and 120),
  options    text[] not null check (array_length(options, 1) between 2 and 12),
  open       boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at  timestamptz
);
create table public.live_ballots (
  vote_id    uuid not null references public.live_votes (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  option_idx smallint not null,
  created_at timestamptz not null default now(),
  primary key (vote_id, user_id)
);
alter table public.live_votes enable row level security;
alter table public.live_ballots enable row level security;
create policy live_votes_read on public.live_votes for select to authenticated using (public.event_school(event_id) = public.my_school());
-- ballots are secret: you can see only your own
create policy live_ballots_own on public.live_ballots for select to authenticated using (user_id = auth.uid());

create or replace function public.start_live_vote(e uuid, question text, options text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not public.is_event_host(e) then raise exception 'hosts only'; end if;
  if exists (select 1 from unnest(options) o where char_length(trim(o)) = 0 or char_length(o) > 60) then raise exception 'options need 1 to 60 characters'; end if;
  update public.live_votes set open = false, closed_at = now() where event_id = e and open;   -- one at a time
  insert into public.live_votes (event_id, question, options, created_by) values (e, question, options, auth.uid()) returning id into v;
  return v;
end $$;

create or replace function public.close_live_vote(v uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_event_host((select event_id from public.live_votes where id = v)) then raise exception 'hosts only'; end if;
  update public.live_votes set open = false, closed_at = now() where id = v;
end $$;

create or replace function public.cast_live_vote(v uuid, idx int) returns void
language plpgsql security definer set search_path = public as $$
declare lv public.live_votes;
begin
  select * into lv from public.live_votes where id = v;
  if lv.id is null or public.event_school(lv.event_id) is distinct from public.my_school() then raise exception 'vote not found'; end if;
  if not lv.open then raise exception 'voting is closed'; end if;
  if idx < 0 or idx >= array_length(lv.options, 1) then raise exception 'no such option'; end if;
  insert into public.live_ballots (vote_id, user_id, option_idx) values (v, auth.uid(), idx)
  on conflict (vote_id, user_id) do update set option_idx = excluded.option_idx, created_at = now();
end $$;

-- tallies: hosts see them live; everyone sees them once the vote closes
create or replace function public.live_vote_results(v uuid) returns table (option_idx int, votes int)
language plpgsql stable security definer set search_path = public as $$
declare lv public.live_votes;
begin
  select * into lv from public.live_votes where id = v;
  if lv.id is null or public.event_school(lv.event_id) is distinct from public.my_school() then raise exception 'vote not found'; end if;
  if lv.open and not public.is_event_host(lv.event_id) then return; end if;
  return query select g.i - 1, (select count(*)::int from public.live_ballots b where b.vote_id = v and b.option_idx = g.i - 1)
    from generate_series(1, array_length(lv.options, 1)) g(i);
end $$;

grant select on public.rush_interest, public.live_votes, public.live_ballots to authenticated;
grant all on public.rush_interest, public.live_votes, public.live_ballots to service_role;
grant execute on function public.rush_sign_up(uuid, text), public.rush_withdraw(uuid), public.rush_set(uuid, uuid, text), public.rush_respond(uuid, boolean),
  public.start_live_vote(uuid, text, text[]), public.close_live_vote(uuid), public.cast_live_vote(uuid, int), public.live_vote_results(uuid) to authenticated;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then alter publication supabase_realtime add table public.live_votes; end if;
end $$;
