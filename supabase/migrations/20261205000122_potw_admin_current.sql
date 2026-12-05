-- the admin photo of the week list says which week is the one being voted on now
create or replace function public.potw_admin() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x.week desc, x.score desc), '[]'::jsonb) from (
    select e.id, e.week, e.image_path, e.source, e.chosen, e.week = public.potw_week() as current, e.removed_at is not null as removed, a.full_name as author,
           (select count(*) from potw_ballots b where b.winner_id = e.id)::int as wins,
           (select count(*) from potw_ballots b where b.loser_id = e.id)::int as losses,
           ((select count(*) from potw_ballots b where b.winner_id = e.id) + 1.0) / ((select count(*) from potw_ballots b where b.winner_id = e.id or b.loser_id = e.id) + 2.0) as score
      from potw_entries e join profiles a on a.id = e.author_id
     where public.is_admin() and e.school_id = public.my_school() and e.week >= public.potw_week() - 7
  ) x
$$;
revoke all on function public.potw_admin() from public, anon;
grant execute on function public.potw_admin() to authenticated;
