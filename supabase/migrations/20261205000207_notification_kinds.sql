-- Plans, drawings and the founding badge sent their notifications under the borrowed kind "org_approved", so the
-- switches in settings didn't control them (a plan invite was switched off by turning off "your orgs"). Each now has
-- its own kind, folded into the six switches: plans with friends, drawings with the daily drop and photo of the week,
-- and the founding badge (once ever, about your own account) always on.
create or replace function public.notif_group(k text) returns text language sql immutable as $$
  select case
    when k in ('message', 'mention', 'thread_reply', 'ask', 'game') then 'messages'
    when k in ('friend', 'friend_request', 'friend_accepted', 'plan') then 'friends'
    when k in ('event', 'event_update', 'comment', 'vote', 'free_food', 'guest', 'remind', 'going') then 'events'
    when k in ('org', 'org_invite', 'org_joined', 'org_approved', 'officer', 'election', 'rush', 'board', 'news', 'team', 'ra', 'incoming', 'dues') then 'orgs'
    when k in ('task', 'task_paid', 'task_review', 'task_claimed', 'booking', 'listing', 'money') then 'tasks'
    when k in ('potw', 'drop', 'quest', 'deal', 'drawing', 'hunt') then 'fun'
    else 'system' end
$$;

CREATE OR REPLACE FUNCTION public.plan_make(what_ text, place_ text, at_ timestamp with time zone, seats_ integer DEFAULT NULL::integer, ask uuid[] DEFAULT '{}'::uuid[], everyone_ boolean DEFAULT false, from_chat uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); s uuid := public.my_school(); p uuid; nm text; u uuid; who uuid[]; line text;
begin
  if me is null or s is null then raise exception 'sign in first'; end if;
  if at_ < now() - interval '10 minutes' then raise exception 'pick a time that hasn''t passed'; end if;
  if (select count(*) from plans where host_id = me and created_at > now() - interval '1 day') >= 12 then raise exception 'that''s a lot of plans for one day. try again tomorrow'; end if;
  if from_chat is not null then
    if not exists (select 1 from thread_members where thread_id = from_chat and user_id = me) then raise exception 'you''re not in that chat'; end if;
    select array_agg(user_id) into who from thread_members where thread_id = from_chat and user_id <> me;
  else
    -- only friends can be asked
    select array_agg(x) into who from unnest(coalesce(ask, '{}')) x where public.are_friends(me, x);
  end if;
  who := coalesce(who, '{}');
  if cardinality(who) = 0 and not everyone_ then raise exception 'pick who to ask'; end if;
  insert into plans (school_id, host_id, what, place, at, seats, everyone, thread_id)
  values (s, me, btrim(what_), nullif(btrim(coalesce(place_, '')), ''), at_, case when seats_ is null then null else greatest(2, least(seats_, 50)) end, coalesce(everyone_, false), from_chat) returning id into p;
  insert into plan_people (plan_id, user_id, status) values (p, me, 'in');
  select split_part(full_name, ' ', 1) into nm from profiles where id = me;
  line := btrim(what_) || case when coalesce(btrim(place_), '') <> '' then ' · ' || btrim(place_) else '' end;
  foreach u in array who loop
    insert into plan_people (plan_id, user_id, status) values (p, u, 'asked') on conflict do nothing;
    perform public.notify(u, 'plan', nm || ' asked you along', '/plan/' || p, line);
  end loop;
  if from_chat is not null then perform public.system_message(from_chat, nm || ' made it a plan: ' || line || '. open it to say you''re in'); end if;
  return p;
end $function$;

