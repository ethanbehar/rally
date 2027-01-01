-- Changes to a page stay a draft until somebody publishes them. One draft a page, shared by everyone who can edit it.
create table if not exists public.page_drafts (
  kind text not null check (kind in ('org', 'creator', 'booking')),
  id uuid not null,
  draft jsonb not null,
  by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (kind, id)
);
alter table public.page_drafts enable row level security;
revoke all on public.page_drafts from anon, authenticated;

-- the same people who can change the page itself
create or replace function public.page_draft_ok(k text, x uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  if k = 'org' then return public.is_org_officer(x) or (public.is_admin() and exists (select 1 from orgs where orgs.id = x and unclaimed)); end if;
  if k = 'creator' then return x = auth.uid() or exists (select 1 from creator_people where creator_id = x and user_id = auth.uid() and status = 'in'); end if;
  return k = 'booking' and public.is_admin();
end $$;
create or replace function public.page_draft(k text, x uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select d.draft from page_drafts d where d.kind = k and d.id = x and public.page_draft_ok(k, x) $$;
create or replace function public.page_draft_save(k text, x uuid, d jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.page_draft_ok(k, x) then raise exception 'this page isn''t yours to change'; end if;
  if d is null or d = '{}'::jsonb then delete from page_drafts where kind = k and id = x; return; end if;
  if pg_column_size(d) > 400000 then raise exception 'that page is too big. shorten a block or two'; end if;
  insert into page_drafts (kind, id, draft, by) values (k, x, d, auth.uid())
    on conflict (kind, id) do update set draft = excluded.draft, by = excluded.by, updated_at = now();
end $$;
revoke all on function public.page_draft_ok(text, uuid), public.page_draft(text, uuid), public.page_draft_save(text, uuid, jsonb) from public, anon;
grant execute on function public.page_draft(text, uuid), public.page_draft_save(text, uuid, jsonb) to authenticated;
notify pgrst, 'reload schema';
