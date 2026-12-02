-- Where you live: one space per residence hall, and one off-campus space split into neighborhoods.
-- Each space is a few channels (chat threads). Everyone in a hall can talk in general and lost & found;
-- only the hall's verified RA posts in announcements. You can switch once a month, and every space
-- empties on May 15 so next year's residents start fresh. Your DMs are never touched.

create table public.homes (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id) on delete cascade,
  kind       text not null check (kind in ('hall', 'off')),
  name       text not null check (char_length(name) between 2 and 50),
  areas      text[] not null default '{}',          -- off campus only: the neighborhoods
  position   int not null default 0,
  created_at timestamptz not null default now(),
  unique (school_id, name)
);
create unique index homes_one_off on public.homes (school_id) where kind = 'off';

create table public.home_members (
  user_id   uuid primary key references public.profiles (id) on delete cascade,
  home_id   uuid not null references public.homes (id) on delete cascade,
  area      text,                                    -- off campus: your home neighborhood
  joined_at timestamptz not null default now()
);
create index on public.home_members (home_id);
alter table public.profiles add column home_switched_at timestamptz;

create table public.home_ras (
  id         uuid primary key default gen_random_uuid(),
  home_id    uuid not null references public.homes (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  proof_path text not null,
  status     text not null default 'pending' check (status in ('pending', 'verified', 'declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (home_id, user_id)
);

alter table public.threads add column home_id uuid references public.homes (id) on delete cascade;
alter table public.threads add column ra_only boolean not null default false;
create index on public.threads (home_id) where home_id is not null;

alter table public.homes enable row level security;
alter table public.home_members enable row level security;
alter table public.home_ras enable row level security;
create policy homes_read on public.homes for select to authenticated using (school_id = public.my_school());
create policy home_members_mine on public.home_members for select to authenticated using (user_id = auth.uid());
create policy home_ras_mine on public.home_ras for select to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.is_home_ra(h uuid, uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.home_ras where home_id = h and user_id = uid and status = 'verified')
$$;

-- the channels a space starts with
create or replace function public.home_channels(h uuid) returns void
language plpgsql security definer set search_path = public as $$
declare hm public.homes; a text;
begin
  select * into hm from public.homes where id = h;
  if exists (select 1 from public.threads where home_id = h) then return; end if;
  if hm.kind = 'hall' then
    insert into public.threads (school_id, kind, name, home_id, ra_only) values
      (hm.school_id, 'group', 'announcements', h, true),
      (hm.school_id, 'group', 'general', h, false),
      (hm.school_id, 'group', 'lost & found', h, false);
  else
    insert into public.threads (school_id, kind, name, home_id) values (hm.school_id, 'group', 'general', h);
    foreach a in array hm.areas loop
      insert into public.threads (school_id, kind, name, home_id) values (hm.school_id, 'group', a, h);
    end loop;
  end if;
end $$;
revoke execute on function public.home_channels(uuid) from authenticated, anon, public;

-- every space at your school, with how many people are in it and whether it has a verified RA
create or replace function public.homes_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'mine', (select jsonb_build_object('id', h.id, 'name', h.name, 'kind', h.kind, 'area', m.area, 'areas', to_jsonb(h.areas), 'joined_at', m.joined_at,
               'can_switch_at', (select home_switched_at + interval '30 days' from public.profiles where id = auth.uid()),
               'ra', (select jsonb_build_object('id', p.id, 'full_name', p.full_name) from public.home_ras r join public.profiles p on p.id = r.user_id where r.home_id = h.id and r.status = 'verified' order by r.decided_at limit 1),
               'i_am_ra', public.is_home_ra(h.id),
               'ra_pending', exists (select 1 from public.home_ras r where r.home_id = h.id and r.user_id = auth.uid() and r.status = 'pending'),
               'people', (select count(*) from public.home_members x where x.home_id = h.id),
               'channels', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'ra_only', t.ra_only, 'last_message_at', t.last_message_at,
                   'unread', t.last_message_at > coalesce(tm.last_read_at, 'epoch')) order by t.ra_only desc, t.name = 'general' desc, t.name = m.area desc, t.created_at, t.name)
                 from public.threads t left join public.thread_members tm on tm.thread_id = t.id and tm.user_id = auth.uid() where t.home_id = h.id), '[]'::jsonb))
             from public.home_members m join public.homes h on h.id = m.home_id where m.user_id = auth.uid()),
    'homes', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name, 'kind', h.kind, 'areas', to_jsonb(h.areas),
               'people', (select count(*) from public.home_members x where x.home_id = h.id),
               'ra', exists (select 1 from public.home_ras r where r.home_id = h.id and r.status = 'verified')) order by h.kind, h.position, h.name)
             from public.homes h where h.school_id = public.my_school()), '[]'::jsonb))
