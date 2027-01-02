-- 1. What's unlocked follows the school you're looking at, not the one on your account. Rally's team switched into Rally U
--    were still getting RPI's answer, so buttons that belong to unlocks came and went there.
-- 2. "I run this club" takes a screenshot like the RA check does, and the team approves it right in the app: the club is
--    theirs on the spot, with no link to send. (Somebody asking from the website has no account yet: they still get the link.)
-- 3. A claim link shows the real page.
-- 4. Somebody on the team who owns a club at one school and is looking at another still sees it as theirs.
-- 5. Samples for every campus category on Rally U. Migration 365 put them at RPI, where the sample people no longer live,
--    so it added nothing.
CREATE OR REPLACE FUNCTION public.my_unlocks()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select public.my_school() as school_id, p.created_at from profiles p where p.id = auth.uid()),
       sc as (select s.id, coalesce(s.short_name, s.name) as name, coalesce(s.hidden, false) as immune from schools s, me where s.id = me.school_id)
  select jsonb_build_object(
    'school', (select name from sc),
    'school_id', (select id from sc),
    'immune', coalesce((select immune from sc), true),
    'joined_at', (select created_at from me),
    'steps', (select coalesce(jsonb_agg(jsonb_build_object('key', m.unlocks, 'label', m.label, 'kind', m.kind, 'goal', m.goal,
                 'on', coalesce((select immune from sc), true) or st.reached_at is not null,
                 'at', st.reached_at) order by m.position), '[]'::jsonb)
              from school_milestones m left join school_milestone_state st on st.key = m.key and st.school_id = (select id from sc)
              where m.unlocks in ('drop', 'people', 'tasks', 'campus')))
$function$
;

alter table public.club_asks add column if not exists proof_path text check (char_length(proof_path) <= 300);
alter table public.club_asks drop constraint if exists club_asks_proof_check;
alter table public.club_asks add constraint club_asks_proof_check check (char_length(proof) <= 500 and (char_length(proof) >= 4 or proof_path is not null));
drop function if exists public.club_ask(uuid, text, text, text, text, text, text);
CREATE OR REPLACE FUNCTION public.club_ask(org uuid DEFAULT NULL::uuid, club text DEFAULT NULL::text, short text DEFAULT NULL::text, name_ text DEFAULT NULL::text, role_ text DEFAULT NULL::text, email_ text DEFAULT NULL::text, proof_ text DEFAULT NULL::text, photo_ text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o orgs; s schools; me profiles; nm text; em text; cn text := regexp_replace(btrim(coalesce(club, '')), '\s+', ' ', 'g');
  rl text := left(btrim(coalesce(role_, '')), 60); pf text := left(btrim(coalesce(proof_, '')), 500); ph text := nullif(btrim(coalesce(photo_, '')), '');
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
  -- a screenshot is only ever one they put in their own folder
  if ph is not null and (me.id is null or ph not like me.id::text || '/%' or char_length(ph) > 300) then raise exception 'that screenshot didn''t upload. try again'; end if;
  if char_length(pf) < 4 and ph is null then raise exception 'add something that shows it''s your club'; end if;
  -- asked before: the newer proof counts, and if their link already went out they're back on the list
  if exists (select 1 from club_asks a where a.school_id = s.id and public.name_fold(a.club_name) = public.name_fold(cn) and lower(a.email) = em) then
    update club_asks a set proof = pf, proof_path = coalesce(ph, a.proof_path), user_id = coalesce(a.user_id, me.id), role = rl, sent_at = case when a.sent_at < now() - interval '1 hour' then null else a.sent_at end
      where a.school_id = s.id and public.name_fold(a.club_name) = public.name_fold(cn) and lower(a.email) = em;
    return true;
  end if;
  if (select count(*) from club_asks where lower(email) = em and created_at > now() - interval '1 day') >= 5
     or (select count(*) from club_asks a where a.school_id = s.id and public.name_fold(a.club_name) = public.name_fold(cn) and a.created_at > now() - interval '1 day') >= 5
     or (select count(*) from club_asks where created_at > now() - interval '1 day') >= 200 then
    raise exception 'that''s a lot of requests for one day. try again tomorrow'; end if;
  insert into club_asks (school_id, org_id, club_name, user_id, name, role, email, proof, proof_path) values (s.id, o.id, cn, me.id, nm, rl, em, pf, ph) on conflict do nothing;
  insert into notifications (user_id, kind, title, body, link)
    select a.user_id, 'org', nm || ' runs ' || cn, rl || ' at ' || s.short_name || ' · look at their proof and approve it', '/admin?tab=todo' from admins a;
  return true;
end $function$
;
revoke all on function public.club_ask(uuid, text, text, text, text, text, text, text) from public;
grant execute on function public.club_ask(uuid, text, text, text, text, text, text, text) to anon, authenticated;
CREATE OR REPLACE FUNCTION public.admin_club_asks()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.claim_need_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'org_id', a.org_id, 'club', coalesce(o.name, a.club_name), 'listed', a.org_id is not null, 'logo_path', o.logo_path, 'school', s.short_name,
      'name', a.name, 'role', a.role, 'email', a.email, 'proof', a.proof, 'proof_path', a.proof_path, 'account', a.user_id is not null, 'at', a.created_at) order by a.created_at), '[]'::jsonb)
    from club_asks a join schools s on s.id = a.school_id left join orgs o on o.id = a.org_id where a.sent_at is null and (o.id is null or o.unclaimed));
