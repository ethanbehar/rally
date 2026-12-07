-- The rally account posts as "rally" (lowercase, like the cards rally itself puts in the feed) with the same picture
-- those cards use: the goose.
update public.orgs set name = 'rally', initials = 'r', logo_path = 'https://rallyu.app/favicon-96.png' where is_rally;

create or replace function public.rally_org() returns uuid
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_school(); o uuid; me uuid := auth.uid();
begin
  if me is null or not public.is_mod() then raise exception 'team only'; end if;
  perform set_config('rally.bypass', 'on', true);
  select id into o from orgs where school_id = s and is_rally;
  if o is null then
    insert into orgs (school_id, name, slug, initials, tagline, category, kind, color, join_policy, listed, status, created_by, is_rally, logo_path)
    values (s, 'rally', 'rally-team-' || left(replace(s::text, '-', ''), 8), 'r', 'what''s happening on campus', 'interest', 'club', '#4E4440', 'open', true, 'active', me, true, 'https://rallyu.app/favicon-96.png')
    returning id into o;
  end if;
  insert into org_members (org_id, user_id, role, title, status) values (o, me, 'officer', 'rally team', 'active')
    on conflict (org_id, user_id) do update set role = case when org_members.role = 'owner' then org_members.role else 'officer' end, status = 'active';
  return o;
end $$;
