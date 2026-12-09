-- A plan can have a few stops (dinner, then the show, then dessert) instead of a separate itinerary type: the plan's
-- own what/place/time is the first stop, `stops` holds the ones after it. The host sets them; everyone in sees them.
alter table public.plans add column if not exists stops jsonb not null default '[]'::jsonb;

create or replace function public.plan_set_stops(p uuid, stops_ jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare pl public.plans; s jsonb; out jsonb := '[]'::jsonb; t timestamptz; last timestamptz;
begin
  select * into pl from public.plans where id = p and host_id = auth.uid() and cancelled_at is null;
  if pl.id is null then raise exception 'only whoever made the plan can change it'; end if;
  if jsonb_typeof(coalesce(stops_, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(stops_, '[]'::jsonb)) > 5 then raise exception 'up to 5 more stops'; end if;
  last := pl.at;
  for s in select * from jsonb_array_elements(coalesce(stops_, '[]'::jsonb)) loop
    if char_length(btrim(coalesce(s ->> 'what', ''))) not between 2 and 60 then raise exception 'say what each stop is'; end if;
    if public.text_flag(s ->> 'what' || ' ' || coalesce(s ->> 'place', ''), false) is not null then raise exception using errcode = 'P0001', message = 'reword a stop'; end if;
    t := nullif(s ->> 'at', '')::timestamptz;
    if t is not null and (t < last or t > pl.at + interval '24 hours') then raise exception 'stops go in order, on the same day or night'; end if;
    if t is not null then last := t; end if;
    out := out || jsonb_build_array(jsonb_build_object('what', btrim(s ->> 'what'), 'place', nullif(left(btrim(coalesce(s ->> 'place', '')), 80), ''), 'at', t));
  end loop;
  update public.plans set stops = out where id = p;
end $$;
revoke execute on function public.plan_set_stops(uuid, jsonb) from anon, public;
grant execute on function public.plan_set_stops(uuid, jsonb) to authenticated;

-- plan_get carries the stops
do $$
declare src text := pg_get_functiondef('public.plan_get(uuid)'::regprocedure);
begin
  if src !~ '''stops''' then execute replace(src, '''thread_id'', pl.thread_id,', '''thread_id'', pl.thread_id, ''stops'', pl.stops,'); end if;
end $$;
