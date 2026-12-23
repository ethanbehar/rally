-- The officer workspace: one place inside each club where the e-board runs it. Most of the pieces already existed
-- on their own screens (dues, check-in, sign-up sheets, notes, polls, announcements); this adds what was missing
-- (officer tasks, event checklists with templates, a budget, a content calendar, a member ladder, meeting notes with
-- action items, passing the club on) and the functions the dashboard, search and club switcher read.
-- Everything here is officers only: tables have row security on and no policies, and every function checks.

-- ---------- tables ----------
create table if not exists public.org_tasks (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  owner_id    uuid references public.profiles (id) on delete set null,
  due_on      date,
  event_id    uuid references public.events (id) on delete cascade,     -- set: it is a line on that event's checklist
  note_id     uuid references public.org_notes (id) on delete set null, -- set: an action item from that meeting
  done_at     timestamptz,
  done_by     uuid references public.profiles (id) on delete set null,
  position    int not null default 0,
  reminded_on date,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists org_tasks_org on public.org_tasks (org_id, done_at, due_on);
create index if not exists org_tasks_owner on public.org_tasks (owner_id) where done_at is null;
alter table public.org_tasks enable row level security;

create table if not exists public.org_task_templates (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid references public.orgs (id) on delete cascade,        -- null: built in, for every club
  name       text not null check (char_length(name) between 2 and 40),
  items      jsonb not null default '[]',                               -- [{"t": "book the room", "d": 14}]  d = days before
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.org_task_templates enable row level security;

create table if not exists public.org_ledger (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.orgs (id) on delete cascade,
  kind         text not null check (kind in ('income', 'expense')),
  amount_cents int not null check (amount_cents > 0),
  category     text not null default 'other' check (char_length(category) <= 30),
  note         text check (char_length(note) <= 200),
  receipt_path text,
  paid_by      uuid references public.profiles (id) on delete set null,
  on_date      date not null default current_date,
  event_id     uuid references public.events (id) on delete set null,
  -- recorded: just a line in the budget.  requested: someone paid and wants it back; the treasurer approves or says no.
  status       text not null default 'recorded' check (status in ('recorded', 'requested', 'approved', 'denied')),
  decided_by   uuid references public.profiles (id) on delete set null,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists org_ledger_org on public.org_ledger (org_id, on_date desc);
alter table public.org_ledger enable row level security;

create table if not exists public.org_content (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs (id) on delete cascade,
  event_id    uuid references public.events (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 100),
  kind        text not null default 'post' check (kind in ('post', 'story', 'flyer', 'reel')),
  due_on      date not null,
  owner_id    uuid references public.profiles (id) on delete set null,
  posted_at   timestamptz,
  reminded_on date,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists org_content_org on public.org_content (org_id, due_on);
alter table public.org_content enable row level security;

create table if not exists public.org_handoffs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  from_id uuid references public.profiles (id) on delete set null,
  to_id uuid references public.profiles (id) on delete set null,
  at timestamptz not null default now()
);
alter table public.org_handoffs enable row level security;

-- meeting notes get a date, who was there, what was decided
alter table public.org_notes add column if not exists held_on date;
alter table public.org_notes add column if not exists decisions text check (decisions is null or char_length(decisions) <= 4000);
alter table public.org_notes add column if not exists attendee_ids uuid[] not null default '{}';
alter table public.org_notes add column if not exists event_id uuid references public.events (id) on delete set null;
-- the ladder: interested -> came once -> regular -> officer. worked out from attendance unless an officer set it
alter table public.org_members add column if not exists stage text check (stage in ('interested', 'once', 'regular', 'officer'));
alter table public.org_members add column if not exists stage_manual boolean not null default false;
alter table public.orgs add column if not exists pinned_post_id uuid references public.posts (id) on delete set null;
alter table public.orgs add column if not exists ws_started boolean not null default false;
alter table public.events add column if not exists thanked_at timestamptz;
alter table public.polls add column if not exists anonymous boolean not null default false;
alter table public.polls add column if not exists closes_at timestamptz;

-- ---------- built-in checklist templates ----------
insert into public.org_task_templates (org_id, name, items)
select null, v.name, v.items::jsonb from (values
  ('general meeting', '[{"t":"book the room","d":7},{"t":"write the agenda","d":3},{"t":"post it on rally","d":5},{"t":"order food","d":2},{"t":"make the slides","d":1},{"t":"open check-in at the door","d":0},{"t":"send notes to members","d":-1}]'),
  ('trip', '[{"t":"pick the date and place","d":28},{"t":"book transportation","d":21},{"t":"set the price and open sign-ups","d":18},{"t":"collect waivers","d":7},{"t":"collect payments","d":7},{"t":"sort rides and seats","d":3},{"t":"send the packing list","d":2},{"t":"check everyone in at pickup","d":0},{"t":"post photos to the album","d":-1}]'),
  ('fundraiser', '[{"t":"pick the cause and goal","d":21},{"t":"get it approved","d":18},{"t":"book the table or space","d":14},{"t":"buy supplies","d":5},{"t":"make the flyer","d":10},{"t":"fill volunteer shifts","d":4},{"t":"set up how people pay","d":3},{"t":"count and record what came in","d":-1},{"t":"thank donors","d":-2}]'),
  ('social', '[{"t":"pick the place","d":10},{"t":"set a budget","d":9},{"t":"post it on rally","d":7},{"t":"buy food and drinks","d":1},{"t":"make a playlist","d":1},{"t":"clean up","d":0}]'),
  ('workshop', '[{"t":"confirm the speaker","d":21},{"t":"book the room","d":14},{"t":"list what people should bring","d":7},{"t":"post it on rally","d":7},{"t":"test the projector","d":0},{"t":"open check-in at the door","d":0},{"t":"share slides after","d":-1}]'),
  ('tabling', '[{"t":"reserve the table","d":10},{"t":"fill shifts","d":4},{"t":"print the QR to join","d":2},{"t":"pack the banner and handouts","d":1},{"t":"bring candy","d":0},{"t":"message everyone who signed up","d":-1}]')
) as v(name, items)
where not exists (select 1 from public.org_task_templates t where t.org_id is null and t.name = v.name);

-- ---------- helpers ----------
create or replace function public.ws_need(o uuid) returns void language plpgsql stable security definer set search_path = public as $$
begin if not public.is_org_officer(o) then raise exception 'officers only'; end if; end $$;

-- when the semester started (spring: jan 1, summer: jun 1, fall: aug 1)
create or replace function public.ws_sem_start() returns date language sql stable as $$
  select case when extract(month from current_date) >= 8 then make_date(extract(year from current_date)::int, 8, 1)
              when extract(month from current_date) >= 6 then make_date(extract(year from current_date)::int, 6, 1)
              else make_date(extract(year from current_date)::int, 1, 1) end $$;

create or replace function public.ws_task_json(t public.org_tasks) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', t.id, 'org_id', t.org_id, 'title', t.title, 'due_on', t.due_on, 'done', t.done_at is not null, 'done_at', t.done_at,
    'owner_id', t.owner_id, 'owner', (select split_part(full_name, ' ', 1) from profiles where id = t.owner_id),
    'owner_path', (select avatar_path from profiles where id = t.owner_id),
    'event_id', t.event_id, 'event', (select title from events where id = t.event_id), 'note_id', t.note_id, 'mine', t.owner_id = auth.uid()) $$;

-- a new club's first tasks, so the workspace is useful in the first five minutes
create or replace function public.ws_start(o uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if (select ws_started from orgs where id = o) then return; end if;
  perform set_config('rally.bypass', 'on', true);
  update orgs set ws_started = true where id = o;
  if exists (select 1 from org_tasks where org_id = o) then return; end if;
  insert into org_tasks (org_id, title, owner_id, due_on, position, created_by)
  select o, v.t, auth.uid(), current_date + v.d, v.p, auth.uid() from (values
    ('invite your e-board and give them titles', 2, 1), ('import your members (paste emails or share the link)', 4, 2),
    ('post your first event and pick a checklist', 7, 3), ('set dues, if your club has them', 10, 4)) as v(t, d, p);
end $$;

-- ---------- the dashboard ----------
create or replace function public.ws_home(o uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sem date := public.ws_sem_start(); ev record; last record; ann record; pl record; ct record; d record;
  total int; out jsonb; tasks_due int; unpaid int := 0; paid int := 0; inc int; exp int;
begin
  perform public.ws_need(o); perform public.ws_start(o);
  select count(*) into total from org_members where org_id = o and status = 'active';
  select e.* into ev from events e where e.org_id = o and e.status = 'scheduled' and coalesce(e.ends_at, e.starts_at + interval '2 hours') > now() order by e.starts_at limit 1;
  select e.* into last from events e where e.org_id = o and e.status = 'scheduled' and coalesce(e.ends_at, e.starts_at + interval '2 hours') <= now() order by e.starts_at desc limit 1;
  select p.* into ann from posts p where p.org_id = o order by p.created_at desc limit 1;
  select p.* into pl from polls p join threads t on t.id = p.thread_id where t.org_id = o and p.closed_at is null and (p.closes_at is null or p.closes_at > now()) order by p.created_at desc limit 1;
  select c.* into ct from org_content c where c.org_id = o and c.posted_at is null order by c.due_on limit 1;
  select x.* into d from org_dues x where x.org_id = o order by x.created_at desc limit 1;
  if d.id is not null then
    select count(*) filter (where pd.user_id is not null), count(*) filter (where pd.user_id is null) into paid, unpaid
      from org_members m left join org_dues_payments pd on pd.dues_id = d.id and pd.user_id = m.user_id where m.org_id = o and m.status = 'active';
  end if;
  select coalesce(sum(amount_cents) filter (where kind = 'income'), 0), coalesce(sum(amount_cents) filter (where kind = 'expense' and status in ('recorded', 'approved')), 0)
    into inc, exp from org_ledger where org_id = o and on_date >= sem;
  select count(*) into tasks_due from org_tasks where org_id = o and done_at is null and due_on <= current_date + 1;
  out := jsonb_build_object(
    'org', (select jsonb_build_object('id', id, 'name', name, 'logo_path', logo_path, 'color', color, 'initials', initials, 'pinned_post_id', pinned_post_id) from orgs where id = o),
    'role', public.org_role(o, me), 'members_total', total,
    'today', jsonb_build_object('tasks_due', tasks_due, 'unpaid', unpaid,
      'rsvp_closes', (select jsonb_build_object('title', title, 'at', signups_close_at) from events where org_id = o and signups_close_at between now() and now() + interval '2 days' order by signups_close_at limit 1),
      'requests', (select count(*) from org_ledger where org_id = o and status = 'requested'),
      'content_due', (select count(*) from org_content where org_id = o and posted_at is null and due_on <= current_date + 1)),
    'event', case when ev.id is null then null else jsonb_build_object('id', ev.id, 'title', ev.title, 'starts_at', ev.starts_at, 'capacity', ev.capacity,
      'going', (select count(*) from event_rsvps r where r.event_id = ev.id and r.status = 'going'),
      'check_done', (select count(*) from org_tasks where event_id = ev.id and done_at is not null), 'check_total', (select count(*) from org_tasks where event_id = ev.id)) end,
    'last_event', case when last.id is null then null else jsonb_build_object('id', last.id, 'title', last.title, 'starts_at', last.starts_at,
      'going', (select count(*) from event_rsvps r where r.event_id = last.id and r.status = 'going'),
      'came', (select count(*) from event_rsvps r where r.event_id = last.id and r.checked_in_at is not null),
      'stars', (select round(avg(stars)::numeric, 1) from event_ratings where event_id = last.id)) end,
    'tasks', jsonb_build_object(
      'mine', (select coalesce(jsonb_agg(public.ws_task_json(t) order by t.due_on nulls last), '[]'::jsonb) from (select * from org_tasks where org_id = o and done_at is null and owner_id = me order by due_on nulls last limit 3) t),
      'mine_n', (select count(*) from org_tasks where org_id = o and done_at is null and owner_id = me),
      'open_n', (select count(*) from org_tasks where org_id = o and done_at is null),
      'overdue_n', (select count(*) from org_tasks where org_id = o and done_at is null and due_on < current_date)),
    'members', jsonb_build_object('total', total,
      'new_week', (select count(*) from org_members where org_id = o and status = 'active' and joined_at > now() - interval '7 days'),
      'inactive', (select count(*) from org_members m where m.org_id = o and m.status = 'active' and m.joined_at < now() - interval '30 days' and not exists (
          select 1 from event_rsvps r join events e on e.id = r.event_id where e.org_id = o and r.user_id = m.user_id and r.checked_in_at > now() - interval '30 days'))),
    'money', jsonb_build_object('dues', case when d.id is null then null else jsonb_build_object('id', d.id, 'title', d.title, 'amount_cents', d.amount_cents, 'paid', paid, 'unpaid', unpaid) end,
      'income', inc, 'expense', exp, 'left', inc - exp),
    'announcement', case when ann.id is null then null else jsonb_build_object('id', ann.id, 'title', coalesce(nullif(ann.title, ''), left(ann.body, 60)), 'at', ann.created_at,
      'seen', (select count(*) from notifications n where n.link = '/post/' || ann.id and n.read_at is not null),
      'of', (select count(*) from notifications n where n.link = '/post/' || ann.id), 'pinned', (select pinned_post_id from orgs where id = o) = ann.id) end,
    'poll', case when pl.id is null then null else jsonb_build_object('id', pl.id, 'thread_id', pl.thread_id, 'question', pl.question, 'closes_at', pl.closes_at,
      'voters', (select count(distinct user_id) from poll_votes where poll_id = pl.id)) end,
    'content', case when ct.id is null then null else jsonb_build_object('id', ct.id, 'title', ct.title, 'kind', ct.kind, 'due_on', ct.due_on,
      'left', (select count(*) from org_content where org_id = o and posted_at is null)) end,
    'stats', jsonb_build_object('since', sem, 'members', total,
      'events', (select count(*) from events where org_id = o and status = 'scheduled' and starts_at >= sem and starts_at < now()),
      'avg_came', (select coalesce(round(avg(c)), 0) from (select count(*) filter (where r.checked_in_at is not null) c from events e left join event_rsvps r on r.event_id = e.id
                    where e.org_id = o and e.status = 'scheduled' and e.starts_at >= sem and e.starts_at < now() group by e.id) x),
      'income', inc, 'expense', exp));
  return out;
end $$;

-- ---------- tasks ----------
create or replace function public.ws_tasks(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  return (select coalesce(jsonb_agg(public.ws_task_json(t) order by (t.done_at is not null), t.due_on nulls last, t.position, t.created_at), '[]'::jsonb)
    from org_tasks t where t.org_id = o and (t.done_at is null or t.done_at > now() - interval '30 days'));
end $$;

create or replace function public.ws_task_save(o uuid, patch jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.org_tasks; tid uuid := nullif(patch->>'id', '')::uuid; own uuid := nullif(patch->>'owner_id', '')::uuid; ev uuid := nullif(patch->>'event_id', '')::uuid;
begin
  perform public.ws_need(o);
  if own is not null and not public.is_org_officer(o, own) then raise exception 'tasks go to officers'; end if;
  if ev is not null and not exists (select 1 from events where id = ev and org_id = o) then raise exception 'that event is not this club''s'; end if;
  if tid is null then
    insert into org_tasks (org_id, title, owner_id, due_on, event_id, note_id, created_by, position)
      values (o, left(trim(patch->>'title'), 120), own, nullif(patch->>'due_on', '')::date, ev, nullif(patch->>'note_id', '')::uuid, auth.uid(),
              coalesce((select max(position) + 1 from org_tasks where org_id = o), 0)) returning * into r;
  else
    update org_tasks set title = coalesce(nullif(left(trim(patch->>'title'), 120), ''), title),
      owner_id = case when patch ? 'owner_id' then own else owner_id end,
      due_on = case when patch ? 'due_on' then nullif(patch->>'due_on', '')::date else due_on end,
      event_id = case when patch ? 'event_id' then ev else event_id end, reminded_on = null
      where id = tid and org_id = o returning * into r;
    if r.id is null then raise exception 'no such task'; end if;
  end if;
  if own is not null and own <> auth.uid() and (tid is null or patch ? 'owner_id') then
    insert into notifications (user_id, kind, title, body, link)
      values (own, 'org_task', (select name from orgs where id = o) || ' · a task for you', r.title, '/org/workspace/' || o || '?tab=tasks');
  end if;
  return public.ws_task_json(r);
end $$;

create or replace function public.ws_task_done(task uuid, done boolean default true) returns void language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  select org_id into o from org_tasks where id = task; if o is null then raise exception 'no such task'; end if;
  perform public.ws_need(o);
  update org_tasks set done_at = case when done then now() end, done_by = case when done then auth.uid() end where id = task;
end $$;

create or replace function public.ws_task_remove(task uuid) returns void language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  select org_id into o from org_tasks where id = task; if o is null then return; end if;
  perform public.ws_need(o); delete from org_tasks where id = task;
end $$;

create or replace function public.ws_templates(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'items', items, 'own', org_id is not null) order by (org_id is null) desc, created_at), '[]'::jsonb)
    from org_task_templates where org_id is null or org_id = o);
end $$;

create or replace function public.ws_template_save(o uuid, name text, items jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  perform public.ws_need(o);
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) not between 1 and 30 then raise exception 'a template needs 1 to 30 tasks'; end if;
  insert into org_task_templates (org_id, name, items, created_by) values (o, left(trim(name), 40), items, auth.uid()) returning id into tid;
  return tid;
end $$;

-- puts a template's tasks on an event's checklist, each due the right number of days before it
create or replace function public.ws_apply_template(ev uuid, template uuid) returns int language plpgsql security definer set search_path = public as $$
declare o uuid; st timestamptz; n int;
begin
  select org_id, starts_at into o, st from events where id = ev; if o is null then raise exception 'not a club event'; end if;
  perform public.ws_need(o);
  insert into org_tasks (org_id, title, due_on, event_id, position, created_by)
    select o, left(i.v->>'t', 120), greatest((st at time zone 'America/New_York')::date - coalesce((i.v->>'d')::int, 0), current_date), ev, i.n, auth.uid()
    from org_task_templates t, jsonb_array_elements(t.items) with ordinality as i(v, n)
    where t.id = template and (t.org_id is null or t.org_id = o) and not exists (select 1 from org_tasks x where x.event_id = ev and x.title = left(i.v->>'t', 120));
  get diagnostics n = row_count; return n;
end $$;

-- ---------- events ----------
create or replace function public.ws_events(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  return (select coalesce(jsonb_agg(x order by (x->>'past')::boolean, case when (x->>'past')::boolean then null else x->>'starts_at' end, x->>'starts_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'location_name', e.location_name, 'capacity', e.capacity, 'signups_close_at', e.signups_close_at,
      'signup_required', e.signup_required, 'ticket_cents', e.ticket_cents, 'checkin_open', e.checkin_open,
      'past', coalesce(e.ends_at, e.starts_at + interval '2 hours') <= now(),
      'going', (select count(*) from event_rsvps r where r.event_id = e.id and r.status = 'going'),
      'saved', (select count(*) from event_rsvps r where r.event_id = e.id),
      'came', (select count(*) from event_rsvps r where r.event_id = e.id and r.checked_in_at is not null),
      'stars', (select round(avg(stars)::numeric, 1) from event_ratings where event_id = e.id),
      'check_done', (select count(*) from org_tasks where event_id = e.id and done_at is not null),
      'check_total', (select count(*) from org_tasks where event_id = e.id)) x
    from events e where e.org_id = o and e.status = 'scheduled' and e.starts_at > now() - interval '200 days' order by e.starts_at desc limit 60) q);
end $$;

-- after an event: thank the people who came and ask for a one-tap rating (their event page has the stars)
create or replace function public.ws_after_events() returns void language plpgsql security definer set search_path = public as $$
declare e record;
begin
  perform set_config('rally.bypass', 'on', true);
  for e in select ev.id, ev.title, o.name from events ev join orgs o on o.id = ev.org_id
           where ev.thanked_at is null and ev.status = 'scheduled' and coalesce(ev.ends_at, ev.starts_at + interval '2 hours') between now() - interval '1 day' and now() - interval '1 hour' loop
    insert into notifications (user_id, kind, title, body, link)
      select r.user_id, 'event_update', e.name || ' · thanks for coming', 'how was ' || e.title || '? one tap to rate it', '/event/' || e.id
      from event_rsvps r where r.event_id = e.id and r.checked_in_at is not null;
    update events set thanked_at = now() where id = e.id;
  end loop;
end $$;

-- ---------- members ----------
create or replace function public.ws_members(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d uuid;
begin
  perform public.ws_need(o);
  select id into d from org_dues where org_id = o order by created_at desc limit 1;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'role', m.role, 'title', m.title, 'joined_at', m.joined_at,
      'paid', case when d is null then null else exists (select 1 from org_dues_payments pd where pd.dues_id = d and pd.user_id = p.id) end,
      'attended', a.n, 'last_seen', a.last,
      'stage', case when m.stage_manual and m.stage is not null then m.stage when m.role in ('officer', 'owner') then 'officer' when a.n >= 2 then 'regular' when a.n >= 1 then 'once' else 'interested' end,
      'stage_manual', m.stage_manual) order by (m.role = 'owner') desc, (m.role = 'officer') desc, lower(p.full_name)), '[]'::jsonb)
    from org_members m join profiles p on p.id = m.user_id
    cross join lateral (select count(*)::int n, max(r.checked_in_at) last from event_rsvps r join events e on e.id = r.event_id where e.org_id = o and r.user_id = m.user_id and r.checked_in_at is not null) a
    where m.org_id = o and m.status = 'active' and p.deleted_at is null);
end $$;

create or replace function public.ws_set_stage(o uuid, u uuid, stage text) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  update org_members set stage = nullif(ws_set_stage.stage, ''), stage_manual = nullif(ws_set_stage.stage, '') is not null where org_id = o and user_id = u;
end $$;

-- "message this group": one note to everyone in a filtered list
create or replace function public.ws_message(o uuid, who uuid[], body text) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.ws_need(o);
  if char_length(trim(coalesce(body, ''))) < 2 then raise exception 'write something first'; end if;
  insert into notifications (user_id, kind, title, body, link)
    select m.user_id, 'org_announce', (select name from orgs where id = o), left(trim(body), 300), '/org/' || o
    from org_members m where m.org_id = o and m.status = 'active' and m.user_id = any (who) and m.user_id <> auth.uid();
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.ws_pin(o uuid, post uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  if post is not null and not exists (select 1 from posts where id = post and org_id = o) then raise exception 'not this club''s post'; end if;
  perform set_config('rally.bypass', 'on', true);
  update orgs set pinned_post_id = post where id = o;
end $$;

-- pass the club on: the next president takes over and everything stays (events, members, notes, money, checklists)
create or replace function public.ws_pass_on(o uuid, to_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if public.org_role(o, auth.uid()) <> 'owner' then raise exception 'only the president can pass the club on'; end if;
  if to_user = auth.uid() or not exists (select 1 from org_members where org_id = o and user_id = to_user and status = 'active') then raise exception 'pick a current member'; end if;
  perform set_config('rally.bypass', 'on', true);
  update org_members set role = 'owner', title = coalesce(title, 'president') where org_id = o and user_id = to_user;
  update org_members set role = 'officer', title = 'past president' where org_id = o and user_id = auth.uid();
  insert into org_handoffs (org_id, from_id, to_id) values (o, auth.uid(), to_user);
  select name into nm from orgs where id = o;
  insert into notifications (user_id, kind, title, body, link) values (to_user, 'org_task', nm || ' is yours now', 'you''re the president. everything the last e-board did is in the workspace.', '/org/workspace/' || o);
end $$;

-- ---------- money ----------
create or replace function public.ws_money(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sem date := public.ws_sem_start();
begin
  perform public.ws_need(o);
  return jsonb_build_object('since', sem,
    'dues', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'amount_cents', d.amount_cents, 'due_at', d.due_at,
        'paid', (select count(*) from org_dues_payments pd join org_members m on m.org_id = o and m.user_id = pd.user_id and m.status = 'active' where pd.dues_id = d.id),
        'of', (select count(*) from org_members m where m.org_id = o and m.status = 'active')) order by d.created_at desc), '[]'::jsonb) from org_dues d where d.org_id = o),
    'ledger', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'amount_cents', l.amount_cents, 'category', l.category, 'note', l.note, 'receipt_path', l.receipt_path,
        'on_date', l.on_date, 'status', l.status, 'paid_by', (select split_part(full_name, ' ', 1) from profiles where id = l.paid_by), 'event', (select title from events where id = l.event_id))
        order by l.on_date desc, l.created_at desc), '[]'::jsonb) from org_ledger l where l.org_id = o and l.on_date >= sem - 400),
    'income', (select coalesce(sum(amount_cents), 0) from org_ledger where org_id = o and kind = 'income' and on_date >= sem),
    'expense', (select coalesce(sum(amount_cents), 0) from org_ledger where org_id = o and kind = 'expense' and status in ('recorded', 'approved') and on_date >= sem),
    'tickets', (select coalesce(jsonb_agg(jsonb_build_object('event', e.title, 'paid', c.paid, 'owed', c.owed)), '[]'::jsonb) from (
        select event_id, count(*) filter (where status = 'paid') paid, count(*) filter (where status <> 'paid') owed from org_charges where org_id = o and kind = 'ticket' group by event_id) c join events e on e.id = c.event_id),
    'treasurer', coalesce((select handles_money or role = 'owner' from org_members where org_id = o and user_id = auth.uid()), false));
