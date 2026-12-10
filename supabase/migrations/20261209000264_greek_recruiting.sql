-- Greek recruiting, the way the prototype had it.
--  · events can be rush events. Checking in at one puts you on that chapter's rush list (you showed up, so the
--    chapter can see you); otherwise only people who tap "interested" show up there.
--  · rush_board: the rush chair's view. Every rush event across the semester and, for each person, which ones they
--    came to (and which they said they're going to).
--  · my_rush: a student's side. The chapters you're talking to, every rush event coming up, and your school's
--    councils (Panhellenic, IFC…) with their own dates and sign-up links. Formal recruitment runs in the council's
--    system, not Rally's; this only explains it and links out.
--  · greek_chapters: the chapter list with the facts people compare: members, founded, GPA if the chapter shows it.
alter table public.events add column if not exists rush boolean not null default false;
alter table public.schools add column if not exists greek_info jsonb not null default '{}';

-- rush events only for chapters
create or replace function public.events_rush_greek() returns trigger language plpgsql as $$
begin
  if new.rush and (new.org_id is null or not exists (select 1 from public.orgs where id = new.org_id and kind = 'greek')) then new.rush := false; end if;
  return new;
end $$;
drop trigger if exists events_rush_greek on public.events;
create trigger events_rush_greek before insert or update of rush, org_id on public.events for each row execute function public.events_rush_greek();

-- showing up to a rush event puts you on the list
create or replace function public.rush_from_checkin() returns trigger language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  if new.checked_in_at is null or (tg_op = 'UPDATE' and old.checked_in_at is not null) then return new; end if;
  select e.org_id into o from events e join orgs g on g.id = e.org_id where e.id = new.event_id and e.rush and g.kind = 'greek';
  if o is null then return new; end if;
  if exists (select 1 from org_members where org_id = o and user_id = new.user_id and status = 'active') then return new; end if;
  insert into rush_interest (org_id, user_id) values (o, new.user_id) on conflict (org_id, user_id) do nothing;
  return new;
end $$;
drop trigger if exists rush_from_checkin on public.event_rsvps;
create trigger rush_from_checkin after insert or update of checked_in_at on public.event_rsvps for each row execute function public.rush_from_checkin();

create or replace function public.rush_board(o uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare evs jsonb;
begin
  if not public.is_org_officer(o, auth.uid()) then raise exception 'officers only'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'visibility', e.visibility,
      'came', (select count(*) from event_rsvps r where r.event_id = e.id and r.checked_in_at is not null),
      'going', (select count(*) from event_rsvps r where r.event_id = e.id and r.status = 'going')) order by e.starts_at), '[]')
    into evs from events e where e.org_id = o and e.rush and e.status <> 'cancelled' and e.starts_at > now() - interval '150 days';
  return jsonb_build_object('events', evs, 'people', coalesce((
    select jsonb_agg(jsonb_build_object('user_id', ri.user_id, 'status', ri.status, 'note', ri.note, 'at', ri.created_at,
        'full_name', p.full_name, 'avatar_path', p.avatar_path, 'class_year', p.class_year, 'major', p.major,
        'came', coalesce((select jsonb_agg(r.event_id) from event_rsvps r join events e on e.id = r.event_id
                           where r.user_id = ri.user_id and e.org_id = o and e.rush and r.checked_in_at is not null), '[]'),
        'going', coalesce((select jsonb_agg(r.event_id) from event_rsvps r join events e on e.id = r.event_id
                           where r.user_id = ri.user_id and e.org_id = o and e.rush and r.status = 'going' and r.checked_in_at is null and e.starts_at > now()), '[]'))
      order by ri.created_at)
    from rush_interest ri join profiles p on p.id = ri.user_id where ri.org_id = o and p.deleted_at is null), '[]'),
    'week', jsonb_build_object('new', (select count(*) from rush_interest where org_id = o and created_at > now() - interval '7 days')));
end $$;

create or replace function public.greek_chapters() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'tagline', g.tagline, 'logo_path', g.logo_path, 'color', g.color, 'about', g.about,
      'banner_path', g.page ->> 'banner_path',
      'members', (select count(*) from org_members m where m.org_id = g.id and m.status = 'active' and not coalesce(m.alumni, false)),
      'founded', g.page -> 'greek' ->> 'founded', 'council', g.page -> 'greek' ->> 'council',
      'gpa', case when coalesce((g.page -> 'greek' ->> 'show_gpa')::boolean, false) then g.page -> 'greek' ->> 'gpa' end,
      'house', coalesce((g.page -> 'greek' ->> 'house')::boolean, false),
      'rush_next', (select min(e.starts_at) from events e where e.org_id = g.id and e.rush and e.status = 'scheduled' and e.visibility = 'campus' and e.starts_at > now()),
      'mine', (select status from rush_interest where org_id = g.id and user_id = auth.uid())) order by g.name), '[]')
  from orgs g where g.school_id = public.my_school() and g.kind = 'greek' and g.status = 'active'
$$;

