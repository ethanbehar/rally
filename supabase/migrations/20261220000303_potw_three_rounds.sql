-- Photo of the week: three rounds of voting at most (was four; it dragged), and the name shown once you've picked
-- is first name and last initial, like everywhere else in rally (it was the first name alone).
create or replace function public.short_name(n text) returns text language sql immutable as $$
  select case when position(' ' in trim(coalesce(n, ''))) > 0
    then split_part(trim(n), ' ', 1) || ' ' || upper(left(reverse(split_part(reverse(trim(n)), ' ', 1)), 1)) || '.'
    else trim(coalesce(n, '')) end
$$;

CREATE OR REPLACE FUNCTION public.potw_pair()
 RETURNS TABLE(id uuid, image_path text, author text, round integer, rounds integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  return query select e.id, e.image_path, public.short_name(p.full_name), done + 1,
                      -- four picks each (Dec 12, was eight); fewer when there aren't many photos: every pair once at most
                      least(3, (select (count(*) * (count(*) - 1) / 2)::int from potw_entries x where x.school_id = public.my_school() and x.week = wk and x.removed_at is null and x.author_id <> auth.uid()))
    from potw_entries e join profiles p on p.id = e.author_id where e.id in (a, b) order by random();
end $function$;
