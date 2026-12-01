-- Officer elections: members run for a position, every member gets one secret vote,
-- and the result shows once an officer closes it.

create table public.elections (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  position   text not null check (char_length(position) between 2 and 40),
  open       boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at  timestamptz
);
create table public.election_candidates (
  election_id uuid not null references public.elections (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  statement   text check (char_length(statement) <= 280),
  created_at  timestamptz not null default now(),
  primary key (election_id, user_id)
);
create table public.election_votes (
  election_id  uuid not null references public.elections (id) on delete cascade,
  voter_id     uuid not null references public.profiles (id) on delete cascade,
  candidate_id uuid not null,
  created_at   timestamptz not null default now(),
  primary key (election_id, voter_id),
  foreign key (election_id, candidate_id) references public.election_candidates (election_id, user_id) on delete cascade
);
alter table public.elections enable row level security;
alter table public.election_candidates enable row level security;
alter table public.election_votes enable row level security;

create or replace function public.election_org(e uuid) returns uuid
language sql stable security definer set search_path = public as $$ select org_id from public.elections where id = e $$;

create policy elections_read on public.elections for select to authenticated using (public.org_role(org_id) is not null);
create policy candidates_read on public.election_candidates for select to authenticated using (public.org_role(public.election_org(election_id)) is not null);
-- ballots are secret: you only ever see your own
create policy election_votes_own on public.election_votes for select to authenticated using (voter_id = auth.uid());

create or replace function public.start_election(o uuid, pos text) returns uuid
language plpgsql security definer set search_path = public as $$
declare e uuid;
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  insert into public.elections (org_id, position, created_by) values (o, trim(pos), auth.uid()) returning id into e;
  insert into public.notifications (user_id, kind, title, link)
  select m.user_id, 'election', 'election open: ' || trim(pos) || ' at ' || (select name from public.orgs where id = o), '/org/elections/' || o
    from public.org_members m where m.org_id = o and m.status = 'active' and m.user_id <> auth.uid();
  return e;
end $$;

create or replace function public.run_for(e uuid, why text default null) returns void
language plpgsql security definer set search_path = public as $$
declare el public.elections;
begin
  select * into el from public.elections where id = e;
  if el.id is null or public.org_role(el.org_id) is null then raise exception 'election not found'; end if;
  if not el.open then raise exception 'this election is closed'; end if;
  insert into public.election_candidates (election_id, user_id, statement) values (e, auth.uid(), nullif(trim(why), ''))
  on conflict (election_id, user_id) do update set statement = excluded.statement;
end $$;

create or replace function public.withdraw_from(e uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.election_candidates c using public.elections el
   where c.election_id = e and c.user_id = auth.uid() and el.id = e and el.open
$$;

create or replace function public.cast_ballot(e uuid, candidate uuid) returns void
language plpgsql security definer set search_path = public as $$
declare el public.elections;
begin
  select * into el from public.elections where id = e;
  if el.id is null or public.org_role(el.org_id) is null then raise exception 'election not found'; end if;
  if not el.open then raise exception 'this election is closed'; end if;
  if not exists (select 1 from public.election_candidates where election_id = e and user_id = candidate) then raise exception 'they aren''t running'; end if;
  insert into public.election_votes (election_id, voter_id, candidate_id) values (e, auth.uid(), candidate)
  on conflict (election_id, voter_id) do update set candidate_id = excluded.candidate_id, created_at = now();
end $$;

create or replace function public.close_election(e uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(public.election_org(e)) then raise exception 'officers only'; end if;
  update public.elections set open = false, closed_at = now() where id = e;
end $$;

-- counts only after it closes, and only to members; while open you just see how many have voted
create or replace function public.election_results(e uuid) returns table (candidate_id uuid, votes int)
language plpgsql stable security definer set search_path = public as $$
declare el public.elections;
begin
  select * into el from public.elections where id = e;
  if el.id is null or public.org_role(el.org_id) is null then raise exception 'election not found'; end if;
  if el.open then return; end if;
  return query select c.user_id, (select count(*)::int from public.election_votes v where v.election_id = e and v.candidate_id = c.user_id)
    from public.election_candidates c where c.election_id = e;
end $$;

create or replace function public.election_turnout(e uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when public.org_role(public.election_org(e)) is null then null
              else (select count(*)::int from public.election_votes where election_id = e) end
$$;

grant select on public.elections, public.election_candidates, public.election_votes to authenticated;
grant all on public.elections, public.election_candidates, public.election_votes to service_role;
grant execute on function public.start_election(uuid, text), public.run_for(uuid, text), public.withdraw_from(uuid), public.cast_ballot(uuid, uuid),
  public.close_election(uuid), public.election_results(uuid), public.election_turnout(uuid), public.election_org(uuid) to authenticated;
