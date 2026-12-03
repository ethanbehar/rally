-- Moderators (a student we hire: the mod tools, inside their own school only), the admin's view of the team,
-- taking news access away from official orgs, downloading your own data, and a few guards on deleting accounts.

-- ---------- moderators ----------
create table public.mods (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  school_id  uuid not null references public.schools (id) on delete cascade,
  added_by   uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.mods enable row level security;
create policy mods_read on public.mods for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- a mod is a mod only for the school they belong to. admins count as mods everywhere.
create or replace function public.is_mod(uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin(uid) or exists (select 1 from public.mods m join public.profiles p on p.id = m.user_id where m.user_id = uid and m.school_id = p.school_id)
$$;
-- may the person asking act on something that belongs to this school?
create or replace function public.mod_ok(school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (school is not null and exists (select 1 from public.mods m where m.user_id = auth.uid() and m.school_id = school))
$$;
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then 'admin' when public.is_mod() then 'mod' end
$$;

-- which school a reported thing belongs to
create or replace function public.report_school(rid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case r.target_type
    when 'profile' then (select school_id from profiles where id = r.target_id)
    when 'event'   then (select school_id from events where id = r.target_id)
    when 'post'    then (select school_id from posts where id = r.target_id)
    when 'task'    then (select school_id from tasks where id = r.target_id)
    when 'pin'     then (select school_id from pins where id = r.target_id)
    when 'message' then (select t.school_id from messages m join threads t on t.id = m.thread_id where m.id = r.target_id)
    when 'org'     then (select school_id from orgs where id = r.target_id)
  end from reports r where r.id = rid
$$;

-- the queue: an admin sees every school's, a mod only their own
create or replace function public.mod_queue()
returns table (id uuid, created_at timestamptz, reason public.report_reason, details text, target_type public.target_type, target_id uuid, reporter text, summary text, report_count int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  return query
  select r.id, r.created_at, r.reason, r.details, r.target_type, r.target_id,
         (select full_name from public.profiles p where p.id = r.reporter_id),
         case r.target_type
           when 'profile' then (select full_name from public.profiles p where p.id = r.target_id)
           when 'event'   then (select title from public.events e where e.id = r.target_id)
           when 'post'    then (select coalesce(title, left(body, 80)) from public.posts p where p.id = r.target_id)
           when 'task'    then (select title from public.tasks t where t.id = r.target_id)
           when 'pin'     then (select body from public.pins p where p.id = r.target_id)
           when 'message' then (select left(body, 80) from public.messages m where m.id = r.target_id)
           when 'org'     then (select name from public.orgs o where o.id = r.target_id)
         end,
         (select count(*)::int from public.reports r2 where r2.target_type = r.target_type and r2.target_id = r.target_id and r2.status = 'open')
  from public.reports r
  where r.status = 'open' and (public.is_admin() or public.mod_ok(public.report_school(r.id)))
  order by r.created_at desc;
end $$;

create or replace function public.mod_pending_orgs() returns setof public.orgs
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  return query select * from public.orgs o where o.status = 'pending' and public.mod_ok(o.school_id) order by o.created_at;
end $$;

create or replace function public.mod_review_org(o uuid, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare org public.orgs;
begin
  if not public.mod_ok((select school_id from public.orgs where id = o)) then raise exception 'mods only'; end if;
  update public.orgs set status = case when approve then 'active' else 'suspended' end::public.org_status where id = o returning * into org;
  if approve then
    insert into public.posts (school_id, author_id, org_id, kind, title, body)
    values (org.school_id, org.created_by, org.id, 'new_org', org.tagline, org.about);
    insert into public.notifications (user_id, kind, title, link)
    values (org.created_by, 'org_approved', org.name || ' is approved and live', '/org/' || org.id);
  end if;
end $$;

create or replace function public.mod_unsuspend(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.mod_ok((select school_id from public.profiles where id = uid)) then raise exception 'mods only'; end if;
  perform set_config('rally.bypass', 'on', true);
  update public.profiles set suspended_at = null, suspended_reason = null where id = uid;
end $$;

create or replace function public.ra_requests() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'proof_path', r.proof_path, 'created_at', r.created_at, 'hall', h.name, 'school', s.short_name,
      'user', jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'school_email', p.school_email)) order by r.created_at)
    from public.home_ras r join public.homes h on h.id = r.home_id join public.schools s on s.id = h.school_id join public.profiles p on p.id = r.user_id
    where r.status = 'pending' and public.mod_ok(h.school_id)), '[]'::jsonb);
end $$;

-- the rest keep their bodies; only who may call them changes. each is rewritten in place from its current
-- definition, so nothing else about it can drift.
do $$
declare def text; f text; n int;
begin
  -- already limited to my_school(): a mod's school is always their own
  foreach f in array array['mod_news', 'decide_news', 'revoke_news', 'set_school_banner'] loop
    def := pg_get_functiondef(('public.' || f)::regproc);
    if position('public.is_admin()' in def) = 0 then raise exception '% has no admin check to change', f; end if;
    execute replace(def, 'public.is_admin()', 'public.is_mod()');
  end loop;

  -- resolving a report: the report must be in the mod's school, and a mod can't suspend an admin
  def := pg_get_functiondef('public.mod_resolve'::regproc);
  n := length(def);
  def := replace(def, 'if not public.is_admin() then raise exception ''admins only''; end if;',
    'if not public.is_mod() then raise exception ''mods only''; end if;
  if not public.mod_ok(public.report_school(report_id)) then raise exception ''that report is from another school''; end if;');
  if length(def) = n then raise exception 'mod_resolve: admin check not found'; end if;
  n := length(def);
  def := replace(def, 'if action = ''suspend'' and owner is not null then',
    'if action = ''suspend'' and owner is not null and public.is_admin(owner) and not public.is_admin() then raise exception ''only an admin can suspend an admin''; end if;
  if action = ''suspend'' and owner is not null then');
  if length(def) = n then raise exception 'mod_resolve: suspend step not found'; end if;
  execute def;

  -- deciding an RA request: the hall must be in the mod's school
  def := pg_get_functiondef('public.decide_ra'::regproc);
  n := length(def);
  def := replace(def, 'if not public.is_admin() then raise exception ''admins only''; end if;',
    'if not public.mod_ok((select h.school_id from public.home_ras q join public.homes h on h.id = q.home_id where q.id = r)) then raise exception ''mods only''; end if;');
  if length(def) = n then raise exception 'decide_ra: admin check not found'; end if;
  execute def;
end $$;

-- ---------- the team, for admins ----------
create or replace function public.admin_team() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() then '{}'::jsonb else jsonb_build_object(
    'admins', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'email', p.school_email, 'school', s.short_name, 'since', a.created_at) order by a.created_at)
       from admins a join profiles p on p.id = a.user_id left join schools s on s.id = p.school_id), '[]'::jsonb),
    'mods', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'email', p.school_email, 'school', s.short_name, 'since', m.created_at) order by m.created_at)
       from mods m join profiles p on p.id = m.user_id left join schools s on s.id = m.school_id), '[]'::jsonb)) end
