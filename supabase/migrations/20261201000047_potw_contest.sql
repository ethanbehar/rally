-- Photo of the week, run as a weekly contest that looks after itself:
--   friday to thursday   anyone sends in one photo
--   friday to sunday     everyone is shown two entries at a time and taps the one they like (a handful of pairs each,
--                        the least-seen photos first, so every entry gets looked at without anyone scrolling them all)
--   monday               the entry that won the biggest share of its match-ups is the banner for the week
-- Nothing has to be run by hand. Three flags from different people take an entry out; an admin's flag does at once.

create or replace function public.potw_week(ts timestamptz default now()) returns date
language sql immutable as $$
  -- the monday of the contest a moment belongs to: fri/sat/sun already count toward the week that follows
  select date_trunc('week', (ts at time zone 'America/New_York') + interval '3 days')::date
$$;
create or replace function public.potw_voting(ts timestamptz default now()) returns boolean
language sql immutable as $$ select extract(isodow from ts at time zone 'America/New_York') in (5, 6, 7) $$;

create table if not exists public.potw_entries (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id),
  author_id  uuid not null references public.profiles (id) on delete cascade,
  image_path text not null,
  week       date not null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  unique (author_id, week)
);
create table if not exists public.potw_ballots (
  voter_id   uuid not null references public.profiles (id) on delete cascade,
  winner_id  uuid not null references public.potw_entries (id) on delete cascade,
  loser_id   uuid not null references public.potw_entries (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (voter_id, winner_id, loser_id)
);
create table if not exists public.potw_flags (
  entry_id uuid not null references public.potw_entries (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  primary key (entry_id, user_id)
);
alter table public.potw_entries enable row level security;
alter table public.potw_ballots enable row level security;
alter table public.potw_flags enable row level security;
-- everything goes through the functions below; people can see their own entry
create policy potw_entries_own on public.potw_entries for select to authenticated using (author_id = auth.uid());

-- send in (or replace) your photo for the contest that's collecting now
create or replace function public.submit_photo(path text, caption text) returns uuid
language plpgsql security definer set search_path = public as $$
declare eid uuid; wk date := public.potw_week();
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if coalesce(path, '') = '' then raise exception 'add a photo first'; end if;
  if public.is_suspended(auth.uid()) then raise exception 'your account is paused'; end if;
  -- during the voting days, new photos go toward the week after, so the field being voted on doesn't change
  if public.potw_voting() then wk := wk + 7; end if;
  delete from potw_entries where author_id = auth.uid() and week = wk;
  insert into potw_entries (school_id, author_id, image_path, week) values (public.my_school(), auth.uid(), path, wk) returning id into eid;
  return eid;
end $$;

-- where the contest stands for me
create or replace function public.potw_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'voting', public.potw_voting(),
    'entered', exists (select 1 from potw_entries where author_id = auth.uid() and removed_at is null
                        and week = public.potw_week() + case when public.potw_voting() then 7 else 0 end),
    'entries', (select count(*) from potw_entries where school_id = public.my_school() and removed_at is null and week = public.potw_week()),
    'my_votes', (select count(*) from potw_ballots b join potw_entries e on e.id = b.winner_id where b.voter_id = auth.uid() and e.week = public.potw_week()))
$$;

-- two entries to choose between: never mine, never a pair i've already judged, the least-seen first. empty when
-- it isn't a voting day, there aren't two to show, or i've done my share.
create or replace function public.potw_pair() returns table (id uuid, image_path text)
language plpgsql stable security definer set search_path = public as $$
declare wk date := public.potw_week(); a uuid; b uuid;
begin
  if not public.potw_voting() then return; end if;
  if (select count(*) from potw_ballots bl join potw_entries e on e.id = bl.winner_id where bl.voter_id = auth.uid() and e.week = wk) >= 8 then return; end if;
  select e.id into a from potw_entries e
    where e.school_id = public.my_school() and e.week = wk and e.removed_at is null and e.author_id <> auth.uid()
      and not public.is_blocked_between(auth.uid(), e.author_id)
    order by (select count(*) from potw_ballots x where x.winner_id = e.id or x.loser_id = e.id), random() limit 1;
  if a is null then return; end if;
  select e.id into b from potw_entries e
    where e.school_id = public.my_school() and e.week = wk and e.removed_at is null and e.author_id <> auth.uid() and e.id <> a
      and not public.is_blocked_between(auth.uid(), e.author_id)
      and not exists (select 1 from potw_ballots x where x.voter_id = auth.uid() and ((x.winner_id = a and x.loser_id = e.id) or (x.winner_id = e.id and x.loser_id = a)))
    order by (select count(*) from potw_ballots x where x.winner_id = e.id or x.loser_id = e.id), random() limit 1;
  if b is null then return; end if;
  return query select e.id, e.image_path from potw_entries e where e.id in (a, b) order by random();
end $$;

create or replace function public.potw_pick(w uuid, l uuid) returns void
language plpgsql security definer set search_path = public as $$
declare wk date := public.potw_week();
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if not public.potw_voting() then raise exception 'voting opens friday'; end if;
  if w = l or (select count(*) from potw_entries where id in (w, l) and week = wk and removed_at is null and school_id = public.my_school() and author_id <> auth.uid()) <> 2 then
    raise exception 'those two aren''t up for a vote';
  end if;
  if exists (select 1 from potw_ballots where voter_id = auth.uid() and winner_id = l and loser_id = w) then return; end if;
  insert into potw_ballots (voter_id, winner_id, loser_id) values (auth.uid(), w, l) on conflict do nothing;
end $$;

-- "this shouldn't be here": three people, or one admin, takes an entry out
create or replace function public.potw_flag(e uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  insert into potw_flags (entry_id, user_id) values (e, auth.uid()) on conflict do nothing;
  if public.is_admin() or (select count(*) from potw_flags where entry_id = e) >= 3 then
    update potw_entries set removed_at = now() where id = e and removed_at is null;
  end if;
end $$;

-- the banner: last contest's winner, by share of match-ups won (evened out so one lucky vote can't beat a favourite).
-- if last week had no entries, the most recent week that did.
drop function if exists public.photo_of_week();
create or replace function public.photo_of_week()
returns table (post_id uuid, image_path text, title text, org_name text, author_name text, comments int)
language sql stable security definer set search_path = public as $$
  with scored as (
    select e.id, e.image_path, e.week, e.created_at, a.full_name,
           (select count(*) from potw_ballots b where b.winner_id = e.id) as wins,
           (select count(*) from potw_ballots b where b.loser_id = e.id) as losses
    from potw_entries e join profiles a on a.id = e.author_id
    where e.school_id = public.my_school() and e.removed_at is null and e.week < public.potw_week()
      and not public.is_suspended(e.author_id)
  )
  select id, image_path, null::text, null::text, full_name, 0
  from scored
  order by week desc, (wins + 1.0) / (wins + losses + 2.0) desc, wins desc, created_at
  limit 1
$$;

revoke all on function public.submit_photo(text, text), public.potw_status(), public.potw_pair(), public.potw_pick(uuid, uuid), public.potw_flag(uuid), public.photo_of_week() from public, anon;
grant execute on function public.submit_photo(text, text), public.potw_status(), public.potw_pair(), public.potw_pick(uuid, uuid), public.potw_flag(uuid), public.photo_of_week() to authenticated;

-- demo: last week's winner (so the banner is a real photo) and a field of entries for this week's vote
do $$
declare sch uuid; base text := 'https://rallyu.app/demo/'; wk date := public.potw_week(); r record; i int := 0;
begin
  select id into sch from public.schools where short_name = 'RPI';
  if sch is null or not exists (select 1 from public.profiles where school_email like 'demo.%') then return; end if;
  for r in select id from public.profiles where school_email like 'demo.%' order by school_email limit 8 loop
    i := i + 1;
    insert into public.potw_entries (school_id, author_id, image_path, week)
      values (sch, r.id, base || (array['jump','leaves','sunset','river','tree','street','pumpkin','concert'])[i] || '.jpg', wk)
      on conflict do nothing;
    if i = 1 then
      insert into public.potw_entries (school_id, author_id, image_path, week) values (sch, r.id, base || 'jump.jpg', wk - 7) on conflict do nothing;
    end if;
  end loop;
end $$;
