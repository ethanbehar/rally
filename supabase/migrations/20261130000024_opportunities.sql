-- Opportunities: campus jobs, research spots, internships and volunteering, posted by orgs'
-- officers or admins. Students save the ones they like and apply through the link or email given.

create table public.opportunities (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id),
  org_id      uuid references public.orgs (id) on delete cascade,
  posted_by   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind        text not null default 'job' check (kind in ('job', 'research', 'internship', 'volunteer', 'other')),
  title       text not null check (char_length(title) between 3 and 80),
  who         text not null check (char_length(who) between 2 and 60),          -- the office, lab or company
  description text check (char_length(description) <= 1500),
  pay         text check (char_length(pay) <= 40),                               -- "$16/hr", "unpaid", "stipend"
  apply_url   text check (apply_url is null or apply_url ~* '^(https://|mailto:)'),
  closes_at   date,
  created_at  timestamptz not null default now()
);
create table public.opportunity_saves (
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  user_id        uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (opportunity_id, user_id)
);
alter table public.opportunities enable row level security;
alter table public.opportunity_saves enable row level security;
create policy opps_read on public.opportunities for select to authenticated
  using (school_id = public.my_school() and (posted_by = auth.uid() or closes_at is null or closes_at >= current_date));
-- officers post for their org; admins can post for anyone (the career office, a local employer)
create policy opps_insert on public.opportunities for insert to authenticated
  with check (school_id = public.my_school() and posted_by = auth.uid()
              and ((org_id is not null and public.is_org_officer(org_id)) or public.is_admin()));
create policy opps_delete on public.opportunities for delete to authenticated using (posted_by = auth.uid() or public.is_admin());
create policy opp_saves_own on public.opportunity_saves for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger no_suspended_opps before insert on public.opportunities for each row execute function public.block_suspended();

grant select, insert, delete on public.opportunities, public.opportunity_saves to authenticated;
grant all on public.opportunities, public.opportunity_saves to service_role;
