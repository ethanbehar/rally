-- Editing after posting, and tasks that say where they are.
--  * a task needs a place, unless whoever posts it says it can be done from anywhere (tasks.anywhere)
--  * posts: the author (or an officer, for an org's post) can fix them any time; they then say "edited"
--  * events: the host or an officer can change them any time; moving the time or place tells everyone
--    going or saved ("X moved to sat 8pm. just so you know.")
--  * tasks: the poster can change the words, time and place while nobody has claimed it. the pay is locked.

alter table public.tasks add column if not exists anywhere boolean not null default false;
alter table public.tasks add column if not exists edited_at timestamptz;
alter table public.posts add column if not exists edited_at timestamptz;
alter table public.events add column if not exists edited_at timestamptz;

-- tasks already up with no place were, in effect, from anywhere. (a pin alone doesn't count as a place: the
-- app drops one where you're standing, which is how tasks ended up showing "from anywhere" by accident)
update public.tasks set anywhere = true
 where coalesce(trim(location_name), '') = '' and coalesce(trim(from_name), '') = '';

create or replace function public.task_needs_place() returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' and not coalesce(new.anywhere, false)
     and coalesce(trim(new.location_name), '') = '' and coalesce(trim(new.from_name), '') = '' then
    raise exception 'say where it is, or mark it from anywhere';
  end if;
  return new;
end $$;
drop trigger if exists tasks_need_place on public.tasks;
create trigger tasks_need_place before insert on public.tasks for each row execute function public.task_needs_place();

-- ---------- posts ----------
create or replace function public.edit_post(p uuid, new_title text, new_body text)
returns public.posts language plpgsql security definer set search_path = public as $$
declare r public.posts;
begin
  select * into r from public.posts where id = p and deleted_at is null;
  if r.id is null then raise exception 'that post is gone'; end if;
  if not (r.author_id = auth.uid() or (r.org_id is not null and public.is_org_officer(r.org_id))) then raise exception 'not allowed'; end if;
  if coalesce(trim(new_title), '') = '' and coalesce(trim(new_body), '') = '' and coalesce(array_length(r.image_paths, 1), 0) = 0 then
    raise exception 'a post needs some words';
  end if;
  if r.title is not distinct from nullif(trim(new_title), '') and r.body is not distinct from nullif(trim(new_body), '') then return r; end if;
  update public.posts set title = nullif(trim(new_title), ''), body = nullif(trim(new_body), ''), edited_at = now()
   where id = p returning * into r;
  return r;
end $$;
revoke all on function public.edit_post(uuid, text, text) from public;
grant execute on function public.edit_post(uuid, text, text) to authenticated;

-- ---------- events ----------
create or replace function public.event_when_text(t timestamptz) returns text language sql immutable as $$
  select replace(lower(to_char(t at time zone 'America/New_York', 'Dy FMHH12:MIam')), ':00', '')
$$;

create or replace function public.event_edit(e uuid, x jsonb)
returns public.events language plpgsql security definer set search_path = public as $$
declare old public.events; r public.events; moved boolean; placed boolean; who record; msg text;
begin
  select * into old from public.events where id = e;
  if old.id is null then raise exception 'that event is gone'; end if;
  if not (old.created_by = auth.uid() or old.host_user_id = auth.uid() or (old.org_id is not null and public.is_org_officer(old.org_id))) then
    raise exception 'not allowed';
  end if;
  if x ? 'title' and length(trim(coalesce(x->>'title', ''))) < 2 then raise exception 'give it a name'; end if;
  if x ? 'starts_at' and (x->>'starts_at') is null then raise exception 'it needs a time'; end if;

  update public.events set
    title = case when x ? 'title' then trim(x->>'title') else title end,
    description = case when x ? 'description' then nullif(trim(x->>'description'), '') else description end,
    starts_at = case when x ? 'starts_at' then (x->>'starts_at')::timestamptz else starts_at end,
    ends_at = case when x ? 'ends_at' then (x->>'ends_at')::timestamptz else ends_at end,
    location_name = case when x ? 'location_name' then nullif(trim(x->>'location_name'), '') else location_name end,
    directions = case when x ? 'directions' then nullif(trim(x->>'directions'), '') else directions end,
    edited_at = now()
  where id = e returning * into r;

  if r.ends_at is not null and r.ends_at <= r.starts_at then raise exception 'it has to end after it starts'; end if;

  moved := r.starts_at is distinct from old.starts_at;
  placed := coalesce(r.location_name, '') is distinct from coalesce(old.location_name, '');
  if (moved or placed) and greatest(old.starts_at, r.starts_at) > now() then
    msg := case
      when moved and placed then r.title || ' moved to ' || public.event_when_text(r.starts_at) || ' at ' || coalesce(r.location_name, 'a new place') || '. just so you know.'
      when moved then r.title || ' moved to ' || public.event_when_text(r.starts_at) || '. just so you know.'
      else r.title || ' is now at ' || coalesce(r.location_name, 'a new place') || '. just so you know.' end;
    for who in select user_id from public.event_rsvps where event_id = e and status in ('going', 'saved') loop
      perform public.notify(who.user_id, 'event_update', msg, '/event/' || e, null);
    end loop;
  end if;
  return r;
end $$;
revoke all on function public.event_edit(uuid, jsonb) from public;
grant execute on function public.event_edit(uuid, jsonb) to authenticated;

-- ---------- tasks ----------
create or replace function public.task_edit(t uuid, x jsonb)
returns public.tasks language plpgsql security definer set search_path = public as $$
declare r public.tasks;
begin
  select * into r from public.tasks where id = t;
  if r.id is null then raise exception 'that task is gone'; end if;
  if r.poster_id is distinct from auth.uid() then raise exception 'not allowed'; end if;
  if r.status <> 'open' then raise exception 'someone has it now, so it can''t change. message them instead.'; end if;
  if x ? 'pay_cents' or x ? 'reward_text' then raise exception 'the pay can''t change once it''s up'; end if;
  if x ? 'title' and length(trim(coalesce(x->>'title', ''))) < 3 then raise exception 'give it a name'; end if;

  update public.tasks set
    title = case when x ? 'title' then trim(x->>'title') else title end,
    details = case when x ? 'details' then nullif(trim(x->>'details'), '') else details end,
    due_at = case when x ? 'due_at' then (x->>'due_at')::timestamptz else due_at end,
    when_hint = case when x ? 'when_hint' then nullif(trim(x->>'when_hint'), '') else when_hint end,
    location_name = case when x ? 'location_name' then nullif(trim(x->>'location_name'), '') else location_name end,
    directions = case when x ? 'directions' then nullif(trim(x->>'directions'), '') else directions end,
    anywhere = case when x ? 'anywhere' then coalesce((x->>'anywhere')::boolean, false) else anywhere end,
    lat = case when coalesce((x->>'anywhere')::boolean, false) then null else lat end,
    lng = case when coalesce((x->>'anywhere')::boolean, false) then null else lng end,
    edited_at = now()
  where id = t returning * into r;

  if not r.anywhere and coalesce(trim(r.location_name), '') = '' and coalesce(trim(r.from_name), '') = '' then
    raise exception 'say where it is, or mark it from anywhere';
  end if;
  return r;
end $$;
revoke all on function public.task_edit(uuid, jsonb) from public;
grant execute on function public.task_edit(uuid, jsonb) to authenticated;
