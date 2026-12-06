-- The daily drop, per school. Every school still gets a question every day from the shared list, so nothing has to
-- be run by hand. A school's moderators get its next two weeks as a queue: each day already has a question (filled
-- in from the shared list), and they can move them around, swap one for their own, or use one a student suggested.
-- Thursday and saturday are photo of the week and stay put.
--
-- Also: asking to join an org that approves members gets you its updates while you wait.

create table if not exists public.drop_school_days (
  school_id  uuid not null references public.schools (id) on delete cascade,
  day        date not null,
  body       text not null check (char_length(body) between 3 and 120),
  kind       text not null default 'text' check (kind in ('text', 'scale', 'pick')),
  options    text[],
  prompt_id  uuid references public.drop_prompts (id) on delete set null,
  custom     boolean not null default false,   -- written or picked by a moderator, not filled in
  set_by     uuid references public.profiles (id) on delete set null,
  primary key (school_id, day)
);
alter table public.drop_school_days enable row level security;
drop policy if exists drop_school_days_read on public.drop_school_days;
create policy drop_school_days_read on public.drop_school_days for select to authenticated using (school_id = public.my_school());
grant select on public.drop_school_days to authenticated;

create table if not exists public.drop_suggestions (
  id           uuid primary key default gen_random_uuid(),
  school_id    uuid not null references public.schools (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  body         text not null check (char_length(body) between 3 and 120),
  created_at   timestamptz not null default now(),
  used_on      date,
  dismissed_at timestamptz
);
alter table public.drop_suggestions enable row level security;   -- through the functions below

-- the school a moderator (or an admin looking at one) is running
create or replace function public.drop_school() returns uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if public.is_admin() then return public.my_school(); end if;
  if public.is_mod() then return public.my_real_school(); end if;
  raise exception 'moderators only';
end $$;

-- fill any empty day in the next two weeks (from tomorrow) with the question this school has gone longest without
create or replace function public.drop_queue_fill(s uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d date; today date := (now() at time zone 'America/New_York')::date; p record;
begin
  for d in select generate_series(today + 1, today + 14, interval '1 day')::date loop
    if extract(isodow from d) in (4, 6) then continue; end if;
    if exists (select 1 from drop_school_days where school_id = s and day = d) then continue; end if;
    select x.id, x.body, x.kind, x.options into p from drop_prompts x
     where not exists (select 1 from drop_school_days q where q.school_id = s and q.prompt_id = x.id and q.day > today - 30)
     order by (select max(q.day) from drop_school_days q where q.school_id = s and q.prompt_id = x.id) nulls first,
              (select max(y.day) from drop_days y where y.prompt_id = x.id) nulls first, x.position, x.created_at
     limit 1;
    if p.id is null then
      select x.id, x.body, x.kind, x.options into p from drop_prompts x
       order by (select max(q.day) from drop_school_days q where q.school_id = s and q.prompt_id = x.id) nulls first, x.position limit 1;
    end if;
    if p.id is null then return; end if;
    insert into drop_school_days (school_id, day, body, kind, options, prompt_id) values (s, d, p.body, coalesce(p.kind, 'text'), p.options, p.id)
    on conflict do nothing;
  end loop;
end $$;
revoke all on function public.drop_queue_fill(uuid) from public, anon, authenticated;

-- the queue for moderators: today (fixed) and the next two weeks, photo days included so the calendar reads true
create or replace function public.drop_queue() returns jsonb
language plpgsql security definer set search_path = public as $$
declare s uuid := public.drop_school(); today date := (now() at time zone 'America/New_York')::date;
begin
  perform public.drop_queue_fill(s);
  if extract(isodow from today) not in (4, 6) then perform public.drop_prompt(today); end if;
  return (select coalesce(jsonb_agg(x order by x.day), '[]'::jsonb) from (
    select g.d::date as day,
           case when extract(isodow from g.d) = 4 then 'photo of the week: ' || public.potw_theme_for(s, public.potw_week(g.d::timestamp at time zone 'America/New_York'))
                when extract(isodow from g.d) = 6 then 'vote on photo of the week'
                else coalesce(q.body, (select body from drop_days where day = g.d)) end as body,
           case when extract(isodow from g.d) = 4 then 'photo' when extract(isodow from g.d) = 6 then 'vote' else coalesce(q.kind, (select kind from drop_days where day = g.d), 'text') end as kind,
           q.options, coalesce(q.custom, false) as custom,
           (g.d = today or extract(isodow from g.d) in (4, 6)) as locked,
           (select count(*) from drop_answers a join profiles p on p.id = a.user_id where a.day = g.d and p.school_id = s)::int as answers
      from generate_series(today, today + 14, interval '1 day') g(d)
      left join drop_school_days q on q.school_id = s and q.day = g.d::date) x);
end $$;

create or replace function public.drop_queue_swap(a date, b date) returns void
language plpgsql security definer set search_path = public as $$
declare s uuid := public.drop_school(); today date := (now() at time zone 'America/New_York')::date; ra drop_school_days; rb drop_school_days;
begin
  if a <= today or b <= today or extract(isodow from a) in (4, 6) or extract(isodow from b) in (4, 6) then raise exception 'that day can''t move'; end if;
  perform public.drop_queue_fill(s);
  select * into ra from drop_school_days where school_id = s and day = a;
  select * into rb from drop_school_days where school_id = s and day = b;
  if ra.day is null or rb.day is null then raise exception 'pick two days in the next two weeks'; end if;
  update drop_school_days set body = rb.body, kind = rb.kind, options = rb.options, prompt_id = rb.prompt_id, custom = rb.custom, set_by = auth.uid() where school_id = s and day = a;
  update drop_school_days set body = ra.body, kind = ra.kind, options = ra.options, prompt_id = ra.prompt_id, custom = ra.custom, set_by = auth.uid() where school_id = s and day = b;
end $$;

create or replace function public.drop_queue_set(d date, b text, k text default 'text', o text[] default null, suggestion uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare s uuid := public.drop_school(); today date := (now() at time zone 'America/New_York')::date;
begin
  if d <= today or d > today + 14 or extract(isodow from d) in (4, 6) then raise exception 'pick a day in the next two weeks (not a photo day)'; end if;
  b := lower(btrim(coalesce(b, '')));
  if char_length(b) < 3 or char_length(b) > 120 then raise exception 'keep it between 3 and 120 characters'; end if;
  if public.text_flag(b, false) is not null then raise exception 'reword that one'; end if;
  if k not in ('text', 'scale', 'pick') then raise exception 'pick a kind'; end if;
  if k = 'pick' then
    o := array(select lower(btrim(x)) from unnest(coalesce(o, '{}')) x where btrim(x) <> '');
    if coalesce(array_length(o, 1), 0) <> 2 then raise exception 'a pick needs two choices'; end if;
  else o := null; end if;
  insert into drop_school_days (school_id, day, body, kind, options, prompt_id, custom, set_by) values (s, d, b, k, o, null, true, auth.uid())
  on conflict (school_id, day) do update set body = excluded.body, kind = excluded.kind, options = excluded.options, prompt_id = null, custom = true, set_by = auth.uid();
  if suggestion is not null then update drop_suggestions set used_on = d where id = suggestion and school_id = s; end if;
end $$;

-- back to a filled-in question
create or replace function public.drop_queue_reset(d date) returns void
language plpgsql security definer set search_path = public as $$
declare s uuid := public.drop_school(); today date := (now() at time zone 'America/New_York')::date;
begin
  if d <= today then raise exception 'that day can''t change'; end if;
  delete from drop_school_days where school_id = s and day = d;
  update drop_suggestions set used_on = null where school_id = s and used_on = d;
  perform public.drop_queue_fill(s);
end $$;

-- students suggest questions; moderators see them next to the queue
create or replace function public.suggest_drop(b text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  b := lower(btrim(coalesce(b, '')));
  if char_length(b) < 3 or char_length(b) > 120 then raise exception 'keep it between 3 and 120 characters'; end if;
  if public.text_flag(b, false) is not null then raise exception 'reword that one'; end if;
  if (select count(*) from drop_suggestions where user_id = auth.uid() and created_at > now() - interval '1 day') >= 3 then raise exception 'three a day · thanks for all the ideas'; end if;
  insert into drop_suggestions (school_id, user_id, body) values (public.my_school(), auth.uid(), b);
end $$;
create or replace function public.drop_suggestions_list() returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'body', x.body, 'by', p.full_name, 'created_at', x.created_at, 'used_on', x.used_on) order by x.used_on nulls first, x.created_at desc), '[]'::jsonb)
    from drop_suggestions x join profiles p on p.id = x.user_id
   where x.school_id = public.drop_school() and x.dismissed_at is null and (x.used_on is null or x.used_on >= (now() at time zone 'America/New_York')::date)
$$;
create or replace function public.drop_suggestion_dismiss(i uuid) returns void
language sql security definer set search_path = public as $$
  update drop_suggestions set dismissed_at = now() where id = i and school_id = public.drop_school()
$$;

revoke all on function public.drop_school(), public.drop_queue(), public.drop_queue_swap(date, date), public.drop_queue_set(date, text, text, text[], uuid),
  public.drop_queue_reset(date), public.suggest_drop(text), public.drop_suggestions_list(), public.drop_suggestion_dismiss(uuid) from public, anon;
grant execute on function public.drop_queue(), public.drop_queue_swap(date, date), public.drop_queue_set(date, text, text, text[], uuid),
  public.drop_queue_reset(date), public.suggest_drop(text), public.drop_suggestions_list(), public.drop_suggestion_dismiss(uuid) to authenticated;

-- ---------- the day's question: the school's own if it has one ----------
create or replace function public.drop_fill_samples(d date) returns void
language plpgsql security definer set search_path = public as $$
declare demo uuid; dd record; r record; k int := 0; pick text; nbank int;
begin
  select id into demo from schools where hidden and name = 'Rally University';
  if demo is null or public.my_school() is distinct from demo then return; end if;
  if d <> (now() at time zone 'America/New_York')::date then return; end if;
  select q.body, q.kind, q.options into dd from drop_school_days q where q.school_id = demo and q.day = d;
  if dd.body is null then select x.body, x.kind, x.options into dd from drop_days x where x.day = d; end if;
  if dd.body is null or dd.kind in ('photo', 'vote') then return; end if;
  if (select count(*) from drop_answers a join profiles p on p.id = a.user_id where a.day = d and p.school_email like 'demo.%') >= 4 then return; end if;
  select count(*) into nbank from drop_sample_answers where prompt = dd.body;
  for r in
    select p.id from profiles p
     where p.school_id = demo and p.school_email like 'demo.%' and p.deleted_at is null
       and not exists (select 1 from drop_answers a where a.day = d and a.user_id = p.id)
     order by exists (select 1 from friendships f where f.status = 'accepted'
                       and ((f.requester_id = auth.uid() and f.addressee_id = p.id) or (f.addressee_id = auth.uid() and f.requester_id = p.id))) desc,
              md5(p.id::text || d::text)
     limit 6
  loop
    k := k + 1;
    if dd.kind = 'pick' and dd.options is not null then
      pick := dd.options[1 + (abs(hashtext(r.id::text || d::text)) % array_length(dd.options, 1))];
    elsif dd.kind = 'scale' then
      pick := (3 + abs(hashtext(r.id::text || d::text)) % 7)::text;
    else
      select b.body into pick from drop_sample_answers b
       where b.prompt = case when nbank >= 3 then dd.body else '' end
       order by md5(b.body || d::text) offset (k - 1) % greatest(1, case when nbank >= 3 then nbank else 6 end) limit 1;
    end if;
    if pick is null then continue; end if;
    insert into drop_answers (day, user_id, body, created_at)
    values (d, r.id, pick, greatest(date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' + interval '7 hours',
                                     now() - make_interval(mins => 9 + k * 37)))
    on conflict do nothing;
  end loop;
end $$;
revoke all on function public.drop_fill_samples(date) from public, anon, authenticated;

create or replace function public.drop_today(d date default (now() at time zone 'America/New_York')::date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare body_ text; dd drop_days; mine text; tally jsonb; dow int := extract(isodow from d); theme text; sq drop_school_days;
begin
  -- thursday and saturday belong to photo of the week, at every school (each with its own theme)
  if d = (now() at time zone 'America/New_York')::date and dow in (4, 6) then
    insert into drop_days (day, prompt_id, body, kind) values (d, null, case when dow = 4 then 'photo of the week' else 'vote on photo of the week' end, case when dow = 4 then 'photo' else 'vote' end)
    on conflict (day) do nothing;
  end if;
  body_ := public.drop_prompt(d);
  select * into dd from drop_days where day = d;
  if dd.kind in ('photo', 'vote') then
    begin perform public.potw_fill_samples(); exception when others then null; end;
    theme := public.potw_theme_for(public.my_school(), public.potw_week());
    return jsonb_build_object('prompt', case when dd.kind = 'photo' then theme else 'pick this week''s photo' end, 'kind', dd.kind, 'theme', theme, 'options', null, 'tally', null);
  end if;
  -- the school's own question for the day, when its moderators have a queue
  select * into sq from drop_school_days where school_id = public.my_school() and day = d;
  if sq.day is not null then dd.body := sq.body; dd.kind := sq.kind; dd.options := sq.options; end if;
  begin perform public.drop_fill_samples(d); exception when others then null; end;
  if dow in (5, 7) then begin perform public.potw_fill_samples(); exception when others then null; end; end if;
  select a.body into mine from drop_answers a where a.day = d and a.user_id = auth.uid();
  if mine is not null and dd.kind in ('pick', 'scale') then
    select coalesce(jsonb_object_agg(x.body, x.n), '{}'::jsonb) into tally from (
      select a.body, count(*)::int as n from drop_answers a join profiles p on p.id = a.user_id
       where a.day = d and p.school_id = public.my_school() group by a.body) x;
  end if;
  return jsonb_build_object('prompt', coalesce(dd.body, body_), 'kind', coalesce(dd.kind, 'text'), 'options', dd.options, 'tally', tally,
                            'theme', case when dow in (5, 7) then public.potw_theme_for(public.my_school(), public.potw_week()) end);
end $$;
revoke all on function public.drop_today(date) from public, anon;
grant execute on function public.drop_today(date) to authenticated;

-- ---------- orgs: waiting on a request, you still get its updates ----------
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
    delete from public.org_follows where org_id = o and user_id = me;
  else
    -- while the officers decide, their public events and news come to you
    insert into public.org_follows (org_id, user_id) values (o, me) on conflict do nothing;
  end if;
  return st;
end $$;
grant execute on function public.join_org(uuid, text) to authenticated;
