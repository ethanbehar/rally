-- Class year space posts (with a slow mode), rush reminders that really notify, and visits to places in town.

create table public.space_posts (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id),
  class_year int not null,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 600),
  pinned     boolean not null default false,
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.space_posts (school_id, class_year, created_at desc);
create table public.space_post_votes (
  post_id uuid not null references public.space_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);
alter table public.space_posts enable row level security;
alter table public.space_post_votes enable row level security;
create policy space_posts_read on public.space_posts for select to authenticated
  using (school_id = public.my_school() and not hidden and class_year = (select class_year from public.profiles where id = auth.uid())
         and not public.is_blocked_between(auth.uid(), author_id));
create policy space_votes_read on public.space_post_votes for select to authenticated using (true);
create policy space_votes_mine on public.space_post_votes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- slow mode: one post a minute per person, so a class board can't be flooded
create or replace function public.post_to_space(b text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me public.profiles; pid uuid;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.class_year is null then raise exception 'add your class year in settings first'; end if;
  if char_length(trim(coalesce(b, ''))) < 1 then raise exception 'write something first'; end if;
  if exists (select 1 from public.space_posts where author_id = me.id and created_at > now() - interval '60 seconds') then
    raise exception 'slow mode · wait a minute between posts';
  end if;
  insert into public.space_posts (school_id, class_year, author_id, body) values (me.school_id, me.class_year, me.id, left(trim(b), 600)) returning id into pid;
  return pid;
end $$;

-- the author can pin or take down their own post; admins can do either to any
create or replace function public.set_space_post(p uuid, pin boolean, hide boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.space_posts set pinned = coalesce(pin, pinned), hidden = coalesce(hide, hidden)
    where id = p and (author_id = auth.uid() or public.is_admin());
  if not found then raise exception 'only the person who posted it can do that'; end if;
end $$;
grant execute on function public.post_to_space(text), public.set_space_post(uuid, boolean, boolean) to authenticated;

-- rush reminders: people who asked get a notification when a chapter posts an event
create or replace function public.notify_rush_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
declare org public.orgs;
begin
  if new.org_id is null then return new; end if;
  select * into org from public.orgs where id = new.org_id;
  if org.kind = 'greek' then
    insert into public.notifications (user_id, kind, title, body, link)
      select p.id, 'rush', org.name || ' posted an event', left(new.title, 120), '/event/' || new.id
      from public.profiles p
      where p.school_id = org.school_id and (p.privacy ->> 'rush_remind')::boolean and p.id is distinct from new.host_user_id
        and not exists (select 1 from public.org_members m where m.org_id = org.id and m.user_id = p.id and m.status = 'active');
  end if;
  return new;
end $$;
create trigger events_rush_reminders after insert on public.events for each row execute function public.notify_rush_reminders();

-- places around town that students have been to
create table public.visits (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null default public.my_school() references public.schools (id),
  author_id  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  place      text not null check (char_length(place) between 2 and 60),
  category   text not null default 'food' check (category in ('food', 'coffee', 'outdoors', 'shops', 'night', 'other')),
  caption    text check (char_length(caption) <= 200),
  image_path text,
  created_at timestamptz not null default now()
);
create index on public.visits (school_id, created_at desc);
create table public.visit_likes (
  visit_id uuid not null references public.visits (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  primary key (visit_id, user_id)
);
alter table public.visits enable row level security;
alter table public.visit_likes enable row level security;
create policy visits_read on public.visits for select to authenticated using (school_id = public.my_school() and not public.is_blocked_between(auth.uid(), author_id));
create policy visits_write on public.visits for insert to authenticated with check (author_id = auth.uid() and school_id = public.my_school());
create policy visits_delete on public.visits for delete to authenticated using (author_id = auth.uid() or public.is_admin());
create policy visit_likes_read on public.visit_likes for select to authenticated using (true);
create policy visit_likes_mine on public.visit_likes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
