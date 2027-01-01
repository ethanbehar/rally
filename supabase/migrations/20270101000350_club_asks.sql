-- Anyone can add their club, or ask for one we already list, by showing it's theirs (Jan 1). One form: the club, a name, a
-- role, a school email and something that proves it. The rally team looks and sends the same private one-time link as
-- always, so nothing is handed over by pressing a button. A club that isn't listed gets its page when we say yes.
-- Also: searching clubs by initials ("asa") and by some of the words ("ski club" finds Ski and Snowboard Club).
create table if not exists public.club_asks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  org_id uuid references public.orgs(id) on delete cascade,      -- null: not one we list yet
  club_name text not null check (char_length(club_name) between 2 and 60),
  user_id uuid references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  role text not null check (char_length(role) between 2 and 60),
  email text not null check (char_length(email) <= 120),
  proof text not null check (char_length(proof) between 4 and 500),
  created_at timestamptz not null default now(),
  sent_at timestamptz);
create unique index if not exists club_asks_once on public.club_asks (school_id, public.name_fold(club_name), lower(email));
alter table public.club_asks enable row level security;   -- no policies: functions only

create or replace function public.club_ask(org uuid default null, club text default null, short text default null, name_ text default null, role_ text default null, email_ text default null, proof_ text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare o orgs; s schools; me profiles; nm text; em text; cn text := regexp_replace(btrim(coalesce(club, '')), '\s+', ' ', 'g');
  rl text := left(btrim(coalesce(role_, '')), 60); pf text := left(btrim(coalesce(proof_, '')), 500);
begin
  select * into me from profiles where id = auth.uid();
  if org is not null then
    select * into o from orgs where id = org and status = 'active' and listed;
    if o.id is null then raise exception 'that club isn''t here'; end if;
    select * into s from schools where id = o.school_id;
  else
    if me.id is not null and nullif(btrim(coalesce(short, '')), '') is null then select * into s from schools where id = me.school_id;
    else select * into s from schools where public.school_key(short_name) = public.school_key(club_ask.short) and not hidden; end if;
    if s.id is null then raise exception 'pick a school'; end if;
    if char_length(cn) not between 2 and 60 then raise exception 'the club''s name needs 2 to 60 characters'; end if;
    -- typed one we already have: it's that one
    select * into o from orgs x where x.school_id = s.id and x.status in ('active', 'pending') and public.name_fold(x.name) = public.name_fold(cn) order by x.unclaimed limit 1;
  end if;
  if o.id is not null then
    if not o.unclaimed then raise exception '% already has someone running it on rally. ask them to add you', o.name; end if;
    cn := left(o.name, 60);
  end if;
  nm := coalesce(nullif(btrim(me.full_name), ''), nullif(left(btrim(coalesce(name_, '')), 80), ''));
  em := lower(btrim(coalesce(me.school_email, email_, '')));
  if nm is null or char_length(nm) < 2 then raise exception 'add your name'; end if;
  if char_length(rl) < 2 then raise exception 'add what you do in the club'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' or char_length(em) > 120 or not split_part(em, '@', 2) = any (s.email_domains) then raise exception 'use your % school email', s.short_name; end if;
  if char_length(pf) < 4 then raise exception 'add something that shows it''s your club'; end if;
  -- asked before: the newer proof counts, and if their link already went out they're back on the list
  if exists (select 1 from club_asks a where a.school_id = s.id and public.name_fold(a.club_name) = public.name_fold(cn) and lower(a.email) = em) then
    update club_asks a set proof = pf, role = rl, sent_at = case when a.sent_at < now() - interval '1 hour' then null else a.sent_at end
      where a.school_id = s.id and public.name_fold(a.club_name) = public.name_fold(cn) and lower(a.email) = em;
    return true;
  end if;
  if (select count(*) from club_asks where lower(email) = em and created_at > now() - interval '1 day') >= 5
     or (select count(*) from club_asks a where a.school_id = s.id and public.name_fold(a.club_name) = public.name_fold(cn) and a.created_at > now() - interval '1 day') >= 5
     or (select count(*) from club_asks where created_at > now() - interval '1 day') >= 200 then
    raise exception 'that''s a lot of requests for one day. try again tomorrow'; end if;
  insert into club_asks (school_id, org_id, club_name, user_id, name, role, email, proof) values (s.id, o.id, cn, me.id, nm, rl, em, pf) on conflict do nothing;
  insert into notifications (user_id, kind, title, body, link)
    select a.user_id, 'org', nm || ' runs ' || cn, rl || ' at ' || s.short_name || ' · look at their proof and send the link', '/club-builder' from admins a;
  return true;
end $$;
revoke all on function public.club_ask(uuid, text, text, text, text, text, text) from public;
grant execute on function public.club_ask(uuid, text, text, text, text, text, text) to anon, authenticated;

create or replace function public.admin_club_asks() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.claim_need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'org_id', a.org_id, 'club', coalesce(o.name, a.club_name), 'listed', a.org_id is not null, 'logo_path', o.logo_path, 'school', s.short_name,
      'name', a.name, 'role', a.role, 'email', a.email, 'proof', a.proof, 'at', a.created_at) order by a.created_at), '[]'::jsonb)
    from club_asks a join schools s on s.id = a.school_id left join orgs o on o.id = a.org_id where a.sent_at is null and (o.id is null or o.unclaimed));