CREATE OR REPLACE FUNCTION public.plan_answer(p uuid, in_ boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); pl public.plans; nm text; n int; was text;
begin
  select * into pl from plans where id = p;
  if pl.id is null or pl.cancelled_at is not null then raise exception 'that plan is off'; end if;
  if pl.at < now() - interval '2 hours' then raise exception 'that one already happened'; end if;
  select status into was from plan_people where plan_id = p and user_id = me;
  if was is null and not (pl.everyone and public.are_friends(me, pl.host_id)) then raise exception 'that plan isn''t open to you'; end if;
  if me = pl.host_id then raise exception 'it''s your plan. call it off if it''s not happening'; end if;
  select split_part(full_name, ' ', 1) into nm from profiles where id = me;
  if not in_ then
    insert into plan_people (plan_id, user_id, status) values (p, me, 'out') on conflict (plan_id, user_id) do update set status = 'out', at = now();
    if pl.thread_id is not null and was = 'in' then
      if pl.own_chat then delete from thread_members where thread_id = pl.thread_id and user_id = me; end if;   -- a chat that existed before the plan is left alone
      perform public.system_message(pl.thread_id, nm || ' can''t make it');
    end if;
    return 'out';
  end if;
  if coalesce(was, '') = 'in' then return 'in'; end if;
  perform pg_advisory_xact_lock(hashtext('plan:' || p::text));
  select count(*) into n from plan_people where plan_id = p and status = 'in';
  if n >= pl.seats then raise exception 'that one''s full'; end if;
  insert into plan_people (plan_id, user_id, status) values (p, me, 'in') on conflict (plan_id, user_id) do update set status = 'in', at = now();
  if pl.thread_id is null then
    insert into threads (school_id, kind, name, created_by) values (pl.school_id, 'group', left(pl.what, 60), pl.host_id) returning id into pl.thread_id;
    update plans set thread_id = pl.thread_id, own_chat = true where id = p;
    insert into thread_members (thread_id, user_id) values (pl.thread_id, pl.host_id) on conflict do nothing;
  end if;
  insert into thread_members (thread_id, user_id) values (pl.thread_id, me) on conflict do nothing;
  perform public.system_message(pl.thread_id, nm || ' is in');
  perform public.notify(pl.host_id, 'plan', nm || ' is in', '/plan/' || p, pl.what);
  return 'in';
end $function$;

CREATE OR REPLACE FUNCTION public.plan_cancel(p uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare pl public.plans; u uuid; nm text;
begin
  select * into pl from plans where id = p;
  if pl.id is null or pl.host_id <> auth.uid() then raise exception 'only whoever made it can call it off'; end if;
  update plans set cancelled_at = now() where id = p;
  select split_part(full_name, ' ', 1) into nm from profiles where id = auth.uid();
  for u in select user_id from plan_people where plan_id = p and status = 'in' and user_id <> auth.uid() loop
    perform public.notify(u, 'plan', nm || ' called it off', '/plan/' || p, pl.what);
  end loop;
end $function$;

CREATE OR REPLACE FUNCTION public.drawing_review(d uuid, ok boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.drawings;
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  select * into r from drawings where id = d;
  if r.id is null or r.school_id <> public.my_school() then raise exception 'that drawing isn''t at this school'; end if;
  update drawings set status = case when ok then 'approved' else 'removed' end, reviewed_by = auth.uid() where id = d;
  if ok and r.status = 'pending' then
    perform public.notify(r.user_id, 'drawing', 'your drawing is up', case when r.week_id is null then '/wall' else '/draw?week=' || r.week_id end, 'everyone at your school can see it now');
  elsif not ok then
    perform public.notify(r.user_id, 'drawing', 'your drawing was taken down', case when r.week_id is null then '/wall' else '/draw?week=' || r.week_id end, 'it didn''t fit the rules. you can make another');
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.founding_first_tell()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.founding and current_setting('rally.founding_auto', true) = new.id::text then
    perform set_config('rally.founding_auto', '', true);
    perform public.notify(new.id, 'founding', 'you''re a founding member', '/u/' || new.id, 'one of the first at your school. the badge is on your profile for good');
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.founding_set(u uuid, on_ boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s uuid; used int; cap int; had boolean;
begin
  if not public.is_mod() then raise exception 'team only'; end if;
  select school_id, founding into s, had from profiles where id = u;
  if s is null or s is distinct from public.my_school() then raise exception 'they''re not at this school'; end if;
  select count(*) into used from profiles where school_id = s and founding;
  select founding_cap into cap from schools where id = s;
  if on_ and not had and used >= cap then raise exception 'all % founding badges at this school are taken', cap; end if;
  perform set_config('rally.bypass', 'on', true);
  update profiles set founding = on_ where id = u;
  if on_ and not had then
    perform public.notify(u, 'founding', 'you''re a founding member', '/u/' || u, 'one of the first at your school. the badge is on your profile for good');
    used := used + 1;
  elsif not on_ and had then used := used - 1; end if;
  return jsonb_build_object('used', used, 'cap', cap);
end $function$;

-- what was already sent moves to its kind, so the notifications list shows the right icon
update public.notifications set kind = 'plan' where kind = 'org_approved' and link like '/plan/%';
update public.notifications set kind = 'founding' where kind = 'org_approved' and title = 'you''re a founding member';
update public.notifications set kind = 'drawing' where kind = 'org_approved' and (link = '/wall' or link like '/draw%');
