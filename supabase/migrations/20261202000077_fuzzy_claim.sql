-- Club names are rarely typed the way the Union listed them ("RPI Chess" vs "Chess Club at RPI"). These find the
-- unclaimed listings at your school that look like the club you're making, so the app can ask "is this yours?"
-- and take that listing over instead of starting a duplicate.

-- a club name boiled down to the words that matter
create or replace function public.club_words(n text) returns text[]
language sql immutable set search_path = public as $$
  select coalesce(array_agg(distinct w), '{}') from (
    select regexp_replace(w, 's$', '') as w
      from unnest(regexp_split_to_array(lower(regexp_replace(coalesce(n, ''), '[^a-zA-Z0-9 ]+', ' ', 'g')), '\s+')) w
     where length(w) > 1 and w not in ('the','of','at','and','for','rpi','club','clubs','society','association','assoc','org',
       'organization','team','group','student','students','in','a','an','rensselaer','polytechnic','institute','chapter','inc')
  ) x where w <> ''
$$;

-- 0..1: how many of the meaningful words the two names share (and acronyms like "SWE" vs "Society of Women Engineers")
create or replace function public.club_name_score(a text, b text) returns numeric
language plpgsql immutable set search_path = public as $$
declare wa text[] := public.club_words(a); wb text[] := public.club_words(b); inter int; uni int; acr_a text; acr_b text;
begin
  if lower(trim(a)) = lower(trim(b)) then return 1; end if;
  acr_a := lower(regexp_replace(a, '[^A-Za-z]', '', 'g')); acr_b := lower(regexp_replace(b, '[^A-Za-z]', '', 'g'));
  if length(acr_a) between 2 and 6 and acr_a = lower(array_to_string(array(select left(w, 1) from unnest(regexp_split_to_array(trim(b), '\s+')) w where length(w) > 2 or w ~ '^[A-Z]'), '')) then return 0.9; end if;
  if length(acr_b) between 2 and 6 and acr_b = lower(array_to_string(array(select left(w, 1) from unnest(regexp_split_to_array(trim(a), '\s+')) w where length(w) > 2 or w ~ '^[A-Z]'), '')) then return 0.9; end if;
  if cardinality(wa) = 0 or cardinality(wb) = 0 then return 0; end if;
  select count(*) into inter from (select unnest(wa) intersect select unnest(wb)) i;
  select count(*) into uni from (select unnest(wa) union select unnest(wb)) u;
  -- one name fully inside the other counts for a lot ("chess" vs "chess and go")
  if inter = least(cardinality(wa), cardinality(wb)) then return greatest(0.75, inter::numeric / uni); end if;
  return inter::numeric / uni;
end $$;

create or replace function public.listing_matches(q text) returns table (id uuid, name text, tagline text, category text, score numeric)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, o.tagline, o.category, round(public.club_name_score(q, o.name), 2)
    from public.orgs o
   where o.school_id = public.my_school() and o.unclaimed and o.status = 'active' and length(trim(coalesce(q, ''))) >= 3
     and not exists (select 1 from public.org_members m where m.org_id = o.id and m.role in ('owner', 'officer'))
     and public.club_name_score(q, o.name) >= 0.5
   order by 5 desc, o.name limit 3
$$;
grant execute on function public.listing_matches(text) to authenticated;

-- create_org can now be told which listing to take over
drop function if exists public.create_org(text, text, text, public.org_kind, public.join_policy, boolean, text, text);
create or replace function public.create_org(
  org_name text, org_tagline text default null, org_category text default 'interest',
  org_kind public.org_kind default 'club', org_join public.join_policy default 'open',
  org_listed boolean default true, org_logo text default null, my_title text default 'president', claim_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  o uuid;
  base text := public.slugify(org_name);
  s text := base;
  i int := 1;
begin
  if not public.is_verified(me) then raise exception 'verification required: running an org needs the check'; end if;
  if org_kind = 'official' and org_logo is null then raise exception 'official orgs need a logo'; end if;
  if (select count(*) from public.orgs where created_by = me and status = 'pending') >= 3 then
    raise exception '3 orgs are waiting on review';
  end if;
  select id into o from public.orgs
   where school_id = public.my_school() and unclaimed and status = 'active'
     and (id = claim_id or lower(trim(name)) = lower(trim(org_name)) or slug = base)
     and not exists (select 1 from public.org_members m where m.org_id = orgs.id and m.role in ('owner', 'officer'))
   order by (id = claim_id) desc nulls last
   limit 1;
  if o is not null then
    -- the listing keeps its Union name unless they picked it on purpose and typed a new one
    update public.orgs set name = case when claim_id is not null then trim(org_name) else name end,
        initials = case when claim_id is not null then public.initials_of(org_name) else initials end,
        tagline = coalesce(org_tagline, tagline), category = coalesce(org_category, category), kind = org_kind,
        join_policy = org_join, listed = org_listed, logo_path = coalesce(org_logo, logo_path), created_by = me,
        status = (case when org_listed then 'pending' else 'active' end)::public.org_status
     where id = o;
  else
    while exists (select 1 from public.orgs where school_id = public.my_school() and slug = s) loop
      i := i + 1; s := base || '-' || i;
    end loop;
    insert into public.orgs (school_id, name, slug, initials, tagline, category, kind, join_policy, listed, logo_path, created_by, status)
    values (public.my_school(), trim(org_name), s, public.initials_of(org_name), org_tagline, org_category, org_kind, org_join,
            org_listed, org_logo, me, (case when org_listed then 'pending' else 'active' end)::public.org_status)
    returning id into o;
  end if;
  insert into public.org_members (org_id, user_id, role, title) values (o, me, 'owner', my_title)
    on conflict (org_id, user_id) do update set role = 'owner', status = 'active', title = excluded.title;
  if not exists (select 1 from public.threads where org_id = o and name = 'general') then
    insert into public.threads (school_id, kind, name, org_id, created_by) values (public.my_school(), 'org_channel', 'general', o, me);
  end if;
  if not exists (select 1 from public.threads where org_id = o and officers_only) then
    insert into public.threads (school_id, kind, name, org_id, officers_only, created_by) values (public.my_school(), 'org_channel', 'officers', o, true, me);
  end if;
  insert into public.thread_members (thread_id, user_id) select id, me from public.threads where org_id = o on conflict do nothing;
  return o;
end $$;
grant execute on function public.create_org(text, text, text, public.org_kind, public.join_policy, boolean, text, text, uuid) to authenticated;
