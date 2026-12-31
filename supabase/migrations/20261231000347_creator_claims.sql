-- Creator pages made by the rally team, with a private claim link (Dec 31). The same idea as a club's claim link:
--  1. an admin builds a creator's page (a draft) and sends one private link. It works once and lasts 14 days.
--  2. the link is a pass: one new account with an email from that school, even while sign-ups are closed.
--  3. that account is "early": until sign-ups open it can edit its own page and post its own shows, nothing else.
--  4. when sign-ups open it's an ordinary account.
-- One difference from clubs, on purpose: a club's page is public the moment it's made, a person's isn't. Until it's
-- claimed, only the claim link shows it: not the site, not the talent list, not /@handle.
-- Also here: "band" as a kind of creator, a stage or band name and photo, and shows: a creator can host an event as
-- their creator self, it shows their name, and it sits on their page.

-- ---------- band, a name and a photo ----------
alter table public.creators drop constraint if exists creators_kind_check;
alter table public.creators add constraint creators_kind_check check (kind in ('dj', 'band', 'photographer', 'videographer', 'designer', 'artist', 'tutor', 'other'));
alter table public.creators
  add column if not exists name text check (name is null or char_length(name) between 2 and 60),   -- a stage or band name; null: their own name
  add column if not exists photo_path text;                                                        -- null: their profile picture

-- ---------- pages waiting for their creator ----------
create table if not exists public.creator_drafts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  kind text not null default 'dj' check (kind in ('dj', 'band', 'photographer', 'videographer', 'designer', 'artist', 'tutor', 'other')),
  handle text not null unique check (handle ~ '^[a-z0-9][a-z0-9._-]{2,23}$'),
  bio text check (char_length(bio) <= 200),
  price text check (char_length(price) <= 40),
  area text check (char_length(area) <= 60),
  photo_path text,
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 6),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  claimed_by uuid references public.profiles(id) on delete cascade,   -- they delete their account: this goes too
  claimed_at timestamptz
);
create index if not exists creator_drafts_school on public.creator_drafts (school_id);
alter table public.creator_drafts enable row level security;   -- no policies: functions only

create table if not exists public.creator_claim_links (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.creator_drafts(id) on delete cascade,
  code text not null unique,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid references public.profiles(id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz,
  signup_user uuid, signup_email text, signup_at timestamptz   -- the account made with this link's pass
);
create index if not exists creator_claim_links_draft on public.creator_claim_links (draft_id, created_at desc);
alter table public.creator_claim_links enable row level security;   -- no policies: functions only

/** is this handle in use: by a creator, or held for one whose page is waiting? */
create or replace function public.creator_handle_taken(h text, me uuid default null, draft uuid default null) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from creators c where c.handle = h and c.user_id is distinct from me)
      or exists (select 1 from creator_drafts d where d.handle = h and d.claimed_by is null and d.id is distinct from draft) $$;
revoke all on function public.creator_handle_taken(text, uuid, uuid) from anon, authenticated, public;

-- ---------- shows: an event hosted as a creator ----------
alter table public.events
  add column if not exists as_creator boolean not null default false,
  add column if not exists creator_card jsonb;   -- {name, handle, kind, photo, active}: written by the trigger, never by the app

