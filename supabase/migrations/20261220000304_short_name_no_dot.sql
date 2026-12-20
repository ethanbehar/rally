-- Names are "Maya R", not "Maya R.": the full stop after the last initial is dropped across rally.
create or replace function public.short_name(n text) returns text language sql immutable as $$
  select case when position(' ' in trim(coalesce(n, ''))) > 0
    then split_part(trim(n), ' ', 1) || ' ' || upper(left(reverse(split_part(reverse(trim(n)), ' ', 1)), 1))
    else trim(coalesce(n, '')) end
$$;