end $function$
;

/** a club's first two chats, if it has none: a page the team made from the directory never got any */
create or replace function public.org_first_chats(o uuid, who uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from threads where org_id = o and kind = 'org_channel' and not officers_only) then
    insert into threads (school_id, kind, name, org_id, created_by) select school_id, 'org_channel', 'general', id, who from orgs where id = o; end if;
  if not exists (select 1 from threads where org_id = o and officers_only) then
    insert into threads (school_id, kind, name, org_id, officers_only, created_by) select school_id, 'org_channel', 'officers', id, true, who from orgs where id = o; end if;
end $$;
revoke all on function public.org_first_chats(uuid, uuid) from public, anon, authenticated;

/** Yes to somebody who has an account: the page is made if there isn't one, and it's theirs. */
create or replace function public.admin_club_ask_approve(ask uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare a club_asks; o orgs; p profiles; oid uuid;
begin
  perform public.claim_need_admin();
  select * into a from club_asks where id = ask for update;
  if a.id is null then raise exception 'that request is gone'; end if;
  if a.sent_at is not null then raise exception 'that one was already answered'; end if;
  select * into p from profiles where id = a.user_id and deleted_at is null;
  if p.id is null then raise exception 'they don''t have an account yet. send them the link'; end if;
  if p.school_id is distinct from a.school_id then raise exception 'they''re at another school'; end if;
  if p.suspended_at is not null then raise exception 'their account is paused'; end if;
  oid := coalesce(a.org_id, (select x.id from orgs x where x.school_id = a.school_id and public.name_fold(x.name) = public.name_fold(a.club_name) and x.status = 'active' order by x.unclaimed desc limit 1));
  if oid is null then oid := public.admin_club_create(a.school_id, a.club_name); end if;
  select * into o from orgs where id = oid for update;
  if not o.unclaimed then raise exception '% already has someone running it', o.name; end if;
  perform set_config('rally.bypass', 'on', true);
  perform set_config('rally.claim_ok', 'on', true);
  insert into org_members (org_id, user_id, role, title, status) values (o.id, p.id, 'owner', left(a.role, 40), 'active')
    on conflict (org_id, user_id) do update set role = 'owner', title = coalesce(org_members.title, excluded.title), status = 'active';
  perform public.org_first_chats(o.id, p.id);
  insert into thread_members (thread_id, user_id) select t.id, p.id from threads t where t.org_id = o.id on conflict do nothing;
  update orgs set unclaimed = false, claimed_by = p.id, claimed_at = now(), created_by = coalesce(created_by, p.id) where id = o.id;
  -- a link that was out for this club stops working: it has its owner now
  update org_claim_links set revoked_at = now() where org_id = o.id and used_at is null and revoked_at is null;
  perform set_config('rally.claim_ok', 'off', true);
  update club_asks set sent_at = now(), org_id = o.id where id = a.id;
  insert into notifications (user_id, kind, title, body, link) values (p.id, 'org_invite', o.name || ' is yours', 'edit the page, post events and invite your e-board.', '/org/' || o.id);
  return o.id;
end $$;
revoke all on function public.admin_club_ask_approve(uuid) from anon, public;
grant execute on function public.admin_club_ask_approve(uuid) to authenticated;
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
    'org', jsonb_build_object('id', o.id, 'name', o.name, 'slug', o.slug, 'tagline', o.tagline, 'about', o.about, 'logo_path', o.logo_path, 'color', o.color, 'initials', o.initials, 'category', o.category, 'page', o.page,
      'school', (select short_name from schools where id = o.school_id), 'school_id', o.school_id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'location_name', e.location_name, 'cover_path', e.cover_path) order by e.starts_at), '[]'::jsonb)
      from (select * from events e where e.org_id = o.id and e.status = 'scheduled' and e.starts_at > now() - interval '3 hours' order by e.starts_at limit 6) e),
    'same_school', auth.uid() is not null and (select school_id from profiles where id = auth.uid()) = o.school_id,
    'not_you', auth.uid() is not null and not public.page_ok(o.id, null, auth.uid()),
    'signed_in', auth.uid() is not null);
