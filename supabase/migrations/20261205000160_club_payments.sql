-- Paying a club, the ways clubs actually collect. A club picks which it accepts, for dues and for event tickets:
--   account  charged to the student's account at the school (the bursar at RPI). the student agrees with their
--            student id; officers download a sheet of everyone who agreed and submit it to the school
--   venmo    opens venmo with the amount filled in; the student says they sent it, an officer confirms
--   cash     paid in person (to the treasurer, or at the door); an officer marks it
-- "account" is a setting on the school, not a system per school: what the office is called, what the id is called,
-- and what an id looks like. A school without it only offers venmo and cash.

alter table public.schools add column if not exists acct_label text check (char_length(acct_label) <= 30);    -- "bursar"
alter table public.schools add column if not exists sid_label text check (char_length(sid_label) <= 20);      -- "RIN"
alter table public.schools add column if not exists sid_pattern text check (char_length(sid_pattern) <= 60);  -- what one looks like
update public.schools set acct_label = 'bursar', sid_label = 'RIN', sid_pattern = '^[0-9]{9}$'
 where (short_name = 'RPI' or name = 'Rally University') and acct_label is null;

-- a student's id number: theirs alone. officers only ever see it on the sheet for a charge the student agreed to
create table if not exists public.student_ids (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  sid        text not null check (char_length(sid) between 3 and 20),
  updated_at timestamptz not null default now()
);
alter table public.student_ids enable row level security;
drop policy if exists student_ids_own on public.student_ids;
create policy student_ids_own on public.student_ids for select to authenticated using (user_id = auth.uid());
grant select on public.student_ids to authenticated;

create or replace function public.set_student_id(sid_ text) returns void
language plpgsql security definer set search_path = public as $$
declare pat text; lab text; v text := regexp_replace(coalesce(sid_, ''), '\s', '', 'g');
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select sid_pattern, coalesce(sid_label, 'student id') into pat, lab from schools where id = public.my_school();
  if v = '' then delete from student_ids where user_id = auth.uid(); return; end if;
  if pat is not null and v !~ pat then raise exception 'that doesn''t look like a % · check the number', lab; end if;
  insert into student_ids (user_id, sid) values (auth.uid(), v)
  on conflict (user_id) do update set sid = excluded.sid, updated_at = now();
end $$;

-- how a club takes money
alter table public.orgs add column if not exists pay_methods text[] not null default '{}';
alter table public.orgs add column if not exists venmo_handle text check (char_length(venmo_handle) <= 40);
alter table public.events add column if not exists pay_methods text[];   -- null: the club's usual ways

create or replace function public.set_org_pay(o uuid, collect text[], methods text[], venmo text default null, dues int default null, period text default null) returns void
language plpgsql security definer set search_path = public as $$
declare m text[] := array(select distinct x from unnest(coalesce(methods, '{}')) x where x in ('account', 'venmo', 'cash')); v text := nullif(regexp_replace(btrim(coalesce(venmo, '')), '^@', ''), '');
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if coalesce(array_length(m, 1), 0) = 0 then raise exception 'pick at least one way to pay'; end if;
  if 'account' = any (m) and (select s.acct_label from schools s join orgs g on g.school_id = s.id where g.id = o) is null then raise exception 'your school doesn''t have that set up on rally yet'; end if;
  if 'venmo' = any (m) and (v is null or v !~ '^[A-Za-z0-9_-]{3,40}$') then raise exception 'add your venmo username'; end if;
  update public.orgs set money_on = true, money_collect = coalesce(collect, money_collect, '{}'), pay_methods = m, venmo_handle = case when 'venmo' = any (m) then v end,
         money_dest = case when 'account' = any (m) then 'union' end,
         dues_cents = case when dues is not null then dues else dues_cents end, dues_period = case when dues is not null then coalesce(period, 'semester') else dues_period end
   where id = o;
end $$;

