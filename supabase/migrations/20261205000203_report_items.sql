-- Report the thing, not the person. A report from a drawing, a shoutout or an album photo used to be filed against the
-- author's profile, so moderators couldn't see which post it was, and three of them blanked the person's profile photo.
-- Now each is reported as itself: the moderators' queue names it (with the photo, for album photos), links to where
-- it is, and says whose it is; removing it removes just that item; three reports hide just that item.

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
    when 'album_photo' then (select m.school_id from moment_photos ph join moments m on m.id = ph.moment_id where ph.id = r.target_id)
  end from reports r where r.id = rid
$function$;

drop function if exists public.mod_queue();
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
           when 'album_photo' then (select 'photo in "' || m.title || '"' || coalesce(': ' || left(ph.caption, 80), '') || case when ph.removed then ' · already removed' else '' end
                                      from public.moment_photos ph join public.moments m on m.id = ph.moment_id where ph.id = r.target_id)
         end,
         (select count(*)::int from public.reports r2 where r2.target_type = r.target_type and r2.target_id = r.target_id and r2.status = 'open'),
         case when r.target_type = 'album_photo' then (select ph.image_path from public.moment_photos ph where ph.id = r.target_id) end,
         case r.target_type
           when 'drawing' then (select case when d.week_id is null then '/wall' else '/draw?week=' || d.week_id end from public.drawings d where d.id = r.target_id)
           when 'shoutout' then '/shoutouts'
           when 'album_photo' then (select '/moment/' || ph.moment_id from public.moment_photos ph where ph.id = r.target_id)
           when 'event' then '/event/' || r.target_id when 'post' then '/post/' || r.target_id when 'task' then '/task/' || r.target_id
           when 'org' then '/org/' || r.target_id when 'profile' then '/u/' || r.target_id end,
         (select p.full_name from public.profiles p where p.id = case r.target_type
            when 'drawing' then (select o_.user_id from public.drawings o_ where o_.id = r.target_id)
            when 'shoutout' then (select o_.from_id from public.shoutouts o_ where o_.id = r.target_id)
            when 'album_photo' then (select o_.user_id from public.moment_photos o_ where o_.id = r.target_id)
            when 'message' then (select o_.sender_id from public.messages o_ where o_.id = r.target_id)
            when 'post' then (select o_.author_id from public.posts o_ where o_.id = r.target_id)
            when 'comment' then (select o_.author_id from public.comments o_ where o_.id = r.target_id) end)
  from public.reports r
  where r.status = 'open' and (public.is_admin() or public.mod_ok(public.report_school(r.id)))
  order by r.created_at desc;
end $function$;
revoke execute on function public.mod_queue() from anon, public;
grant execute on function public.mod_queue() to authenticated;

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
    when 'album_photo' then update moment_photos set removed = true where id = target;
    when 'profile' then update profiles set avatar_path = null where id = target;
    else null;   -- events, tasks, pins, listings: a moderator decides
  end case;
end $function$;
