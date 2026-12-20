-- "Bring a friend" price on tickets. Eventbrite's 2026 Social Study found younger students respond to a price that
-- makes going social, so a host can set a price for two next to the ticket price. Paying "me + a friend" makes one
-- charge for that amount that covers two seats; the officer's list shows it as "for 2".
alter table public.events add column if not exists pair_cents integer check (pair_cents is null or pair_cents > 0);
alter table public.org_charges add column if not exists seats integer not null default 1 check (seats in (1, 2));

-- pay_start gains seats_ (default 1), so older copies of the app that send three arguments keep working
drop function if exists public.pay_start(text, uuid, text);
CREATE OR REPLACE FUNCTION public.pay_start(kind_ text, ref uuid, method_ text, seats_ integer DEFAULT 1)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    -- "me + a friend": the event's price for two, as one charge that covers both
    if coalesce(seats_, 1) = 2 then
      select e.pair_cents into amt from events e where e.id = ref;
      if amt is null then raise exception 'this one has no price for two'; end if;
    elsif coalesce(seats_, 1) <> 1 then raise exception 'one or two'; end if;
  else raise exception 'unknown kind'; end if;
  if kind_ <> 'ticket' and coalesce(seats_, 1) <> 1 then raise exception 'one or two'; end if;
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
  insert into org_charges (org_id, user_id, kind, dues_id, event_id, amount_cents, method, status, sid, seats)
  values (g.id, me, kind_, case when kind_ = 'dues' then ref end, case when kind_ = 'ticket' then ref end, amt, method_, st, case when method_ = 'account' then mysid end, coalesce(seats_, 1))
  returning id into cid;
  -- agreeing to the account charge is as good as paid for the club's list; the others wait for an officer
  if kind_ = 'dues' and method_ = 'account' then
    insert into org_dues_payments (dues_id, user_id, marked_by) values (ref, me, me) on conflict do nothing;
  end if;
  return cid;
end $function$;
revoke all on function public.pay_start(text, uuid, text, integer) from public, anon;
grant execute on function public.pay_start(text, uuid, text, integer) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.pay_options(kind_ text, ref uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  return jsonb_build_object('org', jsonb_build_object('id', g.id, 'name', g.name), 'title', title, 'amount_cents', amt, 'pair_cents', case when kind_ = 'ticket' then (select e.pair_cents from events e where e.id = ref) end, 'methods', coalesce(ms, '{}'),
    'venmo', g.venmo_handle, 'link', g.pay_link, 'link_label', g.pay_link_label, 'acct_label', sc.acct_label, 'sid_label', coalesce(sc.sid_label, 'student id'),
    'sid_end', case when mysid is not null then right(mysid, 3) end,
    'paid_by_officer', kind_ = 'dues' and exists (select 1 from org_dues_payments p where p.dues_id = ref and p.user_id = auth.uid()),
    'charge', case when ch.id is not null then jsonb_build_object('id', ch.id, 'method', ch.method, 'status', ch.status, 'created_at', ch.created_at, 'seats', ch.seats, 'amount_cents', ch.amount_cents) end);
end $function$;

CREATE OR REPLACE FUNCTION public.org_charges_list(o uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  return (select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
    select c.id, c.kind, c.method, c.status, c.amount_cents, c.seats, c.created_at, c.user_id, p.full_name, p.avatar_path, c.dues_id, c.event_id,
           coalesce(d.title, e.title) as title
      from org_charges c join profiles p on p.id = c.user_id
      left join org_dues d on d.id = c.dues_id left join events e on e.id = c.event_id
     where c.org_id = o) x);
end $function$;

-- "$10", "$7.50". (The first version of public_event_facts trimmed zeros off both ends, so $10 showed as $1.)
create or replace function public.money_text(cents integer) returns text language sql immutable as $$
  select '$' || case when cents % 100 = 0 then (cents / 100)::text else to_char(cents / 100.0, 'FM999990.00') end
$$;

create or replace function public.public_event_facts(k text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'price', case when coalesce(ev.ticket_cents, 0) > 0 then public.money_text(ev.ticket_cents) when nullif(trim(ev.ticket_link), '') is not null then null else 'free' end,
    'pair_price', case when coalesce(ev.ticket_cents, 0) > 0 and ev.pair_cents is not null then public.money_text(ev.pair_cents) end,
    'free_note', nullif(trim(ev.free_note), ''),
    'highlights', coalesce(to_jsonb(ev.highlights), '[]'::jsonb),
    'bring', nullif(trim(ev.what_to_bring), ''),
    'signup', coalesce(ev.signup_required, false),
    'closes_at', case when ev.signups_close_at > now() then ev.signups_close_at end,
    'spots_left', case when ev.capacity is not null then greatest(0, ev.capacity - greatest(
        (select count(*) from public.event_rsvps r where r.event_id = ev.id and r.status = 'going'),
        (select count(*) from public.event_signups s where s.event_id = ev.id and not coalesce(s.waitlisted, false))))::int end
  )
  from public.public_event(public.event_by_key(k)) p join public.events ev on ev.id = p.id
$$;
