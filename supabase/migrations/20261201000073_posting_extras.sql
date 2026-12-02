-- What the new posting menu can say about a task or an event, and the bits of money setup it needs.

-- ---------- tasks ----------
alter table public.tasks add column directions text check (char_length(directions) <= 50);
alter table public.tasks add column reward_text text check (char_length(reward_text) between 2 and 18);
alter table public.tasks add column long_term boolean not null default false;
alter table public.tasks add column photo_paths text[] not null default '{}';
alter table public.tasks add column paid_from_balance boolean not null default false;
-- a task pays $5–$500, or gives something else instead (pizza, a coffee) and pays nothing
alter table public.tasks drop constraint if exists tasks_pay_cents_check;
alter table public.tasks add constraint tasks_pay_or_reward check (
  (reward_text is not null and pay_cents = 0) or (pay_cents between 500 and 50000));

-- Nobody marks their own task as paid when they post it. A task that gives something else instead of money
-- has nothing to hold, so it's ready to claim as soon as it's posted.
create or replace function public.task_insert_hold() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    new.paid_held := new.reward_text is not null and new.pay_cents = 0;
    new.paid_from_balance := false;
    new.payment_intent_id := null;
  end if;
  return new;
end $$;
create trigger tasks_insert_hold before insert on public.tasks for each row execute function public.task_insert_hold();

-- pay for your own task out of your Rally balance instead of a card
create or replace function public.hold_task_from_balance(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare tk public.tasks; bal int;
begin
  select * into tk from public.tasks where id = t for update;
  if tk.poster_id is distinct from auth.uid() then raise exception 'not your task'; end if;
  if tk.paid_held then return; end if;
  if tk.status <> 'open' then raise exception 'this task isn''t open'; end if;
  select coalesce(sum(amount_cents) filter (where kind in ('task_earning', 'payout', 'adjustment')), 0) into bal
    from public.ledger_entries where user_id = auth.uid();
  if bal < tk.pay_cents then raise exception 'not enough in your rally balance · use a card'; end if;
  insert into public.ledger_entries (user_id, amount_cents, kind, task_id, note) values (auth.uid(), -tk.pay_cents, 'adjustment', t, 'held for ' || tk.title);
  update public.tasks set paid_held = true, paid_from_balance = true where id = t;
end $$;
grant execute on function public.hold_task_from_balance(uuid) to authenticated;

-- cancelling an open task you paid from your balance gives the money back
create or replace function public.refund_balance_hold() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' and old.paid_from_balance then
    insert into public.ledger_entries (user_id, amount_cents, kind, task_id, note) values (old.poster_id, old.pay_cents, 'adjustment', old.id, 'refund · ' || old.title);
  end if;
  return new;
end $$;
create trigger tasks_refund_balance after update on public.tasks for each row execute function public.refund_balance_hold();

-- finishing a task: money tasks pay out as before; a "something else" task just closes
create or replace function public.complete_task_internal(t uuid, auto boolean) returns public.tasks
language plpgsql security definer set search_path = public as $$
declare
  tk public.tasks;
begin
  update public.tasks set status = 'completed', completed_at = now()
   where id = t and status = 'review' returning * into tk;
  if tk.id is null then raise exception 'not waiting on a confirm'; end if;
  if tk.pay_cents > 0 then
    insert into public.ledger_entries (user_id, amount_cents, kind, task_id, note)
    values (tk.claimer_id, tk.pay_cents, 'task_earning', tk.id, tk.title),
           (tk.poster_id, -tk.pay_cents, 'task_charge', tk.id, tk.title);
    perform public.system_message(tk.thread_id,
      case when auto then 'auto-confirmed' else 'confirmed' end || ' · +$' || (tk.pay_cents / 100.0)::numeric(10,2),
      jsonb_build_object('event', 'paid', 'money', true));
    insert into public.notifications (user_id, kind, title, link)
    values (tk.claimer_id, 'task_paid', '+$' || (tk.pay_cents / 100.0)::numeric(10,2) || ' added to your balance', '/task/' || tk.id);
  else
    perform public.system_message(tk.thread_id,
      case when auto then 'auto-confirmed' else 'confirmed' end || ' · you''re getting ' || tk.reward_text,
      jsonb_build_object('event', 'paid'));
    insert into public.notifications (user_id, kind, title, link)
    values (tk.claimer_id, 'task_paid', 'done · you''re getting ' || tk.reward_text, '/task/' || tk.id);
  end if;
  return tk;
end $$;
revoke execute on function public.complete_task_internal(uuid, boolean) from authenticated, anon, public;

-- the "claimed" message says what's held, or what they'll get
create or replace function public.claim_message_fix() returns trigger
language plpgsql security definer set search_path = public as $$
declare tk public.tasks;
begin
  if new.kind = 'system' and new.meta ->> 'event' = 'claimed' then
    select * into tk from public.tasks where thread_id = new.thread_id;
    if tk.id is not null and tk.pay_cents = 0 and tk.reward_text is not null then
      new.body := replace(new.body, ' · $0.00 is held', ' · for ' || tk.reward_text);
    end if;
  end if;
  return new;
end $$;
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'messages' and column_name = 'meta') then
    create trigger messages_claim_fix before insert on public.messages for each row execute function public.claim_message_fix();
  end if;