$$;

-- move into a space (or pick your neighborhood off campus). Switching spaces is once a month.
create or replace function public.join_home(h uuid, area_ text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); hm public.homes; cur public.home_members; sw timestamptz;
begin
  select * into hm from public.homes where id = h and school_id = public.my_school();
  if hm.id is null then raise exception 'that space isn''t at your school'; end if;
  if hm.kind = 'off' and area_ is not null and not (area_ = any (hm.areas)) then raise exception 'pick one of the neighborhoods'; end if;
  select * into cur from public.home_members where user_id = me;
  if cur.home_id = h then
    update public.home_members set area = coalesce(area_, area) where user_id = me;
    return;
  end if;
  if cur.home_id is not null then
    select home_switched_at into sw from public.profiles where id = me;
    if sw is not null and sw > now() - interval '30 days' and not public.is_admin() then
      raise exception 'you can switch once a month · next on %', to_char(sw + interval '30 days', 'Mon FMDD');
    end if;
    delete from public.thread_members where user_id = me and thread_id in (select id from public.threads where home_id = cur.home_id);
    delete from public.home_ras where user_id = me and home_id = cur.home_id;
    update public.profiles set home_switched_at = now() where id = me;
  end if;
  insert into public.home_members (user_id, home_id, area) values (me, h, case when hm.kind = 'off' then area_ end)
    on conflict (user_id) do update set home_id = excluded.home_id, area = excluded.area, joined_at = now();
  perform public.home_channels(h);
  insert into public.thread_members (thread_id, user_id) select id, me from public.threads where home_id = h on conflict do nothing;
  update public.profiles set dorm = case when hm.kind = 'hall' then hm.name else 'off campus' end where id = me;
end $$;

create or replace function public.leave_home() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h uuid;
begin
  select home_id into h from public.home_members where user_id = me;
  if h is null then return; end if;
  delete from public.thread_members where user_id = me and thread_id in (select id from public.threads where home_id = h);
  delete from public.home_ras where user_id = me and home_id = h;
  delete from public.home_members where user_id = me;
  update public.profiles set home_switched_at = now() where id = me;
end $$;

-- RAs send a screenshot of their RA assignment (or a photo of their badge). An admin checks it.
create or replace function public.request_ra(proof text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h uuid;
begin
  select m.home_id into h from public.home_members m join public.homes x on x.id = m.home_id and x.kind = 'hall' where m.user_id = me;
  if h is null then raise exception 'join your hall first'; end if;
  if proof is null or split_part(proof, '/', 1) <> me::text then raise exception 'add a screenshot first'; end if;
  insert into public.home_ras (home_id, user_id, proof_path) values (h, me, proof)
    on conflict (home_id, user_id) do update set proof_path = excluded.proof_path, status = 'pending', created_at = now(), decided_at = null;
end $$;

create or replace function public.ra_requests() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'proof_path', r.proof_path, 'created_at', r.created_at, 'hall', h.name, 'school', s.short_name,
      'user', jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'school_email', p.school_email)) order by r.created_at)
    from public.home_ras r join public.homes h on h.id = r.home_id join public.schools s on s.id = h.school_id join public.profiles p on p.id = r.user_id
    where r.status = 'pending'), '[]'::jsonb);
end $$;

