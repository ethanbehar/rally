-- Interests get a chat, like an org's server: everyone at a school who's into "lifting" shares #lifting. Adding an
-- interest to your profile puts you in its chat; taking it off takes you out. The interest page stays the front
-- door (who's into it, where it happens, its board); the chat is where people actually talk.
create unique index if not exists threads_interest_one on public.threads (school_id, lower(name)) where category = 'interest';

create or replace function public.sync_interest_chats(u uuid) returns void language plpgsql security definer set search_path = public as $$
declare s uuid; ints text[]; k text; t uuid;
begin
  select school_id, coalesce(interests, '{}') into s, ints from profiles where id = u and deleted_at is null;
  if s is null then return; end if;
  foreach k in array ints loop
    k := lower(trim(k));
    continue when k = '' or char_length(k) > 40;
    select id into t from threads where school_id = s and category = 'interest' and lower(name) = k;
    if t is null then
      insert into threads (school_id, kind, name, category, created_by) values (s, 'group', k, 'interest', u)
      on conflict do nothing returning id into t;
      if t is null then select id into t from threads where school_id = s and category = 'interest' and lower(name) = k; end if;
    end if;
    insert into thread_members (thread_id, user_id) values (t, u) on conflict do nothing;
  end loop;
  delete from thread_members tm using threads th
   where tm.thread_id = th.id and tm.user_id = u and th.category = 'interest' and th.school_id = s and not (lower(th.name) = any (array(select lower(trim(x)) from unnest(ints) x)));
end $$;

create or replace function public.profiles_interest_chats() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('rally.bypass', true), '') = 'on' then return null; end if;
  if tg_op = 'INSERT' or new.interests is distinct from old.interests or new.school_id is distinct from old.school_id then perform public.sync_interest_chats(new.id); end if;
  return null;
end $$;
drop trigger if exists profiles_interest_chats on public.profiles;
create trigger profiles_interest_chats after insert or update of interests, school_id on public.profiles for each row execute function public.profiles_interest_chats();

-- everyone who already has interests gets their chats now
do $$ declare r record; begin
  perform set_config('rally.bypass', '', true);
  for r in select id from public.profiles where cardinality(coalesce(interests, '{}')) > 0 and deleted_at is null and school_id is not null loop
    perform public.sync_interest_chats(r.id);
  end loop;
end $$;
revoke all on function public.sync_interest_chats(uuid) from anon, public;
