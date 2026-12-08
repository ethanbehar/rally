-- Photos added to a school album now go through the same automatic check as other photos (until now only their
-- captions were read). Something clearly against the rules is hidden at once and goes to the moderators; anything
-- unsure goes to the moderators' queue, filed against the photo itself.
CREATE OR REPLACE FUNCTION public.mod_enqueue()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare j jsonb := to_jsonb(new); k text := tg_argv[0]; txt text; imgs text[] := '{}'; who uuid; sch uuid; th threads;
begin
  if auth.uid() is null then return new; end if;   -- sample data, migrations, jobs
  if k = 'message' then
    select * into th from threads where id = (j ->> 'thread_id')::uuid;
    if th.kind = 'dm' then return new; end if;   -- one-to-one messages are only looked at when reported
    txt := j ->> 'body'; who := (j ->> 'sender_id')::uuid; sch := th.school_id;
    if j ->> 'image_path' is not null then imgs := array['media:' || (j ->> 'image_path')]; end if;
  elsif k = 'album_photo' then
    txt := j ->> 'caption'; who := (j ->> 'user_id')::uuid;
    select school_id into sch from moments where id = (j ->> 'moment_id')::uuid;
    if j ->> 'image_path' is not null then imgs := array['media:' || (j ->> 'image_path')]; end if;
  elsif k = 'profile' then
    if tg_op = 'UPDATE' and (old.avatar_path is not distinct from new.avatar_path) and (old.bio is not distinct from new.bio) then return new; end if;
    txt := j ->> 'bio'; who := (j ->> 'id')::uuid; sch := (j ->> 'school_id')::uuid;
    if j ->> 'avatar_path' is not null and (tg_op = 'INSERT' or old.avatar_path is distinct from new.avatar_path) then imgs := array['avatars:' || (j ->> 'avatar_path')]; end if;
  else
    txt := concat_ws(' ', j ->> 'title', j ->> 'body', j ->> 'description', j ->> 'details', j ->> 'caption');
    who := coalesce((j ->> 'author_id')::uuid, (j ->> 'created_by')::uuid, (j ->> 'poster_id')::uuid, (j ->> 'user_id')::uuid, (j ->> 'seller_id')::uuid, (j ->> 'host_user_id')::uuid);
    sch := (j ->> 'school_id')::uuid;
    if j ? 'image_paths' then imgs := array(select 'media:' || x from jsonb_array_elements_text(j -> 'image_paths') x limit 4);
    elsif j ? 'photo_paths' then imgs := array(select 'media:' || x from jsonb_array_elements_text(j -> 'photo_paths') x limit 4);
    elsif j ->> 'image_path' is not null then imgs := array['media:' || (j ->> 'image_path')];
    elsif j ->> 'cover_path' is not null then imgs := array['media:' || (j ->> 'cover_path')]; end if;
  end if;
  if coalesce(btrim(txt), '') = '' and cardinality(imgs) = 0 then return new; end if;
  insert into mod_queue (kind, target_id, author_id, school_id, body, images) values (k, (j ->> 'id')::uuid, who, sch, left(txt, 4000), imgs);
  return new;
end $function$;

drop trigger if exists mod_enqueue on public.moment_photos;
create trigger mod_enqueue after insert on public.moment_photos for each row execute function public.mod_enqueue('album_photo');