end $$;

create or replace function public.ws_ledger_save(o uuid, patch jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare lid uuid; req boolean := coalesce((patch->>'request')::boolean, false);
begin
  perform public.ws_need(o);
  insert into org_ledger (org_id, kind, amount_cents, category, note, receipt_path, paid_by, on_date, event_id, status, created_by)
    values (o, case when patch->>'kind' = 'income' then 'income' else 'expense' end, (patch->>'amount_cents')::int, coalesce(nullif(left(trim(patch->>'category'), 30), ''), 'other'),
      nullif(left(trim(coalesce(patch->>'note', '')), 200), ''), nullif(patch->>'receipt_path', ''), coalesce(nullif(patch->>'paid_by', '')::uuid, auth.uid()),
      coalesce(nullif(patch->>'on_date', '')::date, current_date), nullif(patch->>'event_id', '')::uuid, case when req then 'requested' else 'recorded' end, auth.uid()) returning id into lid;
  if req then
    insert into notifications (user_id, kind, title, body, link)
      select m.user_id, 'org_task', (select name from orgs where id = o) || ' · reimbursement to approve', coalesce(patch->>'note', 'an expense'), '/org/workspace/' || o || '?tab=money'
      from org_members m where m.org_id = o and m.status = 'active' and (m.handles_money or m.role = 'owner') and m.user_id <> auth.uid();
  end if;
  return lid;
end $$;

create or replace function public.ws_ledger_decide(entry uuid, ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare l public.org_ledger;
begin
  select * into l from org_ledger where id = entry; if l.id is null then raise exception 'no such entry'; end if;
  if not coalesce((select handles_money or role = 'owner' from org_members where org_id = l.org_id and user_id = auth.uid() and status = 'active'), false) then raise exception 'the treasurer or president approves these'; end if;
  update org_ledger set status = case when ok then 'approved' else 'denied' end, decided_by = auth.uid() where id = entry and status = 'requested';
  if l.created_by is not null and l.created_by <> auth.uid() then
    insert into notifications (user_id, kind, title, body, link) values (l.created_by, 'org_task', case when ok then 'reimbursement approved' else 'reimbursement not approved' end, coalesce(l.note, ''), '/org/workspace/' || l.org_id || '?tab=money');
  end if;
end $$;

create or replace function public.ws_ledger_remove(entry uuid) returns void language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  select org_id into o from org_ledger where id = entry; if o is null then return; end if;
  perform public.ws_need(o); delete from org_ledger where id = entry;
end $$;

-- everything, as rows, for the school: the app turns each list into a CSV
create or replace function public.ws_export(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sem date := public.ws_sem_start();
begin
  perform public.ws_need(o);
  return jsonb_build_object(
    'members', (select coalesce(jsonb_agg(jsonb_build_object('name', p.full_name, 'email', p.school_email, 'role', m.role, 'title', m.title, 'joined', m.joined_at::date) order by lower(p.full_name)), '[]'::jsonb)
       from org_members m join profiles p on p.id = m.user_id where m.org_id = o and m.status = 'active'),
    'dues', (select coalesce(jsonb_agg(jsonb_build_object('dues', d.title, 'amount', d.amount_cents / 100.0, 'name', p.full_name, 'email', p.school_email,
          'student_id', (select c.sid from org_charges c where c.dues_id = d.id and c.user_id = p.id and c.sid is not null limit 1),
          'paid', pd.user_id is not null, 'method', pd.method, 'paid_on', pd.paid_at::date) order by d.created_at desc, lower(p.full_name)), '[]'::jsonb)
       from org_dues d join org_members m on m.org_id = o and m.status = 'active' join profiles p on p.id = m.user_id
       left join org_dues_payments pd on pd.dues_id = d.id and pd.user_id = p.id where d.org_id = o),
    'budget', (select coalesce(jsonb_agg(jsonb_build_object('date', l.on_date, 'kind', l.kind, 'amount', l.amount_cents / 100.0, 'category', l.category, 'note', l.note, 'status', l.status,
          'paid_by', (select full_name from profiles where id = l.paid_by)) order by l.on_date), '[]'::jsonb) from org_ledger l where l.org_id = o and l.on_date >= sem),
    'attendance', (select coalesce(jsonb_agg(jsonb_build_object('event', e.title, 'date', (e.starts_at at time zone 'America/New_York')::date, 'name', p.full_name, 'email', p.school_email, 'rsvp', r.status, 'came', r.checked_in_at is not null)
          order by e.starts_at, lower(p.full_name)), '[]'::jsonb)
       from events e join event_rsvps r on r.event_id = e.id join profiles p on p.id = r.user_id where e.org_id = o and e.starts_at >= sem and e.starts_at < now()));
end $$;

-- ---------- meeting notes ----------
create or replace function public.ws_notes(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'body', n.body, 'decisions', n.decisions, 'held_on', coalesce(n.held_on, n.created_at::date),
      'attendees', (select coalesce(jsonb_agg(split_part(full_name, ' ', 1)), '[]'::jsonb) from profiles where id = any (n.attendee_ids)), 'attendee_ids', n.attendee_ids,
      'by', (select split_part(full_name, ' ', 1) from profiles where id = n.author_id),
      'actions', (select coalesce(jsonb_agg(public.ws_task_json(t)), '[]'::jsonb) from org_tasks t where t.note_id = n.id)) order by coalesce(n.held_on, n.created_at::date) desc), '[]'::jsonb)
    from org_notes n where n.org_id = o);
