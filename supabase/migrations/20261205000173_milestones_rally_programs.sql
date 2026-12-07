-- 1. milestones: what a school has reached (members, people active this week) and what that turns on. the daily drop
--    stays hidden at a school until enough people are active there; rally's team is told when a school gets close
--    and when it gets there. nothing needs approving: it turns on by itself.
-- 2. a "Rally" account at each school that admins and moderators post as (events found around campus, news).
-- 3. programs: more than one major, more than one degree, more than one school on a profile.

-- ---------- 1. milestones ----------
create table if not exists public.school_milestones (
  key      text primary key check (key ~ '^[a-z0-9_]{2,24}$'),
  label    text not null check (char_length(label) between 2 and 60),
  kind     text not null check (kind in ('members', 'active')),
  goal     int  not null check (goal between 1 and 100000),
  unlocks  text,                          -- the feature it turns on, when it turns one on ('drop')
  note     text check (char_length(note) <= 160),
  position int  not null default 0
);
create table if not exists public.school_milestone_state (
  school_id  uuid not null references public.schools (id) on delete cascade,
  key        text not null references public.school_milestones (key) on delete cascade,
  near_at    timestamptz,
  reached_at timestamptz,
  primary key (school_id, key)
);
alter table public.school_milestones enable row level security;
alter table public.school_milestone_state enable row level security;

insert into public.school_milestones (key, label, kind, goal, unlocks, note, position) values
  ('m10',  'first 10 members', 'members', 10,  null,   'enough for the first friend groups to find each other', 1),
  ('drop', 'daily drop',       'active',  15,  'drop', 'the daily question and photo of the week turn on. check the question queue before it does', 2),
  ('m50',  '50 members',       'members', 50,  null,   'a good time to bring the first clubs in', 3),
  ('m100', '100 members',      'members', 100, null,   null, 4),
  ('m250', '250 members',      'members', 250, null,   null, 5)
on conflict (key) do nothing;

alter table public.admin_alerts add column if not exists school_id uuid references public.schools (id) on delete cascade;

create or replace function public.school_count(s uuid, kind_ text) returns int
language sql stable security definer set search_path = public as $$
  select case when kind_ = 'active'
    then (select count(distinct user_id) from analytics_events where school_id = s and user_id is not null and at > now() - interval '7 days')
    else (select count(*) from profiles where school_id = s) end::int
$$;
revoke execute on function public.school_count(uuid, text) from anon, public, authenticated;

/** Is this feature on at my school? Features no milestone holds back are always on; the sample campus has everything. */
create or replace function public.feature_on(k text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select hidden from schools where id = public.my_school()), false)
      or not exists (select 1 from school_milestones where unlocks = k)
      or exists (select 1 from school_milestone_state st join school_milestones m on m.key = st.key
                 where m.unlocks = k and st.school_id = public.my_school() and st.reached_at is not null)
$$;
revoke execute on function public.feature_on(text) from anon, public;
grant execute on function public.feature_on(text) to authenticated;

create or replace function public.milestones_tick() returns void
language plpgsql security definer set search_path = public as $$
declare s record; m record; n int; st school_milestone_state; nm text;
begin
  for s in select id, coalesce(short_name, name) as nm from schools where not coalesce(hidden, false) loop
    for m in select * from school_milestones order by position loop
      select * into st from school_milestone_state where school_id = s.id and key = m.key;
      if st.reached_at is not null then continue; end if;
      n := public.school_count(s.id, m.kind);
      if n >= m.goal then
        insert into school_milestone_state (school_id, key, reached_at) values (s.id, m.key, now())
          on conflict (school_id, key) do update set reached_at = now();
        insert into admin_alerts (kind, school_id, title, body) values ('milestone', s.id,
          s.nm || ' reached ' || m.label,
          n || case when m.kind = 'active' then ' people active this week' else ' members' end
            || case when m.unlocks is not null then ' · it is now on there' else '' end);
      elsif m.goal >= 5 and n >= ceil(m.goal * 0.8) and st.near_at is null then
        insert into school_milestone_state (school_id, key, near_at) values (s.id, m.key, now())
          on conflict (school_id, key) do update set near_at = now();
        insert into admin_alerts (kind, school_id, title, body) values ('milestone', s.id,
          s.nm || ' is close to ' || m.label,
          n || ' of ' || m.goal || case when m.kind = 'active' then ' active this week' else ' members' end
            || coalesce(' · ' || m.note, ''));
      end if;
    end loop;
  end loop;
