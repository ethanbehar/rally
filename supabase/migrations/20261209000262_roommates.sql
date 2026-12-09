-- Roommates, a tab of housing: a group that needs one more, people forming a group to find a place together, and
-- someone on their own looking to join one. Each post says when, roughly what rent, a few things about how you live,
-- and optionally the place (from the rated places). Replies happen in a DM. Posts close by hand or after 120 days.
create table if not exists public.roommate_posts (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default public.my_school() references public.schools (id),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('need', 'forming', 'looking')),
  body        text not null check (char_length(body) between 1 and 500),
  spots       int not null default 1 check (spots between 1 and 6),
  term        text check (char_length(term) <= 30),
  budget_cents int check (budget_cents between 0 and 1000000),
  place_id    uuid references public.housing_places (id) on delete set null,
  tags        text[] not null default '{}' check (cardinality(tags) <= 6),
  hidden      boolean not null default false,
  closed_at   timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists roommate_posts_school on public.roommate_posts (school_id, created_at desc) where closed_at is null;
alter table public.roommate_posts enable row level security;   -- through the functions below only

create or replace function public.roommate_tags() returns text[] language sql immutable as $$
  select array['quiet', 'social', 'early riser', 'night owl', 'very clean', 'relaxed about mess', 'pets ok', 'no smoking', 'cooks a lot', 'gone weekends']
$$;

create or replace function public.roommates_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'at' desc), '[]') from (
    select jsonb_build_object('id', r.id, 'kind', r.kind, 'body', r.body, 'spots', r.spots, 'term', r.term, 'budget_cents', r.budget_cents,
      'tags', r.tags, 'at', r.created_at, 'mine', r.user_id = auth.uid(),
      'place', case when hp.id is null then null else jsonb_build_object('id', hp.id, 'name', coalesce(hp.name, hp.address), 'area', hp.area, 'photo', hp.photo_path, 'stars', (public.place_stats(hp.id))->'overall') end,
      'by', jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'class_year', p.class_year, 'major', p.major)) x
    from roommate_posts r join profiles p on p.id = r.user_id left join housing_places hp on hp.id = r.place_id
    where r.school_id = public.my_school() and r.closed_at is null and not r.hidden and r.created_at > now() - interval '120 days'
      and p.deleted_at is null
      and not exists (select 1 from blocks b where (b.blocker_id = auth.uid() and b.blocked_id = r.user_id) or (b.blocker_id = r.user_id and b.blocked_id = auth.uid()))
  ) y
$$;

