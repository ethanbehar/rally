-- Automod, second layer. The word rules still run first, before anything is saved. Then everything that spreads
-- (posts, comments, events, tasks, pins, stories, listings, messages in group chats and org channels, profile
-- photos and bios; not one-to-one messages) goes into a queue that a backend function works through every minute
-- with OpenAI's free moderation check (text and photos):
--   clearly bad          → hidden at once (kept for a moderator), the person is told why
--   unsure               → stays up, goes to the moderators' queue
--   anything about a minor, a threat or self-harm → admins are told straight away; self-harm is never just hidden,
--                          the person is sent support resources
--   brand-new accounts   → held to a stricter line for their first few days
-- Also: three people reporting the same thing hides it until a moderator looks, and campus moderators get one
-- digest a morning and an evening instead of a ping for every item.
create extension if not exists pg_net with schema extensions;

create table if not exists public.mod_queue (
  id          bigint generated always as identity primary key,
  kind        text not null,                 -- post, comment, event, task, pin, story, listing, message, profile
  target_id   uuid not null,
  author_id   uuid references public.profiles (id) on delete cascade,
  school_id   uuid,
  body        text,
  images      text[] not null default '{}',
  status      text not null default 'pending' check (status in ('pending', 'ok', 'review', 'hidden', 'alert', 'skipped', 'error')),
  categories  text[],
  top_score   real,
  tries       int not null default 0,
  created_at  timestamptz not null default now(),
  checked_at  timestamptz
);
create index if not exists mod_queue_pending on public.mod_queue (status, created_at) where status = 'pending';
alter table public.mod_queue enable row level security;

-- a secret only the database and the backend function know, so nobody else can make the function run
create table if not exists public.app_secrets (k text primary key, v text not null);
alter table public.app_secrets enable row level security;
insert into public.app_secrets (k, v) values ('automod_token', encode(extensions.gen_random_bytes(24), 'hex')) on conflict do nothing;

create or replace function public.mod_enqueue() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new); k text := tg_argv[0]; txt text; imgs text[] := '{}'; who uuid; sch uuid; th threads;
begin
  if auth.uid() is null then return new; end if;   -- sample data, migrations, jobs
  if k = 'message' then
    select * into th from threads where id = (j ->> 'thread_id')::uuid;
    if th.kind = 'dm' then return new; end if;   -- one-to-one messages are only looked at when reported
    txt := j ->> 'body'; who := (j ->> 'sender_id')::uuid; sch := th.school_id;
    if j ->> 'image_path' is not null then imgs := array['media:' || (j ->> 'image_path')]; end if;
  elsif k = 'profile' then
    if tg_op = 'UPDATE' and (old.avatar_path is not distinct from new.avatar_path) and (old.bio is not distinct from new.bio) then return new; end if;
    txt := j ->> 'bio'; who := (j ->> 'id')::uuid; sch := (j ->> 'school_id')::uuid;
    if j ->> 'avatar_path' is not null and (tg_op = 'INSERT' or old.avatar_path is distinct from new.avatar_path) then imgs := array['avatars:' || (j ->> 'avatar_path')]; end if;
  else
    txt := concat_ws(' ', j ->> 'title', j ->> 'body', j ->> 'description', j ->> 'details', j ->> 'caption');
    who := coalesce((j ->> 'author_id')::uuid, (j ->> 'created_by')::uuid, (j ->> 'poster_id')::uuid, (j ->> 'user_id')::uuid, (j ->> 'seller_id')::uuid, (j ->> 'host_user_id')::uuid);
    sch := (j ->> 'school_id')::uuid;
    if j ? 'image_paths' then imgs := array(select 'media:' || x from jsonb_array_elements_text(j -> 'image_paths') x limit 4);
    elsif j ? 'photo_paths' then imgs := array(select 'media:' || x from jsonb_array_elements_text(j -> 'photo_paths') x limit 4);
    elsif j ->> 'image_path' is not null then imgs := array['media:' || (j ->> 'image_path')];
    elsif j ->> 'cover_path' is not null then imgs := array['media:' || (j ->> 'cover_path')]; end if;
  end if;
  if coalesce(btrim(txt), '') = '' and cardinality(imgs) = 0 then return new; end if;
  insert into mod_queue (kind, target_id, author_id, school_id, body, images) values (k, (j ->> 'id')::uuid, who, sch, left(txt, 4000), imgs);
  return new;
end $$;

do $$
declare t text; k text; pair text[];
begin
  foreach pair slice 1 in array array[['posts', 'post'], ['comments', 'comment'], ['events', 'event'], ['tasks', 'task'], ['pins', 'pin'], ['stories', 'story'], ['listings', 'listing'], ['messages', 'message'], ['profiles', 'profile']] loop
    t := pair[1]; k := pair[2];
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists mod_enqueue on public.%I', t);
    if t = 'profiles' then
      execute format('create trigger mod_enqueue after insert or update of avatar_path, bio on public.%I for each row execute function public.mod_enqueue(%L)', t, k);
    else
      execute format('create trigger mod_enqueue after insert on public.%I for each row execute function public.mod_enqueue(%L)', t, k);
    end if;
  end loop;
