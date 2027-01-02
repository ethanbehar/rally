-- The club dashboard's today page as blocks the officers arrange together, and a real money page: a budget for each category, what was in the
-- bank to begin with, who's owed money back, and what people paid through rally counted in by itself.
/* one arrangement for the club's today page (spot is the club), and one for each event being planned (spot is the event) */
create table if not exists public.org_dash (org_id uuid not null references public.orgs(id) on delete cascade, spot uuid not null, blocks jsonb not null, updated_by uuid references public.profiles(id) on delete set null, updated_at timestamptz not null default now(), primary key (org_id, spot));
alter table public.org_dash enable row level security;
revoke all on public.org_dash from anon, authenticated;

create or replace function public.ws_dash(o uuid, ev uuid default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin perform public.ws_need(o); return (select d.blocks from org_dash d where d.org_id = o and d.spot = coalesce(ev, o)); end $$;

create or replace function public.ws_dash_save(o uuid, blocks jsonb, ev uuid default null) returns void language plpgsql security definer set search_path = public as $$
declare b jsonb; l jsonb;
begin
  perform public.ws_need(o);
  if ev is not null and not exists (select 1 from events where id = ev and org_id = o) then raise exception 'that event isn''t this club''s'; end if;
  if jsonb_typeof(ws_dash_save.blocks) is distinct from 'array' or jsonb_array_length(ws_dash_save.blocks) > 40 then raise exception 'that''s too many blocks'; end if;
  if length(ws_dash_save.blocks::text) > 200000 then raise exception 'that''s more than fits'; end if;
  for b in select * from jsonb_array_elements(ws_dash_save.blocks) loop
    if jsonb_typeof(b) <> 'object' or coalesce(b ->> 'id', '') !~ '^[a-z0-9_-]{1,40}$' or coalesce(b ->> 'kind', '') !~ '^[a-z]{1,20}$' then raise exception 'that block doesn''t look right'; end if;
    if coalesce(b ->> 'url', '') <> '' and b ->> 'url' !~* '^(https://|mailto:)' then raise exception 'links start with https'; end if;
    if jsonb_typeof(b -> 'links') = 'array' then for l in select * from jsonb_array_elements(b -> 'links') loop if coalesce(l ->> 'url', '') !~* '^(https://|mailto:)' then raise exception 'links start with https'; end if; end loop; end if;
  end loop;
  insert into org_dash (org_id, spot, blocks, updated_by) values (o, coalesce(ev, o), ws_dash_save.blocks, auth.uid()) on conflict (org_id, spot) do update set blocks = excluded.blocks, updated_by = excluded.updated_by, updated_at = now();
end $$;
create or replace function public.org_dash_event_gone() returns trigger language plpgsql security definer set search_path = public as $$ begin delete from org_dash where spot = old.id; return old; end $$;
drop trigger if exists org_dash_event_gone on public.events;
create trigger org_dash_event_gone after delete on public.events for each row execute function public.org_dash_event_gone();

/* ---------- money ---------- */
create table if not exists public.org_money (org_id uuid primary key references public.orgs(id) on delete cascade, start_cents int not null default 0, start_on date, /* dues and fees paid on rally count as money in */ auto boolean not null default true);
create table if not exists public.org_budgets (org_id uuid not null references public.orgs(id) on delete cascade, sem date not null, category text not null check (char_length(category) between 1 and 30), cents int not null check (cents >= 0), primary key (org_id, sem, category));
alter table public.org_money enable row level security; alter table public.org_budgets enable row level security;
revoke all on public.org_money, public.org_budgets from anon, authenticated;
alter table public.org_ledger add column if not exists paid_back_at timestamptz, add column if not exists paid_back_by uuid references public.profiles(id) on delete set null;

create or replace function public.ws_need_money(o uuid) returns void language plpgsql stable security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  if not coalesce((select handles_money or role = 'owner' from org_members where org_id = o and user_id = auth.uid() and status = 'active'), false) then raise exception 'the treasurer or president does this'; end if;
end $$;
revoke all on function public.ws_need_money(uuid) from public, anon, authenticated;

create or replace function public.ws_money(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s0 date := public.ws_sem_start();
begin
  perform public.ws_need(o);
  return jsonb_build_object('since', s0,
    'dues', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'amount_cents', d.amount_cents, 'due_at', d.due_at,
        'paid', (select count(*) from org_dues_payments pd join org_members m on m.org_id = o and m.user_id = pd.user_id and m.status = 'active' where pd.dues_id = d.id),
        'of', (select count(*) from org_members m where m.org_id = o and m.status = 'active')) order by d.created_at desc), '[]'::jsonb) from org_dues d where d.org_id = o),
    'ledger', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'amount_cents', l.amount_cents, 'category', l.category, 'note', l.note, 'receipt_path', l.receipt_path,
        'on_date', l.on_date, 'status', l.status, 'paid_by_id', l.paid_by, 'paid_by', (select split_part(full_name, ' ', 1) from profiles where id = l.paid_by), 'event_id', l.event_id, 'event', (select title from events where id = l.event_id),
        'owed', l.status = 'approved' and l.paid_back_at is null, 'paid_back_at', l.paid_back_at)
        order by l.on_date desc, l.created_at desc), '[]'::jsonb) from org_ledger l where l.org_id = o and l.on_date >= s0 - 1100),
    'income', (select coalesce(sum(amount_cents), 0) from org_ledger where org_id = o and kind = 'income' and on_date >= s0),
    'expense', (select coalesce(sum(amount_cents), 0) from org_ledger where org_id = o and kind = 'expense' and status in ('recorded', 'approved') and on_date >= s0),
    'tickets', (select coalesce(jsonb_agg(jsonb_build_object('event', e.title, 'paid', c.paid, 'owed', c.owed)), '[]'::jsonb) from (
        select event_id, count(*) filter (where status = 'paid') paid, count(*) filter (where status <> 'paid') owed from org_charges where org_id = o and kind = 'ticket' group by event_id) c join events e on e.id = c.event_id),
    -- what people paid through rally, a line for each thing each month
    'auto', case when coalesce((select m.auto from org_money m where m.org_id = o), true) then (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'category', x.cat, 'on_date', x.at, 'cents', x.cents, 'n', x.n, 'event_id', x.ev) order by x.at desc), '[]'::jsonb) from (
        select 'd' || d.id || to_char(min(p.paid_at), 'YYYYMM') as id, d.title, 'dues' as cat, max(p.paid_at)::date as at, count(*)::int as n, (count(*) * d.amount_cents)::int as cents, null::uuid as ev
          from org_dues_payments p join org_dues d on d.id = p.dues_id where d.org_id = o and p.paid_at >= s0 - 1100 group by d.id, date_trunc('month', p.paid_at)
        union all
        select 'c' || coalesce(c.event_id, c.fundraiser_id, o) || to_char(min(coalesce(c.settled_at, c.created_at)), 'YYYYMM'), coalesce(e.title, 'fundraiser'), case when c.kind = 'ticket' then 'tickets' else c.kind end, max(coalesce(c.settled_at, c.created_at))::date, count(*)::int, sum(c.amount_cents)::int, c.event_id
          from org_charges c left join events e on e.id = c.event_id where c.org_id = o and c.status = 'paid' and c.kind <> 'dues' and c.created_at >= s0 - 1100 group by c.kind, c.event_id, c.fundraiser_id, e.title, date_trunc('month', coalesce(c.settled_at, c.created_at))) x where x.cents > 0) else '[]'::jsonb end,
    'auto_on', coalesce((select m.auto from org_money m where m.org_id = o), true),
    'start_cents', coalesce((select m.start_cents from org_money m where m.org_id = o), 0), 'start_on', (select m.start_on from org_money m where m.org_id = o),
    'budgets', (select coalesce(jsonb_agg(jsonb_build_object('sem', b.sem, 'category', b.category, 'cents', b.cents) order by b.cents desc), '[]'::jsonb) from org_budgets b where b.org_id = o and b.sem >= s0 - 1100),
    'treasurer', coalesce((select handles_money or role = 'owner' from org_members where org_id = o and user_id = auth.uid()), false));
