-- Incoming students. Admitted students who don't have a school email yet ask to join their class with a
-- personal email and their acceptance letter. Once a mod lets them in they land in their class space:
-- #general, #ask-upperclassmen, #roommates and #majors. Current students can join as guides to answer.
--
-- The timeline, every year:
--   * the next class's space opens on dec 1 (early decision) and stays open through the summer;
--   * on aug 15 (move-in) admitted students become normal students once their school email works, and the
--     same space simply becomes their class space, history and all;
--   * guides stay through the first week of classes to help, then on sep 1 they're thanked and removed from
--     the channels (they keep any dms). #ask-upperclassmen stays for the class to read back through.
-- Admitted students only see their class space and the guides in it until they're real students.

alter table public.profiles add column if not exists incoming boolean not null default false;
alter table public.threads add column if not exists class_channel text check (class_channel in ('ask-upperclassmen', 'roommates', 'majors'));
drop index if exists public.threads_class_space;
create unique index threads_class_space on public.threads (school_id, class_year, coalesce(class_channel, '')) where class_year is not null;

-- admitted students don't see the whole school yet
create or replace function public.my_school() returns uuid
language sql stable security definer set search_path = public as $$
  select case when p.incoming then null else coalesce(case when p.view_school_id is not null and exists (select 1 from public.admins a where a.user_id = p.id) then p.view_school_id end, p.school_id) end
    from public.profiles p where p.id = auth.uid()
$$;
create or replace function public.my_real_school() returns uuid
language sql stable security definer set search_path = public as $$
  select case when incoming then null else school_id end from public.profiles where id = auth.uid()
$$;

-- the class that starts next fall
create or replace function public.incoming_year(at_ timestamptz default now()) returns int
language sql stable as $$
  select case when (at_ at time zone 'America/New_York')::date < make_date(extract(year from at_ at time zone 'America/New_York')::int, 8, 15)
              then extract(year from at_ at time zone 'America/New_York')::int + 4 else extract(year from at_ at time zone 'America/New_York')::int + 5 end
$$;

-- the class space now has channels; the main chat is the one without a channel
create or replace function public.ensure_class_space(sch uuid, yr int) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid; ch text; yy text := lpad((yr % 100)::text, 2, '0');
begin
  insert into public.threads (school_id, kind, name, class_year) values (sch, 'group', 'class of ''' || yy, yr) on conflict do nothing;
  select id into t from public.threads where school_id = sch and class_year = yr and class_channel is null;
  -- only incoming classes get the extra channels (and keep them through their first year)
  foreach ch in array (case when yr >= public.incoming_year() - 1 then array['ask-upperclassmen', 'roommates', 'majors'] else '{}'::text[] end) loop
    insert into public.threads (school_id, kind, name, class_year, class_channel) values (sch, 'group', ch, yr, ch) on conflict do nothing;
  end loop;
  return t;
end $$;
revoke all on function public.ensure_class_space(uuid, int) from public, anon, authenticated;