end $$;
revoke execute on function public.milestones_tick() from anon, public, authenticated;

-- moderators see milestone notes for their own school; everything else stays with admins
create or replace function public.admin_alert() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_mod() then (select jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'created_at', a.created_at, 'kind', a.kind)
    from admin_alerts a
    where a.cleared_at is null
      and a.created_at > now() - case when a.kind = 'milestone' then interval '7 days' else interval '1 day' end
      and (public.is_admin() or (a.kind = 'milestone' and a.school_id = (select school_id from profiles where id = auth.uid())))
    order by a.created_at desc limit 1) end
$$;
create or replace function public.admin_alert_clear(a uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then update admin_alerts set cleared_at = now() where id = a;
  elsif public.is_mod() then update admin_alerts set cleared_at = now() where id = a and kind = 'milestone' and school_id = (select school_id from profiles where id = auth.uid());
  else raise exception 'team only'; end if;
end $$;

create or replace function public.admin_milestones() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare mine uuid := (select school_id from profiles where id = auth.uid());
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  return jsonb_build_object(
    'can_edit', public.is_admin(),
    'milestones', (select coalesce(jsonb_agg(to_jsonb(m) order by m.position), '[]'::jsonb) from school_milestones m),
    'schools', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', coalesce(s.short_name, s.name),
        'members', public.school_count(s.id, 'members'), 'active', public.school_count(s.id, 'active'),
        'state', (select coalesce(jsonb_object_agg(st.key, jsonb_build_object('near_at', st.near_at, 'reached_at', st.reached_at)), '{}'::jsonb)
                  from school_milestone_state st where st.school_id = s.id)) order by s.name), '[]'::jsonb)
      from schools s where not coalesce(s.hidden, false) and (public.is_admin() or s.id = mine)));
end $$;
create or replace function public.admin_milestone_set(k text, goal_ int, label_ text default null, note_ text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update school_milestones set goal = goal_, label = coalesce(nullif(btrim(label_), ''), label), note = case when note_ is null then note else nullif(btrim(note_), '') end where key = k;
  -- a goal that moved up un-reaches nothing: what a school already has, it keeps
end $$;
/** Turn a milestone on (or back off) at one school by hand. */
create or replace function public.admin_milestone_force(s uuid, k text, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if on_ then
    insert into school_milestone_state (school_id, key, reached_at) values (s, k, now())
      on conflict (school_id, key) do update set reached_at = coalesce(school_milestone_state.reached_at, now());
  else
    update school_milestone_state set reached_at = null, near_at = null where school_id = s and key = k;
  end if;
end $$;
revoke execute on function public.admin_milestones(), public.admin_milestone_set(text, int, text, text), public.admin_milestone_force(uuid, text, boolean) from anon, public;
grant execute on function public.admin_milestones(), public.admin_milestone_set(text, int, text, text), public.admin_milestone_force(uuid, text, boolean) to authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-milestones', '7 * * * *', 'select public.milestones_tick()');
  end if;
end $$;

-- ---------- 2. the Rally account ----------
alter table public.orgs add column if not exists is_rally boolean not null default false;
create unique index if not exists orgs_one_rally on public.orgs (school_id) where is_rally;

/** The Rally account at the school you're looking at. Made the first time someone on the team asks for it, and the
 *  asker is added as an officer so the usual "post as" picker offers it. Team only. */
create or replace function public.rally_org() returns uuid
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_school(); o uuid; me uuid := auth.uid();
begin
  if me is null or not public.is_mod() then raise exception 'team only'; end if;
  perform set_config('rally.bypass', 'on', true);
  select id into o from orgs where school_id = s and is_rally;
  if o is null then
    insert into orgs (school_id, name, slug, initials, tagline, category, kind, color, join_policy, listed, status, created_by, is_rally)
    values (s, 'Rally', 'rally-team-' || left(replace(s::text, '-', ''), 8), 'R', 'what''s happening on campus', 'interest', 'club', '#4E4440', 'open', true, 'active', me, true)
    returning id into o;
  end if;
  insert into org_members (org_id, user_id, role, title, status) values (o, me, 'officer', 'rally team', 'active')
    on conflict (org_id, user_id) do update set role = case when org_members.role = 'owner' then org_members.role else 'officer' end, status = 'active';
  return o;
end $$;
revoke execute on function public.rally_org() from anon, public;
grant execute on function public.rally_org() to authenticated;

-- ---------- 3. programs ----------
create table if not exists public.profile_programs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  school_id   uuid references public.schools (id) on delete set null,
  school_name text not null check (char_length(school_name) between 2 and 80),
  level       text not null default 'bachelors' check (level in ('bachelors', 'masters', 'phd', 'other')),
  majors      text[] not null default '{}' check (coalesce(array_length(majors, 1), 0) <= 3),
  grad_year   smallint check (grad_year between 1950 and 2100),
  grad_month  smallint not null default 5 check (grad_month in (5, 12)),
  current     boolean not null default true,
  position    smallint not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists profile_programs_user on public.profile_programs (user_id, position);
alter table public.profile_programs enable row level security;
drop policy if exists profile_programs_read on public.profile_programs;
create policy profile_programs_read on public.profile_programs for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.profiles p where p.id = profile_programs.user_id and p.school_id = public.my_school()));