end $$;

-- ---------- events ----------
alter table public.events add column directions text check (char_length(directions) <= 50);
alter table public.events add column virtual_link text check (char_length(virtual_link) <= 200);
alter table public.events add column rain_location text check (char_length(rain_location) <= 40);
alter table public.events add column signup_mode text not null default 'first' check (signup_mode in ('first', 'pick'));
alter table public.events add column highlights text[] not null default '{}' check (array_length(highlights, 1) is null or array_length(highlights, 1) <= 6);
alter table public.events add column perks jsonb not null default '{}';
alter table public.events add column comments_on boolean not null default true;
alter table public.events add column ticket_link text check (char_length(ticket_link) <= 200);
alter table public.events add column signup_form text check (char_length(signup_form) <= 200);
alter table public.events add column cohost_org_ids uuid[] not null default '{}';

-- comments switched off on an event: nobody but its hosts can comment
create or replace function public.guard_event_comments() returns trigger
language plpgsql security definer set search_path = public as $$
declare ev public.events;
begin
  if new.target_type::text <> 'event' then return new; end if;
  select * into ev from public.events where id = new.target_id;
  if ev.id is not null and not ev.comments_on and not (ev.created_by = new.author_id or (ev.org_id is not null and public.is_org_officer(ev.org_id, new.author_id))) then
    raise exception 'comments are off for this event';
  end if;
  return new;
end $$;
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'comments' and column_name = 'author_id') then
    create trigger comments_event_guard before insert on public.comments for each row execute function public.guard_event_comments();
  end if;
end $$;

-- invite people to an invite-only event: it shows up for them and they get a heads up
create or replace function public.invite_to_event(e uuid, people uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare ev public.events; n int := 0; p uuid;
begin
  select * into ev from public.events where id = e;
  if ev.id is null then raise exception 'event not found'; end if;
  if not (ev.created_by = auth.uid() or (ev.org_id is not null and public.is_org_officer(ev.org_id))) then raise exception 'only the host can invite'; end if;
  foreach p in array coalesce(people, '{}') loop
    if p = auth.uid() or public.is_blocked_between(auth.uid(), p) then continue; end if;
    insert into public.event_rsvps (event_id, user_id, status) values (e, p, 'saved') on conflict do nothing;
    if found then
      n := n + 1;
      perform public.notify(p, 'event', 'you''re invited · ' || ev.title, '/event/' || e, null);
    end if;
  end loop;
  return n;
end $$;
grant execute on function public.invite_to_event(uuid, uuid[]) to authenticated;

-- ---------- a club's money settings ----------
alter table public.orgs add column money_on boolean not null default false;
alter table public.orgs add column money_collect text[] not null default '{}';
alter table public.orgs add column money_dest text check (money_dest in ('union', 'bank'));
alter table public.orgs add column dues_cents int check (dues_cents between 0 and 100000);
alter table public.orgs add column dues_period text check (dues_period in ('semester', 'year'));

create or replace function public.set_org_money(o uuid, collect text[], dest text, dues int default null, period text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if dest not in ('union', 'bank') then raise exception 'pick where the money goes'; end if;
  update public.orgs set money_on = true, money_collect = coalesce(collect, '{}'), money_dest = dest,
         dues_cents = case when 'dues' = any (coalesce(collect, '{}')) then dues end,
         dues_period = case when 'dues' = any (coalesce(collect, '{}')) then coalesce(period, 'semester') end
   where id = o;
end $$;
grant execute on function public.set_org_money(uuid, text[], text, int, text) to authenticated;
