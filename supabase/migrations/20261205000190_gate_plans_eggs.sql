-- 1. The automatic text check now reads the newer kinds of writing too: shoutouts, borrow posts, album captions,
--    plans and regular spots. A blocked word stops it; anything it's unsure of goes to the mods' queue with the text.
-- 2. A plan has no limit on people unless you add one.
-- 3. The hidden goose: who has found it.

create or replace function public.gate_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare txt text := ''; r text; i int;
begin
  if auth.uid() is null then return new; end if;   -- migrations, sample data, scheduled jobs
  for i in 1 .. tg_nargs - 1 loop txt := txt || ' ' || coalesce(to_jsonb(new) ->> tg_argv[i], ''); end loop;
  if btrim(txt) = '' then return new; end if;
  r := public.automod_check('post', txt);
  if r like 'block:%' then raise exception '%', substr(r, 8); end if;
  if r like 'review:%' and not exists (select 1 from reports where reporter_id is null and target_type = 'profile' and target_id = auth.uid() and status = 'open' and details like 'automod · ' || tg_argv[0] || '%') then
    insert into reports (reporter_id, target_type, target_id, reason, details) values (null, 'profile', auth.uid(), 'other', 'automod · ' || tg_argv[0] || ': ' || left(btrim(txt), 300));
  end if;
  return new;
end $$;
drop trigger if exists gate_text on public.shoutouts;      create trigger gate_text before insert on public.shoutouts      for each row execute function public.gate_row('a shoutout', 'to_name', 'to_where', 'body');
drop trigger if exists gate_text on public.borrows;        create trigger gate_text before insert on public.borrows        for each row execute function public.gate_row('a borrow post', 'what', 'note');
drop trigger if exists gate_text on public.moment_photos;  create trigger gate_text before insert on public.moment_photos  for each row execute function public.gate_row('a photo caption', 'caption');
drop trigger if exists gate_text on public.plans;          create trigger gate_text before insert on public.plans          for each row execute function public.gate_row('a plan', 'what', 'place');
drop trigger if exists gate_text on public.regular_spots;  create trigger gate_text before insert on public.regular_spots  for each row execute function public.gate_row('a regular spot', 'place');

alter table public.plans alter column seats drop not null;
alter table public.plans alter column seats drop default;
alter table public.plans drop constraint if exists plans_seats_check;
alter table public.plans add constraint plans_seats_check check (seats is null or seats between 2 and 50);
drop function if exists public.plan_make(text, text, timestamptz, int, uuid[], boolean, uuid);
/** Make a plan and ask people. `ask` is the friends to ask; with `everyone_` any friend can see and join it too.
 *  From a group chat (`from_chat`), the people in the chat are asked and the chat is the plan's chat. */
create or replace function public.plan_make(what_ text, place_ text, at_ timestamptz, seats_ int default null, ask uuid[] default '{}', everyone_ boolean default false, from_chat uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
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
    perform public.notify(u, 'org_approved', nm || ' asked you along', '/plan/' || p, line);
  end loop;
  if from_chat is not null then perform public.system_message(from_chat, nm || ' made it a plan: ' || line || '. open it to say you''re in'); end if;
  return p;
end $$;

revoke execute on function public.plan_make(text, text, timestamptz, int, uuid[], boolean, uuid) from anon, public;
grant execute on function public.plan_make(text, text, timestamptz, int, uuid[], boolean, uuid) to authenticated;

create table if not exists public.eggs_found (user_id uuid not null references public.profiles(id) on delete cascade, egg text not null check (length(egg) between 2 and 30), school_id uuid, at timestamptz not null default now(), primary key (user_id, egg));
alter table public.eggs_found enable row level security;
/** Found one. Says whether this is the first time, and what number you are at your school, for the card you can share. */
create or replace function public.egg_found(egg_ text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s uuid := public.my_school(); fresh boolean := false; n int;
begin
  if me is null then raise exception 'sign in first'; end if;
  insert into eggs_found (user_id, egg, school_id) values (me, egg_, s) on conflict do nothing;
  fresh := found;
  select count(*) into n from eggs_found e where e.egg = egg_ and e.school_id = s and e.at <= (select at from eggs_found where user_id = me and egg = egg_);
  return jsonb_build_object('first', fresh, 'rank', n, 'total', (select count(*) from eggs_found e where e.egg = egg_ and e.school_id = s));
end $$;
create or replace function public.eggs_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(egg), '[]'::jsonb) from eggs_found where user_id = auth.uid()
$$;
revoke execute on function public.egg_found(text), public.eggs_mine() from anon, public;
grant execute on function public.egg_found(text), public.eggs_mine() to authenticated;
