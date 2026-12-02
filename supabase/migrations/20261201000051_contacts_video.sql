-- Find friends from your phone's contacts, and videos on events.
--
-- Phone numbers never reach the server: the app turns each number into a one-way hash and sends
-- only that. A person's own hash is kept so friends can find them; hashes from someone's address
-- book are compared and thrown away.
create table public.phone_hashes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  hash    text not null check (hash ~ '^[0-9a-f]{64}$'),
  set_at  timestamptz not null default now()
);
create index on public.phone_hashes (hash);
alter table public.phone_hashes enable row level security;   -- no policies: only the functions below touch it

create table public.contact_checks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  at      timestamptz not null default now()
);
create index on public.contact_checks (user_id, at);
alter table public.contact_checks enable row level security;

create or replace function public.set_phone(h text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if h is null or h = '' then delete from public.phone_hashes where user_id = auth.uid(); return; end if;
  if h !~ '^[0-9a-f]{64}$' then raise exception 'that number did not look right'; end if;
  insert into public.phone_hashes (user_id, hash) values (auth.uid(), h)
  on conflict (user_id) do update set hash = excluded.hash, set_at = now();
end $$;

create or replace function public.has_phone() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.phone_hashes where user_id = auth.uid());
$$;

-- who, at my school, has one of these numbers. Nothing sent here is stored.
create or replace function public.match_contacts(hashes text[])
returns table (id uuid, full_name text, avatar_path text, friend text)
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sch uuid;
begin
  if me is null then raise exception 'sign in first'; end if;
  if coalesce(array_length(hashes, 1), 0) > 5000 then raise exception 'that is too many contacts at once'; end if;
  if (select count(*) from public.contact_checks c where c.user_id = me and c.at > now() - interval '1 day') >= 10 then
    raise exception 'you have checked your contacts a lot today · try again tomorrow';
  end if;
  insert into public.contact_checks (user_id) values (me);
  delete from public.contact_checks c where c.at < now() - interval '2 days';
  select p.school_id into sch from public.profiles p where p.id = me;
  return query
    select p.id, p.full_name, p.avatar_path,
      (select f.status::text from public.friendships f
        where (f.requester_id = me and f.addressee_id = p.id) or (f.requester_id = p.id and f.addressee_id = me) limit 1)
    from public.phone_hashes h join public.profiles p on p.id = h.user_id
    where h.hash = any (hashes) and p.id <> me and p.school_id = sch and p.deleted_at is null and p.onboarded
      and not public.is_blocked_between(me, p.id)
    order by p.full_name limit 200;
end $$;

revoke all on function public.set_phone(text), public.has_phone(), public.match_contacts(text[]) from public, anon;
grant execute on function public.set_phone(text), public.has_phone(), public.match_contacts(text[]) to authenticated;

alter table public.events add column if not exists video_path text;

-- videos go in the public media bucket beside photos; keep them short
do $$
begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets set file_size_limit = 52428800 where id = 'media' and file_size_limit is null;
  end if;
end $$;
