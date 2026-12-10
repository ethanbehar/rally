-- Fundraisers: a goal, money from tickets and donations, recent supporters, and (if a campus mod says yes) 48 hours
-- at the top of everyone's home with a philanthropy tag. The spot can't be bought; a mod approves it.
-- Money goes through the club's own ways to pay (student account, Venmo, its link, cash), the same as dues.
create table if not exists public.fundraisers (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.orgs (id) on delete cascade,
  event_id     uuid references public.events (id) on delete set null,
  title        text not null check (char_length(title) between 1 and 80),
  cause        text check (char_length(cause) <= 120),
  about        text check (char_length(about) <= 600),
  goal_cents   int not null check (goal_cents between 100 and 10000000),
  offline_cents int not null default 0 check (offline_cents >= 0),   -- cash and checks officers log by hand
  ends_at      timestamptz,
  closed       boolean not null default false,
  boost        text not null default 'none' check (boost in ('none', 'asked', 'approved', 'declined')),
  boost_until  timestamptz,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists fundraisers_org on public.fundraisers (org_id, created_at desc);
alter table public.fundraisers enable row level security;   -- through the functions below

alter table public.org_charges add column if not exists fundraiser_id uuid references public.fundraisers (id) on delete cascade;
alter table public.org_charges add column if not exists anon boolean not null default false;
alter table public.org_charges drop constraint if exists org_charges_kind_check;
alter table public.org_charges add constraint org_charges_kind_check check (kind in ('dues', 'ticket', 'donation'));
alter table public.org_charges drop constraint if exists org_charges_check;
alter table public.org_charges add constraint org_charges_check check (kind = 'dues' and dues_id is not null or kind = 'ticket' and event_id is not null or kind = 'donation' and fundraiser_id is not null);
create index if not exists org_charges_fund on public.org_charges (fundraiser_id) where fundraiser_id is not null;

-- what's counted: money that's in (paid) or agreed to on a student bill; Venmo and link gifts count once an officer confirms
create or replace function public.fund_raised(f uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce((select sum(amount_cents) from org_charges where fundraiser_id = f and status in ('paid', 'agreed', 'submitted')), 0)::int
       + coalesce((select offline_cents from fundraisers where id = f), 0)
       + coalesce((select sum(c.amount_cents) from org_charges c join fundraisers x on x.id = f where c.event_id = x.event_id and c.kind = 'ticket' and c.status in ('paid', 'agreed', 'submitted')), 0)::int
$$;

create or replace function public.fund_page(f uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare x fundraisers; g orgs; ms text[];
begin
  select * into x from fundraisers where id = f;
  select * into g from orgs where id = x.org_id;
  if x.id is null or g.school_id is distinct from public.my_school() then raise exception 'not found'; end if;
  ms := array(select m from unnest(coalesce(g.pay_methods, '{}')) m where m = any (public.school_ways(g.school_id)));
  return jsonb_build_object('id', x.id, 'title', x.title, 'cause', x.cause, 'about', x.about, 'goal_cents', x.goal_cents, 'raised_cents', public.fund_raised(f),
    'ends_at', x.ends_at, 'closed', x.closed or (x.ends_at is not null and x.ends_at < now()), 'boost', x.boost, 'boost_until', x.boost_until, 'created_at', x.created_at,
    'officer', public.is_org_officer(g.id, auth.uid()),
    'org', jsonb_build_object('id', g.id, 'name', g.name, 'logo_path', g.logo_path, 'color', g.color, 'venmo', g.venmo_handle, 'link', g.pay_link, 'link_label', g.pay_link_label),
    'event', (select jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'ticket_cents', e.ticket_cents, 'cover_path', e.cover_path) from events e where e.id = x.event_id),
    'methods', coalesce(ms, '{}'), 'acct_label', (select acct_label from schools where id = g.school_id),
    'supporters', (select count(distinct user_id) from org_charges where fundraiser_id = f and status <> 'pending')
                  + (select count(*) from org_charges c where c.event_id = x.event_id and c.kind = 'ticket' and c.status in ('paid', 'agreed', 'submitted')),
    'recent', coalesce((select jsonb_agg(r order by r ->> 'at' desc) from (
        select jsonb_build_object('name', case when c.anon then null else p.full_name end, 'avatar_path', case when c.anon then null else p.avatar_path end,
               'id', case when c.anon then null else p.id end, 'at', c.created_at, 'ticket', false) r
        from org_charges c join profiles p on p.id = c.user_id where c.fundraiser_id = f and c.status <> 'pending' order by c.created_at desc limit 12) z), '[]'),
    'mine', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'amount_cents', c.amount_cents, 'method', c.method, 'status', c.status, 'at', c.created_at) order by c.created_at desc)
        from org_charges c where c.fundraiser_id = f and c.user_id = auth.uid()), '[]'),
    -- officers confirm Venmo and link gifts here
    'waiting', case when public.is_org_officer(g.id, auth.uid()) then coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'amount_cents', c.amount_cents, 'method', c.method, 'at', c.created_at, 'name', p.full_name))
        from org_charges c join profiles p on p.id = c.user_id where c.fundraiser_id = f and c.status in ('claimed', 'pending')), '[]') end);
