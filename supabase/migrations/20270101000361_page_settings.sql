-- A page's own settings: how its link looks when it's shared, who hears about bookings and requests to join, and dates
-- marked on a page before anyone has claimed it. Also lets the rally team set a club's link while nobody runs it.
CREATE OR REPLACE FUNCTION public.public_org(o uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object('id', g.id, 'name', g.name, 'tagline', g.tagline, 'about', g.about, 'category', g.category, 'logo_path', g.logo_path,
    'color', g.color, 'banner_path', g.page ->> 'banner_path', 'share', g.page -> 'share', 'school', s.short_name, 'school_name', s.name,
    'members', (select count(*) from public.org_members m where m.org_id = g.id),
    'events', '[]'::jsonb,
    'events_count', (select count(*) from public.events e where e.org_id = g.id and e.visibility = 'campus' and e.status in ('scheduled', 'live') and e.starts_at > now() - interval '3 hours'
               and (e.publish_at is null or e.publish_at <= now())))
  from public.orgs g join public.schools s on s.id = g.school_id
  where g.id = o and g.status = 'active' and g.listed
$function$

;
CREATE OR REPLACE FUNCTION public.set_org_handle(o uuid, h text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare og record; x text := public.handle_norm(h);
begin
  if not public.is_org_officer(o) and not (public.is_admin() and exists (select 1 from orgs where id = o and unclaimed)) then raise exception 'officers only'; end if;
  select * into og from orgs where id = o;
  if x = og.handle then return x; end if;
  if x !~ '^[a-z0-9][a-z0-9-]{1,29}$' then raise exception 'use 2 to 30 letters, numbers or dashes'; end if;
  if public.handle_reserved(x) then raise exception 'that one is saved for rally · try another'; end if;
  if public.text_flag(replace(x, '-', ' '), true) is not null then raise exception 'pick a different one'; end if;
  if exists (select 1 from orgs where school_id = og.school_id and handle = x and id <> o)
     or exists (select 1 from org_handles_old where school_id = og.school_id and handle = x and released_at > now() and org_id <> o) then
    raise exception 'another club has that one'; end if;
  -- live clubs: once a semester (a club still waiting on verification can change it freely)
  if og.status = 'active' and not coalesce(og.unclaimed, false) and og.handle_changed_at > now() - interval '120 days' then
    raise exception 'you can change it again on %', to_char(og.handle_changed_at + interval '120 days', 'Mon DD');
  end if;
  insert into org_handles_old (school_id, handle, org_id, released_at) values (og.school_id, og.handle, o, now() + interval '60 days');
  delete from org_handles_old where school_id = og.school_id and handle = x and org_id = o;   -- taking back its own old one
  update orgs set handle = x, handle_changed_at = case when og.status = 'active' then now() else handle_changed_at end where id = o;
  return x;
end $function$

;
CREATE OR REPLACE FUNCTION public.claim_creator(code text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l creator_claim_links; d creator_drafts; me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into l from creator_claim_links c where c.code = claim_creator.code for update;
  if l.id is null then raise exception 'this link doesn''t work'; end if;
  select * into d from creator_drafts where id = l.draft_id for update;
  if l.used_at is not null or d.claimed_by is not null then raise exception 'this page has already been claimed'; end if;
  if l.revoked_at is not null or l.expires_at <= now() then raise exception 'this link has expired. ask the rally team for a new one'; end if;
  if (select school_id from profiles where id = me) is distinct from d.school_id then
    raise exception 'this page is at %. sign in with your school email from there', (select short_name from schools where id = d.school_id);
  end if;
  if public.is_suspended() then raise exception 'your account is paused'; end if;
  if not public.page_ok(null, d.id, me) then raise exception 'this page is for someone else. sign in with the email it was made for'; end if;
  if exists (select 1 from creators where user_id = me) then raise exception 'you already have a creator page. edit that one instead'; end if;
  update creator_drafts set claimed_by = me, claimed_at = now() where id = d.id;
  insert into creators (user_id, active, kind, handle, name, bio, price, area, photo_path, media, page, proof)
    values (me, true, d.kind, d.handle, d.name, d.bio, d.price, d.area, d.photo_path, d.media, d.page, d.proof);
  -- the days marked on it while it was being made
  insert into creator_dates (user_id, day, state)
    select distinct on ((i ->> 'a')) me, (i ->> 'a')::date, i ->> 'b'
      from jsonb_array_elements(coalesce(d.page -> 'sections', '[]'::jsonb)) s, jsonb_array_elements(coalesce(s -> 'items', '[]'::jsonb)) i
     where s ->> 'kind' = 'dates' and i ->> 'a' ~ '^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' and i ->> 'b' in ('open', 'booked', 'off') and i ->> 'a' >= current_date::text
    on conflict do nothing;
  update creator_claim_links set used_by = me, used_at = now() where id = l.id;
  insert into notifications (user_id, kind, title, body, link) values (me, 'booking', d.name || ' is yours', 'edit your page, mark your dates and post your shows.', '/creator');
  return d.handle;
end $function$

;
-- bookings: somebody can turn the alert off for their page. the request itself still lands in their messages
create or replace function public.page_quiet() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.kind = 'booking' and new.title like '% asked to book you%' and exists (select 1 from creators where user_id = new.user_id and page #>> '{tell,bookings}' = 'false') then return null; end if;
  return new;
end $$;
drop trigger if exists page_quiet on public.notifications;
create trigger page_quiet before insert on public.notifications for each row execute function public.page_quiet();
-- joining: a club can have its officers told each time somebody asks
create or replace function public.page_tell_joins() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare g orgs; nm text;
begin
  if new.status <> 'requested' or (tg_op = 'UPDATE' and old.status = 'requested') then return new; end if;
  select * into g from orgs where id = new.org_id;
  if g.page #>> '{tell,joins}' is distinct from 'true' then return new; end if;
  select full_name into nm from profiles where id = new.user_id;
  insert into notifications (user_id, kind, title, link)
    select m.user_id, 'officer', coalesce(nm, 'someone') || ' asked to join ' || g.name, '/org/workspace/' || g.id || '?tab=members'
      from org_members m where m.org_id = g.id and m.status = 'active' and m.role in ('owner', 'officer') and m.user_id <> new.user_id;
  return new;
end $$;
drop trigger if exists page_tell_joins on public.org_members;
create trigger page_tell_joins after insert or update of status on public.org_members for each row execute function public.page_tell_joins();
revoke execute on function public.page_quiet(), public.page_tell_joins() from public, anon, authenticated;