$$;

-- make someone a mod for their own school (by the email they sign in with), or take it away
create or replace function public.admin_set_mod(who text, make boolean) returns text
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into p from profiles where lower(school_email) = lower(btrim(who)) or id::text = btrim(who) limit 1;
  if p.id is null then raise exception 'no one on rally signs in with that email'; end if;
  if make then
    if public.is_admin(p.id) then raise exception '% is already an admin', p.full_name; end if;
    insert into mods (user_id, school_id, added_by) values (p.id, p.school_id, auth.uid())
      on conflict (user_id) do update set school_id = excluded.school_id;
    perform public.notify(p.id, 'system', 'you''re a moderator now', '/admin', 'reports, new orgs, news and RA requests for your school are in settings');
  else
    delete from mods where user_id = p.id;
  end if;
  return p.full_name;
end $$;

-- ---------- news access can be taken from an official org too ----------
alter table public.orgs add column news_off boolean not null default false;

create or replace function public.revoke_news(o uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  if (select school_id from public.orgs where id = o) <> public.my_school() then raise exception 'not your school'; end if;
  -- an official org posts news by default, so taking it away has to be remembered
  update public.orgs set news_cat = null, news_off = (kind = 'official') where id = o;
end $$;
create or replace function public.restore_news(o uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  if (select school_id from public.orgs where id = o) <> public.my_school() then raise exception 'not your school'; end if;
  update public.orgs set news_off = false where id = o;
end $$;

do $$
declare def text; n int;
begin
  -- who the mod page lists as having access, plus the official orgs it was taken from
  def := pg_get_functiondef('public.mod_news'::regproc);
  n := length(def);
  def := replace(def, '(o.news_cat is not null or o.kind = ''official'')), ''[]''::jsonb))',
    '((o.news_cat is not null or o.kind = ''official'') and not o.news_off)), ''[]''::jsonb),
    ''off'', coalesce((select jsonb_agg(jsonb_build_object(''id'', o.id, ''name'', o.name, ''logo_path'', o.logo_path, ''color'', o.color, ''initials'', o.initials) order by o.name)
        from public.orgs o where o.school_id = public.my_school() and o.status = ''active'' and o.news_off), ''[]''::jsonb))');
  if length(def) = n then raise exception 'mod_news: list not found'; end if;
  execute def;

  def := pg_get_functiondef('public.post_news'::regproc);
  n := length(def);
  def := replace(def, 'c := case when og.kind = ''official'' then coalesce(og.news_cat, ''official'') else og.news_cat end;',
    'c := case when og.news_off then null when og.kind = ''official'' then coalesce(og.news_cat, ''official'') else og.news_cat end;');
  if length(def) = n then raise exception 'post_news: category line not found'; end if;
  execute def;

  -- approving a request gives it back
  def := pg_get_functiondef('public.decide_news'::regproc);
  n := length(def);
  def := replace(def, 'update public.orgs set news_cat = c where id = rq.org_id;', 'update public.orgs set news_cat = c, news_off = false where id = rq.org_id;');
  if length(def) = n then raise exception 'decide_news: approve line not found'; end if;
  execute def;
end $$;

drop policy posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated with check (
  school_id = public.my_school() and author_id = auth.uid()
  and kind = any (array['text'::public.post_kind, 'news'::public.post_kind, 'recap'::public.post_kind])
  and (org_id is null or public.is_org_officer(org_id))
  and (kind <> 'news'::public.post_kind or (org_id is not null and exists (
    select 1 from public.orgs o where o.id = posts.org_id and not o.news_off and (o.kind = 'official'::public.org_kind or o.news_cat is not null)))));

-- ---------- a copy of your own data ----------
-- everything rally holds that you made or that is about you, as one file. messages are the ones you sent.
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  return jsonb_build_object(
    'made_at', now(),
    'about', 'everything rally holds that you made or that is about you. questions: hello@rallyu.app',
    'profile', (select to_jsonb(p) - 'view_school_id' from profiles p where p.id = me),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('with', case when f.requester_id = me then f.addressee_id else f.requester_id end, 'status', f.status, 'since', f.created_at)) from friendships f where me in (f.requester_id, f.addressee_id)), '[]'::jsonb),
    'blocked', coalesce((select jsonb_agg(b.blocked_id) from blocks b where b.blocker_id = me), '[]'::jsonb),
    'orgs', coalesce((select jsonb_agg(jsonb_build_object('org', o.name, 'role', m.role, 'title', m.title, 'status', m.status)) from org_members m join orgs o on o.id = m.org_id where m.user_id = me), '[]'::jsonb),
    'events_you_made', coalesce((select jsonb_agg(to_jsonb(e)) from events e where e.created_by = me), '[]'::jsonb),
    'events_you_saved', coalesce((select jsonb_agg(jsonb_build_object('event', e.title, 'starts_at', e.starts_at, 'status', r.status)) from event_rsvps r join events e on e.id = r.event_id where r.user_id = me), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(to_jsonb(p)) from posts p where p.author_id = me), '[]'::jsonb),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from comments c where c.author_id = me), '[]'::jsonb),
    'pins', coalesce((select jsonb_agg(to_jsonb(p)) from pins p where p.author_id = me), '[]'::jsonb),
    'tasks_you_posted', coalesce((select jsonb_agg(to_jsonb(t) - 'payment_intent_id') from tasks t where t.poster_id = me), '[]'::jsonb),
    'tasks_you_did', coalesce((select jsonb_agg(jsonb_build_object('title', t.title, 'status', t.status, 'claimed_at', t.claimed_at)) from tasks t where t.claimer_id = me), '[]'::jsonb),
    'money', coalesce((select jsonb_agg(to_jsonb(l)) from ledger_entries l where l.user_id = me), '[]'::jsonb),
    'my_list', coalesce((select jsonb_agg(to_jsonb(b)) from bucket_items b where b.user_id = me), '[]'::jsonb),
    'messages_you_sent', coalesce((select jsonb_agg(x) from (select jsonb_build_object('at', m.created_at, 'chat', m.thread_id, 'text', m.body) x from messages m where m.sender_id = me and m.deleted_at is null order by m.created_at desc limit 5000) q), '[]'::jsonb),
    'location', (select to_jsonb(l) from user_locations l where l.user_id = me),
    'notifications', coalesce((select jsonb_agg(x) from (select jsonb_build_object('at', n.created_at, 'kind', n.kind, 'title', n.title) x from notifications n where n.user_id = me order by n.created_at desc limit 500) q), '[]'::jsonb)
  );
