-- Demo: 25 friends out on the map, sorted into a few groups, and a "close friends" group for everyone by default.
-- Like the rest of the demo data, this goes away when the demo accounts are deleted.

-- six more demo people, to make 25
do $$
declare p record; n int := 19; sch uuid; base text := 'https://rallyu.app/demo/';
begin
  select id into sch from public.schools where short_name = 'RPI';
  if sch is null or not exists (select 1 from public.profiles where school_email like 'demo.%') then return; end if;
  for p in select * from (values
    ('riley','Riley Morgan','w2',2027,'industrial engineering'), ('cole','Ethan Cole','m6',2028,'computer science'),
    ('nina','Nina Gupta','w3',2027,'economics'), ('leo','Leo Bennett','m7',2026,'mechanical engineering'),
    ('dani','Dani Tran','w4',2029,'architecture'), ('omar','Omar Haddad','m8',2028,'chemical engineering')
  ) as v(k, name, av, yr, major) loop
    n := n + 1;
    if not exists (select 1 from public.profiles where school_email = 'demo.' || p.k || '@rpi.edu') then
      insert into auth.users (id, email) values (('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'demo.' || p.k || '@rpi.edu');
      update public.profiles set full_name = p.name, class_year = p.yr, major = p.major, avatar_path = base || 'av/' || p.av || '.jpg',
        onboarded = true, verified = true, verified_at = now() where school_email = 'demo.' || p.k || '@rpi.edu';
    end if;
  end loop;
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'aud') then
    execute $q$update auth.users set aud = 'authenticated', role = 'authenticated', instance_id = '00000000-0000-0000-0000-000000000000',
      email_confirmed_at = now(), created_at = now(), updated_at = now(), raw_app_meta_data = '{"provider":"email","providers":["email"]}', raw_user_meta_data = '{}',
      confirmation_token = '', recovery_token = '', email_change_token_new = '', email_change = ''
      where email like 'demo.%@rpi.edu' and aud is null$q$;
  end if;

  -- every demo person is out somewhere on campus
  insert into public.user_locations (user_id, lat, lng, place_name)
    select d.id, s.lat + (random() - 0.5) * 0.0003, s.lng + (random() - 0.5) * 0.0004, s.name
    from (select id, row_number() over (order by school_email) as i from public.profiles where school_email like 'demo.%') d
    join (select *, row_number() over () as j from (values
        ('the Union', 42.7300, -73.6767), ('Folsom', 42.7293, -73.6825), ('DCC', 42.7292, -73.6790), ('Sage', 42.7308, -73.6817),
        ('the gym', 42.7289, -73.6769), ('JEC', 42.7296, -73.6802), ('the Quad', 42.7305, -73.6777), ('EMPAC', 42.7288, -73.6839),
        ('Commons', 42.7285, -73.6747), ('West Hall', 42.7318, -73.6832)) as v(name, lat, lng)) s on s.j = (d.i % 10) + 1
    on conflict (user_id) do nothing;
end $$;

-- Friends with every demo person, a "close friends" group, and (while the demo crew exists) a few more groups.
create or replace function public.setup_social(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g uuid; grp record;
begin
  if (select school_email from profiles where id = uid) like 'demo.%' then return; end if;
  if not exists (select 1 from share_groups where owner_id = uid and name = 'close friends') then
    insert into share_groups (owner_id, name) values (uid, 'close friends');
  end if;
  if not exists (select 1 from profiles where school_email like 'demo.%') then return; end if;
  insert into friendships (requester_id, addressee_id, status, accepted_at)
    select d.id, uid, 'accepted', now() from profiles d
    where d.school_email like 'demo.%' and d.school_id = (select school_id from profiles where id = uid)
      and not exists (select 1 from friendships f where (f.requester_id = d.id and f.addressee_id = uid) or (f.requester_id = uid and f.addressee_id = d.id));
  for grp in select * from (values
    ('close friends', array['maya','jordan','priya','alex']),
    ('roommates', array['sam','devin','theo']),
    ('rocket society', array['kai','marcus','dev','ren','leo']),
    ('study group', array['nadia','lena','ana','noah','nina']),
    ('intramural team', array['riley','cole','omar','dani','sofia'])
  ) as v(name, people) loop
    select id into g from share_groups where owner_id = uid and name = grp.name;
    if g is null then insert into share_groups (owner_id, name) values (uid, grp.name) returning id into g;
    elsif grp.name <> 'close friends' or exists (select 1 from share_group_members where group_id = g) then continue; end if;
    insert into share_group_members (group_id, user_id)
      select g, d.id from profiles d where d.school_email = any (select 'demo.' || x || '@rpi.edu' from unnest(grp.people) x)
        and public.are_friends(uid, d.id)
      on conflict do nothing;
  end loop;
end $$;
revoke all on function public.setup_social(uuid) from public, anon, authenticated;

do $$ declare r record; begin
  for r in select id from public.profiles where school_email not like 'demo.%' and deleted_at is null loop perform public.setup_social(r.id); end loop;
end $$;

create or replace function public.setup_social_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin perform public.setup_social(new.id); exception when others then null; end;   -- never block a sign-up
  return new;
end $$;
drop trigger if exists profiles_setup_social on public.profiles;
create trigger profiles_setup_social after insert on public.profiles for each row execute function public.setup_social_trigger();

-- with 25 people walking, each one sets off a little less often
create or replace function public.demo_walk() returns void
language plpgsql security definer set search_path = public as $$
declare r record; s record; meters double precision;
begin
  update user_locations l set lat = l.to_lat, lng = l.to_lng, place_name = l.to_name,
      to_lat = null, to_lng = null, to_name = null, left_at = null, arrive_at = null, updated_at = now()
    from profiles p where p.id = l.user_id and p.school_email like 'demo.%' and l.arrive_at is not null and l.arrive_at <= now();
  for r in select l.* from user_locations l join profiles p on p.id = l.user_id
           where p.school_email like 'demo.%' and l.arrive_at is null loop
    if random() < 0.12 then
      select * into s from (values
        ('the Union', 42.7300, -73.6767), ('Folsom', 42.7293, -73.6825), ('DCC', 42.7292, -73.6790), ('Sage', 42.7308, -73.6817),
        ('the gym', 42.7289, -73.6769), ('JEC', 42.7296, -73.6802), ('the Quad', 42.7305, -73.6777), ('EMPAC', 42.7288, -73.6839),
        ('Commons', 42.7285, -73.6747), ('West Hall', 42.7318, -73.6832)
      ) as v(name, lat, lng) where v.name is distinct from r.place_name order by random() limit 1;
      meters := sqrt(power((s.lat - r.lat) * 111000, 2) + power((s.lng - r.lng) * 81500, 2));
      update user_locations set to_lat = s.lat + (random() - 0.5) * 0.0003, to_lng = s.lng + (random() - 0.5) * 0.0004, to_name = s.name,
        place_name = null, left_at = now(), arrive_at = now() + make_interval(secs => greatest(40, meters / 1.35)), updated_at = now()
        where user_id = r.user_id;
    else
      update user_locations set updated_at = now() where user_id = r.user_id;
    end if;
  end loop;
end $$;
revoke all on function public.demo_walk() from public, anon, authenticated;