create or replace function public.decide_ra(r uuid, ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare x public.home_ras; hn text;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.home_ras set status = case when ok then 'verified' else 'declined' end, decided_at = now() where id = r and status = 'pending' returning * into x;
  if x.id is null then raise exception 'already decided'; end if;
  select name into hn from public.homes where id = x.home_id;
  insert into public.notifications (user_id, kind, title, body, link) values (x.user_id, 'system',
    case when ok then 'you''re verified as the RA for ' || hn else 'we couldn''t verify you as an RA' end,
    case when ok then 'you can post in announcements now' else 'send a clearer screenshot of your RA assignment and we''ll look again' end, '/home-space');
end $$;

-- who the verified RAs are in a chat (for the RA badge)
create or replace function public.thread_ras(t uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select r.user_id from public.threads th join public.home_ras r on r.home_id = th.home_id and r.status = 'verified'
   where th.id = t and public.is_thread_member(t)
$$;

-- admins add a school's halls
create or replace function public.add_home(sch uuid, nm text, kind_ text default 'hall', areas_ text[] default '{}') returns uuid
language plpgsql security definer set search_path = public as $$
declare id_ uuid;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  insert into public.homes (school_id, kind, name, areas) values (sch, kind_, trim(nm), coalesce(areas_, '{}')) returning id into id_;
  return id_;
end $$;

-- announcements: only the hall's verified RA (or an admin) can post
create or replace function public.guard_ra_only() returns trigger
language plpgsql security definer set search_path = public as $$
declare th public.threads;
begin
  if new.kind = 'system' or new.sender_id is null then return new; end if;
  select * into th from public.threads where id = new.thread_id;
  if th.ra_only and not public.is_home_ra(th.home_id, new.sender_id) and not public.is_admin() then
    raise exception 'only your RA posts in announcements';
  end if;
  return new;
end $$;
create trigger messages_ra_only before insert on public.messages for each row execute function public.guard_ra_only();

-- spaces aren't ordinary groups: nobody renames them, adds to them, or leaves them one channel at a time
create or replace function public.guard_class_space(t uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if (select class_year from public.threads where id = t) is not null then raise exception 'that''s your class space'; end if;
  if (select home_id from public.threads where id = t) is not null then raise exception 'that''s your hall space · switch it from your space'; end if;
end $$;

-- message notifications: spaces are big, so only RA announcements notify
create or replace function public.notify_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare th public.threads; who text; label text; m record;
begin
  if new.sender_id is null or new.kind = 'system' then return new; end if;
  select * into th from public.threads where id = new.thread_id;
  if th.class_year is not null or th.kind = 'task' then return new; end if;
  if th.home_id is not null and not th.ra_only then return new; end if;
  select full_name into who from public.profiles where id = new.sender_id;
  label := case when th.kind = 'dm' then who
                when th.home_id is not null then 'your RA · ' || (select name from public.homes where id = th.home_id)
                else who || ' in ' || coalesce(th.name, 'a group') end;
  for m in select tm.user_id from public.thread_members tm
            where tm.thread_id = new.thread_id and tm.user_id <> new.sender_id and not tm.muted
              and not public.is_blocked_between(tm.user_id, new.sender_id)
              and not exists (select 1 from public.notifications n where n.user_id = tm.user_id and n.kind = 'message'
                               and n.link = '/chat/' || new.thread_id and n.read_at is null) loop
    perform public.notify(m.user_id, 'message', label, '/chat/' || new.thread_id,
      case new.kind when 'photo' then 'sent a photo' when 'share' then coalesce(new.body, 'shared something') else new.body end);
  end loop;
  return new;
end $$;

-- May 15: everyone moves out. Spaces empty, RAs are cleared, the channels' history goes with them.
create or replace function public.reset_homes() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.messages where thread_id in (select id from public.threads where home_id is not null);
  delete from public.thread_members where thread_id in (select id from public.threads where home_id is not null);
  update public.threads set last_message_at = now() where home_id is not null;
  delete from public.home_ras;
  delete from public.home_members;
  update public.profiles set home_switched_at = null, dorm = null where dorm is not null or home_switched_at is not null;
end $$;
revoke execute on function public.reset_homes() from authenticated, anon, public;

grant execute on function public.homes_list(), public.join_home(uuid, text), public.leave_home(), public.request_ra(text), public.ra_requests(),
  public.decide_ra(uuid, boolean), public.thread_ras(uuid), public.add_home(uuid, text, text, text[]), public.is_home_ra(uuid, uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('rally-homes-reset', '0 9 15 5 *', 'select public.reset_homes()');
  end if;
exception when others then
  raise notice 'pg_cron not available; schedule reset_homes() another way';
end $$;

-- admins can see RA screenshots in the private verify bucket
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute $p$create policy "verify read admin" on storage.objects for select to authenticated
      using (bucket_id = 'verify' and public.is_admin())$p$;
  end if;
end $$;

-- RPI's halls and off-campus neighborhoods
do $$
declare sch uuid := (select id from public.schools where short_name = 'RPI');
begin
  if sch is null then return; end if;
  insert into public.homes (school_id, kind, name, position)
  select sch, 'hall', n, k from unnest(array['Barton Hall', 'Bray Hall', 'Cary Hall', 'Crockett Hall', 'Davison Hall', 'Hall Hall', 'Nason Hall', 'Sharp Hall',
    'Warren Hall', 'North Hall', 'E-Complex', 'Quad', 'Blitman Commons', 'EBAW', 'RAHPS', 'Stacwyck', 'Polytechnic', 'Colvin', 'Albright', 'Bryckwyck', 'City Station'])
    with ordinality as x(n, k)
  on conflict (school_id, name) do nothing;
  insert into public.homes (school_id, kind, name, areas, position)
  values (sch, 'off', 'Off campus', array['15th St', 'College Ave', 'Burdett Ave', 'Sage Ave', 'Hoosick St', 'Downtown Troy', 'Lansingburgh'], 100)
  on conflict do nothing;
end $$;
