-- Small social pieces from the prototype: upvotes on posts, following orgs and providers,
-- reviews on services, and private nicknames/notes on people.

create table public.post_votes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_votes enable row level security;
create policy post_votes_read on public.post_votes for select to authenticated using (true);
create policy post_votes_mine on public.post_votes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.org_follows (
  org_id     uuid not null references public.orgs (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
alter table public.org_follows enable row level security;
create policy org_follows_read on public.org_follows for select to authenticated using (true);
create policy org_follows_mine on public.org_follows for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.service_follows (
  provider_id uuid not null references public.profiles (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (provider_id, user_id)
);
alter table public.service_follows enable row level security;
create policy service_follows_read on public.service_follows for select to authenticated using (true);
create policy service_follows_mine on public.service_follows for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- one review per person per service; you can't review your own
create table public.service_reviews (
  service_id uuid not null references public.services (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  stars      int  not null check (stars between 1 and 5),
  body       text check (char_length(body) <= 600),
  created_at timestamptz not null default now(),
  primary key (service_id, author_id)
);
alter table public.service_reviews enable row level security;
create policy service_reviews_read on public.service_reviews for select to authenticated using (true);
create policy service_reviews_write on public.service_reviews for insert to authenticated
  with check (author_id = auth.uid() and not exists (select 1 from public.services s where s.id = service_id and s.provider_id = auth.uid()));
create policy service_reviews_edit on public.service_reviews for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy service_reviews_delete on public.service_reviews for delete to authenticated using (author_id = auth.uid());

-- what you call someone, and a note only you can see
create table public.person_notes (
  owner_id   uuid not null references public.profiles (id) on delete cascade,
  about_id   uuid not null references public.profiles (id) on delete cascade,
  nickname   text check (char_length(nickname) <= 40),
  note       text check (char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  primary key (owner_id, about_id)
);
alter table public.person_notes enable row level security;
create policy person_notes_mine on public.person_notes for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
