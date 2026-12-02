-- Rally's own usage analytics: which screens and features get used, what people search for,
-- and errors. Kept in this database, never sent to an outside analytics company.
create table public.analytics_events (
  id        bigint generated always as identity primary key,
  user_id   uuid references public.profiles (id) on delete cascade,
  school_id uuid references public.schools (id) on delete cascade,
  session   text,
  name      text not null check (char_length(name) between 1 and 40),
  screen    text check (char_length(screen) <= 80),
  props     jsonb not null default '{}'::jsonb,
  platform  text check (char_length(platform) <= 12),
  version   text check (char_length(version) <= 20),
  at        timestamptz not null default now()
);
create index on public.analytics_events (at);
create index on public.analytics_events (name, at);
create index on public.analytics_events (user_id, at);
alter table public.analytics_events enable row level security;   -- no policies: written and read through functions only

-- the app sends small batches: [{name, screen, props, session, platform, version, at}]
create or replace function public.track(events jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sch uuid; e jsonb; n int := 0; t timestamptz;
begin
  if me is null or jsonb_typeof(events) <> 'array' then return; end if;
  select school_id into sch from public.profiles where id = me;
  for e in select * from jsonb_array_elements(events) loop
    n := n + 1;
    exit when n > 60;
    continue when coalesce(e ->> 'name', '') = '' or pg_column_size(coalesce(e -> 'props', '{}'::jsonb)) > 2000;
    begin t := (e ->> 'at')::timestamptz; exception when others then t := now(); end;
    if t is null or t > now() + interval '5 minutes' or t < now() - interval '2 days' then t := now(); end if;
    insert into public.analytics_events (user_id, school_id, session, name, screen, props, platform, version, at)
    values (me, sch, left(e ->> 'session', 40), left(e ->> 'name', 40), left(e ->> 'screen', 80),
            coalesce(e -> 'props', '{}'::jsonb), left(e ->> 'platform', 12), left(e ->> 'version', 20), t);
  end loop;
end $$;
revoke all on function public.track(jsonb) from public, anon;
grant execute on function public.track(jsonb) to authenticated;

-- the numbers an admin looks at
create or replace function public.analytics_summary(days int default 7) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => least(greatest(days, 1), 90)); out jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select jsonb_build_object(
    'people', (select count(distinct user_id) from public.analytics_events where at > since),
    'today', (select count(distinct user_id) from public.analytics_events where at > now() - interval '1 day'),
    'sessions', (select count(distinct session) from public.analytics_events where at > since),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'people', c) order by d), '[]'::jsonb)
              from (select (at at time zone 'America/New_York')::date d, count(distinct user_id) c from public.analytics_events where at > since group by 1) x),
    'screens', (select coalesce(jsonb_agg(jsonb_build_object('name', screen, 'views', c, 'people', p) order by c desc), '[]'::jsonb)
                from (select screen, count(*) c, count(distinct user_id) p from public.analytics_events where at > since and name = 'screen' and screen is not null group by 1 order by 2 desc limit 25) x),
    'actions', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'count', c, 'people', p) order by c desc), '[]'::jsonb)
                from (select name, count(*) c, count(distinct user_id) p from public.analytics_events where at > since and name not in ('screen', 'error', 'search') group by 1 order by 2 desc limit 30) x),
    'searches', (select coalesce(jsonb_agg(jsonb_build_object('q', q, 'count', c, 'people', p) order by c desc), '[]'::jsonb)
                 from (select lower(props ->> 'q') q, count(*) c, count(distinct user_id) p from public.analytics_events where at > since and name = 'search' and props ? 'q' group by 1 order by 2 desc limit 30) x),
    'errors', (select coalesce(jsonb_agg(jsonb_build_object('message', m, 'count', c, 'people', p, 'last', l) order by c desc), '[]'::jsonb)
               from (select left(props ->> 'message', 160) m, count(*) c, count(distinct user_id) p, max(at) l from public.analytics_events where at > since and name = 'error' group by 1 order by 2 desc limit 20) x)
  ) into out;
  return out;
end $$;
revoke all on function public.analytics_summary(int) from public, anon;
grant execute on function public.analytics_summary(int) to authenticated;

-- keep thirteen months, enough to compare a semester with the same one last year
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-analytics-trim', '17 8 * * *', $q$delete from public.analytics_events where at < now() - interval '13 months'$q$);
  end if;
end $$;
