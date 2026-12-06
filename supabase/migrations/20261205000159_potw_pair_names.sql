-- The vote shows who took each photo once you've picked (never before, so it's the photo that wins, not the name),
-- and how far through your picks you are.
drop function if exists public.potw_pair();
create or replace function public.potw_pair() returns table (id uuid, image_path text, author text, round int, rounds int)
language plpgsql stable security definer set search_path = public as $$
declare wk date := public.potw_week(); a uuid; b uuid; done int;
begin
  if not public.potw_voting() then return; end if;
  select count(*) into done from potw_ballots bl join potw_entries e on e.id = bl.winner_id where bl.voter_id = auth.uid() and e.week = wk;
  if done >= 8 then return; end if;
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
  return query select e.id, e.image_path, split_part(p.full_name, ' ', 1), done + 1,
                      -- fewer rounds when there aren't many photos: every pair once at most
                      least(8, (select (count(*) * (count(*) - 1) / 2)::int from potw_entries x where x.school_id = public.my_school() and x.week = wk and x.removed_at is null and x.author_id <> auth.uid()))
    from potw_entries e join profiles p on p.id = e.author_id where e.id in (a, b) order by random();
end $$;
revoke all on function public.potw_pair() from public, anon;
grant execute on function public.potw_pair() to authenticated;