end $$;

-- saves a meeting's notes; each action item becomes an officer task
create or replace function public.ws_note_save(o uuid, patch jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare nid uuid := nullif(patch->>'id', '')::uuid; a jsonb; ev uuid := nullif(patch->>'event_id', '')::uuid; att uuid[];
begin
  perform public.ws_need(o);
  att := coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(coalesce(patch->'attendee_ids', '[]'::jsonb)) x), '{}');
  if ev is not null and cardinality(att) = 0 then   -- who was there comes from the meeting's check-in
    select coalesce(array_agg(r.user_id), '{}') into att from event_rsvps r join events e on e.id = r.event_id where e.id = ev and e.org_id = o and r.checked_in_at is not null;
  end if;
  if nid is null then
    insert into org_notes (org_id, kind, title, body, decisions, held_on, attendee_ids, event_id, author_id)
      values (o, 'meeting', left(trim(patch->>'title'), 80), left(coalesce(patch->>'body', ''), 8000), nullif(left(coalesce(patch->>'decisions', ''), 4000), ''),
              coalesce(nullif(patch->>'held_on', '')::date, current_date), att, ev, auth.uid()) returning id into nid;
  else
    update org_notes set title = left(trim(patch->>'title'), 80), body = left(coalesce(patch->>'body', ''), 8000), decisions = nullif(left(coalesce(patch->>'decisions', ''), 4000), ''),
      held_on = coalesce(nullif(patch->>'held_on', '')::date, held_on), attendee_ids = case when patch ? 'attendee_ids' or ev is not null then att else attendee_ids end, updated_at = now()
      where id = nid and org_id = o;
  end if;
  for a in select * from jsonb_array_elements(coalesce(patch->'actions', '[]'::jsonb)) loop
    if char_length(trim(coalesce(a->>'title', ''))) > 0 then
      perform public.ws_task_save(o, jsonb_build_object('title', a->>'title', 'owner_id', a->>'owner_id', 'due_on', a->>'due_on', 'note_id', nid));
    end if;
  end loop;
  return nid;