create or replace function public.creator_card_of(u uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', coalesce(c.name, p.full_name), 'stage', c.name is not null, 'handle', c.handle, 'kind', c.kind, 'photo', coalesce(c.photo_path, p.avatar_path), 'active', c.active)
  from creators c join profiles p on p.id = c.user_id where c.user_id = u $$;
revoke all on function public.creator_card_of(uuid) from anon, authenticated, public;

create or replace function public.events_creator_card() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.creator_card := null;
  if new.as_creator then
    if new.org_id is not null then raise exception 'a show is from you or from a club, not both'; end if;
    new.creator_card := public.creator_card_of(new.host_user_id);
    if new.creator_card is null then raise exception 'set up your creator page first'; end if;
  end if;
  return new;
end $$;
revoke all on function public.events_creator_card() from anon, authenticated, public;
drop trigger if exists events_creator_card on public.events;
create trigger events_creator_card before insert or update of as_creator, creator_card, host_user_id, org_id on public.events for each row execute function public.events_creator_card();

-- a new name, photo or handle shows on the events already up
create or replace function public.creator_card_refresh() returns trigger language plpgsql security definer set search_path = public as $$
declare u uuid := case when tg_table_name = 'creators' then (to_jsonb(new) ->> 'user_id')::uuid else (to_jsonb(new) ->> 'id')::uuid end;
begin
  if not exists (select 1 from creators where user_id = u) then return null; end if;
  update events set creator_card = null where host_user_id = u and as_creator and creator_card is distinct from public.creator_card_of(u);   -- the trigger above fills it
  return null;
end $$;
revoke all on function public.creator_card_refresh() from anon, authenticated, public;
drop trigger if exists creator_card_refresh on public.creators;
create trigger creator_card_refresh after update of name, photo_path, handle, kind, active on public.creators for each row execute function public.creator_card_refresh();
drop trigger if exists creator_card_refresh on public.profiles;
create trigger creator_card_refresh after update of full_name, avatar_path on public.profiles for each row execute function public.creator_card_refresh();

-- shows have their own weekly allowance, and don't use up the two campus-wide posts everyone gets
create or replace function public.personal_events_left() returns integer language sql stable security definer set search_path = public as $$
  select greatest(0, 2 - (select count(*)::int from events
                           where host_user_id = auth.uid() and org_id is null and not as_creator and visibility = 'campus' and created_at > now() - interval '7 days')) $$;
create or replace function public.events_personal_limit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or new.org_id is not null or new.visibility <> 'campus' or public.is_admin() then return new; end if;
  if new.as_creator then
    if (select count(*) from events where host_user_id = auth.uid() and as_creator and visibility = 'campus' and created_at > now() - interval '7 days') >= 10 then
      raise exception 'that''s 10 shows this week · add the rest next week'; end if;
    return new;
  end if;
  if public.personal_events_left() <= 0 then
    raise exception 'you''ve used your 2 campus-wide posts this week · make it invite only, or post it as a club';
  end if;
  return new;
end $$;

-- ---------- the creator's own settings: a stage or band name and a photo, and handles held by a waiting page ----------
CREATE OR REPLACE FUNCTION public.creator_save(patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); h text := lower(trim(coalesce(patch->>'handle', ''))); cur creators; m jsonb := patch->'media';
begin
  if me is null then raise exception 'sign in first'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  select * into cur from creators where user_id = me;
  if cur.user_id is null and public.is_limited() then raise exception 'rally opens in january. until then you can set up what your link was for'; end if;
  if cur.user_id is null or patch ? 'handle' then
    if h = '' and cur.user_id is null then
      -- a first handle from their name: "maya.rao", then "maya.rao2" if it's taken
      h := regexp_replace(lower((select full_name from profiles where id = me)), '[^a-z0-9]+', '.', 'g');
      h := left(trim(both '.' from h), 20);
      if char_length(h) < 3 then h := 'creator'; end if;
      while public.creator_handle_taken(h) loop h := left(h, 20) || floor(random() * 90 + 10)::int; end loop;
    end if;
    if h !~ '^[a-z0-9][a-z0-9._-]{2,23}$' then raise exception 'a handle is 3 to 24 letters, numbers, dots or dashes'; end if;
    if h in ('rally', 'admin', 'support', 'help', 'review', 'book', 'creator', 'creators') and cur.user_id is null and patch ? 'handle' then raise exception 'that handle is taken'; end if;
    if h is distinct from cur.handle and public.creator_handle_taken(h, me) then raise exception 'that handle is taken'; end if;
  else h := cur.handle; end if;
  if m is not null and (jsonb_typeof(m) <> 'array' or jsonb_array_length(m) > 6) then raise exception 'six media items at most'; end if;
  if char_length(btrim(coalesce(patch->>'name', ''))) = 1 then raise exception 'a name needs at least 2 letters'; end if;
  insert into creators (user_id, active, kind, handle, bio, price, area, media, weekdays_open, name, photo_path)
  values (me, coalesce((patch->>'active')::boolean, true), coalesce(nullif(patch->>'kind', ''), 'dj'), h, nullif(left(trim(coalesce(patch->>'bio', '')), 200), ''),
          nullif(left(trim(coalesce(patch->>'price', '')), 40), ''), nullif(left(trim(coalesce(patch->>'area', '')), 60), ''), coalesce(m, '[]'::jsonb), coalesce((patch->>'weekdays_open')::boolean, false),
          nullif(left(btrim(coalesce(patch->>'name', '')), 60), ''), nullif(patch->>'photo_path', ''))
  on conflict (user_id) do update set
    active = coalesce((patch->>'active')::boolean, creators.active),
    kind = coalesce(nullif(patch->>'kind', ''), creators.kind),
    handle = h,
    bio = case when patch ? 'bio' then nullif(left(trim(coalesce(patch->>'bio', '')), 200), '') else creators.bio end,
    price = case when patch ? 'price' then nullif(left(trim(coalesce(patch->>'price', '')), 40), '') else creators.price end,
    area = case when patch ? 'area' then nullif(left(trim(coalesce(patch->>'area', '')), 60), '') else creators.area end,
    media = coalesce(m, creators.media),
    weekdays_open = coalesce((patch->>'weekdays_open')::boolean, creators.weekdays_open),
    name = case when patch ? 'name' then nullif(left(btrim(coalesce(patch->>'name', '')), 60), '') else creators.name end,
    photo_path = case when patch ? 'photo_path' then nullif(patch->>'photo_path', '') else creators.photo_path end,
    updated_at = now();
  return (select to_jsonb(c) from creators c where c.user_id = me);
end $function$;

-- the public page and the list: the stage name and photo where there is one, and their coming shows
CREATE OR REPLACE FUNCTION public.creator_page(handle text DEFAULT NULL::text, u uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'id', p.id, 'full_name', coalesce(c.name, p.full_name), 'stage', c.name is not null, 'avatar_path', coalesce(c.photo_path, p.avatar_path), 'school', (select short_name from schools where id = p.school_id),
    'kind', c.kind, 'handle', c.handle, 'bio', c.bio, 'price', c.price, 'area', c.area, 'media', c.media, 'weekdays_open', c.weekdays_open,
    'mine', p.id = auth.uid(), 'active', c.active,
    'shows', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'location_name', e.location_name, 'cover_path', e.cover_path) order by e.starts_at), '[]'::jsonb)
                from (select * from events e where e.host_user_id = p.id and e.as_creator and e.visibility = 'campus' and e.status in ('scheduled', 'live')
                        and (e.publish_at is null or e.publish_at <= now()) and coalesce(e.ends_at, e.starts_at + interval '3 hours') > now() order by e.starts_at limit 20) e),
    'days', (select coalesce(jsonb_object_agg(d.day, d.state), '{}'::jsonb) from creator_dates d where d.user_id = p.id and d.day >= current_date - 1 and d.day < current_date + 400),
    'services', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'price_cents', s.price_cents, 'duration_min', s.duration_min, 'photo', s.photo_paths[1]) order by s.created_at desc), '[]'::jsonb)
                   from services s where s.provider_id = p.id and s.active),
    'stars', (select round(avg(x.stars)::numeric, 1) from (
                select r.stars from creator_reviews r where r.about_id = p.id
                union all select r.stars from service_reviews r join services s on s.id = r.service_id where s.provider_id = p.id) x),
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('stars', x.stars, 'body', x.body, 'by', split_part(a.full_name, ' ', 1), 'at', x.created_at) order by x.created_at desc), '[]'::jsonb)
                  from (select r.stars, r.body, r.author_id, r.created_at from creator_reviews r where r.about_id = p.id
                        union all select r.stars, r.body, r.author_id, r.created_at from service_reviews r join services s on s.id = r.service_id where s.provider_id = p.id) x
                  join profiles a on a.id = x.author_id))
  from creators c join profiles p on p.id = c.user_id
  where p.deleted_at is null and (c.active or p.id = auth.uid())
    and ((creator_page.handle is not null and c.handle = lower(trim(leading '@' from creator_page.handle))) or (creator_page.u is not null and p.id = creator_page.u)) $function$;
