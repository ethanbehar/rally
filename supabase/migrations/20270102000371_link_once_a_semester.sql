-- A club's link changes once a semester, wherever it's changed from. A page marked unclaimed was let off even when somebody already runs
-- it; now only one nobody runs yet is. org_link also says when it can next be changed, so every screen shows the same answer.
create or replace function public.org_link_until(o uuid) returns timestamptz language sql stable security definer set search_path = public as $$
  select case when g.status = 'active' and g.handle_changed_at > now() - interval '120 days'
    and not (coalesce(g.unclaimed, false) and not exists (select 1 from org_members m where m.org_id = g.id and m.role = 'owner')) then g.handle_changed_at + interval '120 days' end
  from orgs g where g.id = o
$$;
revoke execute on function public.org_link_until(uuid) from public, anon, authenticated;
do $$
declare f text := pg_get_functiondef('public.set_org_handle'::regproc);
begin
  f := replace(f, $a$if og.status = 'active' and not coalesce(og.unclaimed, false) and og.handle_changed_at > now() - interval '120 days' then$a$, $a$if public.org_link_until(o) is not null then$a$);
  if position('org_link_until' in f) = 0 then raise exception 'set_org_handle did not take the rule'; end if;
  execute f;
  f := replace(pg_get_functiondef('public.org_link'::regproc), $a$'status', og.status)$a$, $a$'status', og.status, 'until', public.org_link_until(og.id))$a$);
  if position('org_link_until' in f) = 0 then raise exception 'org_link did not take the date'; end if;
  execute f;
end $$;
