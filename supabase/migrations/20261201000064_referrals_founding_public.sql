-- Everyone gets a personal "bring Rally to your school" link; we count who brought whom, per person and per school.
-- When a school opens, the person who started its list and its top referrers become founding members.
-- Clubs and event votes get public pages like events already have.

-- the people who get the founding member badge when their school opens
create table public.founding_members (
  email      text primary key,
  school_key text not null,
  reason     text not null check (reason in ('first', 'referrer', 'rep')),
  created_at timestamptz not null default now()
);
alter table public.founding_members enable row level security;

-- ---------- personal links ----------
create or replace function public.new_ref_code() returns text
language sql volatile as $$ select substr(replace(gen_random_uuid()::text, '-', ''), 1, 8) $$;

alter table public.waitlist add column ref_code text unique default public.new_ref_code();
alter table public.waitlist add column referred_by text;                  -- the code of whoever's link they came in on
alter table public.waitlist add column notified_at timestamptz;           -- told that their school opened
create index on public.waitlist (referred_by) where referred_by is not null;
update public.waitlist set ref_code = public.new_ref_code() where ref_code is null;

alter table public.profiles add column ref_code text unique;
alter table public.profiles add column referred_by text;
alter table public.profiles add column founding boolean not null default false;
create index on public.profiles (referred_by) where referred_by is not null;

-- whose link a code is, and the school their list is for (for the landing page: "47 students at Cornell are waiting")
create or replace function public.ref_info(code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select jsonb_build_object('key', w.school_key, 'name', w.school_name, 'count', (select count(*) from public.waitlist x where x.school_key = w.school_key), 'open', false)
       from public.waitlist w where w.ref_code = lower(code)),
    (select jsonb_build_object('key', null, 'name', s.name, 'short', s.short_name, 'count', null, 'open', true)
       from public.profiles p join public.schools s on s.id = p.school_id where p.ref_code = lower(code)),
    '{}'::jsonb)
$$;

-- the signed-in student's own link and how many people came in on it
create or replace function public.my_referrals() returns jsonb
language plpgsql security definer set search_path = public as $$
declare code text;
begin
  select ref_code into code from public.profiles where id = auth.uid();
  if code is null then
    code := public.new_ref_code();
    perform set_config('rally.bypass', 'on', true);
    update public.profiles set ref_code = code where id = auth.uid();
  end if;
  return jsonb_build_object('code', code,
    'joined', (select count(*) from public.profiles where referred_by = code),
    'waiting', (select count(*) from public.waitlist where referred_by = code));
end $$;