CREATE OR REPLACE FUNCTION public.creators_list(kind text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'handle', c.handle, 'full_name', coalesce(c.name, p.full_name), 'stage', c.name is not null, 'avatar_path', coalesce(c.photo_path, p.avatar_path), 'kind', c.kind, 'price', c.price, 'area', c.area,
      'cover', (select m->>'path' from jsonb_array_elements(c.media) m where m->>'kind' = 'photo' limit 1),
      'work', (select coalesce(jsonb_agg(w.path), '[]'::jsonb) from (select m->>'path' as path from jsonb_array_elements(c.media) with ordinality as t(m, i) where m->>'kind' = 'photo' order by i limit 3) w),
      'stars', (select round(avg(x.stars)::numeric, 1) from (
                  select r.stars from creator_reviews r where r.about_id = p.id
                  union all select r.stars from service_reviews r join services s on s.id = r.service_id where s.provider_id = p.id) x)) order by c.updated_at desc), '[]'::jsonb)
  from creators c join profiles p on p.id = c.user_id
  where c.active and p.deleted_at is null and p.school_id = public.my_school() and (creators_list.kind is null or c.kind = creators_list.kind)
    and not public.is_blocked_between(auth.uid(), p.id) $function$;

-- a shared show says who's playing (it said "a student")
CREATE OR REPLACE FUNCTION public.public_event(e uuid)
 RETURNS TABLE(id uuid, title text, description text, starts_at timestamp with time zone, ends_at timestamp with time zone, location_name text, cover_path text, host_name text, host_logo text, school text, going_count integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select ev.id, ev.title, ev.description, ev.starts_at, ev.ends_at, ev.location_name, ev.cover_path,
         coalesce(o.name, ev.creator_card ->> 'name', 'a student'), o.logo_path, s.short_name,
         (select count(*)::int from public.event_rsvps r where r.event_id = ev.id and r.status = 'going')
  from public.events ev
  join public.schools s on s.id = ev.school_id
  left join public.orgs o on o.id = ev.org_id
  where ev.id = e and ev.visibility = 'campus' and ev.status in ('scheduled', 'live')
    and (ev.publish_at is null or ev.publish_at <= now())
$function$;

-- ---------- the rally team's side ----------
-- make a page (d null) or change one that's still waiting
create or replace function public.admin_creator_save(d uuid, school uuid, patch jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare cur creator_drafts; h text := lower(btrim(coalesce(patch ->> 'handle', ''), ' @')); nm text := regexp_replace(btrim(coalesce(patch ->> 'name', '')), '\s+', ' ', 'g'); base text; out_ uuid;
begin
  perform public.claim_need_admin();
  if d is not null then
    select * into cur from creator_drafts where id = d for update;
    if cur.id is null then raise exception 'that page is gone'; end if;
    if cur.claimed_by is not null then raise exception 'this page is theirs now, so it''s theirs to edit'; end if;
  elsif not exists (select 1 from schools where id = school) then raise exception 'pick a campus'; end if;
  if char_length(nm) not between 2 and 60 then raise exception 'the name needs 2 to 60 characters'; end if;
  if h = '' then
    h := coalesce(cur.handle, '');
    if h = '' then
      base := left(btrim(regexp_replace(lower(nm), '[^a-z0-9]+', '.', 'g'), '.'), 20); if char_length(base) < 3 then base := 'creator'; end if;
      h := base;
      while public.creator_handle_taken(h) loop h := base || floor(random() * 900 + 100)::int; end loop;
    end if;
  end if;
  if h !~ '^[a-z0-9][a-z0-9._-]{2,23}$' then raise exception 'a handle is 3 to 24 letters, numbers, dots or dashes'; end if;
  if h in ('rally', 'admin', 'support', 'help', 'review', 'book', 'creator', 'creators') or public.creator_handle_taken(h, null, d) then raise exception 'that handle is taken'; end if;
  if patch ? 'media' and (jsonb_typeof(patch -> 'media') <> 'array' or jsonb_array_length(patch -> 'media') > 6) then raise exception 'six media items at most'; end if;
  if d is null then insert into creator_drafts (school_id, name, handle, created_by) values (school, nm, h, auth.uid()) returning id into out_; else out_ := d; end if;
  update creator_drafts x set name = nm, handle = h,
    kind = coalesce(nullif(patch ->> 'kind', ''), x.kind),
    bio = case when patch ? 'bio' then nullif(left(btrim(patch ->> 'bio'), 200), '') else x.bio end,
    price = case when patch ? 'price' then nullif(left(btrim(patch ->> 'price'), 40), '') else x.price end,
    area = case when patch ? 'area' then nullif(left(btrim(patch ->> 'area'), 60), '') else x.area end,
    photo_path = case when patch ? 'photo_path' then nullif(patch ->> 'photo_path', '') else x.photo_path end,
    media = coalesce(patch -> 'media', x.media) where x.id = out_;
  return out_;
end $$;

create or replace function public.admin_creators(school uuid, q text default null, state text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k text := '%' || lower(btrim(coalesce(q, ''))) || '%';
begin
  perform public.claim_need_admin();
  return (select coalesce(jsonb_agg(x order by lower(x ->> 'name')), '[]'::jsonb) from (
    select jsonb_build_object('id', d.id, 'name', coalesce(c.name, d.name), 'kind', coalesce(c.kind, d.kind), 'handle', coalesce(c.handle, d.handle), 'bio', d.bio, 'price', d.price, 'area', d.area,
      'photo_path', coalesce(c.photo_path, d.photo_path), 'media', d.media,
      'state', case when d.claimed_by is not null then 'claimed' when l.id is not null then 'sent' else 'unclaimed' end,
      'link', case when d.claimed_by is null and l.id is not null then jsonb_build_object('code', l.code, 'expires_at', l.expires_at, 'created_at', l.created_at) end,
      'owner', case when d.claimed_by is not null then (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'email', p.school_email, 'at', d.claimed_at) from profiles p where p.id = d.claimed_by) end) x
    from creator_drafts d
    left join creators c on c.user_id = d.claimed_by
    left join lateral (select * from creator_claim_links y where y.draft_id = d.id and y.used_at is null and y.revoked_at is null and y.expires_at > now() order by y.created_at desc limit 1) l on true
    where d.school_id = school and (btrim(coalesce(q, '')) = '' or lower(coalesce(c.name, d.name)) like k or coalesce(c.handle, d.handle) like k)
      and (admin_creators.state is null or admin_creators.state = case when d.claimed_by is not null then 'claimed' when l.id is not null then 'sent' else 'unclaimed' end)
    order by lower(d.name) limit 1000) s);
end $$;

-- a fresh one-time link (any earlier unused link for this page stops working)
create or replace function public.admin_creator_link(d uuid) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare c text; r creator_claim_links;
begin
  perform public.claim_need_admin();
  if not exists (select 1 from creator_drafts where id = d and claimed_by is null) then raise exception 'this page is already claimed'; end if;
  update creator_claim_links set revoked_at = now() where draft_id = d and used_at is null and revoked_at is null;
  loop
    c := translate(encode(gen_random_bytes(15), 'base64'), '+/=', 'xyz');
    exit when not exists (select 1 from creator_claim_links where code = c) and not exists (select 1 from org_claim_links where code = c);
  end loop;
  insert into creator_claim_links (draft_id, code, created_by) values (d, c, auth.uid()) returning * into r;
  return jsonb_build_object('code', r.code, 'expires_at', r.expires_at);
end $$;

create or replace function public.admin_creator_revoke(d uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.claim_need_admin();
  update creator_claim_links set revoked_at = now() where draft_id = d and used_at is null and revoked_at is null;
end $$;

-- it went to the wrong person: their creator page comes down, the shows they posted are cancelled, and the page is
-- waiting again exactly as the rally team made it
create or replace function public.admin_creator_undo(d uuid) returns void language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  perform public.claim_need_admin();
  select claimed_by into who from creator_drafts where id = d for update;
  if who is null then raise exception 'nobody has claimed this page'; end if;
  perform set_config('rally.bypass', 'on', true);
  update events set status = 'cancelled' where host_user_id = who and as_creator and starts_at > now() and status = 'scheduled';
  delete from creators where user_id = who;
  update creator_drafts set claimed_by = null, claimed_at = null where id = d;
end $$;

-- they said no, or it was a mistake: the page and its links are gone
create or replace function public.admin_creator_remove(d uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.claim_need_admin();
  delete from creator_drafts where id = d and claimed_by is null;
  if not found then raise exception 'this page is theirs now'; end if;
end $$;

-- ---------- the creator's side ----------
-- one address for both, rallyu.app/claim/<code>: a club's link answers first, then a creator's
CREATE OR REPLACE FUNCTION public.claim_preview_club(code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l public.org_claim_links; o public.orgs;
begin
  select * into l from org_claim_links c where c.code = claim_preview_club.code;
  if l.id is null then return jsonb_build_object('state', 'gone'); end if;
  select * into o from orgs where id = l.org_id;
  if l.used_at is not null or not o.unclaimed then
    return jsonb_build_object('state', 'used', 'name', o.name, 'org_id', o.id, 'mine', l.used_by is not null and l.used_by = auth.uid());
  end if;
  if l.revoked_at is not null or l.expires_at <= now() then return jsonb_build_object('state', 'expired', 'name', o.name); end if;
  return jsonb_build_object('state', 'ok', 'expires_at', l.expires_at,
    'org', jsonb_build_object('id', o.id, 'name', o.name, 'slug', o.slug, 'tagline', o.tagline, 'about', o.about, 'logo_path', o.logo_path, 'color', o.color, 'initials', o.initials, 'category', o.category,
      'school', (select short_name from schools where id = o.school_id), 'school_id', o.school_id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'location_name', e.location_name, 'cover_path', e.cover_path) order by e.starts_at), '[]'::jsonb)
      from (select * from events e where e.org_id = o.id and e.status = 'scheduled' and e.starts_at > now() - interval '3 hours' order by e.starts_at limit 6) e),
    'same_school', auth.uid() is not null and (select school_id from profiles where id = auth.uid()) = o.school_id,
    'signed_in', auth.uid() is not null);
end $function$;
revoke all on function public.claim_preview_club(text) from anon, authenticated, public;
create or replace function public.claim_preview(code text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare l creator_claim_links; d creator_drafts;
begin
  select * into l from creator_claim_links c where c.code = claim_preview.code;
  if l.id is null then return public.claim_preview_club(code); end if;
  select * into d from creator_drafts where id = l.draft_id;
  if l.used_at is not null or d.claimed_by is not null then
    return jsonb_build_object('state', 'used', 'type', 'creator', 'name', d.name, 'mine', l.used_by is not null and l.used_by = auth.uid(),
      'handle', (select c.handle from creators c where c.user_id = auth.uid() and l.used_by = auth.uid()));
  end if;
  if l.revoked_at is not null or l.expires_at <= now() then return jsonb_build_object('state', 'expired', 'type', 'creator', 'name', d.name); end if;
  return jsonb_build_object('state', 'ok', 'type', 'creator', 'expires_at', l.expires_at,
    'creator', jsonb_build_object('name', d.name, 'kind', d.kind, 'handle', d.handle, 'bio', d.bio, 'price', d.price, 'area', d.area, 'photo_path', d.photo_path, 'media', d.media,
      'school', (select short_name from schools where id = d.school_id), 'school_id', d.school_id),
    'same_school', auth.uid() is not null and (select school_id from profiles where id = auth.uid()) = d.school_id,
    'has_page', exists (select 1 from creators c where c.user_id = auth.uid()),
    'signed_in', auth.uid() is not null);
end $$;
revoke all on function public.claim_preview(text) from public;
grant execute on function public.claim_preview(text) to anon, authenticated;

create or replace function public.claim_creator(code text) returns text language plpgsql security definer set search_path = public as $$
declare l creator_claim_links; d creator_drafts; me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into l from creator_claim_links c where c.code = claim_creator.code for update;
  if l.id is null then raise exception 'this link doesn''t work'; end if;
  select * into d from creator_drafts where id = l.draft_id for update;
  if l.used_at is not null or d.claimed_by is not null then raise exception 'this page has already been claimed'; end if;
  if l.revoked_at is not null or l.expires_at <= now() then raise exception 'this link has expired. ask the rally team for a new one'; end if;
  if (select school_id from profiles where id = me) is distinct from d.school_id then
    raise exception 'this page is at %. sign in with your school email from there', (select short_name from schools where id = d.school_id);
  end if;
  if public.is_suspended() then raise exception 'your account is paused'; end if;
  if exists (select 1 from creators where user_id = me) then raise exception 'you already have a creator page. edit that one instead'; end if;
  update creator_drafts set claimed_by = me, claimed_at = now() where id = d.id;
  insert into creators (user_id, active, kind, handle, name, bio, price, area, photo_path, media)
    values (me, true, d.kind, d.handle, d.name, d.bio, d.price, d.area, d.photo_path, d.media);
  update creator_claim_links set used_by = me, used_at = now() where id = l.id;
  insert into notifications (user_id, kind, title, body, link) values (me, 'booking', d.name || ' is yours', 'edit your page, mark your dates and post your shows.', '/creator');
  return d.handle;
end $$;

-- ---------- the pass, for either kind of link ----------
create or replace function public.claim_pass(code_ text, email_ text) returns uuid language sql stable security definer set search_path = public as $$
  select x.school_id from (
    select o.school_id, l.signup_user, l.signup_email from org_claim_links l join orgs o on o.id = l.org_id
     where l.code = code_ and l.used_at is null and l.revoked_at is null and l.expires_at > now() and o.unclaimed
    union all
    select d.school_id, l.signup_user, l.signup_email from creator_claim_links l join creator_drafts d on d.id = l.draft_id
     where l.code = code_ and l.used_at is null and l.revoked_at is null and l.expires_at > now() and d.claimed_by is null) x
  join schools s on s.id = x.school_id
  where code_ is not null and lower(split_part(btrim(email_), '@', 2)) = any (s.email_domains)
    and (x.signup_user is null or lower(x.signup_email) = lower(btrim(email_))
         or not exists (select 1 from auth.users u where u.id = x.signup_user and u.last_sign_in_at is not null))
  limit 1 $$;
revoke all on function public.claim_pass(text, text) from anon, authenticated, public;

-- which link an account came in on: noted on whichever table holds the code
create or replace function public.creator_pass_used() returns trigger language plpgsql security definer set search_path = public as $$
declare claim text;
begin
  if new.early then
    select nullif(u.raw_user_meta_data ->> 'claim', '') into claim from auth.users u where u.id = new.id;
    update creator_claim_links set signup_user = new.id, signup_email = new.school_email, signup_at = now() where code = claim and used_at is null;
  end if;
  return null;
end $$;
revoke all on function public.creator_pass_used() from anon, authenticated, public;
drop trigger if exists creator_pass_used on public.profiles;
create trigger creator_pass_used after insert on public.profiles for each row execute function public.creator_pass_used();

-- what the app asks on start: am I limited, which clubs do I run, and is there a creator page of mine
create or replace function public.my_access() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('limited', public.is_limited(),
    'orgs', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name) order by m.joined_at), '[]'::jsonb)
             from public.org_members m join public.orgs o on o.id = m.org_id
             where m.user_id = auth.uid() and m.role in ('owner', 'officer') and m.status = 'active'),
    'creator', (select jsonb_build_object('handle', c.handle, 'name', coalesce(c.name, p.full_name)) from creators c join profiles p on p.id = c.user_id where c.user_id = auth.uid())) $$;

