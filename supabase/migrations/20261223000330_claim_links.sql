-- Private claim links. The rally team builds a club's page (name, logo, about, events) before anyone from the club
-- has an account, then makes a one-time link and sends it to the real officer. Opening the link shows the page and
-- one button; claiming makes that person the club's owner. A link works once, lasts 14 days, and can be revoked.
-- There is no other way to take over an unclaimed page: a trigger refuses it everywhere else.

create table if not exists public.org_claim_links (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  code       text not null unique,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by    uuid references public.profiles (id) on delete set null,
  used_at    timestamptz,
  revoked_at timestamptz
);
create index if not exists org_claim_links_org on public.org_claim_links (org_id, created_at desc);
alter table public.org_claim_links enable row level security;   -- no policies: functions only

alter table public.orgs add column if not exists claimed_by uuid references public.profiles (id) on delete set null;
alter table public.orgs add column if not exists claimed_at timestamptz;
alter table public.orgs add column if not exists made_by_rally boolean not null default false;

-- the only doors: a claim link (claim_club sets the flag) or the rally team
create or replace function public.orgs_claim_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.unclaimed and not new.unclaimed and coalesce(current_setting('rally.claim_ok', true), '') <> 'on' and auth.uid() is not null and not public.is_admin() then
    raise exception 'this page can only be claimed with a link from the rally team';
  end if;
  return new;
end $$;
drop trigger if exists orgs_claim_guard on public.orgs;
create trigger orgs_claim_guard before update of unclaimed on public.orgs for each row execute function public.orgs_claim_guard();

create or replace function public.claim_need_admin() returns void language plpgsql stable security definer set search_path = public as $$
begin if not public.is_admin() then raise exception 'the rally team only'; end if; end $$;

