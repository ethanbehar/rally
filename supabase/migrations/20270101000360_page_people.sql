-- A page made for someone can say who it's for: people on rally, or email addresses. Then only they can claim its link,
-- and its picture is theirs until the page has its own. A club's link keeps working for everyone it names: the first to
-- use it runs the page, the rest come in as officers. With nobody named, a link works as it always has (once, for
-- whoever it was sent to). Also: reacting on a board takes any reaction, not the first eight.

create table if not exists public.page_people (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.orgs(id) on delete cascade,
  draft_id uuid references public.creator_drafts(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' and char_length(email) <= 160),
  user_id uuid references public.profiles(id) on delete set null,
  added_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check ((org_id is null) <> (draft_id is null))
);
create unique index if not exists page_people_org on public.page_people (org_id, email) where org_id is not null;
create unique index if not exists page_people_draft on public.page_people (draft_id, email) where draft_id is not null;
alter table public.page_people enable row level security;   -- no policies: functions only
revoke all on public.page_people from anon, authenticated;

/** is this person one of the people the page names? */
create or replace function public.page_named(o uuid, d uuid, who uuid, mail text default null) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from page_people x where (x.org_id = o or x.draft_id = d)
    and (x.user_id = who or x.email = lower(btrim(coalesce(mail, ''))) or x.email = (select lower(p.school_email) from profiles p where p.id = who))) $$;
/** may they claim it: it names nobody, or it names them */
create or replace function public.page_ok(o uuid, d uuid, who uuid, mail text default null) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from page_people x where x.org_id = o or x.draft_id = d) or public.page_named(o, d, who, mail) $$;
/** the picture of who it's for */
create or replace function public.page_face(d uuid) returns text language sql stable security definer set search_path = public as $$
  select p.avatar_path from page_people x join profiles p on p.id = x.user_id or lower(p.school_email) = x.email where x.draft_id = d and p.avatar_path is not null order by x.created_at limit 1 $$;
revoke all on function public.page_named(uuid, uuid, uuid, text), public.page_ok(uuid, uuid, uuid, text), public.page_face(uuid) from public, anon, authenticated;

/** kind: 'club' or 'creator' */
create or replace function public.admin_page_people(kind text, page uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.claim_need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('email', x.email, 'name', p.full_name, 'avatar_path', p.avatar_path, 'id', p.id) order by x.created_at), '[]'::jsonb)
    from page_people x left join lateral (select * from profiles p where p.id = x.user_id or lower(p.school_email) = x.email order by (p.id = x.user_id) desc limit 1) p on true
    where (kind = 'club' and x.org_id = page) or (kind = 'creator' and x.draft_id = page));
