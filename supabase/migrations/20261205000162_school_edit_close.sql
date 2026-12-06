-- Looking after a school once it's open.
--   edit    its name, short name and town
--   close   stop new sign-ups (its email endings are set aside, so people land on the waitlist again); everyone
--           already in keeps their account and everything in it. reopening puts the endings back.
--   delete  only while nobody has an account there: for a school opened by mistake. a school with people in it
--           is closed, never deleted.
alter table public.schools add column if not exists closed_domains text[];

create or replace function public.admin_school_edit(s uuid, nm text, short_ text, city_ text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if char_length(btrim(coalesce(nm, ''))) < 2 or char_length(btrim(coalesce(short_, ''))) < 2 then raise exception 'it needs a name and a short name'; end if;
  update public.schools set name = btrim(nm), short_name = left(btrim(short_), 20), city = nullif(btrim(coalesce(city_, '')), '') where id = s;
end $$;

create or replace function public.admin_school_close(s uuid, closed boolean) returns void
language plpgsql security definer set search_path = public as $$
declare sc public.schools;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into sc from public.schools where id = s;
  if sc.id is null then raise exception 'school not found'; end if;
  if sc.hidden then raise exception 'the sample campus stays as it is'; end if;
  if closed and sc.closed_domains is null then
    update public.schools set closed_domains = email_domains, email_domains = '{}' where id = s;
  elsif not closed and sc.closed_domains is not null then
    if exists (select 1 from public.schools x where x.id <> s and x.email_domains && sc.closed_domains) then raise exception 'another school uses that email ending now'; end if;
    update public.schools set email_domains = closed_domains, closed_domains = null where id = s;
  end if;
end $$;

create or replace function public.admin_school_delete(s uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sc public.schools;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into sc from public.schools where id = s;
  if sc.id is null then return; end if;
  if sc.hidden then raise exception 'the sample campus stays as it is'; end if;
  if exists (select 1 from public.profiles p where p.school_id = s) then raise exception 'people have accounts here · close it instead'; end if;
  -- anyone on the team looking at it goes back to their own school
  perform set_config('rally.bypass', 'on', true);
  update public.profiles set view_school_id = null where view_school_id = s;
  begin
    delete from public.schools where id = s;
  exception when foreign_key_violation then
    raise exception 'something was already made at this school · close it instead';
  end;
end $$;
revoke all on function public.admin_school_edit(uuid, text, text, text), public.admin_school_close(uuid, boolean), public.admin_school_delete(uuid) from public, anon;
grant execute on function public.admin_school_edit(uuid, text, text, text), public.admin_school_close(uuid, boolean), public.admin_school_delete(uuid) to authenticated;

create or replace function public.school_setup() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.schools;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into s from public.schools where id = public.my_school();
  return jsonb_build_object(
    'id', s.id, 'name', s.name, 'short_name', s.short_name, 'city', s.city, 'located', s.lat is not null, 'banner', s.banner_path is not null,
    'closed', s.closed_domains is not null, 'sample', s.hidden, 'domains', coalesce(s.closed_domains, s.email_domains),
    'pay_set', s.acct_label is not null, 'acct_label', s.acct_label, 'sid_label', s.sid_label,
    'people', (select count(*) from public.profiles p where p.school_id = s.id and p.deleted_at is null),
    'accounts', (select count(*) from public.profiles p where p.school_id = s.id),
    'mods', (select count(*) from public.mods m where m.school_id = s.id),
    'orgs', (select count(*) from public.orgs o where o.school_id = s.id and not o.student_group),
    'places', (select count(*) from public.places p where p.school_id = s.id),
    'hours', (select count(distinct h.name) from public.campus_hours h where h.school_id = s.id),
    'drop_custom', (select count(*) from public.drop_school_days d where d.school_id = s.id and d.custom and d.day >= current_date));
end $$;

-- a closed school is reopened, not opened a second time
create or replace function public.launch_school(k text, nm text, short_ text, city_ text default null, la double precision default null, ln double precision default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid; doms text[];
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select array_agg(domain) into doms from public.edu_domains where school_key = lower(k);
  if doms is null then doms := array[lower(k)]; end if;
  if exists (select 1 from public.schools s where s.email_domains && doms) then raise exception 'that school is already open'; end if;
  if exists (select 1 from public.schools s where s.closed_domains && doms) then raise exception 'that school is closed · reopen it from its tools page'; end if;
  insert into public.schools (name, short_name, email_domains, city, lat, lng)
    values (btrim(nm), btrim(short_), doms, nullif(btrim(coalesce(city_, '')), ''), la, ln) returning id into sid;
  perform public.mark_founding(k);
  return sid;
end $$;
