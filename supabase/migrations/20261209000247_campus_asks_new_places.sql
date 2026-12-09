-- 1. "me too" on places and deals people asked for. When you go to suggest one, you see the open asks at your school
--    (no names, just how many want it) and can add yours instead of sending a duplicate. When the team adds it,
--    everyone who asked hears ("you asked for … · it's on the campus page now"). Ideas and bug reports stay private.
-- 2. A new place on the campus page shows up once, in the feeds of a few people likely to care (they've liked a place
--    of the same kind, or they're friends with whoever added it), at most one such card a week each.
create table if not exists public.campus_suggestion_plus (
  suggestion_id uuid not null references public.campus_suggestions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (suggestion_id, user_id)
);
alter table public.campus_suggestion_plus enable row level security;

create or replace function public.campus_asks(kind_ text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x ->> 'n')::int desc, x ->> 'at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', g.id, 'kind', g.kind, 'title', split_part(g.body, E'\n', 1), 'at', g.created_at,
             'n', 1 + (select count(*) from campus_suggestion_plus p where p.suggestion_id = g.id),
             'mine', g.user_id = auth.uid() or exists (select 1 from campus_suggestion_plus p where p.suggestion_id = g.id and p.user_id = auth.uid())) as x
      from campus_suggestions g
     where g.school_id = public.my_school() and g.status = 'open' and g.kind = kind_ and kind_ in ('place', 'deal')
       and g.created_at > now() - interval '120 days' and public.text_flag(g.body, false) is null
     order by g.created_at desc limit 40) y
  where true
$$;
grant execute on function public.campus_asks(text) to authenticated;

create or replace function public.campus_ask_plus(s uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from campus_suggestions where id = s and school_id = public.my_school() and status = 'open' and kind in ('place', 'deal')) then raise exception 'not found'; end if;
  if on_ then insert into campus_suggestion_plus (suggestion_id, user_id) values (s, auth.uid()) on conflict do nothing;
  else delete from campus_suggestion_plus where suggestion_id = s and user_id = auth.uid(); end if;
end $$;
grant execute on function public.campus_ask_plus(uuid, boolean) to authenticated;

-- closing the loop: done tells everyone who asked
create or replace function public.campus_suggestion_close(s uuid, done boolean) returns void
language plpgsql security definer set search_path = public as $$
declare g public.campus_suggestions;
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  update campus_suggestions set status = case when done then 'done' else 'dismissed' end where id = s and school_id = public.my_school() returning * into g;
  if done and g.id is not null and g.kind in ('place', 'deal') then
    perform public.notify(u, 'campus', 'you asked for ' || left(split_part(g.body, E'\n', 1), 60), '/campus', 'it''s on the campus page now')
      from (select g.user_id as u union select user_id from campus_suggestion_plus where suggestion_id = g.id) w where u is not null;
  end if;
end $$;

-- a new place, once, for a few people
create table if not exists public.place_cards_seen (
  user_id uuid not null references public.profiles (id) on delete cascade,
  place_id uuid not null references public.places (id) on delete cascade,
  at timestamptz not null default now(),
  primary key (user_id, place_id)
);
alter table public.place_cards_seen enable row level security;

create or replace function public.new_place_for_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'name', p.name, 'category', p.category, 'area', p.area, 'blurb', p.blurb,
           'likes', (select count(*) from place_likes l where l.place_id = p.id),
           'liked', exists (select 1 from place_likes l where l.place_id = p.id and l.user_id = auth.uid()),
           'by', case when public.are_friends(auth.uid(), p.added_by) then (select split_part(full_name, ' ', 1) from profiles where id = p.added_by) end)
    from places p
   where p.school_id = public.my_school() and not p.hidden and p.created_at > now() - interval '10 days'
     and p.added_by is distinct from auth.uid()
     and not exists (select 1 from place_cards_seen s where s.user_id = auth.uid() and s.place_id = p.id)
     -- at most one a week
     and not exists (select 1 from place_cards_seen s where s.user_id = auth.uid() and s.at > now() - interval '7 days')
     -- someone likely to care: they like places of this kind, or they're friends with whoever added it
     and (exists (select 1 from place_likes l join places q on q.id = l.place_id where l.user_id = auth.uid() and q.category = p.category)
          or public.are_friends(auth.uid(), p.added_by))
   order by p.created_at desc limit 1
$$;
grant execute on function public.new_place_for_me() to authenticated;

create or replace function public.place_card_seen(p uuid) returns void
language sql security definer set search_path = public as $$
  insert into place_cards_seen (user_id, place_id) values (auth.uid(), p) on conflict do nothing
$$;
grant execute on function public.place_card_seen(uuid) to authenticated;