create or replace function public.join_class_space_for(uid uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare p public.profiles; t uuid;
begin
  select * into p from public.profiles where id = uid;
  if p.class_year is null or p.school_id is null then return null; end if;
  delete from public.thread_members m using public.threads th
   where th.id = m.thread_id and m.user_id = uid and th.class_year is not null and th.class_year <> p.class_year
     and not exists (select 1 from public.class_guides g where g.user_id = uid and g.class_year = th.class_year and g.school_id = th.school_id);
  t := public.ensure_class_space(p.school_id, p.class_year);
  insert into public.thread_members (thread_id, user_id) select id, uid from public.threads where school_id = p.school_id and class_year = p.class_year on conflict do nothing;
  return t;
end $$;
revoke execute on function public.join_class_space_for(uuid) from authenticated, anon, public;

-- ---------- guides ----------
create table if not exists public.class_guides (
  school_id  uuid not null references public.schools (id) on delete cascade,
  class_year int not null,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (school_id, class_year, user_id)
);
alter table public.class_guides enable row level security;
create policy class_guides_read on public.class_guides for select to authenticated using (true);

create or replace function public.join_as_guide() returns uuid
language plpgsql security definer set search_path = public as $$
declare p public.profiles; yr int := public.incoming_year(); t uuid;
begin
  select * into p from public.profiles where id = auth.uid();
  if p.incoming or p.school_id is null then raise exception 'guides are current students'; end if;
  if p.class_year is not null and p.class_year >= yr then raise exception 'that''s your own class'; end if;
  t := public.ensure_class_space(p.school_id, yr);
  insert into public.class_guides (school_id, class_year, user_id) values (p.school_id, yr, p.id) on conflict do nothing;
  insert into public.thread_members (thread_id, user_id) select id, p.id from public.threads where school_id = p.school_id and class_year = yr on conflict do nothing;
  return (select id from public.threads where school_id = p.school_id and class_year = yr and class_channel = 'ask-upperclassmen');
end $$;
grant execute on function public.join_as_guide() to authenticated;

create or replace function public.leave_guide() returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles; yr int := public.incoming_year();
begin
  select * into p from public.profiles where id = auth.uid();
  delete from public.class_guides where user_id = p.id and class_year = yr and school_id = p.school_id;
  delete from public.thread_members m using public.threads th where th.id = m.thread_id and m.user_id = p.id and th.school_id = p.school_id and th.class_year = yr;
end $$;
grant execute on function public.leave_guide() to authenticated;

-- the incoming class at my school, for the social rail and the class page
create or replace function public.incoming_space() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p public.profiles; yr int := public.incoming_year(); sch uuid;
begin
  select * into p from public.profiles where id = auth.uid();
  sch := p.school_id;
  if sch is null then return null; end if;
  return jsonb_build_object(
    'year', yr, 'admitted', (select count(*) from public.profiles where school_id = sch and class_year = yr),
    'guide', exists (select 1 from public.class_guides where user_id = p.id and class_year = yr and school_id = sch),
    'incoming', p.incoming or p.class_year = yr,
    'guides', (select count(*) from public.class_guides where school_id = sch and class_year = yr),
    'channels', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', coalesce(t.class_channel, 'general'), 'mine', public.is_thread_member(t.id),
                   'unread', exists (select 1 from public.thread_members m where m.thread_id = t.id and m.user_id = p.id and m.last_read_at < t.last_message_at))
                 order by t.class_channel nulls first), '[]'::jsonb) from public.threads t where t.school_id = sch and t.class_year = yr));
end $$;
grant execute on function public.incoming_space() to authenticated;

-- guides in a chat, so their messages carry a "guide · '27" tag
create or replace function public.thread_guides(t uuid) returns table (user_id uuid, class_year int)
language sql stable security definer set search_path = public as $$
  select g.user_id, p.class_year from public.class_guides g join public.threads th on th.id = t and th.class_year = g.class_year and th.school_id = g.school_id
    join public.profiles p on p.id = g.user_id where public.is_thread_member(t)
$$;
grant execute on function public.thread_guides(uuid) to authenticated;

-- ---------- getting in without a school email ----------
create table if not exists public.incoming_requests (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id) on delete cascade,
  email       text not null check (email ~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$'),
  full_name   text not null check (char_length(full_name) between 2 and 60),
  class_year  int not null,
  letter_path text,
  status      text not null default 'waiting' check (status in ('waiting', 'ok', 'no')),
  decided_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (school_id, email)
);
alter table public.incoming_requests enable row level security;   -- through functions only

create or replace function public.request_incoming(short text, address text, name_ text, letter text default null) returns void
language plpgsql security definer set search_path = public as $$
declare sch uuid; em text := lower(trim(coalesce(address, '')));
begin
  select id into sch from public.schools where lower(short_name) = lower(short);
  if sch is null then raise exception 'school not found'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'that doesn''t look like an email'; end if;
  if (select count(*) from public.incoming_requests where created_at > now() - interval '1 hour') > 200 then raise exception 'lots of people right now · try again in a bit'; end if;
  insert into public.incoming_requests (school_id, email, full_name, class_year, letter_path) values (sch, em, left(trim(name_), 60), public.incoming_year(), letter)
  on conflict (school_id, email) do update set full_name = excluded.full_name, letter_path = coalesce(excluded.letter_path, incoming_requests.letter_path), status = case when incoming_requests.status = 'no' then 'waiting' else incoming_requests.status end;
end $$;
grant execute on function public.request_incoming(text, text, text, text) to anon, authenticated;

