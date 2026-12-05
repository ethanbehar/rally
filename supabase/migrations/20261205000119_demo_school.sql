-- A school of its own for the sample campus: "Rally University". The app stores' review account lives there with
-- all the sample people, clubs, events, chats and tasks, and Rally's team can switch into it to try things out.
-- It's hidden: never on the website, the school list, search, or the sitemap, and nobody can sign up into it.
-- RPI is left with only real people and real clubs.

alter table public.schools add column if not exists hidden boolean not null default false;

do $$
declare
  rpi uuid; demo uuid; r record; cols text[]; cond text; owner text; n int;
  v_users uuid[]; v_orgs uuid[]; v_threads uuid[];
begin
  select id into rpi from public.schools where short_name = 'RPI';
  if rpi is null then return; end if;
  select id into demo from public.schools where name = 'Rally University';
  if demo is null then
    insert into public.schools (name, short_name, email_domains, city, lat, lng, hidden)
    select 'Rally University', 'Rally U', '{rally-demo.invalid}', s.city, s.lat, s.lng, true from public.schools s where s.id = rpi
    returning id into demo;
  end if;
  perform set_config('rally.bypass', 'on', true);

  -- who and what moves: the sample people (and the review account), and everything they made
  select coalesce(array_agg(p.id), '{}') into v_users from public.profiles p
   where p.school_id = rpi and (p.school_email like 'demo.%' or exists (select 1 from public.review_accounts ra where ra.email = p.school_email));
  select coalesce(array_agg(o.id), '{}') into v_orgs from public.orgs o
   where o.school_id = rpi and (o.created_by = any (v_users) or coalesce(o.slug, '') like 'demo-%');
  select coalesce(array_agg(t.id), '{}') into v_threads from public.threads t
   where t.school_id = rpi and (t.created_by = any (v_users) or t.org_id = any (v_orgs));

  update public.review_accounts set school_id = demo where school_id = rpi;
  update public.profiles set school_id = demo, view_school_id = null where id = any (v_users);
  update public.orgs set school_id = demo where id = any (v_orgs);
  update public.threads set school_id = demo where id = any (v_threads);

  -- every other table that belongs to a school: rows owned by a sample person, or tied to a sample club or chat
  for r in
    select c.table_name from information_schema.columns c join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
     where c.table_schema = 'public' and c.column_name = 'school_id' and t.table_type = 'BASE TABLE'
       and c.table_name not in ('schools', 'profiles', 'orgs', 'threads', 'homes', 'review_accounts', 'edu_domains', 'waitlist')
  loop
    select array_agg(column_name::text) into cols from information_schema.columns where table_schema = 'public' and table_name = r.table_name;
    cond := 'false';
    foreach owner in array array['created_by', 'author_id', 'poster_id', 'user_id', 'host_user_id', 'sender_id', 'owner_id'] loop
      if owner = any (cols) then cond := cond || format(' or %I = any ($1)', owner); end if;
    end loop;
    if 'org_id' = any (cols) then cond := cond || ' or org_id = any ($2)'; end if;
    if 'thread_id' = any (cols) then cond := cond || ' or thread_id = any ($3)'; end if;
    begin
      execute format('update public.%I set school_id = $4 where school_id = $5 and (%s)', r.table_name, cond) using v_users, v_orgs, v_threads, demo, rpi;
    exception when others then raise notice 'demo school: skipped % (%)', r.table_name, sqlerrm;
    end;
  end loop;

  -- halls and off campus: the same ones, as the sample campus's own, with the sample people moved across
  insert into public.homes (school_id, kind, name, areas, position)
  select demo, h.kind, h.name, h.areas, h.position from public.homes h where h.school_id = rpi
  on conflict do nothing;
  for r in select id from public.homes where school_id = demo loop
    begin perform public.home_channels(r.id); exception when others then null; end;
  end loop;
  update public.home_members m set home_id = d.id
    from public.homes old, public.homes d
   where m.home_id = old.id and old.school_id = rpi and d.school_id = demo and d.name = old.name and m.user_id = any (v_users);

  -- what sample people said in RPI's own shared chats (a hall's, a class's) goes, along with their seats in them
  delete from public.messages m using public.threads t where m.thread_id = t.id and t.school_id = rpi and m.sender_id = any (v_users);
  delete from public.thread_members tm using public.threads t where tm.thread_id = t.id and t.school_id = rpi and tm.user_id = any (v_users);

  -- their class spaces, on the sample campus
  for r in select id from public.profiles where id = any (v_users) loop
    begin perform public.join_class_space_for(r.id); exception when others then null; end;
  end loop;
