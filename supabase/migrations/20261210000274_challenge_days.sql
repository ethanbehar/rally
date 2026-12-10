-- Challenges, day to day. A "days" goal counts days, not a run of days, so missing one never resets you; the streak
-- is only a bonus line. Forgot to tap last night? You can add yesterday, and only yesterday, if you'd joined by then:
-- enough for honest people who fell asleep, not enough to fill a week in at once. At 8 pm, anyone with a streak of
-- two or more who hasn't tapped today gets one nudge, and only if their "fun" notifications are on.

create or replace function public.challenge_streak(cid uuid, u uuid) returns int language sql stable security definer set search_path = public as $$
  with d as (select distinct day from challenge_logs where challenge_id = cid and user_id = u),
       g as (select day, day - (row_number() over (order by day))::int as grp from d)
  select coalesce(max(n), 0)::int from (select count(*) n, max(day) last from g group by grp) s
  where s.last >= (now() at time zone 'America/New_York')::date - 1
$$;

create or replace function public.challenge_can_backfill(cid uuid, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from challenge_members m join challenges c on c.id = m.challenge_id
     where m.challenge_id = cid and m.user_id = u and m.done_at is null and c.kind in ('days', 'amount')
       and (m.joined_at at time zone 'America/New_York')::date < (now() at time zone 'America/New_York')::date
       and (c.starts_at is null or (c.starts_at at time zone 'America/New_York')::date < (now() at time zone 'America/New_York')::date))
     and not exists (select 1 from challenge_logs l where l.challenge_id = cid and l.user_id = u and l.day = (now() at time zone 'America/New_York')::date - 1)
$$;

create or replace function public.challenge_card(c challenges) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'title', c.title, 'blurb', c.blurb, 'cover_path', c.cover_path, 'kind', c.kind, 'goal', c.goal, 'unit', c.unit, 'counts', c.counts, 'thing_name', c.thing_name,
    'starts_at', c.starts_at, 'ends_at', c.ends_at, 'sponsor_name', c.sponsor_name, 'sponsor_url', c.sponsor_url,
    'org', (select jsonb_build_object('id', g.id, 'name', g.name, 'logo_path', g.logo_path, 'color', g.color) from orgs g where g.id = c.org_id),
    'people', (select count(*) from challenge_members m join profiles p on p.id = m.user_id where m.challenge_id = c.id and (c.school_id is not null or p.school_id = public.my_school())),
    'done_n', (select count(*) from challenge_members m join profiles p on p.id = m.user_id where m.challenge_id = c.id and m.done_at is not null and (c.school_id is not null or p.school_id = public.my_school())),
    'joined', exists (select 1 from challenge_members m where m.challenge_id = c.id and m.user_id = auth.uid()),
    'done_at', (select done_at from challenge_members m where m.challenge_id = c.id and m.user_id = auth.uid()),
    'mine', public.challenge_progress(c.id, auth.uid()),
    'today', exists (select 1 from challenge_logs l where l.challenge_id = c.id and l.user_id = auth.uid() and l.day = (now() at time zone 'America/New_York')::date),
    'streak', public.challenge_streak(c.id, auth.uid()),
    'can_backfill', public.challenge_can_backfill(c.id, auth.uid()),
    'friends', coalesce((select jsonb_agg(f) from (select p.id, p.full_name, p.avatar_path from challenge_members m join profiles p on p.id = m.user_id
        where m.challenge_id = c.id and m.user_id <> auth.uid() and public.are_friends(auth.uid(), m.user_id) limit 3) f), '[]'))
$$;

