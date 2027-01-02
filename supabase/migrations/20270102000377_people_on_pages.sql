-- The people named on a page, club or creator. Whoever runs the page says who's on it, their title and the order, and can leave someone off.
-- Each person says whether they're shown, and can write a few words for that page alone. Someone who's hidden never leaves the database for
-- anyone who can't change the page.
create table if not exists public.page_faces (
  kind text not null check (kind in ('org', 'creator')),
  page_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  listed boolean not null default true,        -- their own choice
  page_off boolean not null default false,     -- left off by whoever runs the page
  blurb text check (char_length(blurb) <= 240),
  contact text check (char_length(contact) <= 80),
  spot int,
  kept jsonb not null default '{}'::jsonb,     -- their card in a "team" block, while they're hidden: block id -> card
  primary key (kind, page_id, user_id));
create index if not exists page_faces_user on public.page_faces (user_id);
alter table public.page_faces enable row level security;
revoke all on public.page_faces from anon, authenticated;

create or replace function public.page_person_hidden(k text, x uuid, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select not p.listed or p.page_off from page_faces p where p.kind = k and p.page_id = x and p.user_id = u), false)
      or (k = 'creator' and u = x and not coalesce((select c.show_owner from creators c where c.user_id = x), true)) $$;
revoke all on function public.page_person_hidden(text, uuid, uuid) from public, anon, authenticated;

/* who can say who's on it: a club's officers, and whoever made a creator page */
create or replace function public.page_people_boss(k text, x uuid) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and case k when 'org' then public.is_org_officer(x) when 'creator' then x = auth.uid() else false end $$;
revoke all on function public.page_people_boss(text, uuid) from public, anon, authenticated;

create or replace function public.page_people_of(k text, x uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with who as (
    -- a club's officers and anyone with a title. their names are for people with an account
    select m.user_id as u, coalesce(m.title, case m.role when 'owner' then 'president' when 'officer' then 'officer' end) as role, m.role = 'owner' as owner, false as waiting, case m.role when 'owner' then 0 when 'officer' then 1 else 2 end as rank, m.joined_at as at
      from org_members m join orgs o on o.id = m.org_id
     where k = 'org' and m.org_id = x and m.status = 'active' and (m.role <> 'member' or m.title is not null) and auth.uid() is not null and (o.school_id = my_school() or is_admin())
    union all
    select c.user_id, null, true, false, 0, c.updated_at from creators c where k = 'creator' and c.user_id = x
    union all
    select y.user_id, y.role, false, y.status = 'asked', case when y.status = 'asked' then 2 else 1 end, y.created_at from creator_people y where k = 'creator' and y.creator_id = x),
  me as (select page_people_boss(k, x) as boss, page_people_boss(k, x) or (k = 'creator' and exists (select 1 from creator_people y where y.creator_id = x and y.user_id = auth.uid() and y.status = 'in')) as edits)
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('blurb', pp.blurb, 'contact', pp.contact,
      'year', case when auth.uid() is not null then p.class_year end,
      'major', case when auth.uid() is not null and not coalesce((p.privacy ->> 'major')::boolean, false) then p.major end,
      'hidden', case when h.hid then true end, 'off', case when me.edits and coalesce(pp.page_off, false) then true end, 'mine', case when p.id = auth.uid() then true end))
      || jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'role', who.role, 'owner', who.owner, 'waiting', who.waiting)
      order by who.waiting, pp.spot nulls last, who.rank, who.at), '[]'::jsonb)
    from who cross join me join profiles p on p.id = who.u left join page_faces pp on pp.kind = k and pp.page_id = x and pp.user_id = who.u
    cross join lateral (select public.page_person_hidden(k, x, who.u) as hid) h
   where p.deleted_at is null and (not h.hid or me.edits or p.id = auth.uid()) and (not who.waiting or me.boss) and (auth.uid() is null or not public.is_blocked_between(auth.uid(), p.id)) $$;
