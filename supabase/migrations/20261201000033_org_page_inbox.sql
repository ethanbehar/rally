-- Officer tools from the prototype: design the org's page, an inbox students write to and officers
-- answer as the org, announcements that reach every member, and claiming an org nobody runs yet.

alter table public.orgs add column page jsonb not null default '{}'::jsonb;      -- banner, button, links, video, gallery
-- claim codes live in their own table with no read access, so nobody can look one up
create table public.org_claim_codes (org_id uuid primary key references public.orgs (id) on delete cascade, code text not null);
alter table public.org_claim_codes enable row level security;

create or replace function public.update_org_page(o uuid, new_tagline text, new_about text, new_page jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if pg_column_size(new_page) > 8000 then raise exception 'that page is too big'; end if;
  update public.orgs set tagline = nullif(left(trim(coalesce(new_tagline, '')), 40), ''), about = nullif(left(trim(coalesce(new_about, '')), 2000), ''), page = coalesce(new_page, '{}'::jsonb) where id = o;
end $$;

create table public.org_inbox (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references public.orgs (id) on delete cascade,
  from_user  uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 2 and 600),
  reply      text check (char_length(reply) <= 600),
  replied_by uuid references public.profiles (id) on delete set null,
  replied_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.org_inbox (org_id, created_at desc);
alter table public.org_inbox enable row level security;
create policy org_inbox_read on public.org_inbox for select to authenticated using (from_user = auth.uid() or public.is_org_officer(org_id));
create policy org_inbox_write on public.org_inbox for insert to authenticated
  with check (from_user = auth.uid() and exists (select 1 from public.orgs g where g.id = org_id and g.school_id = public.my_school()));

create or replace function public.reply_org_inbox(m uuid, answer text) returns void
language plpgsql security definer set search_path = public as $$
declare row public.org_inbox;
begin
  select * into row from public.org_inbox where id = m;
  if row.id is null or not public.is_org_officer(row.org_id) then raise exception 'officers only'; end if;
  if char_length(trim(coalesce(answer, ''))) < 1 then raise exception 'write a reply first'; end if;
  update public.org_inbox set reply = left(trim(answer), 600), replied_by = auth.uid(), replied_at = now() where id = m;
  insert into public.notifications (user_id, kind, title, body, link)
    values (row.from_user, 'message', (select name from public.orgs where id = row.org_id) || ' replied', left(trim(answer), 200), '/org/' || row.org_id);
end $$;

-- a board post that also pings every member: the prototype's newsletter
create or replace function public.org_announce(o uuid, t text, b text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; org_name text;
begin
  pid := public.post_to_org(o, t, b);
  select name into org_name from public.orgs where id = o;
  insert into public.notifications (user_id, kind, title, body, link)
    select m.user_id, 'event_update', org_name || coalesce(' · ' || nullif(trim(t), ''), ' · announcement'), left(trim(b), 200), '/post/' || pid
    from public.org_members m where m.org_id = o and m.status = 'active' and m.user_id <> auth.uid();
  return pid;
end $$;

create or replace function public.claim_org(o uuid, code text) returns void
language plpgsql security definer set search_path = public as $$
declare org public.orgs;
begin
  select * into org from public.orgs where id = o for update;
  if org.id is null or org.school_id <> public.my_school() then raise exception 'org not found'; end if;
  if exists (select 1 from public.org_members where org_id = o and role = 'owner' and status = 'active') then raise exception 'someone already runs this org'; end if;
  if not exists (select 1 from public.org_claim_codes k where k.org_id = o and k.code = trim(code)) then raise exception 'that code doesn''t match'; end if;
  insert into public.org_members (org_id, user_id, role, status) values (o, auth.uid(), 'owner', 'active')
    on conflict (org_id, user_id) do update set role = 'owner', status = 'active';
  delete from public.org_claim_codes where org_id = o;
end $$;

-- admins hand out the code after checking with the union
create or replace function public.set_org_claim_code(o uuid, code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if coalesce(trim(code), '') = '' then delete from public.org_claim_codes where org_id = o;
  else insert into public.org_claim_codes (org_id, code) values (o, trim(code)) on conflict (org_id) do update set code = excluded.code;
  end if;
end $$;

grant execute on function public.update_org_page(uuid, text, text, jsonb), public.reply_org_inbox(uuid, text),
  public.org_announce(uuid, text, text), public.claim_org(uuid, text), public.set_org_claim_code(uuid, text) to authenticated;