-- a new student who arrived on someone's link: remember it once
create or replace function public.claim_referral(code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if code is null or btrim(code) = '' then return; end if;
  if not exists (select 1 from public.profiles where ref_code = lower(code) union all select 1 from public.waitlist where ref_code = lower(code)) then return; end if;
  perform set_config('rally.bypass', 'on', true);
  update public.profiles set referred_by = lower(code) where id = auth.uid() and referred_by is null and coalesce(ref_code, '') <> lower(code)
    and created_at > now() - interval '7 days';
end $$;

-- join takes a referrer's code (or a plain tag like a school key) and hands back this person's own link
create or replace function public.join_waitlist(e text, nm text default null, r text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st jsonb := public.email_check(e); em text := lower(btrim(e)); k text; name_ text; n int; pos int; ref_by text; me public.waitlist;
begin
  if em !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'that doesn''t look like an email'; end if;
  if st ->> 'state' <> 'waitlist' then raise exception 'use your school email to join your school''s list'; end if;
  k := st ->> 'key';
  name_ := coalesce(st ->> 'name', nullif(btrim(coalesce(nm, '')), ''));
  if name_ is null or char_length(name_) < 2 then raise exception 'what''s your school called?'; end if;
  select x.code into ref_by from (
    select ref_code as code from public.waitlist where ref_code = lower(btrim(coalesce(r, '')))
    union all select ref_code from public.profiles where ref_code = lower(btrim(coalesce(r, '')))) x limit 1;
  insert into public.waitlist (email, domain, school_key, school_name, ref, referred_by)
    values (em, public.email_domain_of(em), k, left(name_, 120), case when ref_by is null then nullif(left(btrim(coalesce(r, '')), 40), '') end, ref_by)
    on conflict (email) do nothing;
  select * into me from public.waitlist where email = em;
  select count(*) into n from public.waitlist where school_key = k;
  select count(*) into pos from public.waitlist where school_key = k and created_at <= me.created_at;
  return jsonb_build_object('key', k, 'name', me.school_name, 'count', n, 'position', pos, 'code', me.ref_code,
    'brought', (select count(*) from public.waitlist where referred_by = me.ref_code));
end $$;

-- a returning visitor on this phone: their place, their link, how many they've brought
create or replace function public.waitlist_me(e text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('key', w.school_key, 'name', w.school_name, 'code', w.ref_code, 'rep', w.rep,
    'count', (select count(*) from public.waitlist x where x.school_key = w.school_key),
    'position', (select count(*) from public.waitlist x where x.school_key = w.school_key and x.created_at <= w.created_at),
    'brought', (select count(*) from public.waitlist x where x.referred_by = w.ref_code))
  from public.waitlist w where w.email = lower(btrim(e))
$$;

-- ---------- admin: who's who on a list ----------
drop function if exists public.waitlist_people(text);
create or replace function public.waitlist_people(k text) returns table (email text, created_at timestamptz, shares int, rep boolean, rep_note text, ref text, brought int, first boolean, founding boolean)
language sql stable security definer set search_path = public as $$
  with l as (select w.*, (select count(*)::int from public.waitlist x where x.referred_by = w.ref_code) as brought,
                    row_number() over (order by w.created_at) = 1 as first
               from public.waitlist w where w.school_key = lower(k))
  select l.email, l.created_at, l.shares, l.rep, l.rep_note, l.ref, l.brought, l.first,
         exists (select 1 from public.founding_members f where f.email = l.email)
    from l where public.is_admin()
   order by l.first desc, l.rep desc, l.brought desc, l.created_at
$$;

create or replace function public.waitlist_admin() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() then '[]'::jsonb else coalesce((select jsonb_agg(x order by x.count desc, x.last desc) from (
    select w.school_key as key, max(w.school_name) as name, count(*)::int as count,
           count(*) filter (where w.rep)::int as reps, sum(w.shares)::int as shares,
           count(*) filter (where w.referred_by is not null)::int as referred,
           count(*) filter (where w.created_at > now() - interval '7 days')::int as week,
           max(w.created_at) as last, min(w.created_at) as first,
           exists (select 1 from public.schools s, public.edu_domains d where d.school_key = w.school_key and d.domain = any (s.email_domains)) as open,
           count(*) filter (where w.notified_at is null)::int as unnotified
      from public.waitlist w group by w.school_key) x), '[]'::jsonb) end
$$;

-- ---------- founding members ----------

-- the person who started the list, the top five who brought others, and anyone the admin marks
create or replace function public.mark_founding(k text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.founding_members (email, school_key, reason)
    select email, school_key, 'first' from public.waitlist where school_key = lower(k) order by created_at limit 1
  on conflict do nothing;
  insert into public.founding_members (email, school_key, reason)
    select w.email, w.school_key, 'referrer' from public.waitlist w
     where w.school_key = lower(k) and (select count(*) from public.waitlist x where x.referred_by = w.ref_code) > 0
     order by (select count(*) from public.waitlist x where x.referred_by = w.ref_code) desc, w.created_at limit 5
  on conflict do nothing;
  perform set_config('rally.bypass', 'on', true);
  update public.profiles p set founding = true from public.founding_members f where lower(p.school_email) = f.email and not p.founding;
  select count(*) into n from public.founding_members where school_key = lower(k);
  return n;
end $$;

create or replace function public.make_founding(e text, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
declare w public.waitlist;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into w from public.waitlist where email = lower(btrim(e));
  if not found then raise exception 'not on a list'; end if;
  if on_ then insert into public.founding_members (email, school_key, reason) values (w.email, w.school_key, 'rep') on conflict do nothing;
  else delete from public.founding_members where email = w.email; end if;
  perform set_config('rally.bypass', 'on', true);
  update public.profiles set founding = on_ where lower(school_email) = w.email;
end $$;

-- a founding member who signs up later gets the badge, and someone who came in on a link keeps that link
create or replace function public.profile_from_waitlist() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.founding_members where email = lower(new.school_email)) then new.founding := true; end if;
  if new.referred_by is null then select referred_by into new.referred_by from public.waitlist where email = lower(new.school_email); end if;
  return new;
end $$;
drop trigger if exists profiles_from_waitlist on public.profiles;
create trigger profiles_from_waitlist before insert on public.profiles for each row execute function public.profile_from_waitlist();

-- opening a school now also picks its founding members
create or replace function public.launch_school(k text, nm text, short_ text, city_ text default null, la double precision default null, ln double precision default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid; doms text[];
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select array_agg(domain) into doms from public.edu_domains where school_key = lower(k);
  if doms is null then doms := array[lower(k)]; end if;
  if exists (select 1 from public.schools s where s.email_domains && doms) then raise exception 'that school is already open'; end if;
  insert into public.schools (name, short_name, email_domains, city, lat, lng)
    values (btrim(nm), btrim(short_), doms, nullif(btrim(coalesce(city_, '')), ''), la, ln) returning id into sid;
  perform public.mark_founding(k);
  return sid;
end $$;

-- the people still to tell, for the email sender (admins only), and marking them told
create or replace function public.waitlist_to_notify(k text) returns table (email text, school_name text)
language sql stable security definer set search_path = public as $$
  select w.email, w.school_name from public.waitlist w where public.is_admin() and w.school_key = lower(k) and w.notified_at is null order by w.created_at
$$;
create or replace function public.waitlist_mark_notified(k text, emails text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.waitlist set notified_at = now() where school_key = lower(k) and email = any (emails);
end $$;

-- ---------- public pages ----------
create or replace function public.public_org(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', g.id, 'name', g.name, 'tagline', g.tagline, 'about', g.about, 'category', g.category, 'logo_path', g.logo_path,
    'color', g.color, 'banner_path', g.page ->> 'banner_path', 'school', s.short_name, 'school_name', s.name,
    'members', (select count(*) from public.org_members m where m.org_id = g.id),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'location_name', e.location_name, 'cover_path', e.cover_path) order by e.starts_at)
       from (select * from public.events e where e.org_id = g.id and e.visibility = 'campus' and e.status in ('scheduled', 'live') and e.starts_at > now() - interval '3 hours'
               and (e.publish_at is null or e.publish_at <= now()) order by e.starts_at limit 6) e), '[]'::jsonb))
  from public.orgs g join public.schools s on s.id = g.school_id
  where g.id = o and g.status = 'active' and g.listed
$$;

-- an event's vote, for a share link: the question and the choices, never who voted
create or replace function public.public_vote(e uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('event_id', ev.id, 'event', ev.title, 'question', v.question, 'options', to_jsonb(v.options), 'open', v.open, 'school', s.short_name,
    'votes', (select count(*) from public.live_ballots b where b.vote_id = v.id))
  from public.live_votes v join public.events ev on ev.id = v.event_id join public.schools s on s.id = ev.school_id
  where v.event_id = e and ev.visibility = 'campus' and ev.status in ('scheduled', 'live')
  order by v.created_at desc limit 1
$$;

revoke all on function public.ref_info(text), public.my_referrals(), public.claim_referral(text), public.waitlist_me(text), public.waitlist_people(text),
  public.mark_founding(text), public.make_founding(text, boolean), public.waitlist_to_notify(text), public.waitlist_mark_notified(text, text[]),
  public.public_org(uuid), public.public_vote(uuid), public.new_ref_code() from public;
grant execute on function public.ref_info(text), public.waitlist_me(text), public.public_org(uuid), public.public_vote(uuid), public.join_waitlist(text, text, text) to anon, authenticated;
grant execute on function public.my_referrals(), public.claim_referral(text), public.waitlist_people(text), public.make_founding(text, boolean),
  public.waitlist_to_notify(text), public.waitlist_mark_notified(text, text[]) to authenticated;
revoke all on function public.mark_founding(text) from authenticated;

-- the founding member badge shows on profiles
create or replace view public.profile_cards with (security_invoker = true) as
  select p.id, p.school_id,
         case when f.hide_name and p.id <> auth.uid() then 'Rally member' else p.full_name end as full_name,
         case when f.hide_photo and p.id <> auth.uid() then null else p.avatar_path end as avatar_path,
         p.class_year,
         case when (p.privacy ->> 'major')::boolean and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) then null else p.major end as major,
         p.pronouns, p.bio,
         case when (p.privacy ->> 'hometown')::boolean and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) then null else p.hometown end as hometown,
         p.verified, p.role,
         case when (p.privacy ->> 'interests')::boolean and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) then '{}'::text[] else p.interests end as interests,
         case when f.hide_photo and p.id <> auth.uid() then null else p.banner_path end as banner_path,
         coalesce((p.privacy ->> 'orgs')::boolean, false) and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) as orgs_hidden,
         p.founding
  from public.profiles p left join public.profile_flags f on f.user_id = p.id;