end $function$
;

-- a club at a school you're not looking at right now comes with its people too, so its owner isn't offered "join"
CREATE OR REPLACE FUNCTION public.admin_club_page(o uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r jsonb;
begin
  perform public.claim_need_admin();
  select to_jsonb(x) || jsonb_build_object('member_count', (select count(*) from org_members m where m.org_id = x.id and m.status = 'active'),
      'school_short', (select s.short_name from schools s where s.id = x.school_id)) into r from orgs x where x.id = o;
  if r is null then raise exception 'that club is gone'; end if;
  return jsonb_build_object('org', r, 'members', coalesce((select jsonb_agg(jsonb_build_object('role', m.role, 'title', m.title, 'status', m.status, 'notify_mode', m.notify_mode,
        'user', jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'major', p.major, 'class_year', p.class_year))) from org_members m join profiles p on p.id = m.user_id
        where m.org_id = o and m.status = 'active' and p.deleted_at is null), '[]'::jsonb), 'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.starts_at) from
    (select * from events where org_id = o and starts_at >= now() - interval '60 days' order by starts_at limit 60) e), '[]'::jsonb));
end $function$
;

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
  perform public.org_first_chats(o.id, me);
  insert into thread_members (thread_id, user_id) select t.id, me from threads t where t.org_id = o.id on conflict do nothing;
  update orgs set unclaimed = false, claimed_by = me, claimed_at = now(), created_by = coalesce(created_by, me) where id = o.id;
  update org_claim_links set used_by = me, used_at = now() where id = l.id;
  perform set_config('rally.claim_ok', 'off', true);
  -- somebody on the team looking at another school goes back to their own, where the club is: it's in "my orgs" there
  update profiles set view_school_id = null where id = me and view_school_id is not null;
  insert into notifications (user_id, kind, title, body, link) values (me, 'org_invite', o.name || ' is yours', 'edit the page, post events and invite your e-board.', '/org/' || o.id);
  return o.id;
end $function$
;