end $$;

-- made while looking at another school (rally's team, switched into the sample campus): it belongs to that school,
-- not the one on your account, so trying something out never puts it in front of real students
create or replace function public.school_follows_view() returns trigger
language plpgsql security definer set search_path = public as $$
declare viewing uuid; mine uuid;
begin
  if auth.uid() is null then return new; end if;
  select p.school_id, case when exists (select 1 from public.admins a where a.user_id = p.id) then p.view_school_id end into mine, viewing
    from public.profiles p where p.id = auth.uid();
  if viewing is not null and new.school_id = mine then new.school_id := viewing; end if;
  return new;
end $$;

do $$
declare r record;
begin
  for r in
    select c.table_name from information_schema.columns c join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
     where c.table_schema = 'public' and c.column_name = 'school_id' and t.table_type = 'BASE TABLE'
       and c.table_name not in ('schools', 'profiles', 'review_accounts', 'edu_domains', 'waitlist', 'admins')
  loop
    execute format('drop trigger if exists school_follows_view on public.%I', r.table_name);
    execute format('create trigger school_follows_view before insert on public.%I for each row execute function public.school_follows_view()', r.table_name);
  end loop;
end $$;

-- never public: every list, page and directory the website and sign-up read skips hidden schools
create or replace function public.public_schools() returns table (short_name text, name text, city text)
language sql security definer set search_path = public stable as $$
  select short_name, name, city from public.schools where not hidden order by name;
$$;

create or replace function public.public_school(short text)
returns table (id uuid, name text, short_name text, city text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.short_name, s.city from public.schools s where lower(s.short_name) = lower(short) and not s.hidden
$$;

create or replace function public.public_site_index() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('short', s.short_name, 'name', s.name, 'city', s.city, 'added', s.created_at,
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('slug', o.slug, 'name', o.name, 'tagline', o.tagline, 'about', left(o.about, 300), 'category', o.category, 'kind', o.kind, 'unclaimed', o.unclaimed) order by lower(o.name))
      from public.orgs o where o.school_id = s.id and o.status = 'active' and o.listed and o.slug not like 'demo-%'), '[]'::jsonb)) order by s.short_name), '[]'::jsonb)
  from public.schools s where not s.hidden
$$;

create or replace function public.public_communities() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'open', coalesce((select jsonb_agg(x order by x.people desc, x.name) from (
      select s.short_name as short, s.name, s.city, s.created_at,
             (select count(*)::int from public.profiles p where p.school_id = s.id and p.school_email not like 'demo.%' and p.deleted_at is null and p.onboarded) as people,
             (select count(*)::int from public.orgs o where o.school_id = s.id and o.status = 'active' and o.listed and coalesce(o.slug, '') not like 'demo-%') as orgs
        from public.schools s where not s.hidden) x), '[]'::jsonb),
    'waiting', coalesce((select jsonb_agg(y order by y.count desc) from (
      select max(w.school_name) as name, w.school_key as key, count(*)::int as count from public.waitlist w
       where not exists (select 1 from public.schools s, public.edu_domains d where d.school_key = w.school_key and d.domain = any (s.email_domains))
       group by w.school_key order by count(*) desc limit 30) y), '[]'::jsonb),
    'students', (select count(*)::int from public.profiles p join public.schools s on s.id = p.school_id where not s.hidden and p.school_email not like 'demo.%' and p.deleted_at is null and p.onboarded),
    'waiting_total', (select count(*)::int from public.waitlist))
$$;

-- the club directory and the public event and club lists, looked up by a school's short name: not for a hidden one
do $$
declare fn text; src text;
begin
  foreach fn in array array['public_club_directory', 'public_orgs', 'public_event_count', 'public_events', 'public_answers'] loop
    for src in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = fn loop
      if src ~* 'lower\(s\.short_name\) = lower\(short\)' and src !~* 'not s\.hidden' then
        execute regexp_replace(src, 'lower\(s\.short_name\) = lower\(short\)', 'lower(s.short_name) = lower(short) and not s.hidden', 'gi');
      end if;
    end loop;
  end loop;
end $$;
