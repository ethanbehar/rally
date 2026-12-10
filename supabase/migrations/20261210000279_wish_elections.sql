-- Elections on the wishlist, per school. Campus mods add each race with its election day ("Grand Marshal",
-- march 12). Anyone can ask to be listed as running (or as already holding an office); mods get the request, check
-- it against the elections committee's list and approve. A candidate's label ("running for Grand Marshal") lasts
-- until the day after the election, then they're off the list unless they won and a mod re-lists them.
-- Mods don't read every wish: they act on reports, from the same queue as everything else.
create table if not exists public.school_elections (
  id           uuid primary key default gen_random_uuid(),
  school_id    uuid not null references public.schools (id) on delete cascade,
  race         text not null check (char_length(race) between 2 and 40),
  election_day date not null,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
alter table public.school_elections enable row level security;

create table if not exists public.wish_official_requests (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  school_id   uuid not null references public.schools (id) on delete cascade,
  election_id uuid references public.school_elections (id) on delete cascade,
  office      text check (char_length(office) <= 40),          -- already holds one (no election): "Union president"
  note        text check (char_length(note) <= 300),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at  timestamptz not null default now(),
  decided_by  uuid references public.profiles (id) on delete set null
);
alter table public.wish_official_requests enable row level security;

create or replace function public.election_save(id_ uuid, race_ text, day_ date) returns uuid language plpgsql security definer set search_path = public as $$
declare e uuid := id_;
begin
  if not public.is_mod(auth.uid()) then raise exception 'campus mods only'; end if;
  if char_length(btrim(coalesce(race_, ''))) < 2 then raise exception 'name the race'; end if;
  if day_ is null or day_ < current_date - 1 then raise exception 'pick the election day'; end if;
  if e is null then
    insert into school_elections (school_id, race, election_day, created_by) values (public.my_school(), left(btrim(race_), 40), day_, auth.uid()) returning id into e;
  else
    update school_elections set race = left(btrim(race_), 40), election_day = day_ where id = e and school_id = public.my_school();
    -- candidates' labels move with it
    update wish_officials o set label = left('running for ' || btrim(race_), 40), until = (day_ + 1)::timestamptz
      from wish_official_requests r where r.user_id = o.user_id and r.election_id = e and r.status = 'approved';
  end if;
  return e;
end $$;

create or replace function public.election_delete(e uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod(auth.uid()) then raise exception 'campus mods only'; end if;
  delete from wish_officials o using wish_official_requests r where r.user_id = o.user_id and r.election_id = e and r.status = 'approved';
  delete from school_elections where id = e and school_id = public.my_school();
end $$;

create or replace function public.elections_list() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'race', e.race, 'day', e.election_day,
      'candidates', (select count(*) from wish_official_requests r where r.election_id = e.id and r.status = 'approved'))
    order by e.election_day), '[]')
  from school_elections e where e.school_id = public.my_school() and e.election_day >= current_date - 1
$$;

create or replace function public.wish_official_request(election_ uuid, office_ text, note_ text) returns void language plpgsql security definer set search_path = public as $$
declare e school_elections; nm text; m uuid;
begin
  if auth.uid() is null or public.my_school() is null then raise exception 'sign in first'; end if;
  if public.wish_official_label(auth.uid()) is not null then raise exception 'you''re already listed'; end if;
  if election_ is not null then
    select * into e from school_elections where id = election_ and school_id = public.my_school() and election_day >= current_date;
    if e.id is null then raise exception 'pick a race that''s coming up'; end if;
  elsif char_length(btrim(coalesce(office_, ''))) < 2 then raise exception 'say which office you hold';
  end if;
  if exists (select 1 from wish_official_requests where user_id = auth.uid() and status = 'pending') then raise exception 'your request is waiting on a mod'; end if;
  insert into wish_official_requests (user_id, school_id, election_id, office, note, status, created_at, decided_by)
  values (auth.uid(), public.my_school(), election_, case when election_ is null then left(btrim(office_), 40) end, nullif(left(btrim(coalesce(note_, '')), 300), ''), 'pending', now(), null)
  on conflict (user_id) do update set school_id = excluded.school_id, election_id = excluded.election_id, office = excluded.office, note = excluded.note, status = 'pending', created_at = now(), decided_by = null;
  select full_name into nm from profiles where id = auth.uid();
  for m in select user_id from mods where school_id = public.my_school() loop
    perform public.notify(m, 'system', nm || ' asked to be listed on the wishlist', '/wishlist?requests=1', coalesce('running for ' || e.race, btrim(office_)));
  end loop;
