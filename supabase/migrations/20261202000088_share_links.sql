-- Finding events happens in the app. The website no longer lists any school's or club's events; it shows how
-- many are coming up and asks you to get the app. An event is only public through its own share link, which
-- now has a short code of its own (rallyu.app/e/k7f3xq2m) made when the event is created. Opens of that link are
-- counted, along with who shared the link that was opened, so hosts can see what their sharing did. Votes
-- shared from an event use the same code (rallyu.app/v/k7f3xq2m).

alter table public.events add column if not exists share_code text unique;
alter table public.orgs add column if not exists share_code text unique;
create or replace function public.new_share_code() returns text
language plpgsql volatile as $$
declare c text;
begin
  loop
    c := array_to_string(array(select substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + floor(random() * 31)::int, 1) from generate_series(1, 8)), '');
    exit when not exists (select 1 from public.events where share_code = c) and not exists (select 1 from public.orgs where share_code = c);
  end loop;
  return c;
end $$;
create or replace function public.events_share_code() returns trigger
language plpgsql as $$
begin
  if new.share_code is null then new.share_code := public.new_share_code(); end if;
  return new;
end $$;
drop trigger if exists events_share_code on public.events;
create trigger events_share_code before insert on public.events for each row execute function public.events_share_code();
update public.events set share_code = public.new_share_code() where share_code is null;
alter table public.events alter column share_code set not null;
-- orgs get one too: rallyu.app/o/k7f3xq2m
drop trigger if exists orgs_share_code on public.orgs;
create trigger orgs_share_code before insert on public.orgs for each row execute function public.events_share_code();
update public.orgs set share_code = public.new_share_code() where share_code is null;
alter table public.orgs alter column share_code set not null;

-- every open of a shared link
create table if not exists public.share_opens (
  id        bigint generated always as identity primary key,
  event_id  uuid references public.events (id) on delete cascade,
  org_id    uuid references public.orgs (id) on delete cascade,
  kind      text not null default 'event' check (kind in ('event', 'vote', 'org')),
  sharer_id uuid references public.profiles (id) on delete set null,
  viewer_id uuid references public.profiles (id) on delete set null,
  visitor   text check (char_length(visitor) <= 40),   -- a random id kept in the browser, so one person opening it twice counts once
  at        timestamptz not null default now()
);
create index if not exists share_opens_event on public.share_opens (event_id, at);
create index if not exists share_opens_org on public.share_opens (org_id, at);
alter table public.share_opens enable row level security;   -- through functions only

-- an event key is the share code or (for old links) the event id
create or replace function public.event_by_key(k text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.events where share_code = lower(k) or id::text = lower(k) limit 1
$$;

create or replace function public.org_by_key(k text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.orgs where share_code = lower(k) or id::text = lower(k) limit 1
$$;

create or replace function public.log_share_open(k text, kind_ text default 'event', ref text default null, visitor_ text default null) returns void
language plpgsql security definer set search_path = public as $$
declare e uuid; o uuid; s uuid;
begin
  if kind_ = 'org' then o := public.org_by_key(k); if o is null then return; end if;
  else e := public.event_by_key(k); if e is null then return; end if; end if;
  select id into s from public.profiles where ref_code = ref;
  if visitor_ is not null and exists (select 1 from public.share_opens where (event_id = e or org_id = o) and visitor = left(visitor_, 40) and at > now() - interval '1 day') then return; end if;
  insert into public.share_opens (event_id, org_id, kind, sharer_id, viewer_id, visitor)
  values (e, o, case when kind_ in ('vote', 'org') then kind_ else 'event' end, s, auth.uid(), left(visitor_, 40));
end $$;

-- for officers: how the club's link did
create or replace function public.org_share_stats(o uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_org_officer(o) or public.is_admin()) then return null; end if;
  return jsonb_build_object(
    'code', (select share_code from public.orgs where id = o),
    'opens', (select count(*) from public.share_opens where org_id = o),
    'week', (select count(*) from public.share_opens where org_id = o and at > now() - interval '7 days'),
    'joined', (select count(distinct s.viewer_id) from public.share_opens s join public.org_members m on m.org_id = o and m.user_id = s.viewer_id and m.joined_at >= s.at where s.org_id = o),
    'sharers', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'n', x.n) order by x.n desc)
       from (select sharer_id, count(*) n from public.share_opens where org_id = o and sharer_id is not null group by 1 order by 2 desc limit 5) x join public.profiles p on p.id = x.sharer_id), '[]'::jsonb));
end $$;
grant execute on function public.org_share_stats(uuid) to authenticated;
create or replace function public.public_org_by(k text) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.public_org(public.org_by_key(k)) || jsonb_build_object('share_code', (select share_code from public.orgs where id = public.org_by_key(k)))
$$;
grant execute on function public.public_org_by(text) to anon, authenticated;
grant execute on function public.log_share_open(text, text, text, text) to anon, authenticated;