end $$;
create or replace function public.admin_page_person_add(kind text, page uuid, mail text default null, person uuid default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare m text := lower(btrim(coalesce(mail, ''))); u uuid := person;
begin
  perform public.claim_need_admin();
  if kind not in ('club', 'creator') then raise exception 'which page?'; end if;
  if person is not null then select lower(school_email) into m from profiles where id = person; if m is null then raise exception 'they don''t have an email on rally'; end if;
  else select id into u from profiles where lower(school_email) = m; end if;
  if m !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'that doesn''t look like an email'; end if;
  if (select count(*) from page_people x where (kind = 'club' and x.org_id = page) or (kind = 'creator' and x.draft_id = page)) >= 20 then raise exception 'that''s 20 people already'; end if;
  insert into page_people (org_id, draft_id, email, user_id, added_by) values (case when kind = 'club' then page end, case when kind = 'creator' then page end, m, u, auth.uid()) on conflict do nothing;
  return public.admin_page_people(kind, page);
end $$;
create or replace function public.admin_page_person_remove(kind text, page uuid, mail text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.claim_need_admin();
  delete from page_people x where x.email = lower(btrim(mail)) and ((kind = 'club' and x.org_id = page) or (kind = 'creator' and x.draft_id = page));
  return public.admin_page_people(kind, page);
end $$;
revoke all on function public.admin_page_people(text, uuid), public.admin_page_person_add(text, uuid, text, uuid), public.admin_page_person_remove(text, uuid, text) from public, anon;
grant execute on function public.admin_page_people(text, uuid), public.admin_page_person_add(text, uuid, text, uuid), public.admin_page_person_remove(text, uuid, text) to authenticated;

CREATE OR REPLACE FUNCTION public.claim_club(code text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l public.org_claim_links; o public.orgs; me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into l from org_claim_links c where c.code = claim_club.code for update;
  if l.id is null then raise exception 'this link doesn''t work'; end if;
  select * into o from orgs where id = l.org_id for update;
  -- it has someone running it already: the others it names come in as officers
  if l.used_at is not null or not o.unclaimed then
    if l.revoked_at is not null or l.expires_at <= now() or o.unclaimed or l.used_at is null or not public.page_named(o.id, null, me) or (select school_id from profiles where id = me) is distinct from o.school_id or public.is_suspended() then raise exception 'this page has already been claimed'; end if;
    perform set_config('rally.bypass', 'on', true);
    insert into org_members (org_id, user_id, role, status) values (o.id, me, 'officer', 'active')
      on conflict (org_id, user_id) do update set role = case when org_members.role = 'owner' then 'owner'::member_role else 'officer'::member_role end, status = 'active';
    insert into thread_members (thread_id, user_id) select t.id, me from threads t where t.org_id = o.id on conflict do nothing;
    return o.id;
  end if;
  if l.revoked_at is not null or l.expires_at <= now() then raise exception 'this link has expired. ask the rally team for a new one'; end if;
  if (select school_id from profiles where id = me) is distinct from o.school_id then
    raise exception 'this club is at %. sign in with your school email from there', (select short_name from schools where id = o.school_id);
  end if;
  if public.is_suspended() then raise exception 'your account is paused'; end if;
  if not public.page_ok(o.id, null, me) then raise exception 'this page is for someone else. sign in with the email it was made for'; end if;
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
end $function$;

CREATE OR REPLACE FUNCTION public.claim_creator(code text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  if not public.page_ok(null, d.id, me) then raise exception 'this page is for someone else. sign in with the email it was made for'; end if;
  if exists (select 1 from creators where user_id = me) then raise exception 'you already have a creator page. edit that one instead'; end if;
  update creator_drafts set claimed_by = me, claimed_at = now() where id = d.id;
  insert into creators (user_id, active, kind, handle, name, bio, price, area, photo_path, media, page, proof)
    values (me, true, d.kind, d.handle, d.name, d.bio, d.price, d.area, d.photo_path, d.media, d.page, d.proof);
  update creator_claim_links set used_by = me, used_at = now() where id = l.id;
  insert into notifications (user_id, kind, title, body, link) values (me, 'booking', d.name || ' is yours', 'edit your page, mark your dates and post your shows.', '/creator');
  return d.handle;
end $function$;

CREATE OR REPLACE FUNCTION public.claim_pass(code_ text, email_ text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select x.school_id from (
    select o.school_id, case when public.page_named(o.id, null, null, email_) then null else l.signup_user end as signup_user, l.signup_email from org_claim_links l join orgs o on o.id = l.org_id
     where l.code = code_ and l.revoked_at is null and l.expires_at > now() and ((l.used_at is null and o.unclaimed and public.page_ok(o.id, null, null, email_)) or (l.used_at is not null and not o.unclaimed and public.page_named(o.id, null, null, email_)))
    union all
    select d.school_id, l.signup_user, l.signup_email from creator_claim_links l join creator_drafts d on d.id = l.draft_id
     where l.code = code_ and l.used_at is null and l.revoked_at is null and l.expires_at > now() and d.claimed_by is null and public.page_ok(null, d.id, null, email_)) x
  join schools s on s.id = x.school_id
  where code_ is not null and lower(split_part(btrim(email_), '@', 2)) = any (s.email_domains)
    and (x.signup_user is null or lower(x.signup_email) = lower(btrim(email_))
         or not exists (select 1 from auth.users u where u.id = x.signup_user and u.last_sign_in_at is not null))
  limit 1 $function$;

CREATE OR REPLACE FUNCTION public.claim_preview(code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    'creator', jsonb_build_object('name', d.name, 'kind', d.kind, 'handle', d.handle, 'bio', d.bio, 'price', d.price, 'area', d.area, 'page', d.page, 'proof', d.proof, 'photo_path', coalesce(d.photo_path, public.page_face(d.id)), 'media', d.media,
      'school', (select short_name from schools where id = d.school_id), 'school_id', d.school_id),
    'same_school', auth.uid() is not null and (select school_id from profiles where id = auth.uid()) = d.school_id,
    'not_you', auth.uid() is not null and not public.page_ok(null, d.id, auth.uid()),
    'has_page', exists (select 1 from creators c where c.user_id = auth.uid()),
    'signed_in', auth.uid() is not null);
end $function$;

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
    return jsonb_build_object('state', 'used', 'name', o.name, 'org_id', o.id, 'join', l.used_at is not null and l.revoked_at is null and l.expires_at > now() and not o.unclaimed and exists (select 1 from page_people x where x.org_id = o.id) and (auth.uid() is null or (public.page_named(o.id, null, auth.uid()) and not exists (select 1 from org_members m where m.org_id = o.id and m.user_id = auth.uid() and m.status = 'active' and m.role <> 'member'))), 'signed_in', auth.uid() is not null, 'mine', l.used_by is not null and l.used_by = auth.uid());
  end if;
  if l.revoked_at is not null or l.expires_at <= now() then return jsonb_build_object('state', 'expired', 'name', o.name); end if;
  return jsonb_build_object('state', 'ok', 'expires_at', l.expires_at,
    'org', jsonb_build_object('id', o.id, 'name', o.name, 'slug', o.slug, 'tagline', o.tagline, 'about', o.about, 'logo_path', o.logo_path, 'color', o.color, 'initials', o.initials, 'category', o.category,
      'school', (select short_name from schools where id = o.school_id), 'school_id', o.school_id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'location_name', e.location_name, 'cover_path', e.cover_path) order by e.starts_at), '[]'::jsonb)
      from (select * from events e where e.org_id = o.id and e.status = 'scheduled' and e.starts_at > now() - interval '3 hours' order by e.starts_at limit 6) e),
    'same_school', auth.uid() is not null and (select school_id from profiles where id = auth.uid()) = o.school_id,
    'not_you', auth.uid() is not null and not public.page_ok(o.id, null, auth.uid()),
    'signed_in', auth.uid() is not null);
end $function$;

CREATE OR REPLACE FUNCTION public.admin_creators(school uuid, q text DEFAULT NULL::text, state text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare k text := '%' || lower(btrim(coalesce(q, ''))) || '%';
begin
  perform public.claim_need_admin();
  return (select coalesce(jsonb_agg(x order by lower(x ->> 'name')), '[]'::jsonb) from (
    select jsonb_build_object('id', d.id, 'name', coalesce(c.name, d.name), 'kind', coalesce(c.kind, d.kind), 'handle', coalesce(c.handle, d.handle), 'bio', d.bio, 'price', d.price, 'area', d.area, 'page', d.page, 'proof', d.proof,
      'people', (select count(*) from page_people z where z.draft_id = d.id), 'own_photo', d.photo_path is not null, 'photo_path', coalesce(c.photo_path, d.photo_path, public.page_face(d.id)), 'media', d.media,
      'state', case when d.claimed_by is not null then 'claimed' when l.id is not null then 'sent' else 'unclaimed' end,
      'link', case when d.claimed_by is null and l.id is not null then jsonb_build_object('code', l.code, 'expires_at', l.expires_at, 'created_at', l.created_at) end,
      'owner', case when d.claimed_by is not null then (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'email', p.school_email, 'at', d.claimed_at) from profiles p where p.id = d.claimed_by) end) x
    from creator_drafts d
    left join creators c on c.user_id = d.claimed_by
    left join lateral (select * from creator_claim_links y where y.draft_id = d.id and y.used_at is null and y.revoked_at is null and y.expires_at > now() order by y.created_at desc limit 1) l on true
    where d.school_id = school and (btrim(coalesce(q, '')) = '' or lower(coalesce(c.name, d.name)) like k or coalesce(c.handle, d.handle) like k)
      and (admin_creators.state is null or admin_creators.state = case when d.claimed_by is not null then 'claimed' when l.id is not null then 'sent' else 'unclaimed' end)
    order by lower(d.name) limit 1000) s);
end $function$;

CREATE OR REPLACE FUNCTION public.react_post(p uuid, e text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from public.posts po where po.id = p and po.deleted_at is null and public.can_see_post(po)) then raise exception 'post not found'; end if;
  if coalesce(char_length(e), 0) not between 1 and 8 or e ~ '[[:alnum:][:space:]<>]' then raise exception 'that isn''t a reaction'; end if;
  if exists (select 1 from public.post_reactions where post_id = p and user_id = auth.uid() and emoji = e) then
    delete from public.post_reactions where post_id = p and user_id = auth.uid();
  else
    insert into public.post_reactions (post_id, user_id, emoji) values (p, auth.uid(), e)
    on conflict (post_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
end $function$;
