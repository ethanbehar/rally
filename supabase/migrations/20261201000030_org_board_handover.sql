-- Officers post to their org's board, and an owner can hand the org to the next person.

create or replace function public.post_to_org(o uuid, t text, b text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); org public.orgs; pid uuid;
begin
  select * into org from public.orgs where id = o;
  if org.id is null then raise exception 'org not found'; end if;
  if not exists (select 1 from public.org_members where org_id = o and user_id = me and status = 'active' and role in ('officer', 'owner')) then
    raise exception 'officers only';
  end if;
  if char_length(coalesce(trim(b), '')) < 1 then raise exception 'write something first'; end if;
  insert into public.posts (school_id, author_id, org_id, kind, title, body)
    values (org.school_id, me, o, 'text', nullif(trim(t), ''), trim(b)) returning id into pid;
  return pid;
end $$;
grant execute on function public.post_to_org(uuid, text, text) to authenticated;

create or replace function public.hand_over_org(o uuid, to_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not exists (select 1 from public.org_members where org_id = o and user_id = me and status = 'active' and role = 'owner') then
    raise exception 'only the owner can hand an org over';
  end if;
  if not exists (select 1 from public.org_members where org_id = o and user_id = to_user and status = 'active') then
    raise exception 'they need to be a member first';
  end if;
  update public.org_members set role = 'officer' where org_id = o and user_id = me;
  update public.org_members set role = 'owner' where org_id = o and user_id = to_user;
  insert into public.notifications (user_id, kind, title, link)
    values (to_user, 'org_approved', 'you now run ' || (select name from public.orgs where id = o), '/organize/' || o);
end $$;
grant execute on function public.hand_over_org(uuid, uuid) to authenticated;
