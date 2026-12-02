-- Your bucket list: things you want to do while you're here (and the ones you've done). Ideas can come from a place
-- ("watch the sunset at Prospect Park") or be your own ("go skydiving"). Only you see yours; friends can see what
-- you've ticked off on your passport.
create table public.bucket_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  label      text not null check (char_length(label) between 2 and 60),
  place_id   uuid references public.places (id) on delete set null,
  done_at    timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, label)
);
create index on public.bucket_items (user_id);
alter table public.bucket_items enable row level security;
create policy bucket_own on public.bucket_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy bucket_friends_done on public.bucket_items for select to authenticated using (done_at is not null and public.are_friends(auth.uid(), user_id));

-- ideas to add: the most upvoted things to do at places around your school that aren't on your list yet
create or replace function public.bucket_ideas() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x.up desc), '[]'::jsonb) from (
    select a.label || ' at ' || p.name as label, p.id as place_id, p.image_path,
           a.sample_up + (select count(*) from public.place_act_votes v where v.act_id = a.id) as up
      from public.place_acts a join public.places p on p.id = a.place_id
     where p.school_id = public.my_school() and not p.hidden
       and not exists (select 1 from public.bucket_items b where b.user_id = auth.uid() and lower(b.label) = lower(a.label || ' at ' || p.name))
     order by up desc limit 12) x
$$;
grant execute on function public.bucket_ideas() to authenticated;
