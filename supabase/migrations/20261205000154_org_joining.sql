-- Joining an org, made plain. Before you join you see what it means (the member list, the chat, any dues);
-- orgs that approve members can ask one question, and your answer goes to the officers with the request.
-- "get updates" (org_follows) stays the light option: their events and news, without being a member.

alter table public.org_members add column if not exists note text check (note is null or char_length(note) <= 300);
alter table public.orgs add column if not exists join_question text check (join_question is null or char_length(join_question) between 3 and 140);

drop function if exists public.join_org(uuid);
create or replace function public.join_org(o uuid, note text default null) returns public.member_status
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  pol public.join_policy;
  st public.member_status;
  n text := nullif(btrim(coalesce(note, '')), '');
  why text;
begin
  select join_policy into pol from public.orgs where id = o and school_id = public.my_school() and status <> 'suspended';
  if pol is null then raise exception 'org not found'; end if;
  if pol = 'invite' and not exists (select 1 from public.org_members where org_id = o and user_id = me and status = 'invited') then
    raise exception 'invite only';
  end if;
  if n is not null then
    why := public.text_flag(n, false);
    if why is not null then raise exception using errcode = 'P0001', message = case why when 'slur' then 'that word isn''t allowed on rally' else 'that reads as aimed at someone · rally doesn''t allow that' end; end if;
    n := left(n, 300);
  end if;
  st := case when pol = 'request' then 'requested'::public.member_status else 'active'::public.member_status end;
  insert into public.org_members (org_id, user_id, status, note) values (o, me, st, case when st = 'requested' then n end)
  on conflict (org_id, user_id) do update set status = case when org_members.status = 'invited' then 'active' else excluded.status end,
                                              note = coalesce(excluded.note, org_members.note)
  returning status into st;
  if st = 'active' then
    insert into public.thread_members (thread_id, user_id)
    select id, me from public.threads where org_id = o and not officers_only
    on conflict do nothing;
    -- a member already gets everything; a leftover "get updates" would only double up
    delete from public.org_follows where org_id = o and user_id = me;
  end if;
  return st;
end $$;
grant execute on function public.join_org(uuid, text) to authenticated;

drop function if exists public.org_requests(uuid);
create or replace function public.org_requests(o uuid)
returns table (user_id uuid, full_name text, avatar_path text, status public.member_status, joined_at timestamptz, note text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  return query select m.user_id, p.full_name, p.avatar_path, m.status, m.joined_at, m.note
    from public.org_members m join public.profiles p on p.id = m.user_id
   where m.org_id = o and m.status in ('requested', 'invited') order by m.joined_at;
end $$;
grant execute on function public.org_requests(uuid) to authenticated;

-- what joining means, for someone who isn't in yet: the dues (amount and date only), whether there's a chat,
-- and the question the officers ask
create or replace function public.org_join_info(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'question', g.join_question,
    'chat', exists (select 1 from public.threads t where t.org_id = g.id and not t.officers_only),
    'dues', coalesce((select jsonb_agg(jsonb_build_object('title', d.title, 'amount_cents', d.amount_cents, 'due_at', d.due_at) order by d.due_at nulls last)
                        from public.org_dues d where d.org_id = g.id and (d.due_at is null or d.due_at >= current_date - 30)), '[]'::jsonb),
    'updates', (select count(*) from public.org_follows f where f.org_id = g.id))
  from public.orgs g where g.id = o and g.school_id = public.my_school();
$$;
grant execute on function public.org_join_info(uuid) to authenticated;

-- officers choose who can join and what to ask
create or replace function public.set_org_joining(o uuid, pol public.join_policy, question text default null) returns void
language plpgsql security definer set search_path = public as $$
declare q text := nullif(btrim(coalesce(question, '')), '');
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if q is not null and public.text_flag(q, false) is not null then raise exception using errcode = 'P0001', message = 'reword the question'; end if;
  update public.orgs set join_policy = pol, join_question = case when pol = 'request' then left(q, 140) end where id = o;
  -- opening up lets everyone who was waiting in
  if pol = 'open' then
    perform set_config('rally.bypass', 'on', true);
    with ins as (update public.org_members set status = 'active', joined_at = now() where org_id = o and status = 'requested' returning user_id)
    insert into public.thread_members (thread_id, user_id)
    select t.id, ins.user_id from ins join public.threads t on t.org_id = o and not t.officers_only on conflict do nothing;
  end if;
end $$;
grant execute on function public.set_org_joining(uuid, public.join_policy, text) to authenticated;

-- the sample clubs: one that approves members asks a question, so the flow can be seen
update public.orgs set join_question = 'what got you into it?' where join_policy = 'request' and join_question is null
   and school_id in (select id from public.schools where name ilike '%rally university%');
