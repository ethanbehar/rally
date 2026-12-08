-- RPI (and every real school) stays empty of sample content, on purpose. The sample campus is the hidden school
-- "Rally University"; its "demo." accounts are the only authors of sample content. This pins every path that makes
-- sample content to that school:
-- 1. The daily drop's sample answers filled in for anyone with sample friends wherever they were looking (that's the
--    team, on their real school). Now only on the sample campus.
-- 2. The sample notifications a new student gets, and the sample friends and groups set up for them, only ever happen
--    on the hidden sample campus (they already needed sample accounts at the same school; now the school must be hidden).
-- 3. Three seeding functions from the first week name RPI directly. They no longer do anything.
-- 4. Lists that follow the school on screen (friends, chats, the map, orgs) now do that for anyone with sample friends,
--    not only for an admin with a two-step session, so the team's sample friends stay on the sample campus.
-- 5. Any sample rows that ended up at a real school are removed.

CREATE OR REPLACE FUNCTION public.drop_fill_samples(d date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare demo uuid; here uuid := public.my_school(); on_demo boolean; dd record; r record; k int := 0; pick text; nbank int; me uuid := auth.uid();
begin
  select id into demo from schools where hidden and name = 'Rally University';
  on_demo := demo is not null and here is not distinct from demo;
  if d <> (now() at time zone 'America/New_York')::date or me is null then return; end if;
  -- only ever on the sample campus (it used to fill in for the team on their real school too)
  if not on_demo then return; end if;
  select q.body, q.kind, q.options into dd from drop_school_days q where q.school_id = here and q.day = d;
  if dd.body is null then select x.body, x.kind, x.options into dd from drop_days x where x.day = d; end if;
  if dd.body is null or dd.kind in ('photo', 'vote') then return; end if;
  -- already done for this person today: four of their sample friends (or four sample people here) have answered
  if (select count(*) from drop_answers a join profiles p on p.id = a.user_id
       where a.day = d and p.school_email like 'demo.%'
         and (on_demo or public.are_friends(me, p.id))) >= 4 then return; end if;
  select count(*) into nbank from drop_sample_answers where prompt = dd.body;
  for r in
    select p.id from profiles p
     where p.school_email like 'demo.%' and p.deleted_at is null
       and (public.are_friends(me, p.id) or (on_demo and p.school_id = demo))
       and not exists (select 1 from drop_answers a where a.day = d and a.user_id = p.id)
     order by public.are_friends(me, p.id) desc, md5(p.id::text || d::text)
     limit 6
  loop
    k := k + 1;
    if dd.kind = 'pick' and dd.options is not null then
      pick := dd.options[1 + (abs(hashtext(r.id::text || d::text)) % array_length(dd.options, 1))];
    elsif dd.kind = 'scale' then
      pick := (3 + abs(hashtext(r.id::text || d::text)) % 7)::text;
    else
      select b.body into pick from drop_sample_answers b
       where b.prompt = case when nbank >= 3 then dd.body else '' end
       order by md5(b.body || d::text) offset (k - 1) % greatest(1, case when nbank >= 3 then nbank else 6 end) limit 1;
    end if;
    if pick is null then continue; end if;
    insert into drop_answers (day, user_id, body, created_at)
    values (d, r.id, pick, greatest(date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' + interval '7 hours',
                                     now() - make_interval(mins => 9 + k * 37)))
    on conflict do nothing;
  end loop;
end $function$;

CREATE OR REPLACE FUNCTION public.seed_sample_notifications(uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare sch uuid; maya public.profiles; rocket public.orgs; ski public.orgs; esoc public.orgs; skiev uuid; pitch uuid;
begin
  select school_id into sch from public.profiles where id = uid;
  if sch is null or exists (select 1 from public.notifications where user_id = uid and sample) then return; end if;
  if not exists (select 1 from public.schools where id = sch and hidden) then return; end if;   -- only on the hidden sample campus
  if not exists (select 1 from public.profiles where school_id = sch and school_email like 'demo.%') then return; end if;
  select * into maya from public.profiles where school_email = 'demo.maya@rpi.edu';
  select * into rocket from public.orgs where school_id = sch and slug = 'demo-rocket';
  select * into ski from public.orgs where school_id = sch and slug = 'demo-ski';
  select * into esoc from public.orgs where school_id = sch and slug = 'demo-esoc';
  select id into skiev from public.events where org_id = ski.id and title = 'Ski trips this season' limit 1;
  select id into pitch from public.events where school_id = sch and title ilike 'pitch night%' order by starts_at desc limit 1;
  insert into public.notifications (user_id, kind, title, body, link, image_path, tag, sample, created_at) values
    (uid, 'vote', 'pitch night · live vote', 'voting is open for the crowd favorite. 4 teams, one vote each.', case when pitch is not null then '/event/' || pitch end, null, 'VOTE', true, now() - interval '1 minute'),
    (uid, 'free_food', 'free food nearby', 'cookies in the student union lobby · chemistry dept · until they run out', '/map', null, 'FREE', true, now() - interval '2 minutes'),
    (uid, 'org_announce', coalesce(rocket.name, 'Rocket Society') || ' · announcement', 'Night of Demos is Thursday at 7 in the Engineering Center atrium. Setup crew, come at 6.', case when rocket.id is not null then '/org/' || rocket.id end, rocket.logo_path, null, true, now() - interval '9 minutes'),
    (uid, 'message', coalesce(split_part(maya.full_name, ' ', 1) || ' ' || left(split_part(maya.full_name, ' ', 2), 1) || '.', 'Maya R.'), 'are you coming thursday?? we need people to run the launch', '/social', maya.avatar_path, null, true, now() - interval '10 minutes'),
    (uid, 'election', 'rocket society · elections', '4 people are running for president and treasurer. vote by friday.', case when rocket.id is not null then '/org/' || rocket.id end, rocket.logo_path, null, true, now() - interval '1 hour'),
    (uid, 'org_announce', coalesce(ski.name, 'Ski & Snowboard') || ' · announcement', 'First trip of the season! Bus sign-ups close Friday at midnight. Rentals are sorted at the mountain.', case when skiev is not null then '/event/' || skiev end, ski.logo_path, null, true, now() - interval '1 hour 5 minutes'),
    (uid, 'org_announce', coalesce(esoc.name, 'Entrepreneurship Society') || ' · announcement', 'Founders summit schedule is up. Workshops start at 10, pitches at 2.', case when esoc.id is not null then '/org/' || esoc.id end, esoc.logo_path, null, true, now() - interval '3 hours');
end $function$;

CREATE OR REPLACE FUNCTION public.setup_social(uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g uuid; grp record;
begin
  if (select school_email from profiles where id = uid) like 'demo.%' then return; end if;
  if not exists (select 1 from profiles p join schools s on s.id = p.school_id where p.id = uid and s.hidden) then return; end if;   -- only on the hidden sample campus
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
end $function$;

create or replace function public.seed_demo_data() returns void language sql as $$ select null::void $$;
create or replace function public.seed_more_samples() returns void language sql as $$ select null::void $$;
create or replace function public.seed_rich_orgs() returns void language sql as $$ select null::void $$;

/** The school the app's lists should keep to: the one on screen, for the team and for anyone with sample friends (whose
 *  friends live on the sample campus). Null for everyone else, whose lists aren't filtered. */
create or replace function public.keep_to_school() returns uuid
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from admins where user_id = auth.uid())
                or exists (select 1 from friendships f join profiles p on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
                            join schools s on s.id = p.school_id
                            where auth.uid() in (f.requester_id, f.addressee_id) and s.hidden)
              then public.my_school() end
$$;
revoke execute on function public.keep_to_school() from anon, public;
grant execute on function public.keep_to_school() to authenticated;

-- anything a sample account made that sits at a real school goes
do $$
declare real_ uuid[];
begin
  perform set_config('rally.bypass', 'on', true);
  select coalesce(array_agg(id), '{}') into real_ from schools where not hidden;
  delete from plans where school_id = any (real_) and host_id in (select id from profiles where school_email like 'demo.%');
  delete from drawings where school_id = any (real_) and user_id in (select id from profiles where school_email like 'demo.%');
  delete from shoutouts where school_id = any (real_) and from_id in (select id from profiles where school_email like 'demo.%');
  delete from borrows where school_id = any (real_) and user_id in (select id from profiles where school_email like 'demo.%');
  delete from moments where school_id = any (real_) and created_by in (select id from profiles where school_email like 'demo.%');
  delete from campus_goals where school_id = any (real_) and created_by in (select id from profiles where school_email like 'demo.%');
  delete from regular_spots where school_id = any (real_) and user_id in (select id from profiles where school_email like 'demo.%');
  delete from posts where school_id = any (real_) and kind = 'recap' and author_id in (select id from profiles where school_email like 'demo.%');
  delete from notifications where sample and user_id in (select p.id from profiles p where p.school_id = any (real_));
end $$;