revoke all on function public.page_people_of(text, uuid) from public;
grant execute on function public.page_people_of(text, uuid) to anon, authenticated;

create or replace function public.creator_people_of(o uuid) returns jsonb language sql stable security definer set search_path = public as $$ select public.page_people_of('creator', o) $$;

/* ---------- a hidden person's card in a page's own team block ---------- */
/** the page without the cards of people who are hidden on it */
create or replace function public.page_strip_hidden(k text, x uuid, page jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare gone text[];
begin
  if jsonb_typeof(page -> 'sections') is distinct from 'array' then return page; end if;
  select array_agg(u::text) into gone from (select user_id as u from page_faces where kind = k and page_id = x and (not listed or page_off)
    union select c.user_id from creators c where k = 'creator' and c.user_id = x and not c.show_owner) z;
  if gone is null then return page; end if;
  return jsonb_set(page, '{sections}', (select coalesce(jsonb_agg(case when s ->> 'kind' = 'team' and jsonb_typeof(s -> 'items') = 'array'
      then jsonb_set(s, '{items}', (select coalesce(jsonb_agg(i order by n), '[]'::jsonb) from jsonb_array_elements(s -> 'items') with ordinality t(i, n) where not coalesce(i ->> 'uid' = any (gone), false))) else s end order by sn), '[]'::jsonb)
    from jsonb_array_elements(page -> 'sections') with ordinality q(s, sn)));
end $$;
revoke all on function public.page_strip_hidden(text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.page_people_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.page := public.page_strip_hidden(case tg_table_name when 'orgs' then 'org' else 'creator' end, case tg_table_name when 'orgs' then (to_jsonb(new) ->> 'id')::uuid else (to_jsonb(new) ->> 'user_id')::uuid end, new.page);
  return new;
end $$;
drop trigger if exists page_people_guard on public.orgs;
create trigger page_people_guard before insert or update of page on public.orgs for each row execute function public.page_people_guard();
drop trigger if exists page_people_guard on public.creators;
create trigger page_people_guard before insert or update of page, show_owner on public.creators for each row execute function public.page_people_guard();

/** after someone's hidden or shown: take their card off the page, keeping it, or put it back where it was */
create or replace function public.page_person_sync(k text, x uuid, u uuid) returns void language plpgsql security definer set search_path = public as $$
declare pg jsonb; had jsonb; hid boolean := public.page_person_hidden(k, x, u); nxt jsonb;
begin
  if k = 'org' then select page into pg from orgs where id = x for update; else select page into pg from creators where user_id = x for update; end if;
  if jsonb_typeof(pg -> 'sections') is distinct from 'array' then return; end if;
  if hid then
    select jsonb_object_agg(s ->> 'id', jsonb_build_object('at', i.n, 'card', i.i)) into had from jsonb_array_elements(pg -> 'sections') s, lateral (select i, n from jsonb_array_elements(case when jsonb_typeof(s -> 'items') = 'array' then s -> 'items' else '[]'::jsonb end) with ordinality t(i, n) where i ->> 'uid' = u::text limit 1) i where s ->> 'kind' = 'team' and s ->> 'id' is not null;
    if had is null then return; end if;
    update page_faces set kept = had where kind = k and page_id = x and user_id = u;
    nxt := public.page_strip_hidden(k, x, pg);
  else
    select kept into had from page_faces where kind = k and page_id = x and user_id = u;
    if coalesce(had, '{}'::jsonb) = '{}'::jsonb then return; end if;
    nxt := jsonb_set(pg, '{sections}', (select jsonb_agg(case when s ->> 'kind' = 'team' and had ? (s ->> 'id') and not exists (select 1 from jsonb_array_elements(coalesce(s -> 'items', '[]'::jsonb)) i where i ->> 'uid' = u::text)
        then jsonb_set(s, '{items}', jsonb_insert(coalesce(s -> 'items', '[]'::jsonb) || '[null]'::jsonb, array[least((had -> (s ->> 'id') ->> 'at')::int - 1, jsonb_array_length(coalesce(s -> 'items', '[]'::jsonb)))::text], had -> (s ->> 'id') -> 'card') - (jsonb_array_length(coalesce(s -> 'items', '[]'::jsonb)) + 1)) else s end order by sn)
      from jsonb_array_elements(pg -> 'sections') with ordinality q(s, sn)));
    update page_faces set kept = '{}'::jsonb where kind = k and page_id = x and user_id = u;
  end if;
  if nxt is distinct from pg then
    perform set_config('rally.bypass', 'on', true);
    if k = 'org' then update orgs set page = nxt where id = x; else update creators set page = nxt where user_id = x; end if;
  end if;
end $$;
revoke all on function public.page_person_sync(text, uuid, uuid) from public, anon, authenticated;

/* ---------- changing it ---------- */
create or replace function public.page_person_is(k text, x uuid, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select case k when 'org' then exists (select 1 from org_members where org_id = x and user_id = u and status = 'active')
    else exists (select 1 from creators where user_id = x and x = u) or exists (select 1 from creator_people where creator_id = x and user_id = u) end $$;
revoke all on function public.page_person_is(text, uuid, uuid) from public, anon, authenticated;

/** my own: whether i'm shown, and my few words */
create or replace function public.page_person_mine(k text, x uuid, patch jsonb) returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not public.page_person_is(k, x, me) then raise exception 'you''re not on this page'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  insert into page_faces (kind, page_id, user_id) values (k, x, me) on conflict do nothing;
  update page_faces set listed = coalesce((patch ->> 'listed')::boolean, listed),
    blurb = case when patch ? 'blurb' then nullif(left(btrim(coalesce(patch ->> 'blurb', '')), 240), '') else blurb end,
    contact = case when patch ? 'contact' then nullif(left(btrim(coalesce(patch ->> 'contact', '')), 80), '') else contact end
    where kind = k and page_id = x and user_id = me;
  if k = 'creator' and x = me and patch ? 'listed' then
    -- the page's own row says the same thing, and older screens read it there. the card has to be kept before that takes it off
    perform public.page_person_sync(k, x, me);
    update creators set show_owner = (patch ->> 'listed')::boolean where user_id = me and show_owner is distinct from (patch ->> 'listed')::boolean;
  end if;
  perform public.page_person_sync(k, x, me);
end $$;

/** for whoever runs the page: leave someone off it, or say what they do */
create or replace function public.page_person_set(k text, x uuid, u uuid, patch jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.page_people_boss(k, x) then raise exception 'only whoever runs the page can change that'; end if;
  if not public.page_person_is(k, x, u) then raise exception 'they''re not on this page'; end if;
  insert into page_faces (kind, page_id, user_id) values (k, x, u) on conflict do nothing;
  if patch ? 'off' then update page_faces set page_off = (patch ->> 'off')::boolean where kind = k and page_id = x and user_id = u; perform public.page_person_sync(k, x, u); end if;
  if patch ? 'role' then
    if k = 'org' then perform public.set_member_title(x, u, patch ->> 'role'); else update creator_people set role = nullif(left(btrim(coalesce(patch ->> 'role', '')), 40), '') where creator_id = x and user_id = u; end if;
  end if;
end $$;

/** the order they're in */
create or replace function public.page_people_order(k text, x uuid, ids uuid[]) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.page_people_boss(k, x) then raise exception 'only whoever runs the page can change that'; end if;
  if cardinality(ids) > 200 then raise exception 'that''s too many people'; end if;
  insert into page_faces (kind, page_id, user_id, spot) select k, x, i.u, i.n from (select u, min(n)::int as n from unnest(ids) with ordinality z(u, n) group by u) i where public.page_person_is(k, x, i.u)
    on conflict (kind, page_id, user_id) do update set spot = excluded.spot;
end $$;
revoke all on function public.page_person_mine(text, uuid, jsonb), public.page_person_set(text, uuid, uuid, jsonb), public.page_people_order(text, uuid, uuid[]) from public, anon;
grant execute on function public.page_person_mine(text, uuid, jsonb), public.page_person_set(text, uuid, uuid, jsonb), public.page_people_order(text, uuid, uuid[]) to authenticated;

/* leaving takes their choices with them */
create or replace function public.page_people_gone() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'org_members' then delete from page_faces where kind = 'org' and page_id = (to_jsonb(old) ->> 'org_id')::uuid and user_id = (to_jsonb(old) ->> 'user_id')::uuid;
  else delete from page_faces where kind = 'creator' and page_id = (to_jsonb(old) ->> 'creator_id')::uuid and user_id = (to_jsonb(old) ->> 'user_id')::uuid; end if;
  return null;
end $$;
drop trigger if exists page_people_gone on public.org_members;
create trigger page_people_gone after delete on public.org_members for each row execute function public.page_people_gone();
drop trigger if exists page_people_gone on public.creator_people;
create trigger page_people_gone after delete on public.creator_people for each row execute function public.page_people_gone();

/* an officer who's hidden is like any other member to people outside the club */
create or replace function public.can_see_membership(o uuid, u uuid, r text) returns boolean language sql stable security definer set search_path = public as $$
  select u = auth.uid()
      or (r <> 'member' and not public.page_person_hidden('org', o, u))
      or exists (select 1 from org_members m where m.org_id = o and m.user_id = auth.uid() and m.status = 'active')
      or public.are_friends(auth.uid(), u)
      or public.is_mod() or public.is_admin()
      or (r = 'member' and not coalesce((select (p.privacy ->> 'orgs')::boolean from profiles p where p.id = u), false))
$$;

/* saying yes to a creator page, shown on it or not */
drop function if exists public.creator_people_answer(uuid, boolean);
create or replace function public.creator_people_answer(owner uuid, yes boolean, show_me boolean default true) returns void language plpgsql security definer set search_path = public as $$
begin
  if yes then
    update creator_people set status = 'in' where creator_id = owner and user_id = auth.uid();
    if not found then raise exception 'nobody asked you to join this one'; end if;
    if not show_me then insert into page_faces (kind, page_id, user_id, listed) values ('creator', owner, auth.uid(), false) on conflict (kind, page_id, user_id) do update set listed = false; end if;
    perform public.notify(owner, 'creator_invite', (select split_part(full_name, ' ', 1) from profiles where id = auth.uid()) || case when show_me then ' is on your page now' else ' said yes, and isn''t named on the page' end, '/c/' || (select handle from creators where user_id = owner), null);
  else delete from creator_people where creator_id = owner and user_id = auth.uid(); end if;
end $$;
revoke all on function public.creator_people_answer(uuid, boolean, boolean) from public, anon;
grant execute on function public.creator_people_answer(uuid, boolean, boolean) to authenticated;

/* nobody who's hidden is told they were put on a page they won't show on */
do $$
declare f text := pg_get_functiondef('public.update_org_page(uuid,text,text,jsonb)'::regprocedure); g text;
begin
  if position('page_strip_hidden' in f) > 0 then return; end if;
  g := replace(f, 'new_page := coalesce(new_page, ''{}''::jsonb) - ''links'';', 'new_page := public.page_strip_hidden(''org'', o, coalesce(new_page, ''{}''::jsonb) - ''links'');');
  if g = f then raise exception 'update_org_page changed: page_strip_hidden not added'; end if;
  execute g;
end $$;

/* made an officer: you're told you're on the page, with the way to change that */
create or replace function public.page_people_told() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'officer' and old.role = 'member' and new.status = 'active' and auth.uid() is not null and auth.uid() <> new.user_id then
    perform public.notify(new.user_id, 'org', 'you''re an officer of ' || (select name from orgs where id = new.org_id), '/org/' || new.org_id || '?me=1', 'you''re named on its page. tap to add a few words, or to stay off it.');
  end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists page_people_told on public.org_members;
create trigger page_people_told after update of role on public.org_members for each row execute function public.page_people_told();
