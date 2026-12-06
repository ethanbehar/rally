-- Photo of the week becomes part of the daily drop.
--   thursday   the drop is the photo drop: this week's theme, pick a photo from your camera roll
--   friday     a day of grace to send one in (the drop is a normal question, with a line about the photo)
--   saturday   the drop is the vote: two entries at a time, tap the one you like (sunday too, from the same card)
--   monday     the winner is the home banner, as before
-- One entry each; sending another swaps it. Themes rotate through a list made for camera rolls ("this semester",
-- not "go out and shoot"); a school's moderators can set this week's instead.
--
-- This also fixes the old calendar: photos sent monday to thursday were filed under a week that had already voted.
-- A contest is now simply its calendar week (monday), so entries, the vote and the winner all agree.

create or replace function public.potw_week(ts timestamptz default now()) returns date
language sql immutable as $$ select date_trunc('week', ts at time zone 'America/New_York')::date $$;
create or replace function public.potw_open(ts timestamptz default now()) returns boolean
language sql immutable as $$ select extract(isodow from ts at time zone 'America/New_York') in (4, 5) $$;
create or replace function public.potw_voting(ts timestamptz default now()) returns boolean
language sql immutable as $$ select extract(isodow from ts at time zone 'America/New_York') in (6, 7) $$;

-- ---------- themes ----------
create table if not exists public.potw_themes (
  position int not null,
  body     text primary key check (char_length(body) between 3 and 60)
);
alter table public.potw_themes enable row level security;
insert into public.potw_themes (position, body)
select v.i, v.b from (values
  (1, 'golden hour'), (2, 'best food pic this semester'), (3, 'campus at night'), (4, 'a view you love'),
  (5, 'your study setup'), (6, 'best sunset this semester'), (7, 'your favorite corner of campus'),
  (8, 'a photo with your people'), (9, 'the most college photo on your phone'), (10, 'something you made'),
  (11, 'an animal you met on campus'), (12, 'the sky this semester'), (13, 'your best game day photo'),
  (14, 'somewhere off campus you love'), (15, 'a candid that makes you laugh')
) v(i, b)
where not exists (select 1 from public.potw_themes);

-- a moderator's theme counts for the week it was set in; otherwise the list goes round, one a week
alter table public.schools add column if not exists potw_theme_week date;
create or replace function public.potw_theme_for(s uuid, wk date default public.potw_week()) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select sc.potw_theme from schools sc where sc.id = s and sc.potw_theme_week = wk and sc.potw_theme is not null),
    (select t.body from potw_themes t order by t.position offset ((wk - date '2026-01-05') / 7) % greatest(1, (select count(*) from potw_themes)) limit 1),
    'a view you love')
$$;
create or replace function public.set_potw_theme(t text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  t := nullif(lower(btrim(coalesce(t, ''))), '');
  if t is not null and char_length(t) > 60 then raise exception 'keep it under 60 characters'; end if;
  update schools set potw_theme = t, potw_theme_week = case when t is null then null else public.potw_week() end
   where id = case when public.is_admin() then public.my_school() else public.my_real_school() end;
end $$;
revoke all on function public.set_potw_theme(text) from public, anon;
grant execute on function public.set_potw_theme(text) to authenticated;

create or replace function public.potw_keep_theme() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.theme is null then new.theme := public.potw_theme_for(new.school_id, new.week); end if;
  return new;
end $$;

-- ---------- sending one in: thursday and friday ----------
create or replace function public.submit_photo(path text, caption text) returns uuid
language plpgsql security definer set search_path = public as $$
declare eid uuid; wk date := public.potw_week();
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if coalesce(path, '') = '' then raise exception 'add a photo first'; end if;
  if public.is_suspended(auth.uid()) then raise exception 'your account is paused'; end if;
  if not public.potw_open() then raise exception 'photo of the week opens thursday in the daily drop'; end if;
  delete from potw_entries where author_id = auth.uid() and week = wk;
  insert into potw_entries (school_id, author_id, image_path, week) values (public.my_school(), auth.uid(), path, wk) returning id into eid;
  return eid;
end $$;

-- where the contest stands for me
create or replace function public.potw_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'open', public.potw_open(),
    'voting', public.potw_voting(),
    'theme', public.potw_theme_for(public.my_school()),
    'entered', exists (select 1 from potw_entries where author_id = auth.uid() and removed_at is null and week = public.potw_week()),
    'mine', (select image_path from potw_entries where author_id = auth.uid() and removed_at is null and week = public.potw_week()),
    'entries', (select count(*) from potw_entries where school_id = public.my_school() and removed_at is null and week = public.potw_week()),
    'my_votes', (select count(*) from potw_ballots b join potw_entries e on e.id = b.winner_id where b.voter_id = auth.uid() and e.week = public.potw_week()))
$$;

