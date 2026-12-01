-- Stories: a photo of what you're up to, visible to your friends for 24 hours.

create table public.stories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  image_path text not null,
  caption    text check (char_length(caption) <= 120),
  place_name text check (char_length(place_name) <= 60),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index stories_live on public.stories (user_id, expires_at);
alter table public.stories enable row level security;
create policy stories_read on public.stories for select to authenticated
  using (expires_at > now() and (user_id = auth.uid() or (public.are_friends(auth.uid(), user_id) and not public.is_suspended(user_id))));
create policy stories_insert on public.stories for insert to authenticated
  with check (user_id = auth.uid() and expires_at <= now() + interval '24 hours 1 minute');
create policy stories_delete on public.stories for delete to authenticated using (user_id = auth.uid());
create trigger no_suspended_stories before insert on public.stories for each row execute function public.block_suspended();

grant select, insert, delete on public.stories to authenticated;
grant all on public.stories to service_role;