end $$;

create or replace function public.wish_official_requests_list() returns jsonb language sql stable security definer set search_path = public as $$
  select case when not public.is_mod(auth.uid()) then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path,
      'label', coalesce('running for ' || e.race, r.office), 'day', e.election_day, 'note', r.note, 'at', r.created_at) order by r.created_at)
    from wish_official_requests r join profiles p on p.id = r.user_id left join school_elections e on e.id = r.election_id
    where r.school_id = public.my_school() and r.status = 'pending'), '[]') end
$$;

create or replace function public.wish_official_decide(u uuid, ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare r wish_official_requests; e school_elections;
begin
  if not public.is_mod(auth.uid()) then raise exception 'campus mods only'; end if;
  select * into r from wish_official_requests where user_id = u and school_id = public.my_school() and status = 'pending';
  if r.user_id is null then raise exception 'that request is gone'; end if;
  update wish_official_requests set status = case when ok then 'approved' else 'declined' end, decided_by = auth.uid() where user_id = u;
  if ok then
    select * into e from school_elections where id = r.election_id;
    insert into wish_officials (user_id, school_id, label, until, granted_by)
    values (u, r.school_id, left(coalesce('running for ' || e.race, r.office), 40), case when e.id is not null then (e.election_day + 1)::timestamptz end, auth.uid())
    on conflict (user_id) do update set label = excluded.label, until = excluded.until, granted_by = excluded.granted_by;
    perform public.notify(u, 'system', 'you''re listed on the student wishlist', '/wishlist', 'you can take wishes on now. everyone who upvoted hears from you');
  else
    perform public.notify(u, 'system', 'a mod couldn''t list you on the wishlist', '/wishlist', 'if that''s a mistake, ask your elections committee to confirm you''re running');
  end if;
end $$;

create or replace function public.my_wish_request() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('status', r.status, 'label', coalesce('running for ' || e.race, r.office))
  from wish_official_requests r left join school_elections e on e.id = r.election_id where r.user_id = auth.uid()
$$;

do $$ declare f text; begin
  foreach f in array array['election_save(uuid, text, date)', 'election_delete(uuid)', 'elections_list()', 'wish_official_request(uuid, text, text)', 'wish_official_requests_list()', 'wish_official_decide(uuid, boolean)', 'my_wish_request()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- reports: a reported wish shows up for mods with the rest, and "remove" hides it
CREATE OR REPLACE FUNCTION public.mod_remove(kind text, target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare sch uuid;
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  sch := case kind
    when 'post' then (select school_id from posts where id = target)
    when 'event' then (select school_id from events where id = target)
    when 'pin' then (select school_id from pins where id = target)
    when 'task' then (select school_id from tasks where id = target)
    when 'listing' then (select school_id from listings where id = target)
    when 'drawing' then (select school_id from drawings where id = target)
    when 'shoutout' then (select school_id from shoutouts where id = target)
    when 'deal' then (select school_id from deals where id = target)
    when 'roommate' then (select school_id from roommate_posts where id = target)
    when 'wish' then (select school_id from wishes where id = target)
    when 'profile' then (select school_id from profiles where id = target)
    else public.my_school() end;   -- comments, messages, drop answers, album photos: what a mod can open is their school's
  if sch is distinct from public.my_school() and not public.is_admin() then raise exception 'that''s not at your school'; end if;
  perform set_config('rally.bypass', 'on', true);
  case kind
    when 'event' then update events set status = 'cancelled' where id = target;
    when 'pin' then update pins set resolved_at = now() where id = target and resolved_at is null;
    when 'task' then update tasks set status = 'cancelled', cancelled_at = now() where id = target and status = 'open';
    when 'listing' then update listings set status = 'gone' where id = target;
    when 'drop' then delete from drop_answers where id = target;
    when 'deal' then delete from deals where id = target;
    when 'roommate' then update roommate_posts set closed_at = now(), hidden = true where id = target;
    when 'wish' then update wishes set hidden = true where id = target;
    when 'post', 'comment', 'message', 'drawing', 'shoutout', 'album_photo', 'profile' then perform public.mod_hide(kind, target);
    else raise exception 'can''t remove that kind of thing';
  end case;
  -- anything reported about it is settled
  update reports set status = 'actioned', resolved_at = now() where target_id = target and status = 'open';
  insert into admin_log (actor_id, role, tbl, op, row_id, summary) values (auth.uid(), case when public.is_admin() then 'admin' else 'mod' end, kind, 'remove', target::text, 'removed by a mod');
end $function$;

-- the report queue knows wishes: their school, what they say, where they are, whose they are
CREATE OR REPLACE FUNCTION public.report_school(rid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case r.target_type
    when 'profile' then (select school_id from profiles where id = r.target_id)
    when 'event'   then (select school_id from events where id = r.target_id)
    when 'post'    then (select school_id from posts where id = r.target_id)
    when 'task'    then (select school_id from tasks where id = r.target_id)
    when 'pin'     then (select school_id from pins where id = r.target_id)
    when 'message' then (select t.school_id from messages m join threads t on t.id = m.thread_id where m.id = r.target_id)
    when 'org'     then (select school_id from orgs where id = r.target_id)
    when 'comment' then (select p.school_id from comments c join profiles p on p.id = c.author_id where c.id = r.target_id)
    when 'drop'    then (select p.school_id from drop_answers a join profiles p on p.id = a.user_id where a.id = r.target_id)
    when 'drawing' then (select school_id from drawings where id = r.target_id)
    when 'shoutout' then (select school_id from shoutouts where id = r.target_id)
    when 'wish' then (select school_id from wishes where id = r.target_id)
    when 'album_photo' then (select m.school_id from moment_photos ph join moments m on m.id = ph.moment_id where ph.id = r.target_id)
  end from reports r where r.id = rid
$function$;

CREATE OR REPLACE FUNCTION public.mod_hide(kind text, target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform set_config('rally.bypass', 'on', true);
  case kind
    when 'post' then update posts set deleted_at = now() where id = target and deleted_at is null;
    when 'comment' then update comments set deleted_at = now() where id = target and deleted_at is null;
    when 'message' then update messages set deleted_at = now() where id = target and deleted_at is null;
    when 'story' then update stories set expires_at = now() where id = target;
    when 'drawing' then update drawings set status = 'removed' where id = target and status <> 'removed';
    when 'shoutout' then update shoutouts set removed = true where id = target;
    when 'wish' then update wishes set hidden = true where id = target;
    when 'album_photo' then update moment_photos set removed = true where id = target;
    when 'profile' then update profiles set avatar_path = null where id = target;
    else null;   -- events, tasks, pins, listings: a moderator decides
  end case;
end $function$;

CREATE OR REPLACE FUNCTION public.mod_resolve(report_id uuid, action text, note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.reports;
  owner uuid;
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  if not public.mod_ok(public.report_school(report_id)) then raise exception 'that report is from another school'; end if;
  select * into r from public.reports where id = report_id;
  if r.id is null then raise exception 'report not found'; end if;

  if action in ('hide', 'suspend') then
    case r.target_type
      when 'post'    then update public.posts set deleted_at = now() where id = r.target_id returning author_id into owner;
      when 'pin'     then update public.pins set resolved_at = now() where id = r.target_id returning author_id into owner;
      when 'event'   then update public.events set status = 'cancelled' where id = r.target_id returning created_by into owner;
      when 'message' then update public.messages set deleted_at = now() where id = r.target_id returning sender_id into owner;
      when 'task'    then
        select poster_id into owner from public.tasks where id = r.target_id;
        update public.tasks set status = 'cancelled', cancelled_at = now() where id = r.target_id and status = 'open';
      when 'org'     then update public.orgs set status = 'suspended' where id = r.target_id returning created_by into owner;
      when 'comment' then update public.comments set deleted_at = now() where id = r.target_id returning author_id into owner;
      when 'drop' then delete from public.drop_answers where id = r.target_id returning user_id into owner;
      when 'drawing' then update public.drawings set status = 'removed', reviewed_by = auth.uid() where id = r.target_id returning user_id into owner;
      when 'shoutout' then update public.shoutouts set removed = true where id = r.target_id returning from_id into owner;
      when 'wish' then update public.wishes set hidden = true where id = r.target_id returning author_id into owner;
      when 'album_photo' then update public.moment_photos set removed = true where id = r.target_id returning user_id into owner;
      when 'profile' then
        owner := r.target_id;
        insert into public.profile_flags (user_id, hide_photo, hide_name)
        values (r.target_id, r.reason = 'photo', r.reason = 'name')
        on conflict (user_id) do update set hide_photo = profile_flags.hide_photo or excluded.hide_photo,
          hide_name = profile_flags.hide_name or excluded.hide_name, updated_at = now();
    end case;
  end if;

  if action = 'suspend' and owner is not null and public.is_admin(owner) and not public.is_admin() then raise exception 'only an admin can suspend an admin'; end if;
  if action = 'suspend' and owner is not null then
    perform set_config('rally.bypass', 'on', true);
    update public.profiles set suspended_at = now(), suspended_reason = coalesce(note, r.reason::text) where id = owner;
    delete from public.user_locations where user_id = owner;
  end if;

  update public.reports set status = case when action = 'dismiss' then 'dismissed' else 'actioned' end::public.report_status,
         resolved_at = now()
   where target_type = r.target_type and target_id = r.target_id and status = 'open';
end $function$;

CREATE OR REPLACE FUNCTION public.mod_queue()
 RETURNS TABLE(id uuid, created_at timestamp with time zone, reason report_reason, details text, target_type target_type, target_id uuid, reporter text, summary text, report_count integer, image_path text, link text, owner_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  return query
  select r.id, r.created_at, r.reason, r.details, r.target_type, r.target_id,
         (select full_name from public.profiles p where p.id = r.reporter_id),
         case r.target_type
           when 'profile' then (select full_name from public.profiles p where p.id = r.target_id)
           when 'event'   then (select title from public.events e where e.id = r.target_id)
           when 'post'    then (select coalesce(title, left(body, 80)) from public.posts p where p.id = r.target_id)
           when 'task'    then (select title from public.tasks t where t.id = r.target_id)
           when 'pin'     then (select body from public.pins p where p.id = r.target_id)
           when 'message' then (select left(body, 80) from public.messages m where m.id = r.target_id)
           when 'org'     then (select name from public.orgs o where o.id = r.target_id)
           when 'comment' then (select 'comment: ' || left(c.body, 80) from public.comments c where c.id = r.target_id)
           when 'drop'    then (select 'daily drop answer: ' || left(a.body, 80) from public.drop_answers a where a.id = r.target_id)
           when 'drawing' then (select case when d.week_id is null then 'a mark on the wall' else 'a drawing for "' || coalesce((select w.prompt from public.draw_weeks w where w.id = d.week_id), 'the drawing week') || '"' end
                                       || case when d.kind = 'sticker' then ' (a sticker: ' || coalesce(d.sticker, '') || ')' else '' end || case when d.status = 'removed' then ' · already removed' else '' end
                                  from public.drawings d where d.id = r.target_id)
           when 'shoutout' then (select 'shoutout to ' || s.to_name || ': ' || left(s.body, 120) || case when s.removed then ' · already removed' else '' end from public.shoutouts s where s.id = r.target_id)
           when 'wish' then (select 'wish: ' || w.title || case when w.hidden then ' · already removed' else '' end from public.wishes w where w.id = r.target_id)
           when 'album_photo' then (select 'photo in "' || m.title || '"' || coalesce(': ' || left(ph.caption, 80), '') || case when ph.removed then ' · already removed' else '' end
                                      from public.moment_photos ph join public.moments m on m.id = ph.moment_id where ph.id = r.target_id)
         end,
         (select count(*)::int from public.reports r2 where r2.target_type = r.target_type and r2.target_id = r.target_id and r2.status = 'open'),
         case when r.target_type = 'album_photo' then (select ph.image_path from public.moment_photos ph where ph.id = r.target_id) end,
         case r.target_type
           when 'drawing' then (select case when d.week_id is null then '/wall' else '/draw?week=' || d.week_id end from public.drawings d where d.id = r.target_id)
           when 'shoutout' then '/shoutouts'
           when 'wish' then '/wish/' || r.target_id
           when 'album_photo' then (select '/moment/' || ph.moment_id from public.moment_photos ph where ph.id = r.target_id)
           when 'event' then '/event/' || r.target_id when 'post' then '/post/' || r.target_id when 'task' then '/task/' || r.target_id
           when 'org' then '/org/' || r.target_id when 'profile' then '/u/' || r.target_id end,
         (select p.full_name from public.profiles p where p.id = case r.target_type
            when 'drawing' then (select o_.user_id from public.drawings o_ where o_.id = r.target_id)
            when 'shoutout' then (select o_.from_id from public.shoutouts o_ where o_.id = r.target_id)
            when 'wish' then (select w_.author_id from public.wishes w_ where w_.id = r.target_id)
            when 'album_photo' then (select o_.user_id from public.moment_photos o_ where o_.id = r.target_id)
            when 'message' then (select o_.sender_id from public.messages o_ where o_.id = r.target_id)
            when 'post' then (select o_.author_id from public.posts o_ where o_.id = r.target_id)
            when 'comment' then (select o_.author_id from public.comments o_ where o_.id = r.target_id) end)
  from public.reports r
  where r.status = 'open' and (public.is_admin() or public.mod_ok(public.report_school(r.id)))
  order by r.created_at desc;
end $function$;