end $$;

create or replace function public.ws_money_set(o uuid, patch jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.ws_need_money(o);
  insert into org_money (org_id) values (o) on conflict do nothing;
  update org_money set start_cents = case when patch ? 'start_cents' then greatest(-100000000, least(100000000, (patch ->> 'start_cents')::int)) else start_cents end,
    start_on = case when patch ? 'start_cents' then current_date else start_on end, auto = coalesce((patch ->> 'auto')::boolean, auto) where org_id = o;
end $$;

/** what a category gets this semester. nothing takes it away */
create or replace function public.ws_budget_set(o uuid, sem date, cat text, cents int) returns void language plpgsql security definer set search_path = public as $$
declare k text := lower(left(btrim(coalesce(cat, '')), 30));
begin
  perform public.ws_need_money(o);
  if k = '' then raise exception 'what''s it for?'; end if;
  if ws_budget_set.cents is null or ws_budget_set.cents <= 0 then delete from org_budgets b where b.org_id = o and b.sem = ws_budget_set.sem and b.category = k; return; end if;
  if (select count(*) from org_budgets b where b.org_id = o and b.sem = ws_budget_set.sem) >= 40 then raise exception 'that''s 40 already'; end if;
  insert into org_budgets (org_id, sem, category, cents) values (o, ws_budget_set.sem, k, least(ws_budget_set.cents, 100000000)) on conflict on constraint org_budgets_pkey do update set cents = excluded.cents;
end $$;

/** everything one person is owed, handed back (or not, if it was a slip) */
create or replace function public.ws_paid_back(o uuid, ids uuid[], is_on boolean) returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  perform public.ws_need_money(o);
  update org_ledger set paid_back_at = case when is_on then now() end, paid_back_by = case when is_on then auth.uid() end where org_id = o and id = any (ids) and status = 'approved';
  if is_on then
    for r in select l.paid_by, sum(l.amount_cents)::int as cents from org_ledger l where l.org_id = o and l.id = any (ids) and l.status = 'approved' and l.paid_by is not null and l.paid_by <> auth.uid() group by l.paid_by loop
      perform public.notify(r.paid_by, 'org_task', (select name from orgs where id = o) || ' paid you back', '/org/' || o, '$' || trim(to_char(r.cents / 100.0, 'FM999990.00')));
    end loop;
  end if;
end $$;

create or replace function public.ws_ledger_save(o uuid, patch jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare lid uuid; req boolean := coalesce((patch->>'request')::boolean, false); ev uuid := nullif(patch ->> 'event_id', '')::uuid; who uuid := nullif(patch ->> 'paid_by', '')::uuid;
begin
  perform public.ws_need(o);
  if ev is not null and not exists (select 1 from events where id = ev and org_id = o) then raise exception 'that event isn''t this club''s'; end if;
  if who is not null and who <> auth.uid() and not exists (select 1 from org_members where org_id = o and user_id = who) then raise exception 'they''re not in the club'; end if;
  if patch ? 'id' then
    update org_ledger set kind = case when status = 'recorded' and patch ->> 'kind' in ('income', 'expense') then patch ->> 'kind' else kind end, amount_cents = case when status = 'recorded' then coalesce((patch ->> 'amount_cents')::int, amount_cents) else amount_cents end,
      category = case when patch ? 'category' then coalesce(nullif(left(trim(patch ->> 'category'), 30), ''), 'other') else category end, note = case when patch ? 'note' then nullif(left(trim(patch ->> 'note'), 200), '') else note end,
      on_date = coalesce(nullif(patch ->> 'on_date', '')::date, on_date), event_id = case when patch ? 'event_id' then ev else event_id end, paid_by = case when patch ? 'paid_by' and status = 'recorded' then who else paid_by end,
      receipt_path = case when patch ? 'receipt_path' then nullif(patch ->> 'receipt_path', '') else receipt_path end
      where id = (patch ->> 'id')::uuid and org_id = o and status in ('recorded', 'approved') returning id into lid;
    if lid is null then raise exception 'that one can''t be changed'; end if;
    return lid;
  end if;
  insert into org_ledger (org_id, kind, amount_cents, category, note, receipt_path, paid_by, on_date, event_id, status, created_by)
    values (o, case when patch->>'kind' = 'income' then 'income' else 'expense' end, (patch->>'amount_cents')::int, coalesce(nullif(left(trim(patch->>'category'), 30), ''), 'other'),
      nullif(left(trim(coalesce(patch->>'note', '')), 200), ''), nullif(patch->>'receipt_path', ''), coalesce(who, auth.uid()),
      coalesce(nullif(patch->>'on_date', '')::date, current_date), ev, case when req then 'requested' else 'recorded' end, auth.uid()) returning id into lid;
  if req then
    insert into notifications (user_id, kind, title, body, link)
      select m.user_id, 'org_task', (select name from orgs where id = o) || ' · reimbursement to approve', coalesce(patch->>'note', 'an expense'), '/org/workspace/' || o || '?tab=money'
      from org_members m where m.org_id = o and m.status = 'active' and (m.handles_money or m.role = 'owner') and m.user_id <> auth.uid();
  end if;
  return lid;
end $$;
revoke all on function public.ws_dash(uuid, uuid), public.ws_dash_save(uuid, jsonb, uuid), public.ws_money_set(uuid, jsonb), public.ws_budget_set(uuid, date, text, int), public.ws_paid_back(uuid, uuid[], boolean) from public, anon;
grant execute on function public.ws_dash(uuid, uuid), public.ws_dash_save(uuid, jsonb, uuid), public.ws_money_set(uuid, jsonb), public.ws_budget_set(uuid, date, text, int), public.ws_paid_back(uuid, uuid[], boolean) to authenticated;

-- a note knows which event it was about
CREATE OR REPLACE FUNCTION public.ws_notes(o uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public.ws_need(o);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'event_id', n.event_id, 'kind', n.kind, 'title', n.title, 'body', n.body, 'decisions', n.decisions, 'held_on', coalesce(n.held_on, n.created_at::date),
      'attendees', (select coalesce(jsonb_agg(split_part(full_name, ' ', 1)), '[]'::jsonb) from profiles where id = any (n.attendee_ids)), 'attendee_ids', n.attendee_ids,
      'by', (select split_part(full_name, ' ', 1) from profiles where id = n.author_id),
      'actions', (select coalesce(jsonb_agg(public.ws_task_json(t)), '[]'::jsonb) from org_tasks t where t.note_id = n.id)) order by coalesce(n.held_on, n.created_at::date) desc), '[]'::jsonb)
    from org_notes n where n.org_id = o);
end $function$;

