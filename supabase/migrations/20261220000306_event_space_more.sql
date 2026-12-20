-- More for an event's space: a poll, the event's photos, people from rally (real accounts), a chat for the event that
-- the host can switch on, and forms that only need doing once a year for an org (ticked once, ticked on every trip).
alter table public.event_blocks drop constraint event_blocks_kind_check;
alter table public.event_blocks add constraint event_blocks_kind_check
  check (kind in ('schedule', 'note', 'picture', 'links', 'contacts', 'checklist', 'poll', 'photos', 'people', 'chat'));

-- can the person asking see this section? the same answer the read policies give: they can see the event, and the
-- section is for everyone or they're going (or they host it)
create or replace function public.event_block_open(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.event_blocks k join public.events e on e.id = k.event_id
     where k.id = b and e.school_id = public.my_school()
       -- the event itself has to be one they can see: the same rule as the events table's read policy
       and ((e.status in ('scheduled', 'live', 'cancelled') and (e.publish_at is null or e.publish_at <= now())
             and (e.visibility = 'campus' or (e.visibility = 'org' and public.org_role(e.org_id) is not null) or (e.visibility = 'invite' and public.has_rsvp(e.id))))
            or e.created_by = auth.uid() or (e.org_id is not null and public.is_org_officer(e.org_id)))
       and (k.audience = 'everyone' or public.is_event_host(k.event_id) or public.event_going(k.event_id)))
$$;
revoke all on function public.event_block_open(uuid) from public, anon;
grant execute on function public.event_block_open(uuid) to authenticated, service_role;

-- ---- polls: one vote each, changeable; everyone sees the totals, nobody sees who picked what
create table public.event_block_votes (
  block_id uuid not null references public.event_blocks(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  option integer not null check (option between 0 and 9),
  created_at timestamptz not null default now(),
  primary key (block_id, user_id)
);
alter table public.event_block_votes enable row level security;
create policy event_block_votes_mine on public.event_block_votes for select to authenticated using (user_id = auth.uid());

create or replace function public.event_poll_vote(b uuid, pick integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'sign in first'; end if;
  if not public.event_block_open(b) then raise exception 'not found'; end if;
  select jsonb_array_length(coalesce(k.body->'options', '[]'::jsonb)) into n from public.event_blocks k where k.id = b and k.kind = 'poll';
  if n is null then raise exception 'not a poll'; end if;
  if pick is not null then
    if pick < 0 or pick >= n then raise exception 'pick one of the choices'; end if;
    insert into public.event_block_votes (block_id, user_id, option) values (b, me, pick)
      on conflict (block_id, user_id) do update set option = excluded.option, created_at = now();
  end if;
  return public.event_poll(b);
end $$;
create or replace function public.event_poll(b uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.event_block_open(b) then jsonb_build_object(
    'counts', coalesce((select jsonb_object_agg(option::text, c) from (select option, count(*) c from public.event_block_votes where block_id = b group by option) x), '{}'::jsonb),
    'mine', (select option from public.event_block_votes where block_id = b and user_id = auth.uid())) end
$$;
revoke all on function public.event_poll_vote(uuid, integer) from public, anon;
revoke all on function public.event_poll(uuid) from public, anon;
grant execute on function public.event_poll_vote(uuid, integer) to authenticated, service_role;
grant execute on function public.event_poll(uuid) to authenticated, service_role;

-- ---- forms you only do once a year for an org (an emergency contact form, a season waiver): ticked once, it shows
-- as done on every one of that org's events for a year
create table public.org_form_checks (
  org_id uuid not null references public.orgs(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 80),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (org_id, key, user_id)
);
alter table public.org_form_checks enable row level security;
create policy org_form_checks_mine on public.org_form_checks for select to authenticated using (user_id = auth.uid());
create policy org_form_checks_tick on public.org_form_checks for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.orgs o where o.id = org_id and o.school_id = public.my_school()));
create policy org_form_checks_untick on public.org_form_checks for delete to authenticated using (user_id = auth.uid());

-- ---- the event's chat: one group chat for the event, opened by the host as a section. joining it puts you in.
-- it is an ordinary group chat (it is not tied to the "go with a group" meet-ups, which stay as they are)
create or replace function public.event_room_join(b uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k public.event_blocks; ev public.events; t uuid;
begin
  if me is null then raise exception 'sign in first'; end if;
  if not public.event_block_open(b) then raise exception 'not found'; end if;
  select * into k from public.event_blocks where id = b and kind = 'chat' for update;
  if not found then raise exception 'not a chat'; end if;
  select * into ev from public.events where id = k.event_id;
  t := nullif(k.body->>'thread_id', '')::uuid;
  if t is not null and not exists (select 1 from public.threads where id = t) then t := null; end if;
  if t is null then
    insert into public.threads (school_id, kind, name, created_by) values (ev.school_id, 'group', left(ev.title, 60), coalesce(ev.created_by, me)) returning id into t;
    update public.event_blocks set body = jsonb_set(coalesce(body, '{}'::jsonb), '{thread_id}', to_jsonb(t::text)) where id = b;
  end if;
  insert into public.thread_members (thread_id, user_id) values (t, me) on conflict do nothing;
  return t;
end $$;
revoke all on function public.event_room_join(uuid) from public, anon;
grant execute on function public.event_room_join(uuid) to authenticated, service_role;