create or replace function public.early_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(current_setting('rally.bypass', true), '') = 'on' or not public.is_limited() then return new; end if;
  if tg_table_name = 'events' then
    if new.org_id is not null and public.is_org_officer(new.org_id) then return new; end if;
    if new.org_id is null and new.as_creator and new.host_user_id = auth.uid() and exists (select 1 from creators where user_id = auth.uid()) then return new; end if;
  end if;
  raise exception 'rally opens in january. until then you can set up your own page and its events';
end $$;

revoke all on function public.admin_creator_save(uuid, uuid, jsonb), public.admin_creators(uuid, text, text), public.admin_creator_link(uuid), public.admin_creator_revoke(uuid),
  public.admin_creator_undo(uuid), public.admin_creator_remove(uuid), public.claim_creator(text) from anon, public;
grant execute on function public.admin_creator_save(uuid, uuid, jsonb), public.admin_creators(uuid, text, text), public.admin_creator_link(uuid), public.admin_creator_revoke(uuid),
  public.admin_creator_undo(uuid), public.admin_creator_remove(uuid), public.claim_creator(text) to authenticated;

-- The live database keeps gen_random_bytes in the extensions schema, and the club claim link function looked only in
-- public, so "make claim link" would have failed there (the test database has it in public, which hid it).
alter function public.admin_claim_link(uuid) set search_path = public, extensions;