create or replace function public.incoming_requests_admin() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'email', r.email, 'full_name', r.full_name, 'class_year', r.class_year, 'letter_path', r.letter_path, 'status', r.status, 'created_at', r.created_at) order by r.created_at desc), '[]'::jsonb)
  from public.incoming_requests r where public.is_admin() and r.school_id = public.my_school() and (r.status = 'waiting' or r.created_at > now() - interval '30 days')
$$;
grant execute on function public.incoming_requests_admin() to authenticated;

create or replace function public.decide_incoming(r uuid, ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare q public.incoming_requests;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.incoming_requests set status = case when ok then 'ok' else 'no' end, decided_by = auth.uid() where id = r and school_id = public.my_school() returning * into q;
  if q.id is null then raise exception 'not found'; end if;
  if ok then
    insert into public.review_accounts (email, school_id, note) values (q.email, q.school_id, 'incoming · class of ''' || lpad((q.class_year % 100)::text, 2, '0'))
    on conflict (email) do update set school_id = excluded.school_id, note = excluded.note;
  end if;
end $$;
grant execute on function public.decide_incoming(uuid, boolean) to authenticated;

-- when a let-in admitted student signs up, they start as incoming in their class
create or replace function public.incoming_on_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare q public.incoming_requests;
begin
  select * into q from public.incoming_requests where lower(email) = lower(new.school_email) and status = 'ok' order by created_at desc limit 1;
  if q.id is not null then
    update public.profiles set incoming = true, class_year = q.class_year, full_name = coalesce(nullif(full_name, ''), q.full_name) where id = new.id;
    perform public.join_class_space_for(new.id);
  end if;
  return new;
end $$;
drop trigger if exists profiles_incoming on public.profiles;
create trigger profiles_incoming after insert on public.profiles for each row execute function public.incoming_on_profile();

-- what prospective students see before they have an account
create or replace function public.incoming_public(short text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('year', public.incoming_year(),
    'admitted', (select count(*) from public.profiles p where p.school_id = s.id and p.class_year = public.incoming_year()),
    'guides', (select count(*) from public.class_guides g where g.school_id = s.id and g.class_year = public.incoming_year()),
    'faces', (select coalesce(jsonb_agg(jsonb_build_object('name', split_part(p.full_name, ' ', 1), 'avatar_path', p.avatar_path, 'year', p.class_year)), '[]'::jsonb)
              from (select p.* from public.class_guides g join public.profiles p on p.id = g.user_id where g.school_id = s.id and g.class_year = public.incoming_year() and p.avatar_path is not null limit 5) p))
  from public.schools s where lower(s.short_name) = lower(short)
$$;
grant execute on function public.incoming_public(text) to anon, authenticated;

-- ---------- the yearly turnover ----------
create or replace function public.incoming_turnover() returns void
language plpgsql security definer set search_path = public as $$
declare started int := extract(year from now() at time zone 'America/New_York')::int + 4;   -- the class that just started this fall
begin
  -- guides are thanked and step out of the class that just started
  insert into public.messages (thread_id, sender_id, kind, body)
    select t.id, null, 'system', 'guides have handed the space over to the class. thanks to everyone who answered questions' from public.threads t where t.class_year = started and t.class_channel = 'ask-upperclassmen';
  delete from public.thread_members m using public.threads t, public.class_guides g
   where t.id = m.thread_id and t.class_year = started and g.class_year = started and g.school_id = t.school_id and g.user_id = m.user_id
     and not exists (select 1 from public.profiles p where p.id = m.user_id and p.class_year = started);
  delete from public.class_guides where class_year = started;
end $$;
create or replace function public.open_incoming_spaces() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.ensure_class_space(s.id, public.incoming_year()) from public.schools s where exists (select 1 from public.profiles p where p.school_id = s.id);
end $$;
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-incoming-turnover', '0 13 1 9 *', $q$select public.incoming_turnover()$q$);
    perform cron.schedule('rally-incoming-open', '0 13 1 12 *', $q$select public.open_incoming_spaces()$q$);
  end if;
  -- the acceptance letter bucket: anyone can drop a letter in, only admins can look
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('letters', 'letters', false) on conflict (id) do nothing;
    if not exists (select 1 from pg_policies where policyname = 'letters drop') then
      execute $p$create policy "letters drop" on storage.objects for insert to anon, authenticated with check (bucket_id = 'letters' and (storage.foldername(name))[1] = 'incoming')$p$;
      execute $p$create policy "letters admin read" on storage.objects for select to authenticated using (bucket_id = 'letters' and public.is_admin())$p$;
    end if;
  end if;
end $$;
select public.open_incoming_spaces();

-- sample life in the incoming class at RPI: a few admitted students and guides talking
do $$
declare sch uuid; ppl uuid[]; yr int := public.incoming_year(); g uuid; ask uuid; gen uuid; n int := 0; k text;
begin
  select id into sch from public.schools where short_name = 'RPI';
  select array_agg(id order by school_email) into ppl from public.profiles where school_email like 'demo.%';
  if sch is null or coalesce(cardinality(ppl), 0) < 10 or exists (select 1 from public.profiles where school_email like 'demo.in.%') then return; end if;
  gen := public.ensure_class_space(sch, yr);
  select id into ask from public.threads where school_id = sch and class_year = yr and class_channel = 'ask-upperclassmen';
  foreach k in array array['zoe', 'liam', 'ava', 'noah'] loop
    n := n + 1;
    insert into auth.users (id, email) values (('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid, 'demo.in.' || k || '@rpi.edu');
    update public.profiles set full_name = initcap(k) || ' ' || (array['Park', 'Chen', 'Brooks', 'Diaz'])[n], incoming = true, class_year = yr, onboarded = true
     where school_email = 'demo.in.' || k || '@rpi.edu';
    perform public.join_class_space_for(('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid);
  end loop;
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'aud') then
    execute $q$update auth.users set aud = 'authenticated', role = 'authenticated', instance_id = '00000000-0000-0000-0000-000000000000', email_confirmed_at = now(), created_at = now(), updated_at = now(),
      raw_app_meta_data = '{"provider":"email","providers":["email"]}', raw_user_meta_data = '{}', confirmation_token = '', recovery_token = '', email_change_token_new = '', email_change = ''
      where email like 'demo.in.%@rpi.edu'$q$;
  end if;
  foreach g in array ppl[1:3] loop
    insert into public.class_guides (school_id, class_year, user_id) values (sch, yr, g) on conflict do nothing;
    insert into public.thread_members (thread_id, user_id) select id, g from public.threads where school_id = sch and class_year = yr on conflict do nothing;
  end loop;
  insert into public.messages (thread_id, sender_id, body, created_at) values
    (ask, '00000000-0000-4000-9000-000000000001', 'ok real question, how bad are the winters', now() - interval '2 hours'),
    (ask, ppl[1], 'cold but campus is small so you''re never outside long. get real boots', now() - interval '110 minutes'),
    (ask, ppl[2], 'and the shuttle runs every 10 min when it snows', now() - interval '100 minutes'),
    (ask, '00000000-0000-4000-9000-000000000002', 'is it easy to switch majors if i start undeclared?', now() - interval '80 minutes'),
    (ask, ppl[3], 'super easy. i switched bio to cs end of freshman year, just meet your advisor', now() - interval '70 minutes'),
    (ask, '00000000-0000-4000-9000-000000000003', 'thank youuu this is so helpful', now() - interval '60 minutes'),
    (gen, '00000000-0000-4000-9000-000000000004', 'hi everyone!! anyone else from the boston area', now() - interval '3 hours'),
    (gen, '00000000-0000-4000-9000-000000000003', 'me!! accepted ED, so excited', now() - interval '170 minutes');
  update public.threads t set last_message_at = (select max(created_at) from public.messages m where m.thread_id = t.id) where t.id in (ask, gen);
end $$;

create or replace function public.remove_demo_data() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.deals where created_by in (select id from public.profiles where school_email like 'demo.%');
  delete from public.threads where created_by in (select id from public.profiles where school_email like 'demo.%');
  delete from public.orgs where created_by in (select id from public.profiles where school_email like 'demo.%');
  delete from public.landlords where created_by in (select id from public.profiles where school_email like 'demo.%');
  delete from auth.users where email like 'demo.%@rpi.edu';
end $$;
revoke execute on function public.remove_demo_data() from public, anon, authenticated;
