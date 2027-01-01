-- An org's photos: one place for every picture its members share. They're ordinary photo messages in a channel of their
-- own, so who can see them, reporting and removal are the same as in any other channel.
alter table public.threads add column if not exists photos boolean not null default false;
create unique index if not exists threads_org_photos on public.threads (org_id) where photos;

create or replace function public.org_photos_channel(o uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare tid uuid; s uuid;
begin
  if auth.uid() is null or not exists (select 1 from org_members where org_id = o and user_id = auth.uid() and status = 'active') then raise exception 'members only'; end if;
  select id into tid from threads where org_id = o and photos;
  if tid is not null then return tid; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  select school_id into s from orgs where id = o;
  perform pg_advisory_xact_lock(hashtext('org_photos:' || o::text));
  select id into tid from threads where org_id = o and photos;
  if tid is not null then return tid; end if;
  -- a club that already has a channel called photos keeps it: it becomes this one
  update threads set photos = true where id = (select id from threads where org_id = o and kind = 'org_channel' and name = 'photos' and not officers_only and not forum limit 1) returning id into tid;
  if tid is not null then return tid; end if;
  insert into threads (school_id, kind, name, org_id, created_by, photos) values (s, 'org_channel', 'photos', o, auth.uid(), true) returning id into tid;
  -- quiet from the start: a batch of photos shouldn't buzz everyone's phone
  insert into thread_members (thread_id, user_id, muted) select tid, m.user_id, true from org_members m where m.org_id = o and m.status = 'active' on conflict do nothing;
  return tid;
end $$;
revoke all on function public.org_photos_channel(uuid) from public, anon;
grant execute on function public.org_photos_channel(uuid) to authenticated;
notify pgrst, 'reload schema';
