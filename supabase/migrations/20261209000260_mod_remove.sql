-- A moderator removes something directly, instead of reporting it to themselves. Mods only, and only at their own
-- school (admins anywhere). Every removal goes in the admin log with who did it.
create or replace function public.mod_remove(kind text, target uuid) returns void
language plpgsql security definer set search_path = public as $$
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
    when 'post', 'comment', 'message', 'drawing', 'shoutout', 'album_photo', 'profile' then perform public.mod_hide(kind, target);
    else raise exception 'can''t remove that kind of thing';
  end case;
  -- anything reported about it is settled
  update reports set status = 'actioned', resolved_at = now() where target_id = target and status = 'open';
  insert into admin_log (actor_id, role, tbl, op, row_id, summary) values (auth.uid(), case when public.is_admin() then 'admin' else 'mod' end, kind, 'remove', target::text, 'removed by a mod');
end $$;
revoke all on function public.mod_remove(text, uuid) from anon, public;
grant execute on function public.mod_remove(text, uuid) to authenticated;
