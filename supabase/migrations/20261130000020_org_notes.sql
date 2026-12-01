-- Org notes: meeting notes everyone in the org can read, and the handoff binder officers keep
-- for whoever runs the org next (logins live elsewhere; this is how-we-do-things).

create table public.org_notes (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  kind       text not null default 'meeting' check (kind in ('meeting', 'handoff')),
  title      text not null check (char_length(title) between 2 and 80),
  body       text not null default '' check (char_length(body) <= 8000),
  author_id  uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index org_notes_list on public.org_notes (org_id, kind, created_at desc);
alter table public.org_notes enable row level security;
-- members read meeting notes; the handoff binder is officers only
create policy org_notes_read on public.org_notes for select to authenticated
  using (public.is_org_officer(org_id) or (kind = 'meeting' and public.org_role(org_id) is not null));
create policy org_notes_insert on public.org_notes for insert to authenticated
  with check (public.is_org_officer(org_id) and author_id = auth.uid());
create policy org_notes_update on public.org_notes for update to authenticated
  using (public.is_org_officer(org_id)) with check (public.is_org_officer(org_id));
create policy org_notes_delete on public.org_notes for delete to authenticated using (public.is_org_officer(org_id));

grant select, insert, update, delete on public.org_notes to authenticated;
grant all on public.org_notes to service_role;