-- one row per person per thing they owe a club for
create table if not exists public.org_charges (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.orgs (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  kind         text not null check (kind in ('dues', 'ticket')),
  dues_id      uuid references public.org_dues (id) on delete cascade,
  event_id     uuid references public.events (id) on delete cascade,
  amount_cents int not null check (amount_cents > 0),
  method       text not null check (method in ('account', 'venmo', 'cash')),
  -- account: agreed -> submitted (on a sheet).  venmo: claimed -> paid.  cash: pending -> paid.
  status       text not null check (status in ('agreed', 'submitted', 'claimed', 'pending', 'paid')),
  sid          text,                     -- the id the student agreed with (account only)
  batch_id     uuid,                     -- which sheet it went out on
  created_at   timestamptz not null default now(),
  settled_at   timestamptz,
  settled_by   uuid references public.profiles (id) on delete set null,
  check ((kind = 'dues' and dues_id is not null) or (kind = 'ticket' and event_id is not null))
);
create unique index if not exists org_charges_dues_one on public.org_charges (user_id, dues_id) where dues_id is not null;
create unique index if not exists org_charges_event_one on public.org_charges (user_id, event_id) where event_id is not null;
create index if not exists org_charges_org on public.org_charges (org_id, created_at desc);
alter table public.org_charges enable row level security;
drop policy if exists org_charges_own on public.org_charges;
create policy org_charges_own on public.org_charges for select to authenticated using (user_id = auth.uid());
revoke all on public.org_charges from authenticated;
grant select (id, org_id, user_id, kind, dues_id, event_id, amount_cents, method, status, created_at, settled_at) on public.org_charges to authenticated;

-- what paying for this looks like for me: the amount, the ways this club takes, and where mine stands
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
  if sc.acct_label is null then ms := array_remove(ms, 'account'); end if;
  select sid into mysid from student_ids where user_id = auth.uid();
  return jsonb_build_object('org', jsonb_build_object('id', g.id, 'name', g.name), 'title', title, 'amount_cents', amt, 'methods', coalesce(ms, '{}'),
    'venmo', g.venmo_handle, 'acct_label', sc.acct_label, 'sid_label', coalesce(sc.sid_label, 'student id'),
    'sid_end', case when mysid is not null then right(mysid, 3) end,
    'paid_by_officer', kind_ = 'dues' and exists (select 1 from org_dues_payments p where p.dues_id = ref and p.user_id = auth.uid()),
    'charge', case when ch.id is not null then jsonb_build_object('id', ch.id, 'method', ch.method, 'status', ch.status, 'created_at', ch.created_at) end);
end $$;

-- choose how i'm paying. account: i agree to the charge. venmo: i've sent it. cash: i'll pay in person.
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
  if not (method_ = any (coalesce(ms, '{}'))) then raise exception 'this club doesn''t take that'; end if;
  if ch.id is not null and ch.status in ('submitted', 'paid') then raise exception 'this one is already settled'; end if;
  if method_ = 'account' then
    if (select acct_label from schools where id = g.school_id) is null then raise exception 'your school doesn''t have that set up on rally yet'; end if;
    select sid into mysid from student_ids where user_id = me;
    if mysid is null then raise exception 'add your id number first'; end if;
    st := 'agreed';
  elsif method_ = 'venmo' then st := 'claimed';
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

-- change my mind, while it hasn't gone out or been confirmed
create or replace function public.pay_cancel(c uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ch org_charges;
begin
  select * into ch from org_charges where id = c and user_id = auth.uid();
  if ch.id is null then return; end if;
  if ch.status in ('submitted', 'paid') then raise exception 'this one is already settled · ask an officer'; end if;
  delete from org_charges where id = c;
  if ch.dues_id is not null then delete from org_dues_payments where dues_id = ch.dues_id and user_id = ch.user_id and marked_by = ch.user_id; end if;
end $$;

-- officers: got it (venmo, cash), or it never came
create or replace function public.pay_settle(c uuid, got boolean) returns void
language plpgsql security definer set search_path = public as $$
declare ch org_charges;
begin
  select * into ch from org_charges where id = c;
  if ch.id is null or not public.is_org_officer(ch.org_id) then raise exception 'officers only'; end if;
  if got then
    update org_charges set status = 'paid', settled_at = now(), settled_by = auth.uid() where id = c and status in ('claimed', 'pending', 'agreed');
    if ch.dues_id is not null then insert into org_dues_payments (dues_id, user_id, marked_by) values (ch.dues_id, ch.user_id, auth.uid()) on conflict do nothing; end if;
    perform public.notify(ch.user_id, 'org', 'payment confirmed', '/org/' || ch.org_id, '$' || trim(to_char(ch.amount_cents / 100.0, 'FM999990.00')) || ' · thanks');
  else
    if ch.status = 'submitted' then raise exception 'that one already went out on a sheet'; end if;
    delete from org_charges where id = c;
    if ch.dues_id is not null then delete from org_dues_payments where dues_id = ch.dues_id and user_id = ch.user_id; end if;
    perform public.notify(ch.user_id, 'org', 'a club didn''t get your payment', '/org/' || ch.org_id, 'pick how you''d like to pay again');
  end if;
end $$;

-- officers: everything owed and paid, newest first (no id numbers here)
create or replace function public.org_charges_list(o uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  return (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
    select c.id, c.kind, c.method, c.status, c.amount_cents, c.created_at, c.user_id, p.full_name, p.avatar_path, c.dues_id, c.event_id,
           coalesce(d.title, e.title) as title
      from org_charges c join profiles p on p.id = c.user_id
      left join org_dues d on d.id = c.dues_id left join events e on e.id = c.event_id
     where c.org_id = o) x);
end $$;

-- officers: the sheet for the school. fresh = true takes everyone who has agreed and isn't on a sheet yet and
-- puts them on a new one; otherwise the last sheet again. this is the one place id numbers are shown.
create or replace function public.org_account_sheet(o uuid, fresh boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b uuid;
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if fresh then
    if exists (select 1 from org_charges where org_id = o and method = 'account' and status = 'agreed') then
      b := gen_random_uuid();
      update org_charges set status = 'submitted', batch_id = b, settled_at = now(), settled_by = auth.uid() where org_id = o and method = 'account' and status = 'agreed';
    end if;
  else
    select batch_id into b from org_charges where org_id = o and batch_id is not null order by settled_at desc limit 1;
  end if;
  if b is null then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('name', p.full_name, 'sid', c.sid, 'email', p.school_email, 'amount_cents', c.amount_cents,
                    'for', coalesce(d.title, e.title), 'agreed_at', c.created_at) order by p.full_name), '[]'::jsonb)
            from org_charges c join profiles p on p.id = c.user_id left join org_dues d on d.id = c.dues_id left join events e on e.id = c.event_id
           where c.batch_id = b);