end $$;

create or replace function public.fund_save(o uuid, f uuid, title_ text, cause_ text, about_ text, goal_ int, ends_ timestamptz default null, event_ uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare id_ uuid;
begin
  if not public.is_org_officer(o, auth.uid()) then raise exception 'officers only'; end if;
  if event_ is not null and not exists (select 1 from events where id = event_ and org_id = o) then event_ := null; end if;
  if f is null then
    insert into fundraisers (org_id, title, cause, about, goal_cents, ends_at, event_id, created_by)
    values (o, trim(title_), nullif(trim(cause_), ''), nullif(trim(about_), ''), goal_, ends_, event_, auth.uid()) returning id into id_;
  else
    update fundraisers set title = trim(title_), cause = nullif(trim(cause_), ''), about = nullif(trim(about_), ''), goal_cents = goal_, ends_at = ends_, event_id = event_
     where id = f and org_id = o returning id into id_;
    if id_ is null then raise exception 'not found'; end if;
  end if;
  return id_;
end $$;

create or replace function public.fund_close(f uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer((select org_id from fundraisers where id = f), auth.uid()) then raise exception 'officers only'; end if;
  update fundraisers set closed = true, boost_until = least(boost_until, now()) where id = f;
end $$;

create or replace function public.fund_log_offline(f uuid, cents int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer((select org_id from fundraisers where id = f), auth.uid()) then raise exception 'officers only'; end if;
  if cents = 0 or abs(cents) > 1000000 then raise exception 'that amount doesn''t look right'; end if;
  update fundraisers set offline_cents = greatest(0, offline_cents + cents) where id = f;
end $$;

-- give: any amount over $1, through one of the club's ways
create or replace function public.fund_give(f uuid, cents int, method_ text, anon_ boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare x fundraisers; g orgs; sid_ text; st text; cid uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select * into x from fundraisers where id = f; select * into g from orgs where id = x.org_id;
  if x.id is null or g.school_id is distinct from public.my_school() then raise exception 'not found'; end if;
  if x.closed or (x.ends_at is not null and x.ends_at < now()) then raise exception 'this fundraiser has ended'; end if;
  if cents is null or cents < 100 or cents > 500000 then raise exception 'pick an amount from $1 to $5,000'; end if;
  if not (method_ = any (coalesce(g.pay_methods, '{}'))) or not (method_ = any (public.school_ways(g.school_id))) then raise exception 'this club doesn''t take that'; end if;
  if (select count(*) from org_charges where fundraiser_id = f and user_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then raise exception 'that''s a lot of gifts in a day. try again tomorrow'; end if;
  if method_ = 'account' then
    if (select acct_label from schools where id = g.school_id) is null then raise exception 'your school doesn''t have that set up on rally yet'; end if;
    select sid into sid_ from student_ids where user_id = auth.uid();
    if sid_ is null then raise exception 'add your id number first'; end if;
    st := 'agreed';
  elsif method_ in ('venmo', 'link') then st := 'claimed';
  else st := 'pending'; end if;
  insert into org_charges (org_id, user_id, kind, fundraiser_id, amount_cents, method, status, sid, anon)
  values (g.id, auth.uid(), 'donation', f, cents, method_, st, case when method_ = 'account' then sid_ end, coalesce(anon_, false)) returning id into cid;
  return cid;
end $$;

-- the 48 hours at the top of home: officers ask, a campus mod decides
create or replace function public.fund_boost_ask(f uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer((select org_id from fundraisers where id = f), auth.uid()) then raise exception 'officers only'; end if;
  update fundraisers set boost = 'asked' where id = f and boost in ('none', 'declined') and not closed;
  if not found then raise exception 'already asked'; end if;
end $$;

create or replace function public.fund_boost_decide(f uuid, yes boolean) returns void language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  select g.school_id into s from fundraisers x join orgs g on g.id = x.org_id where x.id = f;
  if not ((public.is_mod(auth.uid()) and s = public.my_school()) or public.is_admin(auth.uid())) then raise exception 'campus mods only'; end if;
  update fundraisers set boost = case when yes then 'approved' else 'declined' end, boost_until = case when yes then now() + interval '48 hours' end where id = f and boost = 'asked';
  if not found then raise exception 'nothing to decide'; end if;
  insert into notifications (user_id, kind, title, link)
  select m.user_id, 'org', case when yes then 'your fundraiser is at the top of home for 48 hours' else 'a campus mod passed on boosting your fundraiser' end, '/fund/' || f
  from org_members m join fundraisers x on x.org_id = m.org_id where x.id = f and m.role in ('owner', 'officer') and m.status = 'active';
end $$;

create or replace function public.funds_live() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'cause', x.cause, 'goal_cents', x.goal_cents, 'raised_cents', public.fund_raised(x.id),
      'boosted', coalesce(x.boost_until > now(), false), 'org', jsonb_build_object('id', g.id, 'name', g.name, 'logo_path', g.logo_path, 'color', g.color)) order by coalesce(x.boost_until > now(), false) desc, x.created_at desc), '[]')
  from fundraisers x join orgs g on g.id = x.org_id
  where g.school_id = public.my_school() and g.status = 'active' and not x.closed and (x.ends_at is null or x.ends_at > now()) and x.created_at > now() - interval '90 days'
$$;

create or replace function public.org_funds(o uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'goal_cents', x.goal_cents, 'raised_cents', public.fund_raised(x.id),
      'closed', x.closed or (x.ends_at is not null and x.ends_at < now()), 'boost', x.boost) order by x.created_at desc), '[]')
  from fundraisers x join orgs g on g.id = x.org_id where x.org_id = o and g.school_id = public.my_school()
$$;

create or replace function public.funds_boost_queue() returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.is_mod(auth.uid()) or public.is_admin(auth.uid()) then coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'cause', x.cause, 'about', x.about, 'goal_cents', x.goal_cents,
      'org', jsonb_build_object('id', g.id, 'name', g.name)) order by x.created_at), '[]') else '[]'::jsonb end
  from fundraisers x join orgs g on g.id = x.org_id where x.boost = 'asked' and g.school_id = public.my_school()
