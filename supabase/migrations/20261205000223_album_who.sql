-- Who sees an event's photo album.
--  * an album follows its event: photos from a members-only or invite-only event were readable by the whole school
--    (posts were school-wide); now only people who can see the event see its photos
--  * the host picks: everyone who can see the event (default), or only people who went
--  * whoever posted a photo, the host and the org's officers always see the album

alter table public.events add column if not exists album_who text not null default 'everyone';
do $$ begin
  alter table public.events add constraint events_album_who check (album_who in ('everyone', 'went'));
exception when duplicate_object then null; end $$;

create or replace function public.can_see_album(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.events ev
     where ev.id = e and ev.school_id = public.my_school()
       and (
         ev.created_by = auth.uid() or ev.host_user_id = auth.uid()
         or (ev.org_id is not null and public.is_org_officer(ev.org_id))
         or (
           (ev.visibility = 'campus'
            or (ev.visibility = 'org' and public.org_role(ev.org_id) is not null)
            or (ev.visibility = 'invite' and public.has_rsvp(ev.id)))
           and (ev.album_who = 'everyone'
                or exists (select 1 from public.event_rsvps r where r.event_id = ev.id and r.user_id = auth.uid()
                            and (r.status = 'going' or r.checked_in_at is not null)))
         )))
$$;
grant execute on function public.can_see_album(uuid) to authenticated;

drop policy if exists posts_album on public.posts;
create policy posts_album on public.posts as restrictive for select to authenticated
  using (kind <> 'recap' or event_id is null or author_id = auth.uid() or public.can_see_album(event_id));

create or replace function public.event_album_who(e uuid, who text) returns void
language plpgsql security definer set search_path = public as $$
declare ev public.events;
begin
  select * into ev from events where id = e and school_id = public.my_school();
  if ev.id is null then raise exception 'event not found'; end if;
  if not (ev.host_user_id = auth.uid() or ev.created_by = auth.uid() or (ev.org_id is not null and public.is_org_officer(ev.org_id))) then raise exception 'only whoever hosts it can change that'; end if;
  if who not in ('everyone', 'went') then raise exception 'pick everyone or people who went'; end if;
  perform set_config('rally.bypass', 'on', true);
  update events set album_who = who where id = e;
end $$;
revoke execute on function public.event_album_who(uuid, text) from anon, public;
grant execute on function public.event_album_who(uuid, text) to authenticated;