-- my friends' entries this week (for the drop card: faces first, the photos once I've sent mine)
create or replace function public.potw_friend_entries() returns table (user_id uuid, full_name text, avatar_path text, image_path text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.author_id, p.full_name, p.avatar_path, e.image_path, e.created_at
    from potw_entries e join profiles p on p.id = e.author_id
   where e.week = public.potw_week() and e.removed_at is null and e.school_id = public.my_school()
     and exists (select 1 from friendships f where f.status = 'accepted'
                  and ((f.requester_id = auth.uid() and f.addressee_id = e.author_id) or (f.addressee_id = auth.uid() and f.requester_id = e.author_id)))
   order by e.created_at desc
$$;
revoke all on function public.potw_friend_entries() from public, anon;
grant execute on function public.potw_friend_entries() to authenticated;

-- the vote's top-up from event albums now runs saturday morning, just before voting
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('rally-potw-fill') where exists (select 1 from cron.job where jobname = 'rally-potw-fill');
    perform cron.schedule('rally-potw-fill', '5 5 * * 6', 'select public.potw_fill()');
  end if;
end $$;

-- ---------- the drop ----------
-- the sample campus: sample friends send photos on photo days, so there's something to vote on
create or replace function public.potw_fill_samples() returns void
language plpgsql security definer set search_path = public as $$
declare demo uuid; wk date := public.potw_week(); r record; k int := 0;
  pics text[] := array['sunset.jpg', 'river.jpg', 'leaves.jpg', 'tree.jpg', 'street.jpg', 'concert.jpg', 'jump.jpg', 'peoples.jpg', 'cheesecake.jpg', 'pumpkin.jpg'];
begin
  select id into demo from schools where hidden and name = 'Rally University';
  if demo is null or public.my_school() is distinct from demo then return; end if;
  if not (public.potw_open() or public.potw_voting()) then return; end if;
  if (select count(*) from potw_entries where school_id = demo and week = wk and removed_at is null) >= 5 then return; end if;
  perform set_config('rally.bypass', 'on', true);
  for r in
    select p.id from profiles p
     where p.school_id = demo and p.school_email like 'demo.%' and p.deleted_at is null
       and not exists (select 1 from potw_entries x where x.author_id = p.id and x.week = wk)
     order by exists (select 1 from friendships f where f.status = 'accepted'
                       and ((f.requester_id = auth.uid() and f.addressee_id = p.id) or (f.addressee_id = auth.uid() and f.requester_id = p.id))) desc,
              md5(p.id::text || wk::text)
     limit 6
  loop
    k := k + 1;
    insert into potw_entries (school_id, author_id, image_path, week, created_at)
    values (demo, r.id, 'https://rallyu.app/demo/' || pics[1 + (abs(hashtext(r.id::text || wk::text)) % array_length(pics, 1))], wk, now() - make_interval(mins => 15 + k * 41))
    on conflict do nothing;
  end loop;
end $$;
revoke all on function public.potw_fill_samples() from public, anon, authenticated;

create or replace function public.drop_today(d date default (now() at time zone 'America/New_York')::date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare body_ text; dd drop_days; mine text; tally jsonb; dow int := extract(isodow from d); theme text;
begin
  -- thursday and saturday belong to photo of the week, at every school (each with its own theme)
  if d = (now() at time zone 'America/New_York')::date and dow in (4, 6) then
    insert into drop_days (day, prompt_id, body, kind) values (d, null, case when dow = 4 then 'photo of the week' else 'vote on photo of the week' end, case when dow = 4 then 'photo' else 'vote' end)
    on conflict (day) do nothing;
  end if;
  body_ := public.drop_prompt(d);
  select * into dd from drop_days where day = d;
  if dd.kind in ('photo', 'vote') then
    begin perform public.potw_fill_samples(); exception when others then null; end;
    theme := public.potw_theme_for(public.my_school(), public.potw_week());
    return jsonb_build_object('prompt', case when dd.kind = 'photo' then theme else 'pick this week''s photo' end, 'kind', dd.kind, 'theme', theme, 'options', null, 'tally', null);
  end if;
  begin perform public.drop_fill_samples(d); exception when others then null; end;
  if extract(isodow from d) in (5, 7) then begin perform public.potw_fill_samples(); exception when others then null; end; end if;
  select a.body into mine from drop_answers a where a.day = d and a.user_id = auth.uid();
  if mine is not null and dd.kind in ('pick', 'scale') then
    select coalesce(jsonb_object_agg(x.body, x.n), '{}'::jsonb) into tally from (
      select a.body, count(*)::int as n from drop_answers a join profiles p on p.id = a.user_id
       where a.day = d and p.school_id = public.my_school() group by a.body) x;
  end if;
  return jsonb_build_object('prompt', coalesce(dd.body, body_), 'kind', coalesce(dd.kind, 'text'), 'options', dd.options, 'tally', tally,
                            'theme', case when extract(isodow from d) in (5, 7) then public.potw_theme_for(public.my_school(), public.potw_week()) end);
end $$;
revoke all on function public.drop_today(date) from public, anon;
grant execute on function public.drop_today(date) to authenticated;