do $$
declare sch uuid; ppl uuid[]; b text := 'https://rallyu.app/demo/'; base timestamptz := date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York'; pid uuid; r record;
begin
  select id into sch from public.schools where name = 'Rally University' and hidden;
  select array_agg(id order by school_email) into ppl from public.profiles where school_id = sch and school_email like 'demo.%' and deleted_at is null;
  if sch is null or coalesce(cardinality(ppl), 0) < 12 then return; end if;
  perform set_config('rally.bypass', 'on', true);

  insert into public.events (school_id, host_user_id, created_by, title, description, starts_at, ends_at, location_name, cover_path)
  select sch, ppl[n], ppl[n], t, d, base + make_interval(days => dy, hours => h), base + make_interval(days => dy, hours => h + 2), w, b || c
    from (values (1, 'snow day soccer', 'boots on, no skill needed. we play until we can''t feel our feet', 4, 15, 'the ''86 field', 'ev/soccer2.jpg'),
      (2, 'board games and hot chocolate', 'bring a game if you have a good one', 3, 19, 'the common room', 'ev/boardgames2.jpg'),
      (3, 'sunrise hike', 'carpool at 6. back in time for brunch', 8, 6, 'the front steps', 'ev/hike2.jpg'),
      (4, 'open mic', 'five minutes each. songs, jokes, whatever you have', 10, 20, 'the cafe', 'ev/mic2.jpg'),
      (5, 'pancakes at midnight', 'first week is over. we have a griddle', 12, 23, 'the quad', 'ev/pancakes.jpg'),
      (6, 'night run', 'easy three miles, lights on', 15, 20, 'the gym doors', 'ev/nightrun.jpg')) as v(n, t, d, dy, h, w, c)
   where not exists (select 1 from public.events e where e.title = v.t and e.school_id = sch and e.starts_at > now());

  insert into public.tasks (school_id, poster_id, title, details, kind, pay_cents, location_name, due_at, est_minutes, paid_held, photo_paths)
  select sch, ppl[n], t, d, 'service', p, w, base + make_interval(days => dy, hours => h), m, true, case when c is null then '{}'::text[] else array[b || c] end
    from (values (7, 'dig my car out', 'it''s the grey one by the corner. shovel''s on the porch', 2500, '15th St', 9, 12, 30, null),
      (8, 'help me carry a couch up two floors', 'two people would be perfect', 3000, 'Sage Ave', 11, 16, 30, null),
      (9, 'photos for my linkedin', 'twenty minutes outside, one nice shirt', 2000, 'the library', 14, 14, 20, 'ev/photog.jpg'),
      (10, 'bring me a coffee during lab', 'large, oat milk, i will love you forever', 800, 'the lab', 7, 10, 15, 'ev/coffee.jpg')) as v(n, t, d, p, w, dy, h, m, c)
   where not exists (select 1 from public.tasks x where x.title = v.t and x.school_id = sch and x.status = 'open' and x.due_at > now());

  insert into public.services (school_id, provider_id, title, description, category, price_cents, duration_min, location_name, photo_paths)
  select sch, ppl[n], t, d, k, p, m, w, case when c is null then '{}'::text[] else array[b || c] end
    from (values (2, 'calc and physics help', 'i TA''d both. we go over your homework until it makes sense.', 'tutoring', 2000, 60, 'the library', 'ev/circuit.jpg'),
      (6, 'haircuts in my kitchen', 'fades, trims and fixing what you did yourself.', 'hair', 1800, 40, 'College Ave', null),
      (11, 'laptop and phone fixes', 'screens, batteries, slow laptops. no fix, no charge.', 'tech', 2500, 45, 'the union', 'ev/hack2.jpg'),
      (12, 'moving help with a van', 'me, a friend and a van. an hour covers most rooms.', 'moving', 4000, 60, null, null)) as v(n, t, d, k, p, m, w, c)
   where not exists (select 1 from public.services x where x.title = v.t and x.school_id = sch);

  for r in select * from (values ('the corner cafe', 'coffee', 'College Ave', 'quiet until noon, and the outlets work', 'coffee shop', 'ev/coffee.jpg', array['study for three hours', 'get the maple latte'], 1),
      ('ridge trail', 'outdoors', 'ten minutes by car', 'forty minutes up, and you can see the whole valley', 'hike', 'ev/trail.jpg', array['go up for sunset', 'bring a thermos'], 2),
      ('the river walk', 'outdoors', 'downtown', 'flat, pretty, and good for thinking', 'walk', 'river.jpg', array['walk it end to end'], 3),
      ('night market street', 'food', 'downtown', 'four food stands and somebody always has a guitar', 'street food', 'street.jpg', array['split three things', 'go hungry'], 4),
      ('the slice shop', 'food', 'College Ave', 'open past the point you should be awake', 'pizza', 'cheesecake.jpg', array['late night slice'], 5),
      ('pickleball courts', 'fitness', 'behind the gym', 'free, and there are paddles in the bin', 'courts', 'ev/pickleball.jpg', array['play winners'], 6)) as v(nm, cat, ar, bl, kd, pic, acts, rk)
  loop
    if exists (select 1 from public.places p where p.school_id = sch and p.name = r.nm) then continue; end if;
    insert into public.places (school_id, name, category, area, blurb, kind_label, image_path, rank, added_by) values (sch, r.nm, r.cat, r.ar, r.bl, r.kd, b || r.pic, r.rk, ppl[3]) returning id into pid;
    insert into public.place_acts (place_id, label, sample_up, created_by) select pid, a, 14 - r.rk, ppl[4] from unnest(r.acts) a;
  end loop;

  insert into public.listings (school_id, seller_id, kind, title, description, price_cents, category, photo_paths, location_name, available_from, available_to)
  select sch, ppl[n], k, t, d, p, g, case when c is null then '{}'::text[] else array[b || c] end, w, f, u
    from (values (5, 'sublet', 'sunny room in a 3 bed', 'two quiet roommates and a cat. heat''s included.', 65000, 'room', 'street.jpg', '8th St', current_date + 10, current_date + 140),
      (8, 'sublet', 'studio by campus', 'five minutes to class. furnished.', 90000, 'apartment', 'leaves.jpg', 'Sage Ave', current_date + 20, current_date + 200),
      (9, 'item', 'desk lamp', 'works perfectly, i just have two', 1000, 'furniture', null, 'north hall', null::date, null::date),
      (10, 'item', 'snowboard, 152cm', 'two seasons old, bindings on it', 12000, 'other', 'ev/snowboard2.jpg', 'College Ave', null, null)) as v(n, k, t, d, p, g, c, w, f, u)
   where not exists (select 1 from public.listings x where x.title = v.t and x.school_id = sch);

  insert into public.creators (user_id, active, kind, handle, bio, price, area, media)
  select ppl[n], true, k, h, bi, pr, 'on campus', jsonb_build_array(jsonb_build_object('kind', 'photo', 'path', b || c1), jsonb_build_object('kind', 'photo', 'path', b || c2))
    from (values (9, 'photographer', 'sample.lens', 'grad photos, formals and club events. edits back in a week.', '$60 / hour', 'sunset.jpg', 'peoples.jpg'),
      (10, 'dj', 'sample.decks', 'house shows and formals. open format.', '$150 / night', 'concert.jpg', 'ev/dance2.jpg'),
      (11, 'band', 'sample.band', 'four of us, covers and originals, our own speakers.', '$200 / show', 'ev/mic2.jpg', 'ev/choir2.jpg')) as v(n, k, h, bi, pr, c1, c2)
   where (select count(*) from public.creators c join public.profiles p on p.id = c.user_id where p.school_id = sch and c.active) < 3
  on conflict do nothing;

  insert into public.opportunities (school_id, posted_by, kind, title, who, description, pay, closes_at)
  select sch, ppl[n], k, t, w, d, p, current_date + dd
    from (values (1, 'research', 'robotics lab assistant', 'the robotics lab', 'a few hours a week building and breaking things. no experience needed.', '$16 / hour', 30),
      (2, 'job', 'front desk, evenings', 'the library', 'check people in, do your homework.', '$15 / hour', 21),
      (3, 'volunteer', 'saturday food pantry', 'the community pantry', 'pack boxes from 10 to 12. bring a friend.', null, 60)) as v(n, k, t, w, d, p, dd)
   where not exists (select 1 from public.opportunities x where x.title = v.t and x.school_id = sch and x.closes_at >= current_date);

  insert into public.wishes (school_id, author_id, title, body, category)
  select sch, ppl[n], t, d, k
    from (values (4, 'later dining hall hours', 'practice ends at 9. everything closes at 8.', 'food'),
      (5, 'more outlets in the library', 'people are sitting on the floor by the one that works', 'academics'),
      (6, 'a shuttle on weekends', 'just one. every hour. please', 'getting around')) as v(n, t, d, k)
   where not exists (select 1 from public.wishes x where x.title = v.t and x.school_id = sch);