end $$;

-- yes: makes the page if there isn't one, then the link, and hands back what the email needs. no: the request is deleted
create or replace function public.admin_club_ask_yes(ask uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare a club_asks; l jsonb; oid uuid;
begin
  perform public.claim_need_admin();
  select * into a from club_asks where id = ask for update;
  if a.id is null then raise exception 'that request is gone'; end if;
  oid := coalesce(a.org_id, (select x.id from orgs x where x.school_id = a.school_id and public.name_fold(x.name) = public.name_fold(a.club_name) and x.unclaimed and x.status = 'active' limit 1));
  if oid is null then oid := public.admin_club_create(a.school_id, a.club_name); end if;
  l := public.admin_claim_link(oid);
  update club_asks set sent_at = now(), org_id = oid where id = ask;
  return jsonb_build_object('code', l ->> 'code', 'expires_at', l ->> 'expires_at', 'email', a.email, 'name', a.name, 'club', (select name from orgs where id = oid));
end $$;
create or replace function public.admin_club_ask_no(ask uuid) returns void language plpgsql security definer set search_path = public as $$
begin perform public.claim_need_admin(); delete from club_asks where id = ask; end $$;
revoke all on function public.admin_club_asks(), public.admin_club_ask_yes(uuid), public.admin_club_ask_no(uuid) from anon, public;
grant execute on function public.admin_club_asks(), public.admin_club_ask_yes(uuid), public.admin_club_ask_no(uuid) to authenticated;

-- ---------- starting one inside the app: up right away and in review, as before, now with proof ----------
create table if not exists public.org_proofs (org_id uuid primary key references public.orgs(id) on delete cascade, user_id uuid references public.profiles(id) on delete cascade, proof text not null check (char_length(proof) <= 500), at timestamptz not null default now());
alter table public.org_proofs enable row level security;   -- no policies: functions only
create or replace function public.mod_org_proofs() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  return (select coalesce(jsonb_object_agg(r.org_id, jsonb_build_object('proof', r.proof, 'name', p.full_name, 'role', m.title)), '{}'::jsonb)
    from org_proofs r join orgs o on o.id = r.org_id and o.status = 'pending' left join profiles p on p.id = r.user_id left join org_members m on m.org_id = r.org_id and m.user_id = r.user_id where public.mod_ok(o.school_id));
end $$;
revoke all on function public.mod_org_proofs() from anon, public;
grant execute on function public.mod_org_proofs() to authenticated;

-- starting a club with the name of one we list used to take that page over on the spot. it's a request now, like the rest
drop function if exists public.create_org(text, text, text, public.org_kind, public.join_policy, boolean, text, text, uuid);
CREATE OR REPLACE FUNCTION public.create_org(org_name text, org_tagline text DEFAULT NULL::text, org_category text DEFAULT 'interest'::text, org_kind org_kind DEFAULT 'club'::org_kind, org_join join_policy DEFAULT 'open'::join_policy, org_listed boolean DEFAULT true, org_logo text DEFAULT NULL::text, my_title text DEFAULT 'president'::text, my_proof text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  o uuid;
  base text := public.slugify(org_name);
  s text := base;
  i int := 1;
begin
  if not public.is_verified(me) then raise exception 'verification required: running an org needs the check'; end if;
  if org_kind = 'official' and org_logo is null then raise exception 'official orgs need a logo'; end if;
  if (select count(*) from public.orgs where created_by = me and status = 'pending') >= 3 then
    raise exception '3 orgs are waiting on review';
  end if;
  if org_listed and char_length(btrim(coalesce(my_proof, ''))) < 4 then raise exception 'add something that shows it''s your club'; end if;
  if exists (select 1 from public.orgs x where x.school_id = public.my_school() and x.unclaimed and x.status = 'active' and public.name_fold(x.name) = public.name_fold(org_name)) then
    raise exception 'that club is already listed. ask for its page instead'; end if;
    while exists (select 1 from public.orgs where school_id = public.my_school() and slug = s) loop
      i := i + 1; s := base || '-' || i;
    end loop;
    insert into public.orgs (school_id, name, slug, initials, tagline, category, kind, join_policy, listed, logo_path, created_by, status)
    values (public.my_school(), trim(org_name), s, public.initials_of(org_name), org_tagline, org_category, org_kind, org_join,
            org_listed, org_logo, me, (case when org_listed then 'pending' else 'active' end)::public.org_status)
    returning id into o;
  if char_length(btrim(coalesce(my_proof, ''))) >= 4 then insert into public.org_proofs (org_id, user_id, proof) values (o, me, left(btrim(my_proof), 500)); end if;
  insert into public.org_members (org_id, user_id, role, title) values (o, me, 'owner', my_title)
    on conflict (org_id, user_id) do update set role = 'owner', status = 'active', title = excluded.title;
  if not exists (select 1 from public.threads where org_id = o and name = 'general') then
    insert into public.threads (school_id, kind, name, org_id, created_by) values (public.my_school(), 'org_channel', 'general', o, me);
  end if;
  if not exists (select 1 from public.threads where org_id = o and officers_only) then
    insert into public.threads (school_id, kind, name, org_id, officers_only, created_by) values (public.my_school(), 'org_channel', 'officers', o, true, me);
  end if;
  insert into public.thread_members (thread_id, user_id) select id, me from public.threads where org_id = o on conflict do nothing;
  return o;
end $function$;
revoke all on function public.create_org(text, text, text, public.org_kind, public.join_policy, boolean, text, text, text) from anon, public;
grant execute on function public.create_org(text, text, text, public.org_kind, public.join_policy, boolean, text, text, text) to authenticated;

-- ---------- finding a club the way people type it ----------
/** 3: the name starts with it, or its initials are it. 2: the words are all there. 0: no */
create or replace function public.club_hit(q text, n text) returns int language sql immutable set search_path = public as $$
  with a as (select public.name_fold(q) as w, public.name_fold(n) as t),
  b as (select w, t, (select string_agg(left(x, 1), '' order by i) from regexp_split_to_table(t, ' ') with ordinality y(x, i)) as full_,
         (select string_agg(left(x, 1), '' order by i) from regexp_split_to_table(t, ' ') with ordinality y(x, i) where x not in ('of', 'and', 'the', 'at', 'for', 'in', 'a', 'an')) as main from a)
  select case when w = '' then 1
    when t like w || '%' or (w !~ ' ' and char_length(w) >= 2 and (main = w or full_ = w)) then 3
    when w !~ ' ' and char_length(w) >= 3 and (main like w || '%' or full_ like w || '%') then 2
    when t like '%' || w || '%' then 2
    when not exists (select 1 from regexp_split_to_table(w, ' ') x where x not in ('and', 'the', 'of') and t not like '%' || (case when char_length(x) > 3 then regexp_replace(x, 's$', '') else x end) || '%') then 2
    else 0 end from b $$;

CREATE OR REPLACE FUNCTION public.admin_clubs(school uuid, q text DEFAULT NULL::text, state text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.claim_need_admin();
  return (select coalesce(jsonb_agg(x order by (x->>'hit')::int desc, x->>'name_l'), '[]'::jsonb) from (
    select jsonb_build_object('id', o.id, 'name', o.name, 'name_l', lower(o.name), 'hit', public.club_hit(q, o.name), 'slug', o.slug, 'logo_path', o.logo_path, 'color', o.color, 'initials', o.initials, 'about', o.about, 'tagline', o.tagline,
      'category', o.category, 'made_by_rally', o.made_by_rally,
      'events', (select count(*) from events e where e.org_id = o.id and e.status = 'scheduled' and e.starts_at > now() - interval '1 day'),
      'state', case when not o.unclaimed then 'claimed' when l.id is not null then 'sent' else 'unclaimed' end,
      'link', case when o.unclaimed and l.id is not null then jsonb_build_object('code', l.code, 'expires_at', l.expires_at, 'created_at', l.created_at) end,
      'owner', case when not o.unclaimed then (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'email', p.school_email, 'at', coalesce(o.claimed_at, m.joined_at), 'by_link', o.claimed_by = p.id)
                 from org_members m join profiles p on p.id = m.user_id where m.org_id = o.id and m.role = 'owner' and m.status = 'active' order by m.joined_at limit 1) end) x
    from orgs o
    left join lateral (select * from org_claim_links c where c.org_id = o.id and c.used_at is null and c.revoked_at is null and c.expires_at > now() order by c.created_at desc limit 1) l on true
    where o.school_id = school and o.status = 'active' and o.slug not like 'demo-%' and (trim(coalesce(q, '')) = '' or public.club_hit(q, o.name) > 0)
      and (admin_clubs.state is null or admin_clubs.state = case when not o.unclaimed then 'claimed' when l.id is not null then 'sent' else 'unclaimed' end)
    order by lower(o.name) limit 1500) s);
end $function$;
