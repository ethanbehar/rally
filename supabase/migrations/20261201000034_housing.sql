-- Off-campus housing from the prototype: landlords students can review, a video tour and a landlord
-- on each sublet, and an alert when a place under your budget gets listed.

create table public.landlords (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null default public.my_school() references public.schools (id),
  name       text not null check (char_length(name) between 2 and 60),
  area       text check (char_length(area) <= 60),
  phone      text check (char_length(phone) <= 24),
  site       text check (char_length(site) <= 200),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index on public.landlords (school_id, lower(name));
alter table public.landlords enable row level security;
create policy landlords_read on public.landlords for select to authenticated using (school_id = public.my_school());
create policy landlords_add on public.landlords for insert to authenticated with check (school_id = public.my_school() and created_by = auth.uid());

create table public.landlord_reviews (
  landlord_id uuid not null references public.landlords (id) on delete cascade,
  author_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  stars       int not null check (stars between 1 and 5),
  body        text check (char_length(body) <= 800),
  lived_there boolean not null default true,
  helpful     int not null default 0,
  created_at  timestamptz not null default now(),
  primary key (landlord_id, author_id)
);
alter table public.landlord_reviews enable row level security;
create policy landlord_reviews_read on public.landlord_reviews for select to authenticated
  using (exists (select 1 from public.landlords l where l.id = landlord_id and l.school_id = public.my_school()) and not public.is_blocked_between(auth.uid(), author_id));
create policy landlord_reviews_write on public.landlord_reviews for insert to authenticated with check (author_id = auth.uid());
create policy landlord_reviews_edit on public.landlord_reviews for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy landlord_reviews_delete on public.landlord_reviews for delete to authenticated using (author_id = auth.uid() or public.is_admin());

create or replace function public.mark_review_helpful(l uuid, author uuid) returns void
language sql security definer set search_path = public as $$
  update public.landlord_reviews set helpful = helpful + 1 where landlord_id = l and author_id = author and author_id <> auth.uid();
$$;
grant execute on function public.mark_review_helpful(uuid, uuid) to authenticated;

alter table public.listings add column video_url text check (char_length(video_url) <= 300);
alter table public.listings add column landlord_id uuid references public.landlords (id) on delete set null;

create table public.housing_alerts (
  user_id        uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  max_rent_cents int,
  created_at     timestamptz not null default now()
);
alter table public.housing_alerts enable row level security;
create policy housing_alerts_mine on public.housing_alerts for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.notify_housing_alerts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'sublet' and new.status = 'active' then
    insert into public.notifications (user_id, kind, title, body, link)
      select a.user_id, 'listing', 'new place listed', left(new.title, 120), '/market?tab=sublet'
      from public.housing_alerts a join public.profiles p on p.id = a.user_id
      where p.school_id = new.school_id and a.user_id <> new.seller_id and (a.max_rent_cents is null or new.price_cents <= a.max_rent_cents);
  end if;
  return new;
end $$;
create trigger listings_housing_alerts after insert on public.listings for each row execute function public.notify_housing_alerts();
