-- The rally team can open any school's club page (it was hidden by "your own school only", so an NYU club opened from
-- admin while looking at RPI loaded forever), and edit the whole page of a club nobody has claimed yet, not just its
-- name and a line. Once a club is claimed the page is its officers' alone, the same as before.

create or replace function public.admin_club_page(o uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  perform public.claim_need_admin();
  select to_jsonb(x) || jsonb_build_object('member_count', (select count(*) from org_members m where m.org_id = x.id and m.status = 'active'),
      'school_short', (select s.short_name from schools s where s.id = x.school_id)) into r from orgs x where x.id = o;
  if r is null then raise exception 'that club is gone'; end if;
  return jsonb_build_object('org', r, 'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.starts_at) from
    (select * from events where org_id = o and starts_at >= now() - interval '60 days' order by starts_at limit 60) e), '[]'::jsonb));
end $$;
revoke all on function public.admin_club_page(uuid) from public, anon;
grant execute on function public.admin_club_page(uuid) to authenticated;

do $$
declare src text := pg_get_functiondef('public.update_org_page(uuid, text, text, jsonb)'::regprocedure);
  was text := $q$if not public.is_org_officer(o) then raise exception 'officers only'; end if;$q$;
begin
  if position(was in src) = 0 then raise exception 'update_org_page has changed: fix this migration'; end if;
  execute replace(src, was, $q$if not public.is_org_officer(o) then
    -- a page nobody runs yet is the rally team's to fill in
    if not (public.is_admin() and exists (select 1 from public.orgs where id = o and unclaimed)) then raise exception 'officers only'; end if;
    perform set_config('rally.bypass', 'on', true);
  end if;$q$);
end $$;