end $$;

-- a club's owner can change its name
CREATE OR REPLACE FUNCTION public.org_top_save(o uuid, patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare adm boolean := public.is_admin() and exists (select 1 from orgs where id = o and unclaimed);
begin
  if not adm and not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  -- its owner can rename it too (it used to be locked the moment somebody claimed it), just not to a club that's already here
  if patch ? 'name' and not adm then
    if not exists (select 1 from org_members m where m.org_id = o and m.user_id = auth.uid() and m.role = 'owner' and m.status = 'active') then patch := patch - 'name';
    elsif exists (select 1 from orgs x, orgs me where me.id = o and x.school_id = me.school_id and x.id <> o and x.status <> 'suspended' and public.name_fold(x.name) = public.name_fold(patch ->> 'name')) then
      raise exception 'there''s already a club called % here', btrim(patch ->> 'name'); end if;
  end if;
  perform set_config('rally.bypass', 'on', true);
  update orgs set
    name = case when char_length(btrim(coalesce(patch ->> 'name', ''))) between 2 and 60 then btrim(patch ->> 'name') else name end,
    logo_path = case when patch ? 'logo_path' then nullif(patch ->> 'logo_path', '') else logo_path end,
    category = case when patch ->> 'category' in ('interest', 'pro', 'culture', 'arts', 'tech', 'sports', 'service', 'greek', 'gov') then patch ->> 'category' else category end
  where id = o;
end $function$
;

-- the showcase moves to Rally U: the every-card African Students Association page was built on RPI's real club. Rally U gets its own
-- copy, owned by whoever on the team claimed it, and RPI's goes back to how it was: unclaimed, with its directory words
do $$
declare demo uuid; src public.orgs; dst uuid; d jsonb; pg jsonb; own uuid;
begin
  select id into demo from public.schools where name = 'Rally University' and hidden;
  select o.* into src from public.orgs o join public.schools s on s.id = o.school_id where o.name = 'African Students Association' and 'rpi.edu' = any (s.email_domains) order by o.created_at limit 1;
  if demo is null or src.id is null then return; end if;
  select draft into d from public.page_drafts where kind = 'org' and id = src.id;
  pg := case when src.page::text like '%"show0%' then src.page when (d -> 'page')::text like '%"show0%' then d -> 'page' end;
  if pg is null then return; end if;
  perform set_config('rally.bypass', 'on', true);
  perform set_config('rally.claim_ok', 'on', true);
  select a.user_id into own from public.admins a where a.user_id = src.claimed_by;
  select id into dst from public.orgs where school_id = demo and name = src.name;
  if dst is null then
    insert into public.orgs (school_id, name, slug, initials, tagline, about, category, kind, logo_path, color, join_policy, listed, status, page, unclaimed, claimed_by, claimed_at, created_by, made_by_rally)
      values (demo, src.name, src.slug, src.initials, src.tagline, src.about, src.category, src.kind, src.logo_path, src.color, 'open', true, 'active', pg, own is null, own, case when own is not null then now() end, own, true) returning id into dst;
    insert into public.threads (kind, org_id, school_id, name, officers_only, created_by)
      select t.kind, dst, demo, t.name, t.officers_only, own from public.threads t where t.org_id = src.id and t.kind = 'org_channel';
  end if;
  if own is not null then
    insert into public.org_members (org_id, user_id, role, title, status) values (dst, own, 'owner', 'president', 'active') on conflict do nothing;
    perform public.org_first_chats(dst, own);
    insert into public.thread_members (thread_id, user_id) select t.id, own from public.threads t where t.org_id = dst on conflict do nothing;
    delete from public.thread_members tm using public.threads t where t.id = tm.thread_id and t.org_id = src.id and tm.user_id = own;
    delete from public.org_members where org_id = src.id and user_id = own;
  end if;
  update public.orgs set page = case when page::text like '%"show0%' then '{"links": [{"label": "website", "url": "http://asa.union.rpi.edu/"}]}'::jsonb else page end,
      tagline = 'celebrating African culture', about = 'One of RPI''s main cultural organizations, sharing African culture through general body meetings and events like Africa Night and Night of Rhythm.',
      unclaimed = case when own is not null then true else unclaimed end, claimed_by = case when own is not null then null else claimed_by end, claimed_at = case when own is not null then null else claimed_at end
    where id = src.id and (own is not null or unclaimed);
  delete from public.page_drafts where kind = 'org' and id = src.id and draft::text like '%"show0%' and not draft ? '_was';
  update public.page_drafts set draft = draft -> '_was' where kind = 'org' and id = src.id and draft ? '_was' and draft -> '_was' <> '{}'::jsonb;
  delete from public.page_drafts where kind = 'org' and id = src.id and draft ? '_was';
  perform set_config('rally.claim_ok', 'off', true);
end $$;
