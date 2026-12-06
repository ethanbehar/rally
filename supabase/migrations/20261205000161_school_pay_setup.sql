-- Part of setting up a school: how its clubs collect money. Venmo and cash work everywhere. Where clubs can charge
-- a student's account at the school, rally needs three things: what that office is called ("bursar"), what the
-- student id is called there ("RIN" is RPI's word; elsewhere it's an N number, a UID, a student id), and how many
-- digits one has (so typos are caught). Leave the office empty and that way to pay isn't offered at the school.
create or replace function public.set_school_pay(acct text, sid text default null, digits int default null, s uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare a text := nullif(lower(btrim(coalesce(acct, ''))), ''); i text := nullif(btrim(coalesce(sid, '')), '');
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if a is not null and i is null then raise exception 'say what the id number is called there'; end if;
  if digits is not null and digits not between 3 and 20 then raise exception 'an id is 3 to 20 characters'; end if;
  update public.schools set acct_label = a, sid_label = case when a is not null then i end,
         sid_pattern = case when a is not null and digits is not null then '^[0-9]{' || digits || '}$' when a is not null then '^[A-Za-z0-9]{3,20}$' end
   where id = coalesce(s, public.my_school());
end $$;
revoke all on function public.set_school_pay(text, text, int, uuid) from public, anon;
grant execute on function public.set_school_pay(text, text, int, uuid) to authenticated;

create or replace function public.school_pay() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('acct_label', s.acct_label, 'sid_label', s.sid_label,
           'digits', case when s.sid_pattern like '^[0-9]{%' then substring(s.sid_pattern from '[{]([0-9]+)[}]')::int end)
    from public.schools s where s.id = public.my_school()
$$;

-- ---------- opening a school that isn't on a waitlist ----------
-- find it in the list of school email domains by name or domain
create or replace function public.edu_search(q text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x.rank, x.name), '[]'::jsonb) from (
    select d.school_key as key, min(d.name) as name, array_agg(d.domain order by d.domain) as domains,
           exists (select 1 from public.schools s where s.email_domains && array_agg(d.domain)) as open,
           min(case when lower(d.domain) = lower(btrim(q)) then 0 when d.name ilike btrim(q) || '%' then 1 else 2 end) as rank
      from public.edu_domains d
     where public.is_admin() and char_length(btrim(q)) >= 2 and (d.name ilike '%' || btrim(q) || '%' or d.domain ilike '%' || btrim(q) || '%')
     group by d.school_key
     order by 5, 2 limit 8) x
$$;
revoke all on function public.edu_search(text) from public, anon;
grant execute on function public.edu_search(text) to authenticated;

-- what a school has and what it's still missing, for whoever is setting it up
create or replace function public.school_setup() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.schools;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into s from public.schools where id = public.my_school();
  return jsonb_build_object(
    'name', s.name, 'city', s.city, 'located', s.lat is not null, 'banner', s.banner_path is not null,
    'pay_set', s.acct_label is not null, 'acct_label', s.acct_label, 'sid_label', s.sid_label,
    'people', (select count(*) from public.profiles p where p.school_id = s.id and p.deleted_at is null),
    'mods', (select count(*) from public.mods m where m.school_id = s.id),
    'orgs', (select count(*) from public.orgs o where o.school_id = s.id and not o.student_group),
    'places', (select count(*) from public.places p where p.school_id = s.id),
    'hours', (select count(distinct h.name) from public.campus_hours h where h.school_id = s.id),
    'drop_custom', (select count(*) from public.drop_school_days d where d.school_id = s.id and d.custom and d.day >= current_date));
end $$;
revoke all on function public.school_setup() from public, anon;
grant execute on function public.school_setup() to authenticated;