end $$;

-- mine: what i've paid or said i would, across clubs
create or replace function public.my_charges() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'method', c.method, 'status', c.status, 'amount_cents', c.amount_cents, 'dues_id', c.dues_id, 'event_id', c.event_id,
           'title', coalesce(d.title, e.title), 'org', jsonb_build_object('id', g.id, 'name', g.name, 'logo_path', g.logo_path, 'color', g.color), 'created_at', c.created_at) order by c.created_at desc), '[]'::jsonb)
    from org_charges c join orgs g on g.id = c.org_id left join org_dues d on d.id = c.dues_id left join events e on e.id = c.event_id
   where c.user_id = auth.uid()
$$;

revoke all on function public.set_student_id(text), public.set_org_pay(uuid, text[], text[], text, int, text), public.pay_options(text, uuid), public.pay_start(text, uuid, text),
  public.pay_cancel(uuid), public.pay_settle(uuid, boolean), public.org_charges_list(uuid), public.org_account_sheet(uuid, boolean), public.my_charges() from public, anon;
grant execute on function public.set_student_id(text), public.set_org_pay(uuid, text[], text[], text, int, text), public.pay_options(text, uuid), public.pay_start(text, uuid, text),
  public.pay_cancel(uuid), public.pay_settle(uuid, boolean), public.org_charges_list(uuid), public.org_account_sheet(uuid, boolean), public.my_charges() to authenticated;

-- what joining means: say how dues get paid
create or replace function public.org_join_info(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'question', g.join_question,
    'chat', exists (select 1 from public.threads t where t.org_id = g.id and not t.officers_only),
    'dues', coalesce((select jsonb_agg(jsonb_build_object('title', d.title, 'amount_cents', d.amount_cents, 'due_at', d.due_at) order by d.due_at nulls last)
                        from public.org_dues d where d.org_id = g.id and (d.due_at is null or d.due_at >= current_date - 30)), '[]'::jsonb),
    'pay_methods', case when (select s.acct_label from public.schools s where s.id = g.school_id) is null then array_remove(g.pay_methods, 'account') else g.pay_methods end,
    'acct_label', (select s.acct_label from public.schools s where s.id = g.school_id),
    'updates', (select count(*) from public.org_follows f where f.org_id = g.id))
  from public.orgs g where g.id = o and g.school_id = public.my_school();
$$;

-- the sample clubs take all three, so the flow can be tried
update public.orgs set pay_methods = '{account,venmo,cash}', venmo_handle = coalesce(venmo_handle, 'rally-demo'), money_on = true
 where school_id in (select id from public.schools where hidden and name = 'Rally University') and pay_methods = '{}';

-- and one has dues to pay
insert into public.org_dues (org_id, title, amount_cents, due_at)
select o.id, 'spring dues', 2500, current_date + 30 from public.orgs o
 where o.slug = 'demo-robotics' and o.school_id in (select id from public.schools where hidden and name = 'Rally University')
   and not exists (select 1 from public.org_dues d where d.org_id = o.id);

-- what my school has set up for student-account charges
create or replace function public.school_pay() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('acct_label', s.acct_label, 'sid_label', s.sid_label) from public.schools s where s.id = public.my_school()
$$;
revoke all on function public.school_pay() from public, anon;
grant execute on function public.school_pay() to authenticated;