drop function if exists public.challenge_log(uuid, numeric, text, text);
create or replace function public.challenge_log(cid uuid, amount_ numeric default 1, note_ text default null, img text default null, yesterday_ boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c challenges; d date := (now() at time zone 'America/New_York')::date; fin boolean;
begin
  select * into c from challenges where id = cid;
  if not exists (select 1 from challenge_members where challenge_id = cid and user_id = auth.uid()) then raise exception 'join it first'; end if;
  if c.kind = 'count' then raise exception 'this one counts itself from what you post'; end if;
  if c.ends_at is not null and c.ends_at < now() - make_interval(days => case when yesterday_ then 1 else 0 end) then raise exception 'this one''s over'; end if;
  if c.starts_at is not null and c.starts_at > now() then raise exception 'it hasn''t started yet'; end if;
  if yesterday_ then
    if not public.challenge_can_backfill(cid, auth.uid()) then raise exception 'you can only add yesterday, once, if you''d joined by then'; end if;
    d := d - 1;
  end if;
  if c.kind = 'days' then
    if exists (select 1 from challenge_logs where challenge_id = cid and user_id = auth.uid() and day = d) then raise exception 'already counted that day'; end if;
    insert into challenge_logs (challenge_id, user_id, day, amount, note, image_path) values (cid, auth.uid(), d, 1, nullif(left(btrim(coalesce(note_, '')), 140), ''), img);
  else
    if amount_ is null or amount_ <= 0 or amount_ > 200 then raise exception 'that number doesn''t look right'; end if;
    if coalesce((select sum(amount) from challenge_logs where challenge_id = cid and user_id = auth.uid() and day = d), 0) + amount_ > 200 then raise exception 'that''s a lot for one day'; end if;
    insert into challenge_logs (challenge_id, user_id, day, amount, note, image_path) values (cid, auth.uid(), d, amount_, nullif(left(btrim(coalesce(note_, '')), 140), ''), img);
  end if;
  fin := public.challenge_check_done(cid, auth.uid());
  return jsonb_build_object('progress', public.challenge_progress(cid, auth.uid()), 'done', fin, 'streak', public.challenge_streak(cid, auth.uid()));
end $$;
revoke all on function public.challenge_log(uuid, numeric, text, text, boolean) from public, anon;
grant execute on function public.challenge_log(uuid, numeric, text, text, boolean) to authenticated;

-- the nudge has its own kind, under the "fun" switch
create or replace function public.notif_group(k text) returns text language sql immutable as $$
  select case
    when k in ('message', 'mention', 'thread_reply', 'ask', 'game') then 'messages'
    when k in ('friend', 'friend_request', 'friend_accepted', 'plan') then 'friends'
    when k in ('event', 'event_update', 'comment', 'vote', 'free_food', 'guest', 'remind', 'going') then 'events'
    when k in ('org', 'org_invite', 'org_joined', 'org_approved', 'officer', 'election', 'rush', 'board', 'news', 'team', 'ra', 'incoming', 'dues') then 'orgs'
    when k in ('task', 'task_paid', 'task_review', 'task_claimed', 'booking', 'listing', 'money') then 'tasks'
    when k in ('potw', 'drop', 'quest', 'deal', 'drawing', 'hunt', 'challenge') then 'fun'
    else 'system' end
$$;

create or replace function public.challenge_nudge_tick() returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; today date := (now() at time zone 'America/New_York')::date;
begin
  for r in
    select distinct on (m.user_id) m.user_id, c.id, c.title, public.challenge_streak(c.id, m.user_id) s
    from challenge_members m join challenges c on c.id = m.challenge_id join profiles p on p.id = m.user_id
    where m.done_at is null and c.kind in ('days', 'amount') and not c.hidden and (c.ends_at is null or c.ends_at > now()) and p.deleted_at is null
      and exists (select 1 from challenge_logs l where l.challenge_id = c.id and l.user_id = m.user_id and l.day = today - 1)
      and not exists (select 1 from challenge_logs l where l.challenge_id = c.id and l.user_id = m.user_id and l.day = today)
      and not exists (select 1 from notifications x where x.user_id = m.user_id and x.kind = 'challenge' and x.created_at > now() - interval '20 hours')
    order by m.user_id, public.challenge_streak(c.id, m.user_id) desc
  loop
    continue when r.s < 2;
    perform public.notify(r.user_id, 'challenge', r.s || ' days in a row on ' || r.title, '/challenge/' || r.id, 'tap before midnight to keep it going');
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.challenge_nudge_tick() from public, anon, authenticated;
do $$ begin perform cron.schedule('rally-challenge-nudge', '7 1 * * *', 'select public.challenge_nudge_tick()'); exception when others then null; end $$;   -- 8 pm east coast

-- finishing: tell them, and tell friends who are in the same challenge (the only people it's news to). Daily taps
-- never go to anyone.
create or replace function public.challenge_check_done(cid uuid, u uuid) returns boolean language plpgsql security definer set search_path = public as $$
declare c challenges; nm text; f uuid;
begin
  select * into c from challenges where id = cid;
  if exists (select 1 from challenge_members where challenge_id = cid and user_id = u and done_at is null) and public.challenge_progress(cid, u) >= c.goal then
    update challenge_members set done_at = now() where challenge_id = cid and user_id = u;
    perform public.notify(u, 'system', 'you finished ' || c.title, '/challenge/' || cid, 'it''s on your profile now');
    select split_part(full_name, ' ', 1) into nm from profiles where id = u;
    for f in select m.user_id from challenge_members m where m.challenge_id = cid and m.user_id <> u and public.are_friends(u, m.user_id) limit 50 loop
      perform public.notify(f, 'challenge', nm || ' finished ' || c.title, '/challenge/' || cid, null);
    end loop;
    return true;
  end if;
  return false;
end $$;
