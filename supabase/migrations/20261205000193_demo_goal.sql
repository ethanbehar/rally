-- The sample campus's goal was one somebody would have to keep updating by hand. A campus-wide goal should count
-- itself: this one counts everyone checked in at events.
update public.campus_goals g set title = '500 check-ins at events this month', blurb = null, kind = 'checkins', target = 500, manual_count = 0, starts_at = date_trunc('month', now())
  from public.schools s where s.id = g.school_id and s.hidden and s.name = 'Rally University' and g.title like '1,000 cans%';