-- for the host and officers: how the link did
create or replace function public.event_share_stats(e uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ev public.events;
begin
  select * into ev from public.events where id = e;
  if ev.id is null or not (ev.created_by = auth.uid() or ev.host_user_id = auth.uid() or (ev.org_id is not null and public.is_org_officer(ev.org_id)) or public.is_admin()) then return null; end if;
  return jsonb_build_object(
    'code', ev.share_code,
    'opens', (select count(*) from public.share_opens where event_id = e),
    'week', (select count(*) from public.share_opens where event_id = e and at > now() - interval '7 days'),
    'signed_in', (select count(*) from public.share_opens where event_id = e and viewer_id is not null),
    'joined', (select count(distinct o.viewer_id) from public.share_opens o join public.event_rsvps r on r.event_id = e and r.user_id = o.viewer_id where o.event_id = e),
    'sharers', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'n', x.n) order by x.n desc)
       from (select sharer_id, count(*) n from public.share_opens where event_id = e and sharer_id is not null group by 1 order by 2 desc limit 5) x join public.profiles p on p.id = x.sharer_id), '[]'::jsonb));
end $$;
grant execute on function public.event_share_stats(uuid) to authenticated;

-- the share link pages look events up by key
create or replace function public.public_event_by(k text)
returns table (id uuid, title text, description text, starts_at timestamptz, ends_at timestamptz,
               location_name text, cover_path text, host_name text, host_logo text, school text, going_count int, share_code text)
language sql stable security definer set search_path = public as $$
  select p.*, (select share_code from public.events where id = p.id) from public.public_event(public.event_by_key(k)) p
$$;
grant execute on function public.public_event_by(text) to anon, authenticated;
create or replace function public.public_vote_by(k text) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.public_vote(public.event_by_key(k))
$$;
grant execute on function public.public_vote_by(text) to anon, authenticated;

-- the website shows counts, not lists
revoke execute on function public.public_events(text, int) from anon;
create or replace function public.public_event_count(short text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.events ev join public.schools s on s.id = ev.school_id
   where lower(s.short_name) = lower(short) and ev.visibility = 'campus' and ev.status in ('scheduled', 'live')
     and (ev.publish_at is null or ev.publish_at <= now()) and ev.starts_at between now() - interval '2 hours' and now() + interval '7 days'
$$;
grant execute on function public.public_event_count(text) to anon, authenticated;

create or replace function public.public_org(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', g.id, 'name', g.name, 'tagline', g.tagline, 'about', g.about, 'category', g.category, 'logo_path', g.logo_path,
    'color', g.color, 'banner_path', g.page ->> 'banner_path', 'school', s.short_name, 'school_name', s.name,
    'members', (select count(*) from public.org_members m where m.org_id = g.id),
    'events', '[]'::jsonb,
    'events_count', (select count(*) from public.events e where e.org_id = g.id and e.visibility = 'campus' and e.status in ('scheduled', 'live') and e.starts_at > now() - interval '3 hours'
               and (e.publish_at is null or e.publish_at <= now())))
  from public.orgs g join public.schools s on s.id = g.school_id
  where g.id = o and g.status = 'active' and g.listed
$$;

create or replace function public.public_club(short text, club text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', o.id, 'slug', o.slug, 'name', o.name, 'tagline', o.tagline, 'about', o.about, 'category', o.category, 'kind', o.kind,
    'logo_path', o.logo_path, 'color', o.color, 'unclaimed', o.unclaimed, 'source_url', o.source_url, 'page', coalesce(o.page, '{}'::jsonb), 'group', o.student_group,
    'school', s.short_name, 'school_name', s.name, 'city', s.city,
    'parent', (select jsonb_build_object('slug', p.slug, 'name', p.name) from public.orgs p where p.id = o.parent_id and p.listed),
    'committees', coalesce((select jsonb_agg(jsonb_build_object('slug', c.slug, 'name', c.name, 'tagline', c.tagline) order by c.name) from public.orgs c where c.parent_id = o.id and c.status = 'active' and c.listed), '[]'::jsonb),
    'members', (select count(*) from public.org_members m where m.org_id = o.id and m.status = 'active'),
    'events', '[]'::jsonb,
    'events_count', (select count(*) from public.events e
              where e.org_id in (select public.org_ids_in_family(o.id)) and e.visibility = 'campus' and e.status in ('scheduled', 'live') and e.starts_at > now() - interval '3 hours'
               and (e.publish_at is null or e.publish_at <= now())))
  from public.orgs o join public.schools s on s.id = o.school_id
  where lower(s.short_name) = lower(short) and o.slug = lower(club) and o.status = 'active' and o.listed and o.slug not like 'demo-%'
$$;
