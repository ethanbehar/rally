-- Ways to pay differ by school, so which ones clubs may offer is set on the school.
--   NYU, for example: clubs take money through the university's own store, NYU Engage or a chapter's billing
--   portal, and the school doesn't allow person-to-person apps. So venmo is off there, and there's a fourth way:
--   link   the club's page on the school's own site. the member pays there and says so; an officer confirms.
-- A school with nothing set allows venmo, cash and a link; "account" is allowed where the school has that set up.

alter table public.schools add column if not exists pay_allowed text[];
alter table public.orgs add column if not exists pay_link text check (char_length(pay_link) <= 300);
alter table public.orgs add column if not exists pay_link_label text check (char_length(pay_link_label) <= 40);
alter table public.org_charges drop constraint if exists org_charges_method_check;
alter table public.org_charges add constraint org_charges_method_check check (method in ('account', 'venmo', 'cash', 'link'));

create or replace function public.school_ways(s uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select array(select x from unnest(coalesce(sc.pay_allowed, '{venmo,cash,link}') || case when sc.acct_label is not null then '{account}'::text[] else '{}'::text[] end) x
                where x <> 'account' or sc.acct_label is not null)
    from public.schools sc where sc.id = s
$$;

-- admins: which ways clubs at this school may offer (the student-account one is set with set_school_pay)
create or replace function public.set_school_ways(ways text[], s uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare w text[] := array(select distinct x from unnest(coalesce(ways, '{}')) x where x in ('venmo', 'cash', 'link'));
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.schools set pay_allowed = w where id = coalesce(s, public.my_school());
  -- clubs stop offering what the school no longer allows
  update public.orgs o set pay_methods = array(select x from unnest(o.pay_methods) x where x = any (public.school_ways(o.school_id)))
   where o.school_id = coalesce(s, public.my_school());
end $$;

create or replace function public.school_pay() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('acct_label', s.acct_label, 'sid_label', s.sid_label, 'ways', public.school_ways(s.id),
           'digits', case when s.sid_pattern like '^[0-9]{%' then substring(s.sid_pattern from '[{]([0-9]+)[}]')::int end)
    from public.schools s where s.id = public.my_school()
$$;

drop function if exists public.set_org_pay(uuid, text[], text[], text, int, text);
create or replace function public.set_org_pay(o uuid, collect text[], methods text[], venmo text default null, dues int default null, period text default null, link text default null, link_label text default null) returns void
language plpgsql security definer set search_path = public as $$
declare ways text[] := public.school_ways((select school_id from orgs where id = o));
  m text[] := array(select distinct x from unnest(coalesce(methods, '{}')) x where x in ('account', 'venmo', 'cash', 'link'));
  v text := nullif(regexp_replace(btrim(coalesce(venmo, '')), '^@', ''), ''); l text := nullif(btrim(coalesce(link, '')), '');
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if coalesce(array_length(m, 1), 0) = 0 then raise exception 'pick at least one way to pay'; end if;
  if exists (select 1 from unnest(m) x where not (x = any (ways))) then raise exception 'your school doesn''t allow one of those'; end if;
  if 'venmo' = any (m) and (v is null or v !~ '^[A-Za-z0-9_-]{3,40}$') then raise exception 'add your venmo username'; end if;
  if 'link' = any (m) then
    if l is null then raise exception 'paste the link where members pay'; end if;
    if l !~* '^https?://' then l := 'https://' || l; end if;
    if l !~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/.*)?$' then raise exception 'that doesn''t look like a link'; end if;
  end if;
  update public.orgs set money_on = true, money_collect = coalesce(collect, money_collect, '{}'), pay_methods = m, venmo_handle = case when 'venmo' = any (m) then v end,
         pay_link = case when 'link' = any (m) then l end, pay_link_label = case when 'link' = any (m) then nullif(left(btrim(coalesce(link_label, '')), 40), '') end,
         money_dest = case when 'account' = any (m) then 'union' end,
         dues_cents = case when dues is not null then dues else dues_cents end, dues_period = case when dues is not null then coalesce(period, 'semester') else dues_period end
   where id = o;
end $$;
revoke all on function public.school_ways(uuid), public.set_school_ways(text[], uuid), public.set_org_pay(uuid, text[], text[], text, int, text, text, text) from public, anon;
grant execute on function public.set_school_ways(text[], uuid), public.set_org_pay(uuid, text[], text[], text, int, text, text, text) to authenticated;

create or replace function public.pay_options(kind_ text, ref uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g orgs; amt int; title text; ms text[]; sc schools; ch org_charges; mysid text;
begin
  if kind_ = 'dues' then
    select o.* into g from org_dues d join orgs o on o.id = d.org_id where d.id = ref;
    select d.amount_cents, d.title into amt, title from org_dues d where d.id = ref;
    select * into ch from org_charges where user_id = auth.uid() and dues_id = ref;
    ms := g.pay_methods;
  elsif kind_ = 'ticket' then
    select o.* into g from events e join orgs o on o.id = e.org_id where e.id = ref;
    select e.ticket_cents, e.title, coalesce(e.pay_methods, g.pay_methods) into amt, title, ms from events e where e.id = ref;
    select * into ch from org_charges where user_id = auth.uid() and event_id = ref;
  end if;
  if g.id is null or g.school_id is distinct from public.my_school() then raise exception 'not found'; end if;
  select * into sc from schools where id = g.school_id;
  ms := array(select x from unnest(coalesce(ms, '{}')) x where x = any (public.school_ways(g.school_id)));
  select sid into mysid from student_ids where user_id = auth.uid();
  return jsonb_build_object('org', jsonb_build_object('id', g.id, 'name', g.name), 'title', title, 'amount_cents', amt, 'methods', coalesce(ms, '{}'),
    'venmo', g.venmo_handle, 'link', g.pay_link, 'link_label', g.pay_link_label, 'acct_label', sc.acct_label, 'sid_label', coalesce(sc.sid_label, 'student id'),
    'sid_end', case when mysid is not null then right(mysid, 3) end,
    'paid_by_officer', kind_ = 'dues' and exists (select 1 from org_dues_payments p where p.dues_id = ref and p.user_id = auth.uid()),
    'charge', case when ch.id is not null then jsonb_build_object('id', ch.id, 'method', ch.method, 'status', ch.status, 'created_at', ch.created_at) end);
end $$;

create or replace function public.pay_start(kind_ text, ref uuid, method_ text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g orgs; amt int; ms text[]; ch org_charges; mysid text; st text; cid uuid; evtitle text;
begin
  if me is null then raise exception 'sign in first'; end if;
  if kind_ = 'dues' then
    select o.* into g from org_dues d join orgs o on o.id = d.org_id where d.id = ref;
    select d.amount_cents into amt from org_dues d where d.id = ref; ms := g.pay_methods;
    if public.org_role(g.id) is null then raise exception 'join the club first'; end if;
    if exists (select 1 from org_dues_payments where dues_id = ref and user_id = me) then raise exception 'you''re already marked paid'; end if;
    select * into ch from org_charges where user_id = me and dues_id = ref;
  elsif kind_ = 'ticket' then
    select o.* into g from events e join orgs o on o.id = e.org_id where e.id = ref;
    select e.ticket_cents, coalesce(e.pay_methods, g.pay_methods), e.title into amt, ms, evtitle from events e where e.id = ref;
    select * into ch from org_charges where user_id = me and event_id = ref;
  else raise exception 'unknown kind'; end if;
  if g.id is null or g.school_id is distinct from public.my_school() then raise exception 'not found'; end if;
  if coalesce(amt, 0) <= 0 then raise exception 'nothing to pay for this'; end if;
  if not (method_ = any (coalesce(ms, '{}'))) or not (method_ = any (public.school_ways(g.school_id))) then raise exception 'this club doesn''t take that'; end if;
  if ch.id is not null and ch.status in ('submitted', 'paid') then raise exception 'this one is already settled'; end if;
  if method_ = 'account' then
    if (select acct_label from schools where id = g.school_id) is null then raise exception 'your school doesn''t have that set up on rally yet'; end if;
    select sid into mysid from student_ids where user_id = me;
    if mysid is null then raise exception 'add your id number first'; end if;
    st := 'agreed';
  elsif method_ in ('venmo', 'link') then st := 'claimed';
  else st := 'pending'; end if;
  delete from org_charges where id = ch.id;
  insert into org_charges (org_id, user_id, kind, dues_id, event_id, amount_cents, method, status, sid)
  values (g.id, me, kind_, case when kind_ = 'dues' then ref end, case when kind_ = 'ticket' then ref end, amt, method_, st, case when method_ = 'account' then mysid end)
  returning id into cid;
  -- agreeing to the account charge is as good as paid for the club's list; the others wait for an officer
  if kind_ = 'dues' and method_ = 'account' then
    insert into org_dues_payments (dues_id, user_id, marked_by) values (ref, me, me) on conflict do nothing;
  end if;
  return cid;
end $$;

-- what joining means: only the ways this school allows
create or replace function public.org_join_info(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'question', g.join_question,
    'chat', exists (select 1 from public.threads t where t.org_id = g.id and not t.officers_only),
    'dues', coalesce((select jsonb_agg(jsonb_build_object('title', d.title, 'amount_cents', d.amount_cents, 'due_at', d.due_at) order by d.due_at nulls last)
                        from public.org_dues d where d.org_id = g.id and (d.due_at is null or d.due_at >= current_date - 30)), '[]'::jsonb),
    'pay_methods', array(select x from unnest(g.pay_methods) x where x = any (public.school_ways(g.school_id))),
    'acct_label', (select s.acct_label from public.schools s where s.id = g.school_id),
    'updates', (select count(*) from public.org_follows f where f.org_id = g.id))
  from public.orgs g where g.id = o and g.school_id = public.my_school();
$$;

-- NYU: no person-to-person apps; clubs point to the university's own pages
update public.schools set pay_allowed = '{link,cash}' where short_name = 'NYU' and pay_allowed is null;