end $$;

-- ---------- deleting an account ----------
-- an admin or mod hands the role off first (so a school is never left without one by accident), and the
-- sign-in the app stores review with can't be deleted from inside the app.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then raise exception 'you''re an admin. have another admin take that off your account first'; end if;
  if exists (select 1 from public.mods where user_id = auth.uid()) then raise exception 'you''re a moderator. ask an admin to take that off your account first'; end if;
  if exists (select 1 from public.review_accounts r join public.profiles p on lower(p.school_email) = lower(r.email) where p.id = auth.uid()) then raise exception 'this is the app review account and can''t be deleted'; end if;
  if exists (select 1 from public.tasks where (claimer_id = auth.uid() or poster_id = auth.uid()) and status in ('claimed', 'proof', 'review', 'disputed')) then
    raise exception 'finish or cancel your active tasks first';
  end if;
  delete from auth.users where id = auth.uid();   -- cascades to profile and everything owned
end $$;

revoke all on function public.is_mod(uuid), public.mod_ok(uuid), public.my_role(), public.report_school(uuid), public.admin_team(), public.admin_set_mod(text, boolean), public.restore_news(uuid), public.export_my_data() from public, anon;
grant execute on function public.is_mod(uuid), public.mod_ok(uuid), public.my_role(), public.admin_team(), public.admin_set_mod(text, boolean), public.restore_news(uuid), public.export_my_data() to authenticated;
