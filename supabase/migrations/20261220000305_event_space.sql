-- An event's own space: sections the host arranges on the event page (a schedule that shows what's on now, a note, a
-- picture such as a lineup or a map, links, contacts, a checklist of forms people tick off). Each section is for
-- everyone who can see the event, or only for people who are going. Hosts (the person who made it, or the org's
-- officers) add, edit, order and remove them. Live updates already exist (event_updates) and sit above these.
create or replace function public.event_going(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.event_rsvps r where r.event_id = e and r.user_id = auth.uid() and r.status = 'going')
      or exists (select 1 from public.event_signups s where s.event_id = e and s.user_id = auth.uid() and not coalesce(s.waitlisted, false))
$$;
revoke all on function public.event_going(uuid) from public, anon;
grant execute on function public.event_going(uuid) to authenticated, service_role;

create table public.event_blocks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  kind text not null check (kind in ('schedule', 'note', 'picture', 'links', 'contacts', 'checklist')),
  title text check (title is null or char_length(title) <= 60),
  body jsonb not null default '{}'::jsonb check (pg_column_size(body) < 12000),
  audience text not null default 'everyone' check (audience in ('everyone', 'going')),
  position integer not null default 0,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index event_blocks_event on public.event_blocks (event_id, position);
alter table public.event_blocks enable row level security;

-- reading: only an event you can already see (the events table's own rules decide that), and a "going" section only
-- once you're going, unless you host it
create policy event_blocks_read on public.event_blocks for select to authenticated using (
  exists (select 1 from public.events e where e.id = event_id)
  and (audience = 'everyone' or public.is_event_host(event_id) or public.event_going(event_id))
);
create policy event_blocks_add on public.event_blocks for insert to authenticated with check (public.is_event_host(event_id));
create policy event_blocks_edit on public.event_blocks for update to authenticated using (public.is_event_host(event_id)) with check (public.is_event_host(event_id));
create policy event_blocks_remove on public.event_blocks for delete to authenticated using (public.is_event_host(event_id));

-- a page, not a website: twelve sections at most, and a section can't be moved to another event
create or replace function public.event_blocks_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.event_blocks b where b.event_id = new.event_id) >= 12 then raise exception 'that''s 12 sections · take one off first'; end if;
  else
    if new.event_id <> old.event_id then raise exception 'a section stays with its event'; end if;
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger event_blocks_guard before insert or update on public.event_blocks for each row execute function public.event_blocks_guard();

-- ticking off a checklist item is yours alone: nobody else sees what you've done
create table public.event_block_checks (
  block_id uuid not null references public.event_blocks(id) on delete cascade,
  item integer not null check (item between 0 and 40),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (block_id, item, user_id)
);
alter table public.event_block_checks enable row level security;
create policy event_block_checks_mine on public.event_block_checks for select to authenticated using (user_id = auth.uid());
create policy event_block_checks_tick on public.event_block_checks for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.event_blocks b where b.id = block_id)
);
create policy event_block_checks_untick on public.event_block_checks for delete to authenticated using (user_id = auth.uid());