end $$;

-- ---------- content calendar ----------
create or replace function public.ws_content(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'kind', c.kind, 'due_on', c.due_on, 'posted', c.posted_at is not null,
      'event_id', c.event_id, 'event', (select title from events where id = c.event_id), 'owner', (select split_part(full_name, ' ', 1) from profiles where id = c.owner_id))
      order by (c.posted_at is not null), c.due_on), '[]'::jsonb) from org_content c where c.org_id = o and (c.posted_at is null or c.due_on > current_date - 60));
end $$;

create or replace function public.ws_content_save(o uuid, patch jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid := nullif(patch->>'id', '')::uuid;
begin
  perform public.ws_need(o);
  if cid is null then
    insert into org_content (org_id, event_id, title, kind, due_on, owner_id, created_by)
      values (o, nullif(patch->>'event_id', '')::uuid, left(trim(patch->>'title'), 100), coalesce(nullif(patch->>'kind', ''), 'post'), (patch->>'due_on')::date, coalesce(nullif(patch->>'owner_id', '')::uuid, auth.uid()), auth.uid()) returning id into cid;
  elsif patch ? 'posted' then update org_content set posted_at = case when (patch->>'posted')::boolean then now() end where id = cid and org_id = o;
  elsif patch ? 'remove' then delete from org_content where id = cid and org_id = o;
  else update org_content set title = left(trim(patch->>'title'), 100), due_on = coalesce(nullif(patch->>'due_on', '')::date, due_on), kind = coalesce(nullif(patch->>'kind', ''), kind), reminded_on = null where id = cid and org_id = o;
  end if;
  return cid;
end $$;

-- ---------- one calendar ----------
create or replace function public.ws_calendar(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.ws_need(o);
  return (select coalesce(jsonb_agg(x order by x->>'day'), '[]'::jsonb) from (
    select jsonb_build_object('kind', 'event', 'id', e.id, 'title', e.title, 'day', (e.starts_at at time zone 'America/New_York')::date, 'at', e.starts_at) x from events e where e.org_id = o and e.status = 'scheduled' and e.starts_at > now() - interval '45 days'
    union all select jsonb_build_object('kind', 'meeting', 'id', n.id, 'title', n.title, 'day', coalesce(n.held_on, n.created_at::date)) from org_notes n where n.org_id = o and n.kind = 'meeting' and coalesce(n.held_on, n.created_at::date) > current_date - 45
    union all select jsonb_build_object('kind', 'content', 'id', c.id, 'title', c.title, 'day', c.due_on, 'done', c.posted_at is not null) from org_content c where c.org_id = o and c.due_on > current_date - 45
    union all select jsonb_build_object('kind', 'task', 'id', t.id, 'title', t.title, 'day', t.due_on, 'done', t.done_at is not null) from org_tasks t where t.org_id = o and t.due_on is not null and t.due_on > current_date - 45) q);
end $$;

-- ---------- search ----------
create or replace function public.ws_search(o uuid, q text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k text := '%' || replace(replace(lower(trim(coalesce(q, ''))), '%', ''), '_', '') || '%';
begin
  perform public.ws_need(o);
  if char_length(k) < 4 then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    (select jsonb_build_object('kind', 'member', 'id', p.id, 'title', p.full_name, 'sub', coalesce(m.title, m.role::text)) x from org_members m join profiles p on p.id = m.user_id where m.org_id = o and m.status = 'active' and lower(p.full_name) like k limit 6)
    union all (select jsonb_build_object('kind', 'event', 'id', e.id, 'title', e.title, 'sub', to_char(e.starts_at at time zone 'America/New_York', 'Mon FMDD')) from events e where e.org_id = o and lower(e.title) like k order by e.starts_at desc limit 6)
    union all (select jsonb_build_object('kind', 'task', 'id', t.id, 'title', t.title, 'sub', case when t.done_at is not null then 'done' else coalesce(to_char(t.due_on, 'Mon FMDD'), 'no date') end) from org_tasks t where t.org_id = o and lower(t.title) like k order by t.created_at desc limit 6)
    union all (select jsonb_build_object('kind', 'note', 'id', n.id, 'title', n.title, 'sub', to_char(coalesce(n.held_on, n.created_at::date), 'Mon FMDD')) from org_notes n where n.org_id = o and (lower(n.title) like k or lower(n.body) like k or lower(coalesce(n.decisions, '')) like k) limit 6)
    union all (select jsonb_build_object('kind', 'expense', 'id', l.id, 'title', coalesce(l.note, l.category), 'sub', '$' || trim(to_char(l.amount_cents / 100.0, '999990.00'))) from org_ledger l where l.org_id = o and (lower(coalesce(l.note, '')) like k or lower(l.category) like k) order by l.on_date desc limit 6)) s);
end $$;

-- ---------- across my clubs: the switcher, "all my clubs", and "your tasks" on my clubs ----------
create or replace function public.ws_mine() returns jsonb language sql stable security definer set search_path = public as $$
  with mine as (select o.id, o.name, o.logo_path, o.color, o.initials from org_members m join orgs o on o.id = m.org_id
                where m.user_id = auth.uid() and m.status = 'active' and m.role in ('officer', 'owner'))
  select jsonb_build_object(
    'clubs', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'logo_path', c.logo_path, 'color', c.color, 'initials', c.initials,
        'needs', exists (select 1 from org_tasks t where t.org_id = c.id and t.done_at is null and t.owner_id = auth.uid() and t.due_on <= current_date + 1)
              or exists (select 1 from org_ledger l where l.org_id = c.id and l.status = 'requested')) order by lower(c.name)), '[]'::jsonb) from mine c),
    'tasks', (select coalesce(jsonb_agg(public.ws_task_json(t) || jsonb_build_object('club', c.name) order by t.due_on nulls last), '[]'::jsonb)
        from org_tasks t join mine c on c.id = t.org_id where t.done_at is null and t.owner_id = auth.uid()),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'org_id', c.id, 'club', c.name, 'title', e.title, 'starts_at', e.starts_at,
        'going', (select count(*) from event_rsvps r where r.event_id = e.id and r.status = 'going'),
        'check_done', (select count(*) from org_tasks where event_id = e.id and done_at is not null), 'check_total', (select count(*) from org_tasks where event_id = e.id)) order by e.starts_at), '[]'::jsonb)
        from events e join mine c on c.id = e.org_id where e.status = 'scheduled' and e.starts_at between now() - interval '2 hours' and now() + interval '30 days'),
    'announcements', (select coalesce(jsonb_agg(x order by x->>'at' desc), '[]'::jsonb) from (
        select jsonb_build_object('id', p.id, 'org_id', c.id, 'club', c.name, 'title', coalesce(nullif(p.title, ''), left(p.body, 60)), 'at', p.created_at,
          'seen', (select count(*) from notifications n where n.link = '/post/' || p.id and n.read_at is not null), 'of', (select count(*) from notifications n where n.link = '/post/' || p.id)) x
        from posts p join mine c on c.id = p.org_id where p.created_at > now() - interval '21 days' order by p.created_at desc limit 12) q)) $$;

