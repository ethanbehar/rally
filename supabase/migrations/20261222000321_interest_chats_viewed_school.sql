-- Interest chats follow the campus on screen too.
-- A team member looking at another campus (the sample one) has interests on their profile, but their interest chats
-- were only made at their own school, and the chat list keeps to the campus on screen. So the interests space was
-- empty there and asked them to add interests they already had. Now the chats are made and joined at both.
create or replace function public.sync_interest_chats(u uuid) returns void language plpgsql security definer set search_path = public as $$
declare home uuid; seen uuid; ints text[]; s uuid; k text; t uuid;
begin
  select p.school_id, case when exists (select 1 from admins a where a.user_id = p.id) then p.view_school_id end, coalesce(p.interests, '{}')
    into home, seen, ints from profiles p where p.id = u and p.deleted_at is null;
  foreach s in array array_remove(array[home, seen], null) loop
    foreach k in array ints loop
      k := lower(trim(k));
      continue when k = '' or char_length(k) > 40;
      t := null;
      select id into t from threads where school_id = s and category = 'interest' and lower(name) = k;
      if t is null then
        insert into threads (school_id, kind, name, category, created_by) values (s, 'group', k, 'interest', u)
        on conflict do nothing returning id into t;
        if t is null then select id into t from threads where school_id = s and category = 'interest' and lower(name) = k; end if;
      end if;
      if t is not null then insert into thread_members (thread_id, user_id) values (t, u) on conflict do nothing; end if;
    end loop;
    delete from thread_members tm using threads th
     where tm.thread_id = th.id and tm.user_id = u and th.category = 'interest' and th.school_id = s and not (lower(th.name) = any (array(select lower(trim(x)) from unnest(ints) x)));
  end loop;
end $$;

create or replace function public.profiles_interest_chats() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('rally.bypass', true), '') = 'on' then return null; end if;
  if tg_op = 'INSERT' or new.interests is distinct from old.interests or new.school_id is distinct from old.school_id or new.view_school_id is distinct from old.view_school_id then perform public.sync_interest_chats(new.id); end if;
  return null;
end $$;
drop trigger if exists profiles_interest_chats on public.profiles;
create trigger profiles_interest_chats after insert or update of interests, school_id, view_school_id on public.profiles for each row execute function public.profiles_interest_chats();

-- anyone looking at another campus right now gets their chats there
do $$ declare r record; begin
  for r in select id from public.profiles where view_school_id is not null and cardinality(coalesce(interests, '{}')) > 0 and deleted_at is null loop
    perform public.sync_interest_chats(r.id);
  end loop;
end $$;
