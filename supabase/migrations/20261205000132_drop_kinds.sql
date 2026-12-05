-- The daily drop gets three ways to answer: type something (as before), a 1 to 10 scale, or pick one of two
-- ("bagels or bread"), where you see the whole campus's tally and which friends picked what.
alter table public.drop_prompts add column if not exists kind text not null default 'text' check (kind in ('text', 'scale', 'pick'));
alter table public.drop_prompts add column if not exists options text[];
alter table public.drop_days add column if not exists kind text not null default 'text';
alter table public.drop_days add column if not exists options text[];

-- the questions that are really a number
update public.drop_prompts set kind = 'scale', body = 'rate your sleep schedule out of 10' where body like 'rate your sleep schedule%';
-- and some quick picks
insert into public.drop_prompts (position, body, kind, options)
select 100 + v.i, v.b, 'pick', v.o from (values
  (1, 'bagels or bread', array['bagels', 'bread']),
  (2, 'early bird or night owl', array['early bird', 'night owl']),
  (3, 'study in the library or your room', array['library', 'my room']),
  (4, 'coffee or energy drink', array['coffee', 'energy drink']),
  (5, 'text or call', array['text', 'call']),
  (6, 'pancakes or waffles', array['pancakes', 'waffles']),
  (7, 'beach or mountains', array['beach', 'mountains']),
  (8, 'dining hall or cook yourself', array['dining hall', 'cook']),
  (9, 'gym in the morning or at night', array['morning', 'night'])
) v(i, b, o)
where not exists (select 1 from public.drop_prompts where kind = 'pick');
insert into public.drop_prompts (position, body, kind)
select 120 + v.i, v.b, 'scale' from (values (1, 'how ready are you for finals, 1 to 10'), (2, 'rate your week so far'), (3, 'how good was the dining hall today')) v(i, b)
where not exists (select 1 from public.drop_prompts where body = 'rate your week so far');
-- spread the picks and scales through the list, so they come up soon and not all in a row
update public.drop_prompts p set position = x.rn * 2 + (case when p.kind = 'text' then 0 else 1 end)
  from (select id, row_number() over (partition by kind = 'text' order by position, created_at) as rn from public.drop_prompts) x where x.id = p.id;

-- picking a day's question keeps how it's answered
create or replace function public.drop_prompt(d date default (now() at time zone 'America/New_York')::date) returns text
language plpgsql security definer set search_path = public as $$
declare got text; pid uuid; pbody text; pkind text; popts text[];
begin
  select body into got from drop_days where day = d;
  if got is not null then return got; end if;
  if d > (now() at time zone 'America/New_York')::date then return null; end if;
  select p.id, p.body, p.kind, p.options into pid, pbody, pkind, popts from drop_prompts p
   order by (select max(x.day) from drop_days x where x.prompt_id = p.id) nulls first, p.position, p.created_at
   limit 1;
  if pid is null then return 'what''s the move tonight'; end if;
  insert into drop_days (day, prompt_id, body, kind, options) values (d, pid, pbody, pkind, popts) on conflict (day) do nothing;
  select body into got from drop_days where day = d;
  return got;
end $$;

-- today's question with how to answer it, and (once you've answered) the campus tally
create or replace function public.drop_today(d date default (now() at time zone 'America/New_York')::date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare body_ text; dd drop_days; mine text; tally jsonb;
begin
  body_ := public.drop_prompt(d);
  select * into dd from drop_days where day = d;
  select a.body into mine from drop_answers a where a.day = d and a.user_id = auth.uid();
  if mine is not null and dd.kind in ('pick', 'scale') then
    select coalesce(jsonb_object_agg(x.body, x.n), '{}'::jsonb) into tally from (
      select a.body, count(*)::int as n from drop_answers a join profiles p on p.id = a.user_id
       where a.day = d and p.school_id = public.my_school() group by a.body) x;
  end if;
  return jsonb_build_object('prompt', coalesce(dd.body, body_), 'kind', coalesce(dd.kind, 'text'), 'options', dd.options, 'tally', tally);
end $$;
revoke all on function public.drop_today(date) from public, anon;
grant execute on function public.drop_today(date) to authenticated;

-- the admin list and editor know the kinds
create or replace function public.drop_prompts_admin() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public.is_mod() then coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'body', p.body, 'kind', p.kind, 'options', p.options, 'last', (select max(x.day) from drop_days x where x.prompt_id = p.id),
                                        'times', (select count(*) from drop_days x where x.prompt_id = p.id),
                                        'answers', (select round(avg((select count(*) from drop_answers a where a.day = x.day)), 1) from drop_days x where x.prompt_id = p.id))
                     order by p.position, p.created_at)
      from drop_prompts p), '[]'::jsonb) end
$$;

create or replace function public.drop_prompt_save2(i uuid, b text, k text, o text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare out_id uuid;
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  b := lower(btrim(b));
  if char_length(b) < 3 or char_length(b) > 120 then raise exception 'keep it between 3 and 120 characters'; end if;
  if k not in ('text', 'scale', 'pick') then raise exception 'pick a kind'; end if;
  if k = 'pick' then
    o := array(select lower(btrim(x)) from unnest(coalesce(o, '{}')) x where btrim(x) <> '');
    if coalesce(array_length(o, 1), 0) <> 2 then raise exception 'a pick needs two choices'; end if;
  else o := null; end if;
  if i is null then
    insert into drop_prompts (body, kind, options, position, created_by) values (b, k, o, coalesce((select max(position) from drop_prompts), 0) + 1, auth.uid()) returning id into out_id;
  else
    update drop_prompts set body = b, kind = k, options = o where id = i returning id into out_id;
    update drop_days set body = b, kind = k, options = o where prompt_id = i and day = (now() at time zone 'America/New_York')::date
      and not exists (select 1 from drop_answers a where a.day = drop_days.day);
  end if;
  return out_id;
end $$;
revoke all on function public.drop_prompt_save2(uuid, text, text, text[]) from public, anon;
grant execute on function public.drop_prompt_save2(uuid, text, text, text[]) to authenticated;
