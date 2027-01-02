-- Albums: the day (or days) they're from, a Google Photos (or any) album linked instead of uploaded, and folders inside. In a club's chat
-- the officers keep the albums tidy along with whoever made one: rename, folders, take a photo out. Everybody can look, add and save.
-- And the photos channel says so when somebody adds to an album.
alter table public.chat_albums add column if not exists starts_on date, add column if not exists ends_on date, add column if not exists link text;
alter table public.chat_album_photos add column if not exists folder text;
do $$ begin
  alter table public.chat_albums add constraint chat_albums_days check (ends_on is null or (starts_on is not null and ends_on >= starts_on));
  alter table public.chat_albums add constraint chat_albums_link check (link is null or (link ~ '^https://[^\s<>"]+$' and char_length(link) <= 500));
  alter table public.chat_album_photos add constraint chat_album_photos_folder check (folder is null or char_length(folder) between 1 and 40);
exception when duplicate_object then null; end $$;

create or replace function public.keeps_album(a uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from chat_albums x join threads t on t.id = x.thread_id where x.id = a and public.is_thread_member(x.thread_id, auth.uid())
    and (x.created_by = auth.uid() or (t.org_id is not null and public.is_org_officer(t.org_id))))
$$;
revoke execute on function public.keeps_album(uuid) from public, anon; grant execute on function public.keeps_album(uuid) to authenticated;

drop policy if exists chat_albums_delete on public.chat_albums;
create policy chat_albums_delete on public.chat_albums for delete to authenticated using (created_by = auth.uid() or public.keeps_album(id));
drop policy if exists chat_albums_rename on public.chat_albums;
create policy chat_albums_rename on public.chat_albums for update to authenticated using (public.keeps_album(id)) with check (public.keeps_album(id));
drop policy if exists chat_album_photos_delete on public.chat_album_photos;
create policy chat_album_photos_delete on public.chat_album_photos for delete to authenticated using (added_by = auth.uid() or public.keeps_album(album_id));
drop policy if exists chat_album_photos_sort on public.chat_album_photos;
create policy chat_album_photos_sort on public.chat_album_photos for update to authenticated using (public.keeps_album(album_id)) with check (public.keeps_album(album_id));
-- only these parts of either can be changed once it's there
revoke update on public.chat_albums, public.chat_album_photos from authenticated, anon;
grant update (title, starts_on, ends_on, link) on public.chat_albums to authenticated;
grant update (folder) on public.chat_album_photos to authenticated;

/* "added 12 photos to gunks trip" in the photos channel. adding more in the same half hour adds to the same line */
create or replace function public.album_said(a uuid, n int) returns void language plpgsql security definer set search_path = public as $$
declare x record; had record; pics jsonb; k int := least(greatest(coalesce(n, 0), 0), 500);
begin
  select al.id, al.title, al.thread_id into x from chat_albums al join threads t on t.id = al.thread_id where al.id = a and t.photos and is_thread_member(al.thread_id, auth.uid());
  if x.id is null or k = 0 then return; end if;
  -- no more than they've really put in
  select least(k, count(*)) into k from chat_album_photos where album_id = a and added_by = auth.uid();
  if k = 0 then return; end if;
  select jsonb_agg(p.path) into pics from (select path from chat_album_photos where album_id = a and added_by = auth.uid() order by created_at desc limit 4) p;
  select m.id, coalesce((m.meta ->> 'n')::int, 0) as n into had from messages m where m.thread_id = x.thread_id and m.sender_id = auth.uid() and m.deleted_at is null
    and m.meta ->> 'type' = 'album' and m.meta ->> 'album_id' = a::text and m.created_at > now() - interval '30 minutes'
    and not exists (select 1 from messages l where l.thread_id = m.thread_id and l.created_at > m.created_at and l.deleted_at is null) order by m.created_at desc limit 1;
  if had.id is not null then k := k + had.n; update messages set body = 'added ' || k || ' photos to ' || x.title, meta = meta || jsonb_build_object('n', k, 'pics', pics) where id = had.id; return; end if;
  insert into messages (thread_id, sender_id, kind, body, meta) values (x.thread_id, auth.uid(), 'share', 'added ' || k || case when k = 1 then ' photo to ' else ' photos to ' end || x.title,
    jsonb_build_object('type', 'album', 'album_id', a, 'title', x.title, 'n', k, 'pics', pics));
end $$;
revoke execute on function public.album_said(uuid, int) from public, anon; grant execute on function public.album_said(uuid, int) to authenticated;

/* photos sent in the channel and put in an album at the same time: the message says which */
create or replace function public.message_album(m uuid, a uuid) returns void language sql security definer set search_path = public as $$
  update messages set meta = meta || jsonb_build_object('album', jsonb_build_object('id', al.id, 'title', al.title))
  from chat_albums al where messages.id = m and sender_id = auth.uid() and al.id = a and al.thread_id = messages.thread_id
$$;
revoke execute on function public.message_album(uuid, uuid) from public, anon; grant execute on function public.message_album(uuid, uuid) to authenticated;