create or replace function public.roommate_post(kind_ text, body_ text, spots_ int default 1, term_ text default null, budget_ int default null, place_ uuid default null, tags_ text[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare id_ uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if (select count(*) from roommate_posts where user_id = auth.uid() and closed_at is null) >= 3 then raise exception 'you have 3 open posts. close one first'; end if;
  if place_ is not null and not exists (select 1 from housing_places where id = place_ and school_id = public.my_school()) then place_ := null; end if;
  insert into roommate_posts (kind, body, spots, term, budget_cents, place_id, tags)
  values (kind_, trim(body_), greatest(1, least(6, coalesce(spots_, 1))), nullif(trim(term_), ''), budget_, place_,
    coalesce((select array_agg(t) from unnest(tags_) t where t = any (public.roommate_tags())), '{}'))
  returning id into id_;
  return id_;
end $$;

create or replace function public.roommate_close(p uuid) returns void language sql security definer set search_path = public as $$
  update roommate_posts set closed_at = now() where id = p and user_id = auth.uid() and closed_at is null
$$;

revoke all on function public.roommates_list(), public.roommate_post(text, text, int, text, int, uuid, text[]), public.roommate_close(uuid) from anon, public;
grant execute on function public.roommates_list(), public.roommate_post(text, text, int, text, int, uuid, text[]), public.roommate_close(uuid), public.roommate_tags() to authenticated;

-- mods can take a roommate post down too
create or replace function public.mod_remove(kind text, target uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sch uuid;
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  sch := case kind
    when 'post' then (select school_id from posts where id = target)
    when 'event' then (select school_id from events where id = target)
    when 'pin' then (select school_id from pins where id = target)
    when 'task' then (select school_id from tasks where id = target)
    when 'listing' then (select school_id from listings where id = target)
    when 'drawing' then (select school_id from drawings where id = target)
    when 'shoutout' then (select school_id from shoutouts where id = target)
    when 'deal' then (select school_id from deals where id = target)
    when 'roommate' then (select school_id from roommate_posts where id = target)
    when 'profile' then (select school_id from profiles where id = target)
    else public.my_school() end;   -- comments, messages, drop answers, album photos: what a mod can open is their school's
  if sch is distinct from public.my_school() and not public.is_admin() then raise exception 'that''s not at your school'; end if;
  perform set_config('rally.bypass', 'on', true);
  case kind
    when 'event' then update events set status = 'cancelled' where id = target;
    when 'pin' then update pins set resolved_at = now() where id = target and resolved_at is null;
    when 'task' then update tasks set status = 'cancelled', cancelled_at = now() where id = target and status = 'open';
    when 'listing' then update listings set status = 'gone' where id = target;
    when 'drop' then delete from drop_answers where id = target;
    when 'deal' then delete from deals where id = target;
    when 'roommate' then update roommate_posts set closed_at = now(), hidden = true where id = target;
    when 'post', 'comment', 'message', 'drawing', 'shoutout', 'album_photo', 'profile' then perform public.mod_hide(kind, target);
    else raise exception 'can''t remove that kind of thing';
  end case;
  -- anything reported about it is settled
  update reports set status = 'actioned', resolved_at = now() where target_id = target and status = 'open';
  insert into admin_log (actor_id, role, tbl, op, row_id, summary) values (auth.uid(), case when public.is_admin() then 'admin' else 'mod' end, kind, 'remove', target::text, 'removed by a mod');
end $$;
revoke all on function public.mod_remove(text, uuid) from anon, public;
grant execute on function public.mod_remove(text, uuid) to authenticated;

-- a few on the hidden sample campus
do $$
declare demo uuid; ppl uuid[]; pl uuid[];
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null or exists (select 1 from public.roommate_posts where school_id = demo) then return; end if;
  select array_agg(id order by school_email) into ppl from public.profiles where school_email like 'demo.%' and school_email not like 'demo.crowd%' and school_id = demo and deleted_at is null;
  if coalesce(cardinality(ppl), 0) < 6 then return; end if;
  select array_agg(id order by address) into pl from public.housing_places where school_id = demo;
  insert into public.roommate_posts (school_id, user_id, kind, body, spots, term, budget_cents, place_id, tags, created_at) values
    (demo, ppl[2], 'need', 'three of us signed for a 4 bed on the hill and need one more. big kitchen, porch, 8 min to campus.', 1, 'fall 2027', 72500, pl[1], array['social', 'cooks a lot', 'no smoking'], now() - interval '2 days'),
    (demo, ppl[3], 'forming', 'two juniors looking for 2 more to find a house together for next year. we want something walkable, under $800.', 2, 'fall 2027', 80000, null, array['quiet', 'very clean'], now() - interval '5 days'),
    (demo, ppl[4], 'looking', 'transferring in this spring, need a room in any group. i''m tidy, i work mornings, i''m gone most weekends.', 1, 'spring 2027', 70000, null, array['early riser', 'gone weekends', 'very clean'], now() - interval '1 day'),
    (demo, ppl[5], 'need', 'our roommate is studying abroad. one room open in a 3 bed downtown, furnished, lease runs through may.', 1, 'spring 2027', 65000, pl[3], array['relaxed about mess', 'pets ok'], now() - interval '9 days'),
    (demo, ppl[6], 'looking', 'grad student, looking for a quiet place with other grads or seniors.', 1, 'fall 2027', 90000, null, array['quiet', 'night owl'], now() - interval '3 days');
end $$;
