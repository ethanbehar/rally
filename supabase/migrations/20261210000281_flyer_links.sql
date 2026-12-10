-- Paper to Rally. A flyer made in Rally prints a QR code for its own event (rallyu.app/f/<code>), not for Rally's home
-- page: the code is picked while the flyer is being made, before the event exists, and saved with it.
-- A flyer someone photographs (or was texted) is read and matched against what's already on Rally at their school.
alter table public.events add column if not exists flyer_code text check (flyer_code ~ '^[a-z0-9]{6,12}$');
create unique index if not exists events_flyer_code on public.events (flyer_code) where flyer_code is not null;

-- anyone, signed in or not: the code on a paper flyer opens its event
create or replace function public.flyer_event(code text) returns uuid language sql stable security definer set search_path = public as $$
  select id from events where flyer_code = lower(code) and status <> 'cancelled' limit 1
$$;
grant execute on function public.flyer_event(text) to anon, authenticated;

-- events at your school that look like the flyer: same day (or no day read), words of the title in common
create or replace function public.events_like_flyer(title_ text, day_ date default null) returns jsonb language sql stable security definer set search_path = public as $$
  with words as (select distinct w from regexp_split_to_table(lower(coalesce(title_, '')), '[^a-z0-9]+') w where char_length(w) >= 3
                   and w not in ('the', 'and', 'for', 'with', 'you', 'your', 'free', 'night', 'join', 'come', 'our', 'all', 'pm', 'am'))
  select coalesce(jsonb_agg(x order by (x ->> 'score')::int desc, x ->> 'starts_at'), '[]') from (
    select jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'location_name', e.location_name, 'cover_path', e.cover_path,
             'score', (select count(*) from words where lower(e.title) like '%' || w || '%')) x
    from events e
    where e.school_id = public.my_school() and e.status <> 'cancelled' and e.starts_at > now() - interval '6 hours' and e.starts_at < now() + interval '60 days'
      and (day_ is null or (e.starts_at at time zone 'America/New_York')::date = day_)
      and (select count(*) from words where lower(e.title) like '%' || w || '%') >= case when day_ is null then 2 else 1 end
    limit 5) z
$$;
revoke all on function public.events_like_flyer(text, date) from public, anon;
grant execute on function public.events_like_flyer(text, date) to authenticated;
