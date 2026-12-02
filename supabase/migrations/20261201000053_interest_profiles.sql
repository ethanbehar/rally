-- A picture of what each person is into, built from what they do in rally: the orgs they join,
-- the events they save and go to, the interests they list and what they search for.
-- Used to choose what to show them. Each person can see their own; nobody else can.
create table public.interest_profiles (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  categories jsonb not null default '[]'::jsonb,   -- [{name, score}] strongest first
  terms      jsonb not null default '[]'::jsonb,   -- [{q, count}] recent searches
  stats      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.interest_profiles enable row level security;
create policy interest_profiles_own on public.interest_profiles for select to authenticated using (user_id = auth.uid());

create or replace function public.refresh_interests(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cats jsonb; trm jsonb; st jsonb;
begin
  with w as (
    -- orgs you belong to count most
    select o.category c, 3.0 s from public.org_members m join public.orgs o on o.id = m.org_id
      where m.user_id = uid and m.status = 'active'
    union all
    -- events you saved, said yes to, or checked in at (newer ones count more)
    select o.category, (case when r.checked_in_at is not null then 3.0 when r.status = 'going' then 2.0 else 1.0 end)
           * (case when r.created_at > now() - interval '60 days' then 1.0 else 0.5 end)
      from public.event_rsvps r join public.events e on e.id = r.event_id join public.orgs o on o.id = e.org_id
      where r.user_id = uid and r.status <> 'not_going'
    union all
    -- interests you wrote on your profile
    select lower(i), 4.0 from public.profiles p, unnest(p.interests) i where p.id = uid
  ), t as (select c, round(sum(s)::numeric, 1) s from w where c is not null and c <> '' group by c)
  select coalesce(jsonb_agg(jsonb_build_object('name', c, 'score', s) order by s desc), '[]'::jsonb) into cats
    from (select * from t order by s desc limit 12) x;

  select coalesce(jsonb_agg(jsonb_build_object('q', q, 'count', n) order by n desc), '[]'::jsonb) into trm
    from (select lower(props ->> 'q') q, count(*) n from public.analytics_events
           where user_id = uid and name = 'search' and props ? 'q' and at > now() - interval '90 days'
           group by 1 order by 2 desc limit 15) x;

  select jsonb_build_object(
    'orgs', (select count(*) from public.org_members where user_id = uid and status = 'active'),
    'events', (select count(*) from public.event_rsvps where user_id = uid and status <> 'not_going'),
    'checked_in', (select count(*) from public.event_rsvps where user_id = uid and checked_in_at is not null),
    'active_days', (select count(distinct at::date) from public.analytics_events where user_id = uid and at > now() - interval '30 days')
  ) into st;

  insert into public.interest_profiles (user_id, categories, terms, stats, updated_at) values (uid, cats, trm, st, now())
  on conflict (user_id) do update set categories = excluded.categories, terms = excluded.terms, stats = excluded.stats, updated_at = now();
end $$;
revoke all on function public.refresh_interests(uuid) from public, anon, authenticated;

-- mine, rebuilt when it's more than six hours old
create or replace function public.my_interests() returns public.interest_profiles
language plpgsql security definer set search_path = public as $$
declare r public.interest_profiles;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select * into r from public.interest_profiles where user_id = auth.uid();
  if r.user_id is null or r.updated_at < now() - interval '6 hours' then
    perform public.refresh_interests(auth.uid());
    select * into r from public.interest_profiles where user_id = auth.uid();
  end if;
  return r;
end $$;
revoke all on function public.my_interests() from public, anon;
grant execute on function public.my_interests() to authenticated;

-- everyone who used rally in the last two days is refreshed overnight
create or replace function public.refresh_active_interests() returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  for u in select distinct user_id from public.analytics_events where at > now() - interval '2 days' and user_id is not null loop
    perform public.refresh_interests(u);
  end loop;
end $$;
revoke all on function public.refresh_active_interests() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-interests', '40 8 * * *', 'select public.refresh_active_interests()');
  end if;
end $$;
