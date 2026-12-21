-- Albums for friend groups: an album belongs to a chat, so everyone in the chat is in it (no separate invites).
-- Photos only, 500 an album and 20 albums a chat, so storage can't run away.
create table public.chat_albums (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  created_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index chat_albums_thread on public.chat_albums (thread_id, created_at desc);
create table public.chat_album_photos (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.chat_albums(id) on delete cascade,
  path text not null check (char_length(path) between 3 and 300 and path ~* '\.(jpe?g|png|webp|heic|gif)$'),
  added_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index chat_album_photos_album on public.chat_album_photos (album_id, created_at desc);
alter table public.chat_albums enable row level security;
alter table public.chat_album_photos enable row level security;

create policy chat_albums_read on public.chat_albums for select to authenticated using (public.is_thread_member(thread_id, auth.uid()));
create policy chat_albums_add on public.chat_albums for insert to authenticated with check (created_by = auth.uid() and public.is_thread_member(thread_id, auth.uid()));
create policy chat_albums_rename on public.chat_albums for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid() and public.is_thread_member(thread_id, auth.uid()));
create policy chat_albums_delete on public.chat_albums for delete to authenticated using (created_by = auth.uid());

create policy chat_album_photos_read on public.chat_album_photos for select to authenticated
  using (exists (select 1 from public.chat_albums a where a.id = album_id and public.is_thread_member(a.thread_id, auth.uid())));
create policy chat_album_photos_add on public.chat_album_photos for insert to authenticated
  with check (added_by = auth.uid() and exists (select 1 from public.chat_albums a where a.id = album_id and public.is_thread_member(a.thread_id, auth.uid())));
-- your own photo, or any photo in an album you made
create policy chat_album_photos_delete on public.chat_album_photos for delete to authenticated
  using (added_by = auth.uid() or exists (select 1 from public.chat_albums a where a.id = album_id and a.created_by = auth.uid()));

create or replace function public.chat_album_caps() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'chat_albums' then
    if tg_op = 'UPDATE' and new.thread_id <> old.thread_id then raise exception 'an album stays in its chat'; end if;
    if tg_op = 'INSERT' and (select count(*) from public.chat_albums where thread_id = new.thread_id) >= 20 then raise exception 'a chat can have 20 albums'; end if;
  else
    if (select count(*) from public.chat_album_photos where album_id = new.album_id) >= 500 then raise exception 'this album is full (500 photos)'; end if;
  end if;
  return new;
end $$;
create trigger chat_albums_caps before insert or update on public.chat_albums for each row execute function public.chat_album_caps();
create trigger chat_album_photos_caps before insert on public.chat_album_photos for each row execute function public.chat_album_caps();

-- the pictures live in the private chat bucket: readable only by people in the album's chat
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute $p$create policy "chat album read" on storage.objects for select to authenticated
      using (bucket_id = 'chat' and exists (
        select 1 from public.chat_album_photos ph join public.chat_albums a on a.id = ph.album_id
         where ph.path = storage.objects.name and public.is_thread_member(a.thread_id, auth.uid())))$p$;
  end if;
end $$;
