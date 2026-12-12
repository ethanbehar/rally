-- Officers can change who's in a channel after it's made (Dec 11): "everyone in the org" or "officers only".
-- Switching to officers only takes members out of it; switching back puts every active member in.
-- The general channel always stays open to everyone.
create or replace function public.set_org_channel_access(t uuid, officers boolean) returns void
language plpgsql security definer set search_path = public as $$
declare th public.threads;
begin
  select * into th from public.threads where id = t and kind = 'org_channel';
  if th.id is null or not public.is_org_officer(th.org_id) then raise exception 'officers only'; end if;
  if officers and th.name = 'general' then raise exception 'general stays open to everyone'; end if;
  update public.threads set officers_only = officers where id = t;
  if officers then
    delete from public.thread_members tm where tm.thread_id = t
      and not exists (select 1 from public.org_members m where m.org_id = th.org_id and m.user_id = tm.user_id and m.status = 'active' and m.role in ('officer', 'owner'));
  else
    insert into public.thread_members (thread_id, user_id)
      select t, m.user_id from public.org_members m where m.org_id = th.org_id and m.status = 'active'
      on conflict do nothing;
  end if;
end $$;
revoke all on function public.set_org_channel_access(uuid, boolean) from public;
grant execute on function public.set_org_channel_access(uuid, boolean) to authenticated;
