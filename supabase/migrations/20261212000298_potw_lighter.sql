-- Photo of the week voting, lighter (Dec 12):
--  * four picks each instead of eight. nobody sees every photo: each pair is built from the photos with the fewest
--    looks so far, so different people see different photos and every entry gets seen about as often.
--  * "neither": a pair you'd put neither of on the banner. it uses up a pick, gives nobody a win, and you won't be shown
--    those two together again.
create table if not exists public.potw_skips (
  voter_id   uuid not null references public.profiles (id) on delete cascade,
  photo_1    uuid not null references public.potw_entries (id) on delete cascade,
  photo_2    uuid not null references public.potw_entries (id) on delete cascade,
  week       date not null,
  created_at timestamptz not null default now(),
  primary key (voter_id, photo_1, photo_2)
);
alter table public.potw_skips enable row level security;   -- written and read only through the functions below

create or replace function public.potw_skip(a uuid, b uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.potw_voting() then raise exception 'voting is closed'; end if;
  if not exists (select 1 from potw_entries e where e.id = a and e.week = public.potw_week() and e.school_id = public.my_school())
     or not exists (select 1 from potw_entries e where e.id = b and e.week = public.potw_week() and e.school_id = public.my_school()) then
    raise exception 'those photos aren''t in this week''s vote';
  end if;
  insert into potw_skips (voter_id, photo_1, photo_2, week) values (auth.uid(), least(a, b), greatest(a, b), public.potw_week()) on conflict do nothing;
end $$;
revoke all on function public.potw_skip(uuid, uuid) from public, anon;
grant execute on function public.potw_skip(uuid, uuid) to authenticated;

drop function if exists public.potw_pair();
create or replace function public.potw_pair() returns table (id uuid, image_path text, author text, round int, rounds int)
language plpgsql stable security definer set search_path = public as $$
declare wk date := public.potw_week(); a uuid; b uuid; done int;
begin
  if not public.potw_voting() then return; end if;
  select (select count(*) from potw_ballots bl join potw_entries e on e.id = bl.winner_id where bl.voter_id = auth.uid() and e.week = wk)
       + (select count(*) from potw_skips s where s.voter_id = auth.uid() and s.week = wk) into done;
  if done >= 4 then return; end if;
  select e.id into a from potw_entries e
    where e.school_id = public.my_school() and e.week = wk and e.removed_at is null and e.author_id <> auth.uid()
      and not public.is_blocked_between(auth.uid(), e.author_id)
    order by (select count(*) from potw_ballots x where x.winner_id = e.id or x.loser_id = e.id), random() limit 1;
  if a is null then return; end if;
  select e.id into b from potw_entries e
    where e.school_id = public.my_school() and e.week = wk and e.removed_at is null and e.author_id <> auth.uid() and e.id <> a
      and not public.is_blocked_between(auth.uid(), e.author_id)
      and not exists (select 1 from potw_ballots x where x.voter_id = auth.uid() and ((x.winner_id = a and x.loser_id = e.id) or (x.winner_id = e.id and x.loser_id = a)))
      and not exists (select 1 from potw_skips s where s.voter_id = auth.uid() and ((s.photo_1 = a and s.photo_2 = e.id) or (s.photo_1 = e.id and s.photo_2 = a)))
    order by (select count(*) from potw_ballots x where x.winner_id = e.id or x.loser_id = e.id), random() limit 1;
  if b is null then return; end if;
  return query select e.id, e.image_path, split_part(p.full_name, ' ', 1), done + 1,
                      -- four picks each (Dec 12, was eight); fewer when there aren't many photos: every pair once at most
                      least(4, (select (count(*) * (count(*) - 1) / 2)::int from potw_entries x where x.school_id = public.my_school() and x.week = wk and x.removed_at is null and x.author_id <> auth.uid()))
    from potw_entries e join profiles p on p.id = e.author_id where e.id in (a, b) order by random();
end $$;
revoke all on function public.potw_pair() from public, anon;
grant execute on function public.potw_pair() to authenticated;
