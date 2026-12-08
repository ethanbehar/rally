-- Plans show at the school they were made at, so the sample campus's plans stay on the sample campus.
/** Plans coming up that I can see, soonest first. */
create or replace function public.plans_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.plan_get(x.id) order by x.at), '[]'::jsonb) from (
    select pl.id, pl.at from plans pl
     where pl.school_id = public.my_school() and pl.cancelled_at is null and pl.at > now() - interval '90 minutes' and pl.at < now() + interval '14 days'
       and (pl.host_id = auth.uid()
         or exists (select 1 from plan_people pp where pp.plan_id = pl.id and pp.user_id = auth.uid() and pp.status <> 'out')
         or (pl.everyone and public.are_friends(auth.uid(), pl.host_id) and not exists (select 1 from plan_people pp where pp.plan_id = pl.id and pp.user_id = auth.uid() and pp.status = 'out')))
     order by pl.at limit 12) x
$$;

