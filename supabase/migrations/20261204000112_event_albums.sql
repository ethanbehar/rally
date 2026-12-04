-- Event albums: anyone who went (or ran it) can add their photos to an event's recap, not just officers.
-- Each person's photos are one recap post under the event, filed with the org so it shows in the org's albums.
create or replace function public.add_event_photos(e uuid, paths text[], caption text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare ev public.events; pid uuid; existing uuid;
begin
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  select * into ev from public.events where id = e and school_id = public.my_school();
  if ev.id is null then raise exception 'event not found'; end if;
  if ev.starts_at > now() then raise exception 'photos can be added once it starts'; end if;
  if coalesce(array_length(paths, 1), 0) = 0 or array_length(paths, 1) > 20 then raise exception 'add 1 to 20 photos'; end if;
  if not (exists (select 1 from public.event_rsvps r where r.event_id = e and r.user_id = auth.uid() and (r.status = 'going' or r.checked_in_at is not null))
          or ev.host_user_id = auth.uid() or ev.created_by = auth.uid()
          or (ev.org_id is not null and public.is_org_officer(ev.org_id))) then
    raise exception 'only people who went can add photos';
  end if;
  -- your photos for an event stay together: adding more tops up the same set (up to 40)
  select id into existing from public.posts where event_id = e and kind = 'recap' and author_id = auth.uid() and deleted_at is null order by created_at limit 1;
  if existing is not null then
    update public.posts set image_paths = (image_paths || paths)[1:40] where id = existing;
    return existing;
  end if;
  insert into public.posts (school_id, author_id, org_id, kind, title, body, image_paths, event_id)
  values (ev.school_id, auth.uid(), ev.org_id, 'recap', ev.title, nullif(trim(coalesce(caption, '')), ''), paths, e)
  returning id into pid;
  return pid;
end $$;
revoke all on function public.add_event_photos(uuid, text[], text) from public, anon;
grant execute on function public.add_event_photos(uuid, text[], text) to authenticated;