-- every campus on Rally and how many students, plus the lists filling up, for the public "where rally is" page.
-- A campus shows its count once it has 25 people; smaller ones say "just opened".
create or replace function public.public_communities() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'open', coalesce((select jsonb_agg(x order by x.people desc, x.name) from (
      select s.short_name as short, s.name, s.city, s.created_at,
             (select count(*)::int from public.profiles p where p.school_id = s.id and p.school_email not like 'demo.%' and p.deleted_at is null and p.onboarded) as people,
             (select count(*)::int from public.orgs o where o.school_id = s.id and o.status = 'active' and o.listed and coalesce(o.slug, '') not like 'demo-%') as orgs
        from public.schools s) x), '[]'::jsonb),
    'waiting', coalesce((select jsonb_agg(y order by y.count desc) from (
      select max(w.school_name) as name, w.school_key as key, count(*)::int as count from public.waitlist w
       where not exists (select 1 from public.schools s, public.edu_domains d where d.school_key = w.school_key and d.domain = any (s.email_domains))
       group by w.school_key order by count(*) desc limit 30) y), '[]'::jsonb),
    'students', (select count(*)::int from public.profiles p where p.school_email not like 'demo.%' and p.deleted_at is null and p.onboarded),
    'waiting_total', (select count(*)::int from public.waitlist))
$$;
grant execute on function public.public_communities() to anon, authenticated;
