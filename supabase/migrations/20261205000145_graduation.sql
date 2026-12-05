-- Graduating, for real life: people finish a semester early or a year late, stay for grad school, or take time
-- off. Instead of becoming an alum automatically on July 1 of your class year:
--   - you graduate at the end of a term (May or December of a year), which you can change any time before
--   - a few weeks before that term ends, rally asks: graduating? not yet (pick a new term)? staying for grad
--     school here? taking time off? Only "yes" makes you an alum, on the day the term ends.
--   - nobody answers: six months after the term, they become an alum (their school email has stopped by then)
-- Becoming an alum:
--   - you stay in your school's community, labelled alum, and join its alumni space in chats
--   - orgs: you stay as an alumni member, their chats go quiet (muted), and an officer spot is handed back if
--     someone else can run the org
--   - you leave your class space and your hall's space, and don't show up in current students' suggestions
--   - tasks and the move-out swap are for current students
--   - you can't start a message with a current student who isn't already your friend
alter table public.profiles add column if not exists grad_month smallint not null default 5 check (grad_month in (5, 12));
alter table public.profiles add column if not exists grad_status text check (grad_status in ('graduating', 'grad', 'away'));
alter table public.profiles add column if not exists grad_asked_at timestamptz;
alter table public.org_members add column if not exists alumni boolean not null default false;
alter table public.threads add column if not exists alumni_of uuid references public.schools (id) on delete cascade;

create or replace function public.term_end(y int, m int) returns date
language sql immutable as $$ select make_date(y, m, 20) $$;

