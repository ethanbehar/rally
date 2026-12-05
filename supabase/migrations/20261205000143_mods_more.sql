-- Moderators get more of the dashboard, for their own school, with guard rails.
--
-- More they can do (their school only):
--   - see the numbers: usage, growth, retention, what keeps people, devices, how much people have
--   - run photo of the week: see the entries, choose a winner, take one out, set the week's theme
--   - set the school's banner photo
--   - see the team log of their own actions
-- Guard rails:
--   - they can't act on an admin's or another moderator's things or account
--   - a burst of removals (more than 40 in a day) is stopped until an admin looks
--   - when a moderator pauses someone's account, every admin gets a notification
--   - everything they change is in the log (already), and two-step sign-in is required (already)

-- the numbers: a moderator always gets their own school's
do $$
declare fn text; src text;
begin
  foreach fn in array array['analytics_overview', 'analytics_deep', 'analytics_retention', 'analytics_flow', 'analytics_devices', 'analytics_holdings'] loop
    for src in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = fn loop
      if src ~ 'raise exception ''admins only''' and src !~ 'my_real_school' then
        src := replace(src, 'if not public.is_admin() then raise exception ''admins only''; end if;',
          'if not public.is_admin() then if public.is_mod() then school := public.my_real_school(); else raise exception ''admins and moderators only''; end if; end if;');
        execute src;
      end if;
    end loop;
  end loop;
end $$;

-- photo of the week
create or replace function public.potw_admin() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x.week desc, x.score desc), '[]'::jsonb) from (
    select e.id, e.week, e.image_path, e.source, e.chosen, e.week = public.potw_week() as current, e.removed_at is not null as removed, a.full_name as author,
           (select count(*) from potw_ballots b where b.winner_id = e.id)::int as wins,
           (select count(*) from potw_ballots b where b.loser_id = e.id)::int as losses,
           ((select count(*) from potw_ballots b where b.winner_id = e.id) + 1.0) / ((select count(*) from potw_ballots b where b.winner_id = e.id or b.loser_id = e.id) + 2.0) as score
      from potw_entries e join profiles a on a.id = e.author_id
     where (public.is_admin() or public.is_mod())
       and e.school_id = case when public.is_admin() then public.my_school() else public.my_real_school() end
       and e.week >= public.potw_week() - 7
  ) x
$$;

create or replace function public.potw_choose(e uuid, on_ boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare en potw_entries;
begin
  select * into en from potw_entries where id = e;
  if en.id is null then raise exception 'not found'; end if;
  if not (public.is_admin() or (public.is_mod() and en.school_id = public.my_real_school())) then raise exception 'admins and moderators only'; end if;
  update potw_entries set chosen = false where school_id = en.school_id and week = en.week;
  if on_ then update potw_entries set chosen = true where id = e; end if;
end $$;

-- taking an entry out: a moderator's counts at once too (it already does for admins)
create or replace function public.potw_flag(e uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sch uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select school_id into sch from potw_entries where id = e;
  insert into potw_flags (entry_id, user_id) values (e, auth.uid()) on conflict do nothing;
  if public.is_admin() or (public.is_mod() and sch = public.my_real_school()) or (select count(*) from potw_flags where entry_id = e) >= 3 then
    update potw_entries set removed_at = now() where id = e and removed_at is null;
  end if;
end $$;

create or replace function public.set_potw_theme(t text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  t := nullif(lower(btrim(coalesce(t, ''))), '');
  if t is not null and char_length(t) > 60 then raise exception 'keep it under 60 characters'; end if;
  update schools set potw_theme = t where id = case when public.is_admin() then public.my_school() else public.my_real_school() end;
end $$;
revoke all on function public.set_potw_theme(text) from public, anon;
grant execute on function public.set_potw_theme(text) to authenticated;

create or replace function public.set_school_banner(path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  update public.schools set banner_path = path where id = case when public.is_admin() then public.my_school() else public.my_real_school() end;
end $$;

-- the log: admins see everything, a moderator sees what they did
create or replace function public.admin_log_list(lim int default 100, before_id bigint default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public.is_mod() then coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'role', l.role, 'tbl', l.tbl, 'op', l.op, 'row_id', l.row_id, 'changed', l.changed, 'summary', l.summary,
                                        'actor', a.full_name, 'who', w.full_name, 'who_id', l.who_id) order by l.id desc)
      from (select * from admin_log where (before_id is null or id < before_id) and (public.is_admin() or actor_id = auth.uid()) order by id desc limit least(lim, 300)) l
      left join profiles a on a.id = l.actor_id left join profiles w on w.id = l.who_id), '[]'::jsonb) end
$$;

-- guard rails, in the same place everything the team does is written down
create or replace function public.audit_team() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r text; o jsonb; n jsonb; owner uuid; k text; ch text[] := '{}'; col text; strong boolean;
begin
  if me is null then return coalesce(new, old); end if;
  r := case when exists (select 1 from admins where user_id = me) then 'admin'
            when exists (select 1 from mods where user_id = me) then 'mod' end;
  if r is null then return coalesce(new, old); end if;
  o := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  foreach col in array array['user_id', 'author_id', 'created_by', 'poster_id', 'sender_id', 'host_user_id', 'provider_id', 'requester_id'] loop
    owner := coalesce((n ->> col), (o ->> col))::uuid;
    exit when owner is not null;
  end loop;
  if tg_table_name = 'profiles' then owner := coalesce((n ->> 'id'), (o ->> 'id'))::uuid; end if;
  if owner = me then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' then
    for k in select key from jsonb_each(n) loop
      if k not in ('updated_at', 'last_seen_at', 'last_read_at') and (o -> k) is distinct from (n -> k) then ch := ch || k; end if;
    end loop;
    if cardinality(ch) = 0 then return new; end if;
  end if;
  strong := tg_op = 'DELETE' or ch && array['suspended_at', 'deleted_at', 'removed_at', 'status'];
  if r = 'mod' then
    -- a moderator can't act on the team's own things or accounts
    if owner is not null and (exists (select 1 from admins where user_id = owner) or exists (select 1 from mods where user_id = owner)) then
      raise exception 'moderators can''t change an admin''s or another moderator''s things';
    end if;
    -- and a burst of removals stops until an admin looks
    if strong and (select count(*) from admin_log where actor_id = me and at > now() - interval '1 day' and (op = 'delete' or changed && array['suspended_at', 'deleted_at', 'removed_at', 'status'])) >= 40 then
      raise exception 'that''s a lot of removals today. ask an admin to take it from here';
    end if;
    -- pausing someone: every admin hears about it
    if tg_table_name = 'profiles' and 'suspended_at' = any (ch) then
      begin
      perform public.notify(a.user_id, 'team', (select full_name from profiles where id = me) || case when (n ->> 'suspended_at') is null then ' unpaused ' else ' paused ' end || coalesce(n ->> 'full_name', 'an account'), '/admin?tab=log', 'a moderator changed an account')
        from admins a;
      exception when others then null;
      end;
    end if;
  end if;
  insert into admin_log (actor_id, role, tbl, op, row_id, who_id, changed, summary)
  values (me, r, tg_table_name, lower(tg_op), coalesce(n ->> 'id', o ->> 'id', n ->> 'user_id', o ->> 'user_id'), owner, nullif(ch, '{}'),
          left(coalesce(n ->> 'title', o ->> 'title', n ->> 'name', o ->> 'name', n ->> 'full_name', o ->> 'full_name', n ->> 'body', o ->> 'body', n ->> 'email', o ->> 'email'), 80));
  return coalesce(new, old);
end $$;