$$;

revoke all on function public.fund_raised(uuid), public.fund_page(uuid), public.fund_save(uuid, uuid, text, text, text, int, timestamptz, uuid), public.fund_close(uuid), public.fund_log_offline(uuid, int),
  public.fund_give(uuid, int, text, boolean), public.fund_boost_ask(uuid), public.fund_boost_decide(uuid, boolean), public.funds_live(), public.org_funds(uuid), public.funds_boost_queue() from anon, public;
grant execute on function public.fund_page(uuid), public.fund_save(uuid, uuid, text, text, text, int, timestamptz, uuid), public.fund_close(uuid), public.fund_log_offline(uuid, int),
  public.fund_give(uuid, int, text, boolean), public.fund_boost_ask(uuid), public.fund_boost_decide(uuid, boolean), public.funds_live(), public.org_funds(uuid), public.funds_boost_queue() to authenticated;

-- a sample on the hidden campus: the Entrepreneurship Society's pitch night for Habitat
do $$
declare demo uuid; o uuid; f uuid; ppl uuid[]; i int;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  select id into o from public.orgs where school_id = demo and name = 'Entrepreneurship Society';
  if o is null or exists (select 1 from public.fundraisers where org_id = o) then return; end if;
  insert into public.fundraisers (org_id, title, cause, about, goal_cents, offline_cents, ends_at, boost, boost_until, created_by)
  values (o, 'pitch night for habitat', 'proceeds to Habitat for Humanity', 'every ticket and donation goes to the Troy Habitat build this spring. we match the first $500.', 150000, 21000, now() + interval '12 days', 'approved', now() + interval '40 hours',
    (select user_id from public.org_members where org_id = o and role = 'owner' limit 1)) returning id into f;
  select array_agg(id) into ppl from (select id from public.profiles where school_id = demo and school_email like 'demo.%' and school_email not like 'demo.crowd%' order by school_email limit 14) z;
  for i in 1 .. coalesce(cardinality(ppl), 0) loop
    insert into public.org_charges (org_id, user_id, kind, fundraiser_id, amount_cents, method, status, anon, created_at)
    values (o, ppl[i], 'donation', f, (array[1000, 2000, 2500, 5000, 1500])[1 + i % 5], 'venmo', 'paid', i % 6 = 0, now() - (i || ' hours')::interval);
  end loop;
end $$;

-- the money officers' heads-up names the fundraiser and opens it, where they confirm gifts
create or replace function public.org_charge_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; what text; amt text; u uuid;
begin
  if new.status not in ('claimed', 'pending') then return new; end if;
  select split_part(full_name, ' ', 1) into who from profiles where id = new.user_id;
  select coalesce((select title from org_dues where id = new.dues_id), (select title from events where id = new.event_id), (select title from fundraisers where id = new.fundraiser_id), 'a payment') into what;
  amt := '$' || trim(to_char(new.amount_cents / 100.0, 'FM999990.00'));
  foreach u in array public.org_money_officers(new.org_id) loop
    perform public.notify(u, 'dues',
      case when new.status = 'claimed' then coalesce(who, 'someone') || ' says they ' || case when new.kind = 'donation' then 'gave ' else 'paid ' end || amt
           else coalesce(who, 'someone') || ' will ' || case when new.kind = 'donation' then 'give ' else 'pay ' end || amt || ' in person' end,
      case when new.fundraiser_id is not null then '/fund/' || new.fundraiser_id else '/org/manage/' || new.org_id end,
      what || case when new.status = 'claimed' then ' · check it came through, then confirm' else ' · mark it when they hand it over' end);
  end loop;
  return new;
end $$;
