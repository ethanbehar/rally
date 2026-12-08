-- A task posted for "now" is up for 3 hours, not 48. "now" means now: if nobody's taken it in three hours it isn't
-- happening, and it shouldn't sit at the top of everyone's feed into the next day. The poster still gets the usual
-- "nobody's on it yet" nudge before it comes down (45 minutes before, for a 3 hour task) and can give it longer.
create or replace function public.task_expiry(due timestamptz, hint text, from_ timestamptz)
returns timestamptz language sql stable as $$
  select case
    when due is not null then due + interval '2 hours'
    when hint = 'tonight'  then (date_trunc('day', from_ at time zone 'America/New_York') + interval '1 day 3 hours') at time zone 'America/New_York'
    when hint = 'tomorrow' then (date_trunc('day', from_ at time zone 'America/New_York') + interval '2 days 3 hours') at time zone 'America/New_York'
    when hint = 'week'     then from_ + interval '7 days'
    when hint = 'anytime'  then from_ + interval '14 days'
    else from_ + interval '3 hours' end
$$;

-- "now" tasks already up past their three hours come down on the next sweep (in a quarter of an hour, so the
-- poster gets the nudge first); younger ones get the new limit
update public.tasks
   set expires_at = greatest(created_at + interval '3 hours', now() + interval '15 minutes'), expiry_nudged_at = null
 where status = 'open' and due_at is null and when_hint is null and coalesce(long_term, false) = false
   and expires_at > created_at + interval '3 hours';