/** Replace my programs with this list. The first current one is what the rest of the app calls "your major". */
create or replace function public.set_programs(rows_ jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r jsonb; i int := 0; mj text[]; lead text; sch uuid; snm text;
begin
  if me is null then raise exception 'sign in first'; end if;
  if jsonb_typeof(rows_) <> 'array' or jsonb_array_length(rows_) > 6 then raise exception 'up to six programs'; end if;
  select p.school_id, s.name into sch, snm from profiles p join schools s on s.id = p.school_id where p.id = me;
  delete from profile_programs where user_id = me;
  for r in select * from jsonb_array_elements(rows_) loop
    select coalesce(array_agg(left(btrim(x), 60)), '{}') into mj from (select x from jsonb_array_elements_text(coalesce(r -> 'majors', '[]'::jsonb)) x where btrim(x) <> '' limit 3) t;
    insert into profile_programs (user_id, school_id, school_name, level, majors, grad_year, grad_month, current, position)
    values (me,
      -- a program is "at my school" only when it carries my school's own name; anything else is somewhere else
      case when lower(btrim(coalesce(r ->> 'school_name', snm))) = lower(snm) then sch end,
      left(coalesce(nullif(btrim(r ->> 'school_name'), ''), snm), 80),
      case when r ->> 'level' in ('bachelors', 'masters', 'phd', 'other') then r ->> 'level' else 'bachelors' end,
      mj, nullif(r ->> 'grad_year', '')::smallint, case when (r ->> 'grad_month') = '12' then 12 else 5 end,
      coalesce((r ->> 'current')::boolean, true), i);
    if lead is null and coalesce((r ->> 'current')::boolean, true) and array_length(mj, 1) > 0 then lead := left(array_to_string(mj, ' + '), 60); end if;
    i := i + 1;
  end loop;
  if lead is not null then update profiles set major = lead where id = me and major is distinct from lead; end if;
end $$;
revoke execute on function public.set_programs(jsonb) from anon, public;
grant execute on function public.set_programs(jsonb) to authenticated;

-- everyone who already has a major or a year starts with one program made from it
insert into public.profile_programs (user_id, school_id, school_name, level, majors, grad_year, grad_month, current, position)
select p.id, p.school_id, s.name, case when coalesce(p.grad_student, false) then 'masters' else 'bachelors' end,
       case when nullif(btrim(p.major), '') is null then '{}'::text[] else array[left(btrim(p.major), 60)] end,
       p.class_year, coalesce(p.grad_month, 5), true, 0
from public.profiles p join public.schools s on s.id = p.school_id
where (nullif(btrim(p.major), '') is not null or p.class_year is not null)
  and not exists (select 1 from public.profile_programs x where x.user_id = p.id);
