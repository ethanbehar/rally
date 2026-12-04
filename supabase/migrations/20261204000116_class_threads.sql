-- Every class space gets a threads channel: titled conversations with their own replies, for a space with
-- hundreds of people in it ("who's taking two 8ams", "selling my calc book").
alter table public.threads drop constraint if exists threads_class_channel_check;
alter table public.threads add constraint threads_class_channel_check check (class_channel in ('ask-upperclassmen', 'roommates', 'majors', 'threads'));
create or replace function public.ensure_class_space(sch uuid, yr int) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid; ch text; yy text := lpad((yr % 100)::text, 2, '0');
begin
  insert into public.threads (school_id, kind, name, class_year) values (sch, 'group', 'class of ''' || yy, yr) on conflict do nothing;
  select id into t from public.threads where school_id = sch and class_year = yr and class_channel is null;
  foreach ch in array (case when yr >= public.incoming_year() - 1 then array['ask-upperclassmen', 'roommates', 'majors'] else '{}'::text[] end) loop
    insert into public.threads (school_id, kind, name, class_year, class_channel) values (sch, 'group', ch, yr, ch) on conflict do nothing;
  end loop;
  insert into public.threads (school_id, kind, name, class_year, class_channel, forum) values (sch, 'group', 'threads', yr, 'threads', true) on conflict do nothing;
  return t;
end $$;
revoke all on function public.ensure_class_space(uuid, int) from public, anon, authenticated;

-- the threads channel for your class (made if it's missing; you're added to it)
create or replace function public.my_class_threads() returns uuid
language plpgsql security definer set search_path = public as $$
declare p public.profiles; t uuid;
begin
  select * into p from public.profiles where id = auth.uid();
  if p.class_year is null or p.school_id is null then return null; end if;
  perform public.ensure_class_space(p.school_id, p.class_year);
  select id into t from public.threads where school_id = p.school_id and class_year = p.class_year and class_channel = 'threads';
  insert into public.thread_members (thread_id, user_id) values (t, auth.uid()) on conflict do nothing;
  return t;
end $$;
revoke all on function public.my_class_threads() from public, anon;
grant execute on function public.my_class_threads() to authenticated;

-- existing classes: add the channel and everyone already in the class chat
do $$
declare r record; t uuid;
begin
  for r in select school_id, class_year, id from public.threads where class_year is not null and class_channel is null loop
    insert into public.threads (school_id, kind, name, class_year, class_channel, forum) values (r.school_id, 'group', 'threads', r.class_year, 'threads', true) on conflict do nothing;
    select id into t from public.threads where school_id = r.school_id and class_year = r.class_year and class_channel = 'threads';
    insert into public.thread_members (thread_id, user_id) select t, m.user_id from public.thread_members m where m.thread_id = r.id on conflict do nothing;
  end loop;
end $$;
