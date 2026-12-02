-- The store reviewer helps run one demo club, so the org tools can be reviewed on sample data.
create or replace function public.review_join_org(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare og uuid;
begin
  select o.id into og from public.orgs o join public.profiles p on p.id = uid and p.school_id = o.school_id
   where o.slug = 'demo-robotics' limit 1;
  if og is null then return; end if;
  insert into public.org_members (org_id, user_id, role, title) values (og, uid, 'officer', 'officer')
  on conflict (org_id, user_id) do update set role = 'officer', title = 'officer', status = 'active';
  insert into public.thread_members (thread_id, user_id)
  select t.id, uid from public.threads t where t.org_id = og on conflict do nothing;
end $$;
revoke all on function public.review_join_org(uuid) from public, anon, authenticated;

create or replace function public.review_after_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.review_accounts r where r.email = new.school_email) then
    perform public.review_join_org(new.id);
  end if;
  return new;
end $$;
drop trigger if exists profiles_review_org on public.profiles;
create trigger profiles_review_org after insert on public.profiles
for each row execute function public.review_after_profile();

select public.review_join_org(p.id) from public.profiles p
 join public.review_accounts r on r.email = p.school_email;