create or replace function public.my_rush() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'info', (select greek_info from schools where id = public.my_school()),
    'chapters', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'logo_path', g.logo_path, 'color', g.color, 'status', ri.status, 'at', ri.updated_at) order by ri.updated_at desc)
      from rush_interest ri join orgs g on g.id = ri.org_id where ri.user_id = auth.uid() and ri.status <> 'declined'), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'location_name', e.location_name, 'cover_path', e.cover_path,
        'org', jsonb_build_object('id', g.id, 'name', g.name, 'logo_path', g.logo_path, 'color', g.color),
        'me', (select case when r.checked_in_at is not null then 'came' else r.status::text end from event_rsvps r where r.event_id = e.id and r.user_id = auth.uid())) order by e.starts_at)
      from events e join orgs g on g.id = e.org_id
      where e.school_id = public.my_school() and e.rush and e.status = 'scheduled' and e.visibility = 'campus' and e.starts_at > now() - interval '3 hours' and e.starts_at < now() + interval '45 days'
        and (e.publish_at is null or e.publish_at <= now())), '[]'))
$$;

-- campus mods keep the councils' info: what each runs, when, and where to sign up
create or replace function public.greek_info_save(info jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare clean jsonb := '[]';
begin
  if not (public.is_mod(auth.uid()) or public.is_admin(auth.uid())) then raise exception 'campus mods only'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', left(trim(c ->> 'name'), 60), 'about', left(trim(coalesce(c ->> 'about', '')), 400),
      'dates', left(trim(coalesce(c ->> 'dates', '')), 60), 'url', case when c ->> 'url' ~* '^https?://' then left(c ->> 'url', 300) end,
      'for', case when c ->> 'for' in ('sororities', 'fraternities', 'all') then c ->> 'for' else 'all' end)), '[]')
    into clean from (select c from jsonb_array_elements(coalesce(info -> 'councils', '[]')) c where nullif(trim(c ->> 'name'), '') is not null limit 4) x;
  update schools set greek_info = jsonb_build_object('councils', clean) where id = public.my_school();
end $$;

revoke all on function public.rush_board(uuid), public.greek_chapters(), public.my_rush(), public.greek_info_save(jsonb) from anon, public;
grant execute on function public.rush_board(uuid), public.greek_chapters(), public.my_rush(), public.greek_info_save(jsonb) to authenticated;

-- the sample campus: councils, chapter facts, and a rush week with people who came
do $$
declare demo uuid; ch uuid; ev uuid[]; ppl uuid[]; i int;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  perform set_config('rally.bypass', 'on', true);
  update public.schools set greek_info = '{"councils":[{"name":"Panhellenic Council","for":"sororities","about":"Sororities recruit together through Panhellenic. Register once and you visit every chapter over the week; rounds and bids happen in their system.","dates":"jan 16 – 24","url":"https://example.com/panhellenic"},{"name":"Interfraternity Council","for":"fraternities","about":"Fraternities run their own rush events. Go to as many as you like, no registration needed.","dates":"jan 19 – 23","url":"https://example.com/ifc"}]}'
   where id = demo and greek_info = '{}';
  select id into ch from public.orgs where school_id = demo and kind = 'greek' order by created_at limit 1;
  if ch is null or exists (select 1 from public.events where org_id = ch and rush) then return; end if;
  update public.orgs set page = coalesce(page, '{}') || jsonb_build_object('greek', jsonb_build_object('founded', 1924, 'gpa', '3.41', 'show_gpa', true, 'house', true, 'council', 'Interfraternity Council',
    'quotes', jsonb_build_array(jsonb_build_object('body', 'sunday dinners are the best part of my week. 40 people, one table.', 'by', 'junior, mech e'),
                                jsonb_build_object('body', 'i came to one event for the free food and stayed for the people.', 'by', 'sophomore, cs'),
                                jsonb_build_object('body', 'study hours in the library together before every exam.', 'by', 'senior, bme')))) where id = ch;
  with x as (
    insert into public.events (school_id, org_id, title, starts_at, ends_at, location_name, visibility, status, rush, created_by)
    select demo, ch, t, now() + (d || ' days')::interval, now() + (d || ' days')::interval + interval '2 hours', l, 'campus', 'scheduled', true, (select user_id from public.org_members where org_id = ch order by joined_at limit 1)
    from (values ('rush night 1 · games night', -6, 'the house'), ('rush night 2 · bbq', -4, 'the house'), ('rush night 3 · dinner with the brothers', 2, 'the house')) v(t, d, l)
    returning id, starts_at)
  select array_agg(id order by starts_at) into ev from x;
  select array_agg(id) into ppl from (select id from public.profiles where school_id = demo and school_email like 'demo.%' and school_email not like 'demo.crowd%'
     and id not in (select user_id from public.org_members where org_id = ch) order by school_email limit 9) z;
  if ppl is null then return; end if;
  for i in 1 .. cardinality(ppl) loop
    insert into public.rush_interest (org_id, user_id, status, created_at) values (ch, ppl[i], case when i <= 2 then 'invited' else 'interested' end, now() - interval '8 days') on conflict do nothing;
    if i <= 7 then insert into public.event_rsvps (event_id, user_id, status, checked_in_at) values (ev[1], ppl[i], 'going', now() - interval '6 days') on conflict do nothing; end if;
    if i <= 4 then insert into public.event_rsvps (event_id, user_id, status, checked_in_at) values (ev[2], ppl[i], 'going', now() - interval '4 days') on conflict do nothing; end if;
    if i <= 5 then insert into public.event_rsvps (event_id, user_id, status) values (ev[3], ppl[i], 'going') on conflict do nothing; end if;
  end loop;
end $$;