end $$;

-- hiding something: the soft-delete each kind already has (kept, so a moderator can put it back)
create or replace function public.mod_hide(kind text, target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('rally.bypass', 'on', true);
  case kind
    when 'post' then update posts set deleted_at = now() where id = target and deleted_at is null;
    when 'comment' then update comments set deleted_at = now() where id = target and deleted_at is null;
    when 'message' then update messages set deleted_at = now() where id = target and deleted_at is null;
    when 'story' then update stories set expires_at = now() where id = target;
    when 'profile' then update profiles set avatar_path = null where id = target;
    else null;   -- events, tasks, pins, listings: a moderator decides
  end case;
end $$;
revoke all on function public.mod_hide(text, uuid) from public, anon, authenticated;
grant execute on function public.mod_hide(text, uuid) to service_role;

-- putting something back (a moderator overruling automod)
create or replace function public.mod_restore(q bigint) returns void
language plpgsql security definer set search_path = public as $$
declare r mod_queue;
begin
  select * into r from mod_queue where id = q;
  if r.id is null then raise exception 'not found'; end if;
  if not (public.is_admin() or (public.is_mod() and r.school_id = public.my_real_school())) then raise exception 'admins and moderators only'; end if;
  case r.kind
    when 'post' then update posts set deleted_at = null where id = r.target_id;
    when 'comment' then update comments set deleted_at = null where id = r.target_id;
    when 'message' then update messages set deleted_at = null where id = r.target_id;
    else null;
  end case;
  update mod_queue set status = 'ok' where id = q;
end $$;
revoke all on function public.mod_restore(bigint) from public, anon;
grant execute on function public.mod_restore(bigint) to authenticated;

-- what automod did lately, for the dashboard
create or replace function public.automod_recent(lim int default 60) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public.is_mod() then coalesce((
    select jsonb_agg(jsonb_build_object('id', q.id, 'kind', q.kind, 'target_id', q.target_id, 'status', q.status, 'categories', q.categories, 'score', q.top_score,
                                        'body', left(q.body, 200), 'images', q.images, 'at', q.created_at, 'author', p.full_name, 'author_id', q.author_id) order by q.id desc)
      from (select * from mod_queue where status in ('hidden', 'review', 'alert')
              and (public.is_admin() or school_id = public.my_real_school()) order by id desc limit least(lim, 200)) q
      left join profiles p on p.id = q.author_id), '[]'::jsonb) end
$$;
revoke all on function public.automod_recent(int) from public, anon;
grant execute on function public.automod_recent(int) to authenticated;

-- three different people reporting the same post, comment or message hides it until a moderator looks
create or replace function public.reports_hide() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.reporter_id is null then return new; end if;
  if (select count(distinct reporter_id) from reports where target_type = new.target_type and target_id = new.target_id and status = 'open' and reporter_id is not null) >= 3 then
    perform public.mod_hide(new.target_type::text, new.target_id);
  end if;
  return new;
end $$;
drop trigger if exists reports_hide on public.reports;
create trigger reports_hide after insert on public.reports for each row execute function public.reports_hide();

-- twice a day, each school's moderators hear how much is waiting (only if something is)
create or replace function public.mod_digest() returns void
language plpgsql security definer set search_path = public as $$
declare m record; n int;
begin
  for m in select md.user_id, md.school_id from mods md loop
    select count(*) into n from reports r where r.status = 'open' and public.report_school(r.id) = m.school_id;
    if n > 0 then perform public.notify(m.user_id, 'team', n || case when n = 1 then ' thing' else ' things' end || ' to look at', '/admin', 'reports and automod catches at your school'); end if;
  end loop;
end $$;

-- the queue gets worked through every minute by the backend function
create or replace function public.automod_kick() returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from mod_queue where status = 'pending' and tries < 5) then return; end if;
  perform net.http_post(url := 'https://fvxtnzuaihvntkzqzkko.supabase.co/functions/v1/moderate',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-automod-token', (select v from app_secrets where k = 'automod_token')),
    body := '{}'::jsonb);
end $$;
revoke all on function public.automod_kick(), public.mod_digest(), public.reports_hide(), public.mod_enqueue() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-automod', '* * * * *', 'select public.automod_kick()');
    perform cron.schedule('rally-mod-digest-am', '0 14 * * *', 'select public.mod_digest()');   -- 9 am new york
    perform cron.schedule('rally-mod-digest-pm', '0 23 * * *', 'select public.mod_digest()');   -- 6 pm new york
  end if;
end $$;

-- the backend function works with these as the service role
grant select, update on public.mod_queue to service_role;
grant select on public.app_secrets to service_role;
grant execute on function public.notify(uuid, text, text, text, text) to service_role;
