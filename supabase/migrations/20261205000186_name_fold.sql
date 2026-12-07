-- Two org names that differ only in how they're typed are the same name: "Arts and Crafts" / "Arts & Crafts",
-- "The Chess Club" / "Chess Club", "Women's Rugby" / "Womens Rugby", extra spaces, dots and dashes.
create or replace function public.name_fold(n text) returns text
language sql immutable as $$
  select btrim(regexp_replace(
           regexp_replace(
             regexp_replace(
               regexp_replace(replace(replace(lower(coalesce(n, '')), '&', ' and '), '+', ' and '), '[''’`.]', '', 'g'),
               '[^a-z0-9]+', ' ', 'g'),
             '^\s*the\s+', ''),
           '\s+', ' ', 'g'))
$$;

create or replace function public.orgs_no_twin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('rally.bypass', true), '') = 'on' then return new; end if;
  if tg_op = 'UPDATE' and public.name_fold(new.name) = public.name_fold(old.name) then return new; end if;
  if public.name_fold(new.name) <> '' and exists (select 1 from orgs o where o.school_id = new.school_id and o.id <> new.id and public.name_fold(o.name) = public.name_fold(new.name)
             and not coalesce(o.unclaimed, false) and o.status <> 'suspended') then
    raise exception 'there''s already an org called % here. join that one, or pick a different name', (select o.name from orgs o where o.school_id = new.school_id and o.id <> new.id and public.name_fold(o.name) = public.name_fold(new.name) and not coalesce(o.unclaimed, false) and o.status <> 'suspended' limit 1);
  end if;
  return new;
end $$;

create or replace function public.existing_matches(q text) returns table (id uuid, name text, tagline text, score numeric)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, o.tagline, case when public.name_fold(o.name) = public.name_fold(q) then 1 else round(public.club_name_score(public.name_fold(q), public.name_fold(o.name)), 2) end
    from public.orgs o
   where o.school_id = public.my_school() and not coalesce(o.unclaimed, false) and o.status in ('active', 'pending') and length(trim(coalesce(q, ''))) >= 3
     and (public.name_fold(o.name) = public.name_fold(q) or public.club_name_score(public.name_fold(q), public.name_fold(o.name)) >= 0.6)
   order by 4 desc, o.name limit 3
$$;
