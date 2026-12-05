-- Rally's team on the sample campus: when an admin switches into Rally University they should land in a lived-in
-- account, like the app stores' review account: in its orgs and group chats, going to and saving its events, with
-- its list, its quests and its friends. This copies the review account's memberships and saves to each admin (never
-- its messages or anything it posted), and can be run again for a new admin.
create or replace function public.admin_seed_demo(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  demo uuid; rev uuid; t record; cols text; sel text;
begin
  select id into demo from schools where hidden and name = 'Rally University';
  select p.id into rev from profiles p join review_accounts ra on ra.email = p.school_email where p.school_id = demo limit 1;
  if demo is null or rev is null or uid is null or uid = rev then return; end if;
  perform set_config('rally.bypass', 'on', true);
  for t in select * from (values
      ('org_members', 'user_id'), ('org_follows', 'user_id'), ('event_rsvps', 'user_id'), ('event_signups', 'user_id'),
      ('bucket_items', 'user_id'), ('place_likes', 'user_id'), ('saved_places', 'user_id'), ('quest_members', 'user_id'),
      ('opportunity_saves', 'user_id'), ('service_follows', 'user_id')) v(tbl, col)
  loop
    if to_regclass('public.' || t.tbl) is null then continue; end if;
    -- every column but a generated id, with the person swapped for the admin
    select string_agg(format('%I', c.column_name), ', ' order by c.ordinal_position),
           string_agg(case when c.column_name = t.col then '$1' else format('x.%I', c.column_name) end, ', ' order by c.ordinal_position)
      into cols, sel
      from information_schema.columns c
     where c.table_schema = 'public' and c.table_name = t.tbl and c.is_generated = 'NEVER'
       and not (c.column_name = 'id' and c.column_default is not null);
    begin
      execute format('insert into public.%I (%s) select %s from public.%I x where x.%I = $2 on conflict do nothing', t.tbl, cols, sel, t.tbl, t.col) using uid, rev;
    exception when others then raise notice 'admin_seed_demo: skipped % (%)', t.tbl, sqlerrm;
    end;
  end loop;
  -- group chats and org channels (not someone's one-to-one messages)
  insert into thread_members (thread_id, user_id)
  select tm.thread_id, uid from thread_members tm join threads th on th.id = tm.thread_id
   where tm.user_id = rev and th.kind <> 'dm' and th.school_id = demo
  on conflict do nothing;
  -- its friends become the admin's friends
  insert into friendships (requester_id, addressee_id, status, accepted_at)
  select uid, case when f.requester_id = rev then f.addressee_id else f.requester_id end, 'accepted', now()
    from friendships f
   where (f.requester_id = rev or f.addressee_id = rev) and f.status = 'accepted'
     and case when f.requester_id = rev then f.addressee_id else f.requester_id end <> uid
  on conflict do nothing;
end $$;
revoke all on function public.admin_seed_demo(uuid) from public, anon, authenticated;

do $$
declare a record;
begin
  for a in select user_id from public.admins loop
    begin perform public.admin_seed_demo(a.user_id); exception when others then raise notice 'seed % failed (%)', a.user_id, sqlerrm; end;
  end loop;
end $$;