-- ---------- the rally team's side ----------
create or replace function public.admin_club_create(school uuid, name text, about text default null, logo_path text default null, category text default 'interest', tagline text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare oid uuid; s text; base text; n int := 1; nm text := regexp_replace(trim(coalesce(name, '')), '\s+', ' ', 'g');
begin
  perform public.claim_need_admin();
  if char_length(nm) not between 2 and 60 then raise exception 'the name needs 2 to 60 characters'; end if;
  if not exists (select 1 from schools where id = school) then raise exception 'pick a campus'; end if;
  if exists (select 1 from orgs o where o.school_id = school and lower(o.name) = lower(nm)) then raise exception 'that campus already has a club with this name'; end if;
  base := left(trim(both '-' from regexp_replace(lower(nm), '[^a-z0-9]+', '-', 'g')), 56); if base = '' then base := 'club'; end if; s := base;
  while exists (select 1 from orgs o where o.school_id = school and o.slug = s) loop n := n + 1; s := base || '-' || n; end loop;
  perform set_config('rally.bypass', 'on', true);
  insert into orgs (school_id, name, slug, initials, tagline, about, category, kind, logo_path, color, join_policy, listed, status, unclaimed, made_by_rally)
    values (school, nm, s, upper(left(regexp_replace(nm, '[^A-Za-z0-9 ]', '', 'g'), 1)) || upper(coalesce(left(split_part(regexp_replace(nm, '[^A-Za-z0-9 ]', '', 'g'), ' ', 2), 1), '')),
      nullif(left(trim(coalesce(tagline, '')), 40), ''), nullif(left(trim(coalesce(about, '')), 600), ''), coalesce(nullif(category, ''), 'interest'),
      case when category = 'greek' then 'greek' else 'club' end::org_kind, nullif(logo_path, ''), (array['#ffd5d8','#b9f0f9','#FFF0C4','#DCE5D2','#e3d9f3','#EBD7C3'])[1 + floor(random() * 6)::int],
      'open', true, 'active', true, true) returning id into oid;
  return oid;
end $$;

create or replace function public.admin_club_save(o uuid, patch jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.claim_need_admin();
  if not exists (select 1 from orgs where id = o and unclaimed) then raise exception 'this club has an owner now; it''s theirs to edit'; end if;
  perform set_config('rally.bypass', 'on', true);
  update orgs set name = coalesce(nullif(left(trim(patch->>'name'), 60), ''), name),
    tagline = case when patch ? 'tagline' then nullif(left(trim(patch->>'tagline'), 40), '') else tagline end,
    about = case when patch ? 'about' then nullif(left(trim(patch->>'about'), 600), '') else about end,
    logo_path = case when patch ? 'logo_path' then nullif(patch->>'logo_path', '') else logo_path end,
    category = coalesce(nullif(patch->>'category', ''), category) where id = o;
end $$;

-- an event on a page nobody has claimed yet, so it never looks empty
create or replace function public.admin_club_event(o uuid, title text, starts_at timestamptz, ends_at timestamptz default null, location_name text default null, description text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare eid uuid; sch uuid;
begin
  perform public.claim_need_admin();
  select school_id into sch from orgs where id = o and unclaimed; if sch is null then raise exception 'this club has an owner now; events are theirs to post'; end if;
  if char_length(trim(coalesce(title, ''))) < 2 or starts_at is null then raise exception 'an event needs a name and a time'; end if;
  perform set_config('rally.bypass', 'on', true);
  insert into events (school_id, org_id, title, description, starts_at, ends_at, location_name, created_by)
    values (sch, o, left(trim(title), 80), nullif(trim(coalesce(description, '')), ''), starts_at, ends_at, nullif(trim(coalesce(location_name, '')), ''), auth.uid()) returning id into eid;
  return eid;
end $$;

create or replace function public.admin_club_event_remove(ev uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.claim_need_admin();
  perform set_config('rally.bypass', 'on', true);
  delete from events e using orgs o where e.id = ev and o.id = e.org_id and o.unclaimed;
end $$;

-- every club at a campus with where its claim stands: unclaimed / link sent / claimed (by whom, when)
create or replace function public.admin_clubs(school uuid, q text default null, state text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k text := '%' || lower(trim(coalesce(q, ''))) || '%';
begin
  perform public.claim_need_admin();
  return (select coalesce(jsonb_agg(x order by x->>'name_l'), '[]'::jsonb) from (
    select jsonb_build_object('id', o.id, 'name', o.name, 'name_l', lower(o.name), 'slug', o.slug, 'logo_path', o.logo_path, 'color', o.color, 'initials', o.initials, 'about', o.about, 'tagline', o.tagline,
      'category', o.category, 'made_by_rally', o.made_by_rally,
      'events', (select count(*) from events e where e.org_id = o.id and e.status = 'scheduled' and e.starts_at > now() - interval '1 day'),
      'state', case when not o.unclaimed then 'claimed' when l.id is not null then 'sent' else 'unclaimed' end,
      'link', case when o.unclaimed and l.id is not null then jsonb_build_object('code', l.code, 'expires_at', l.expires_at, 'created_at', l.created_at) end,
      'owner', case when not o.unclaimed then (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'email', p.school_email, 'at', coalesce(o.claimed_at, m.joined_at), 'by_link', o.claimed_by = p.id)
                 from org_members m join profiles p on p.id = m.user_id where m.org_id = o.id and m.role = 'owner' and m.status = 'active' order by m.joined_at limit 1) end) x
    from orgs o
    left join lateral (select * from org_claim_links c where c.org_id = o.id and c.used_at is null and c.revoked_at is null and c.expires_at > now() order by c.created_at desc limit 1) l on true
    where o.school_id = school and o.status = 'active' and o.slug not like 'demo-%' and (trim(coalesce(q, '')) = '' or lower(o.name) like k)
      and (admin_clubs.state is null or admin_clubs.state = case when not o.unclaimed then 'claimed' when l.id is not null then 'sent' else 'unclaimed' end)
    limit 400) s);
end $$;

-- a fresh one-time link (any earlier unused link for this club stops working)
create or replace function public.admin_claim_link(o uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare c text; r public.org_claim_links;
begin
  perform public.claim_need_admin();
  if not exists (select 1 from orgs where id = o and unclaimed) then raise exception 'this club is already claimed'; end if;
  update org_claim_links set revoked_at = now() where org_id = o and used_at is null and revoked_at is null;
  loop
    c := translate(encode(gen_random_bytes(15), 'base64'), '+/=', 'xyz');
    exit when not exists (select 1 from org_claim_links where code = c);
  end loop;
  insert into org_claim_links (org_id, code, created_by) values (o, c, auth.uid()) returning * into r;
  return jsonb_build_object('code', r.code, 'expires_at', r.expires_at);
end $$;

create or replace function public.admin_claim_revoke(o uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.claim_need_admin();
  update org_claim_links set revoked_at = now() where org_id = o and used_at is null and revoked_at is null;
end $$;

-- it went to the wrong person: take the owner off and the page is unclaimed again (the page itself stays as it is)
create or replace function public.admin_claim_undo(o uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.claim_need_admin();
  perform set_config('rally.bypass', 'on', true);
  update org_members set role = 'member', title = null, handles_money = false where org_id = o and role in ('owner', 'officer');
  update orgs set unclaimed = true, claimed_by = null, claimed_at = null where id = o;
end $$;

-- ---------- the officer's side ----------
-- what the link shows before anyone signs in. says only whether the link still works, never who used it
create or replace function public.claim_preview(code text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare l public.org_claim_links; o public.orgs;
begin
  select * into l from org_claim_links c where c.code = claim_preview.code;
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
end $$;

create or replace function public.claim_club(code text) returns uuid language plpgsql security definer set search_path = public as $$
declare l public.org_claim_links; o public.orgs; me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into l from org_claim_links c where c.code = claim_club.code for update;
  if l.id is null then raise exception 'this link doesn''t work'; end if;
  select * into o from orgs where id = l.org_id for update;
  if l.used_at is not null or not o.unclaimed then raise exception 'this page has already been claimed'; end if;
  if l.revoked_at is not null or l.expires_at <= now() then raise exception 'this link has expired. ask the rally team for a new one'; end if;
  if (select school_id from profiles where id = me) is distinct from o.school_id then
    raise exception 'this club is at %. sign in with your school email from there', (select short_name from schools where id = o.school_id);
  end if;
  if public.is_suspended() then raise exception 'your account is paused'; end if;
  perform set_config('rally.bypass', 'on', true);
  perform set_config('rally.claim_ok', 'on', true);
  insert into org_members (org_id, user_id, role, title, status) values (o.id, me, 'owner', 'president', 'active')
    on conflict (org_id, user_id) do update set role = 'owner', title = coalesce(org_members.title, 'president'), status = 'active';
  insert into thread_members (thread_id, user_id) select t.id, me from threads t where t.org_id = o.id on conflict do nothing;
  update orgs set unclaimed = false, claimed_by = me, claimed_at = now(), created_by = coalesce(created_by, me) where id = o.id;
  update org_claim_links set used_by = me, used_at = now() where id = l.id;
  perform set_config('rally.claim_ok', 'off', true);
  insert into notifications (user_id, kind, title, body, link) values (me, 'org_invite', o.name || ' is yours', 'edit the page, post events and invite your e-board.', '/org/' || o.id);
  return o.id;
end $$;

revoke all on function public.claim_need_admin(), public.orgs_claim_guard() from public, anon, authenticated;
grant execute on function public.claim_need_admin() to authenticated;
grant execute on function public.claim_preview(text) to anon, authenticated;
grant execute on function public.claim_club(text), public.admin_club_create(uuid, text, text, text, text, text), public.admin_club_save(uuid, jsonb),
  public.admin_club_event(uuid, text, timestamptz, timestamptz, text, text), public.admin_club_event_remove(uuid), public.admin_clubs(uuid, text, text),
  public.admin_claim_link(uuid), public.admin_claim_revoke(uuid), public.admin_claim_undo(uuid) to authenticated;
