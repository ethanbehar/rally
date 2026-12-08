-- Photo albums: the same limits everywhere, said out loud instead of photos quietly going missing.
--   up to 30 photos from each person in an album, 500 in an album, and an album takes new photos for two weeks
--   after its day (an event's album from when it ends; a moment album from when it opened, unless the team set a close).
-- An event's album can also point to a Google Photos album, for groups that already keep one there.

-- ---------- event albums ----------
do $$
declare def text := pg_get_functiondef('public.add_event_photos(uuid,text[],text)'::regprocedure); n int := length(def);
begin
  def := replace(def, '  if coalesce(array_length(paths, 1), 0) = 0 or array_length(paths, 1) > 20 then raise exception ''add 1 to 20 photos''; end if;',
'  if coalesce(array_length(paths, 1), 0) = 0 or array_length(paths, 1) > 30 then raise exception ''add 1 to 30 photos at a time''; end if;
  if coalesce(ev.ends_at, ev.starts_at + interval ''3 hours'') < now() - interval ''14 days'' then raise exception ''this album stopped taking photos two weeks after the event''; end if;
  if (select coalesce(sum(cardinality(p.image_paths)), 0) from public.posts p where p.event_id = e and p.kind = ''recap'' and p.deleted_at is null) + array_length(paths, 1) > 500 then
    raise exception ''this album is full (500 photos)'';
  end if;
  if (select coalesce(sum(cardinality(p.image_paths)), 0) from public.posts p where p.event_id = e and p.kind = ''recap'' and p.author_id = auth.uid() and p.deleted_at is null) + array_length(paths, 1) > 30 then
    raise exception ''30 photos each is the most for one album · you have % left'', greatest(0, 30 - (select coalesce(sum(cardinality(p.image_paths)), 0) from public.posts p where p.event_id = e and p.kind = ''recap'' and p.author_id = auth.uid() and p.deleted_at is null));
  end if;');
  def := replace(def, 'update public.posts set image_paths = (image_paths || paths)[1:40] where id = existing;', 'update public.posts set image_paths = image_paths || paths where id = existing;');
  if length(def) - n < 400 then raise exception 'add_event_photos: limit lines not found'; end if;
  execute def;
end $$;

-- ---------- moment albums ----------
create or replace function public.moment_add(m uuid, path_ text, caption_ text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare mo public.moments; id_ uuid;
begin
  select * into mo from moments where id = m and school_id = public.my_school();
  if mo.id is null or not mo.live or coalesce(mo.closes_at, mo.created_at + interval '14 days') < now() then raise exception 'that album is closed'; end if;
  if coalesce(path_, '') = '' then raise exception 'pick a photo'; end if;
  if (select count(*) from moment_photos where moment_id = m and user_id = auth.uid() and not removed) >= 30 then raise exception '30 photos each is the most'; end if;
  if (select count(*) from moment_photos where moment_id = m and not removed) >= 500 then raise exception 'this album is full (500 photos)'; end if;
  insert into moment_photos (moment_id, user_id, image_path, caption) values (m, auth.uid(), path_, nullif(btrim(coalesce(caption_, '')), '')) returning id into id_;
  return id_;
end $$;
-- the list says "open" by the same rule
do $$
declare def text := pg_get_functiondef('public.moments_list()'::regprocedure);
begin
  if position('''open'', m.live and (m.closes_at is null or m.closes_at > now())' in def) = 0 then raise exception 'moments_list: open rule not found'; end if;
  execute replace(def, '''open'', m.live and (m.closes_at is null or m.closes_at > now())', '''open'', m.live and coalesce(m.closes_at, m.created_at + interval ''14 days'') > now(), ''left'', greatest(0, 30 - (select count(*)::int from moment_photos ph where ph.moment_id = m.id and ph.user_id = auth.uid() and not ph.removed))');
end $$;

-- ---------- a Google Photos album beside the event's own ----------
alter table public.events add column if not exists album_link text
  check (album_link is null or album_link ~ '^https://(photos\.app\.goo\.gl|photos\.google\.com)/[A-Za-z0-9/_?=&%.-]+$');

/** Whoever hosts the event (or an officer of its org) links a Google Photos album, or takes the link off with null. */
create or replace function public.event_album_link(e uuid, link text) returns void
language plpgsql security definer set search_path = public as $$
declare ev public.events; l text := nullif(btrim(coalesce(link, '')), '');
begin
  select * into ev from events where id = e and school_id = public.my_school();
  if ev.id is null then raise exception 'event not found'; end if;
  if not (ev.host_user_id = auth.uid() or ev.created_by = auth.uid() or (ev.org_id is not null and public.is_org_officer(ev.org_id))) then raise exception 'only whoever hosts it can link an album'; end if;
  if l is not null and l !~ '^https://(photos\.app\.goo\.gl|photos\.google\.com)/[A-Za-z0-9/_?=&%.-]+$' then raise exception 'that isn''t a Google Photos album link · it starts with photos.app.goo.gl or photos.google.com'; end if;
  perform set_config('rally.bypass', 'on', true);
  update events set album_link = l where id = e;
end $$;
revoke execute on function public.event_album_link(uuid, text) from anon, public;
grant execute on function public.event_album_link(uuid, text) to authenticated;