-- becoming an alum: everything above, in one place
create or replace function public.become_alum(uid uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
declare p profiles; sp uuid; th record;
begin
  select * into p from profiles where id = uid;
  if p.id is null or p.role = 'alum' then return; end if;
  perform set_config('rally.bypass', 'on', true);
  update profiles set role = 'alum', grad_status = null where id = uid;
  -- sign-in moves to the personal email they gave (the school one stops)
  if p.personal_email is not null and not exists (select 1 from auth.users u where lower(u.email) = lower(p.personal_email::text)) then
    update auth.users set email = p.personal_email::text where id = uid;
    if to_regclass('auth.identities') is not null then
      execute 'update auth.identities set identity_data = identity_data || jsonb_build_object(''email'', $1::text) where user_id = $2 and provider = ''email''' using p.personal_email, uid;
    end if;
  end if;
  -- orgs: alumni members, chats quiet, officer spots handed back where someone else can run it
  update org_members m set alumni = true,
         role = case when m.role <> 'member' and exists (select 1 from org_members o join profiles q on q.id = o.user_id
                       where o.org_id = m.org_id and o.user_id <> uid and o.role <> 'member' and o.status = 'active' and q.role = 'student') then 'member' else m.role end
   where m.user_id = uid;
  update thread_members tm set muted = true from threads t where t.id = tm.thread_id and tm.user_id = uid and t.org_id is not null;
  -- out of the class and hall spaces
  delete from thread_members tm using threads t where t.id = tm.thread_id and tm.user_id = uid and (t.class_year is not null or t.home_id is not null);
  begin delete from home_members where user_id = uid; exception when others then null; end;
  -- into the alumni space
  select id into sp from threads where alumni_of = p.school_id limit 1;
  if sp is null then
    insert into threads (school_id, kind, name, alumni_of, created_by)
    values (p.school_id, 'group', (select short_name from schools where id = p.school_id) || ' alumni', p.school_id, uid) returning id into sp;
  end if;
  insert into thread_members (thread_id, user_id) values (sp, uid) on conflict do nothing;
  perform public.notify(uid, 'grad', 'congrats, grad', '/chat/' || sp, 'you''re an alum now. your friends and orgs stay, org chats are muted, and the alumni chat is in chats.');
end $$;
revoke all on function public.become_alum(uuid) from public, anon, authenticated;

-- the daily run: confirmed graduates on their day, and anyone who never answered six months on
create or replace function public.graduate_class() returns integer
language plpgsql security definer set search_path = public, auth as $$
declare p record; n integer := 0;
begin
  for p in select id from profiles
            where role = 'student' and class_year is not null and deleted_at is null and coalesce(incoming, false) = false
              and ((grad_status = 'graduating' and public.term_end(class_year, grad_month) <= current_date)
                or (grad_status is null and public.term_end(class_year, grad_month) + 180 <= current_date)) loop
    perform public.become_alum(p.id);
    n := n + 1;
  end loop;
  -- the question, a few weeks before the term ends (asked again in two months if it's put off)
  for p in select id from profiles
            where role = 'student' and class_year is not null and deleted_at is null and coalesce(grad_status, '') not in ('graduating', 'grad', 'away')
              and public.term_end(class_year, grad_month) between current_date and current_date + 21
              and (grad_asked_at is null or grad_asked_at < now() - interval '60 days') loop
    perform public.notify(p.id, 'grad', 'graduating this semester?', '/graduating', 'let rally know so it can turn you into an alum at the right time');
    update profiles set grad_asked_at = now() where id = p.id;
  end loop;
  return n;
end $$;
revoke execute on function public.graduate_class() from authenticated, anon, public;

-- your answer
create or replace function public.my_graduation(answer text, y int default null, m int default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  if (select role from profiles where id = me) = 'alum' then raise exception 'you''ve already graduated'; end if;
  perform set_config('rally.bypass', 'on', true);
  if answer = 'yes' then update profiles set grad_status = 'graduating' where id = me;
  elsif answer = 'term' then
    if y is null or y < extract(year from now())::int - 1 or y > extract(year from now())::int + 8 or m not in (5, 12) then raise exception 'pick a semester'; end if;
    update profiles set class_year = y, grad_month = m, grad_status = null, grad_asked_at = null where id = me;
  elsif answer = 'grad' then update profiles set grad_status = 'grad' where id = me;
  elsif answer = 'away' then update profiles set grad_status = 'away' where id = me;
  elsif answer = 'back' then update profiles set grad_status = null where id = me;
  else raise exception 'pick an answer'; end if;
end $$;
revoke all on function public.my_graduation(text, int, int) from public, anon;
grant execute on function public.my_graduation(text, int, int) to authenticated;

-- tasks and the move-out swap are for current students
create or replace function public.students_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and (select role from profiles where id = auth.uid()) = 'alum' then
    raise exception 'that''s for current students';
  end if;
  return new;
end $$;
drop trigger if exists students_only on public.tasks;
create trigger students_only before insert on public.tasks for each row execute function public.students_only();
do $$ begin
  if to_regclass('public.listings') is not null then
    execute 'drop trigger if exists students_only on public.listings';
    execute 'create trigger students_only before insert on public.listings for each row execute function public.students_only()';
  end if;
end $$;

-- alumni can't start a message with a current student who isn't already a friend
create or replace function public.start_dm(other uuid, about_task uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  t uuid;
  ask boolean;
begin
  if public.is_blocked_between(me, other) then raise exception 'not available'; end if;
  if (select school_id from public.profiles where id = other) is distinct from public.my_school() then
    raise exception 'not at your school';
  end if;
  if (select role from public.profiles where id = me) = 'alum' and (select role from public.profiles where id = other) = 'student' and not public.are_friends(me, other)
     and not exists (select 1 from public.threads th where th.kind = 'dm' and exists (select 1 from public.thread_members x where x.thread_id = th.id and x.user_id = me) and exists (select 1 from public.thread_members x where x.thread_id = th.id and x.user_id = other)) then
    raise exception 'alumni can message current students once you''re friends';
  end if;
  ask := about_task is not null and exists (select 1 from public.tasks k where k.id = about_task and k.poster_id = other and k.status = 'open');
  select th.id into t from public.threads th
   where th.kind = 'dm'
     and exists (select 1 from public.thread_members m where m.thread_id = th.id and m.user_id = me)
     and exists (select 1 from public.thread_members m where m.thread_id = th.id and m.user_id = other)
   limit 1;
  if t is not null then
    if ask then update public.threads set about_task = start_dm.about_task where id = t; end if;
    return t;
  end if;
  insert into public.threads (school_id, kind, created_by, about_task) values (public.my_school(), 'dm', me, case when ask then start_dm.about_task end) returning id into t;
  insert into public.thread_members (thread_id, user_id, request) values (t, me, false), (t, other, not (ask or public.knows(me, other)));
  return t;
end $$;