-- ---------- polls with a closing time and an anonymous option ----------
create or replace function public.ws_poll(o uuid, question text, options text[], multi boolean default false, anonymous boolean default false, closes_at timestamptz default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare th uuid; pid uuid;
begin
  perform public.ws_need(o);
  select id into th from threads where org_id = o and not officers_only order by created_at limit 1;
  if th is null then raise exception 'this club has no chat yet'; end if;
  pid := public.create_poll(th, question, options, multi);
  update polls set anonymous = ws_poll.anonymous, closes_at = ws_poll.closes_at where id = pid;
  return pid;
end $$;

-- ---------- the morning nudge: tasks due today, posts due tomorrow ----------
create or replace function public.ws_reminders() returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('rally.bypass', 'on', true);
  with due as (update org_tasks t set reminded_on = current_date where t.done_at is null and t.owner_id is not null and t.due_on = current_date and t.reminded_on is distinct from current_date returning t.*)
  insert into notifications (user_id, kind, title, body, link)
    select d.owner_id, 'org_task', (select name from orgs where id = d.org_id) || ' · due today', d.title, '/org/workspace/' || d.org_id || '?tab=tasks' from due d;
  with due as (update org_content c set reminded_on = current_date where c.posted_at is null and c.owner_id is not null and c.due_on = current_date + 1 and c.reminded_on is distinct from current_date returning c.*)
  insert into notifications (user_id, kind, title, body, link)
    select d.owner_id, 'org_task', (select name from orgs where id = d.org_id) || ' · post tomorrow', d.title, '/org/workspace/' || d.org_id || '?tab=calendar' from due d;
  update polls set closed_at = now() where closed_at is null and closes_at is not null and closes_at <= now();
  perform public.ws_after_events();
end $$;

do $$ begin
  perform cron.unschedule('rally-workspace-morning');
exception when others then null; end $$;
do $$ begin
  perform cron.schedule('rally-workspace-morning', '0 13 * * *', 'select public.ws_reminders()');   -- 8 or 9am eastern
  perform cron.schedule('rally-workspace-hourly', '20 * * * *', 'select public.ws_after_events()');
exception when others then null; end $$;

revoke all on function public.ws_reminders(), public.ws_after_events(), public.ws_start(uuid), public.ws_need(uuid) from public, anon, authenticated;
grant execute on function public.ws_need(uuid), public.ws_start(uuid) to authenticated;
grant execute on function public.ws_home(uuid), public.ws_tasks(uuid), public.ws_task_save(uuid, jsonb), public.ws_task_done(uuid, boolean), public.ws_task_remove(uuid),
  public.ws_templates(uuid), public.ws_template_save(uuid, text, jsonb), public.ws_apply_template(uuid, uuid), public.ws_events(uuid), public.ws_members(uuid),
  public.ws_set_stage(uuid, uuid, text), public.ws_message(uuid, uuid[], text), public.ws_pin(uuid, uuid), public.ws_pass_on(uuid, uuid), public.ws_money(uuid),
  public.ws_ledger_save(uuid, jsonb), public.ws_ledger_decide(uuid, boolean), public.ws_ledger_remove(uuid), public.ws_export(uuid), public.ws_notes(uuid),
  public.ws_note_save(uuid, jsonb), public.ws_content(uuid), public.ws_content_save(uuid, jsonb), public.ws_calendar(uuid), public.ws_search(uuid, text), public.ws_mine(),
  public.ws_poll(uuid, text, text[], boolean, boolean, timestamptz) to authenticated;
