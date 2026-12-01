-- Visitors and prospective students ask a question without an account; students answer from the
-- campus guide; answered questions show on the school's public page.

create table public.guest_questions (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id) on delete cascade,
  asker_name  text check (char_length(asker_name) <= 40),
  body        text not null check (char_length(body) between 5 and 300),
  answer      text check (char_length(answer) <= 600),
  answered_by uuid references public.profiles (id) on delete set null,
  answered_at timestamptz,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index on public.guest_questions (school_id, created_at desc);
alter table public.guest_questions enable row level security;
-- students see their school's questions; nobody writes to the table directly
create policy guest_questions_read on public.guest_questions for select to authenticated using (school_id = public.my_school() and not hidden);

create or replace function public.public_schools() returns table (short_name text, name text, city text)
language sql security definer set search_path = public stable as $$
  select short_name, name, city from public.schools order by name;
$$;

create or replace function public.ask_school(short text, asker text, question text) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid; qid uuid;
begin
  select id into sid from public.schools where lower(short_name) = lower(short);
  if sid is null then raise exception 'school not found'; end if;
  if char_length(trim(coalesce(question, ''))) < 5 then raise exception 'write a bit more'; end if;
  -- a simple brake on spam: a school takes at most 30 new questions an hour
  if (select count(*) from public.guest_questions where school_id = sid and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'lots of questions right now · try again in a bit';
  end if;
  insert into public.guest_questions (school_id, asker_name, body)
    values (sid, nullif(left(trim(coalesce(asker, '')), 40), ''), left(trim(question), 300)) returning id into qid;
  return qid;
end $$;

create or replace function public.public_answers(short text) returns table (id uuid, asker_name text, body text, answer text, answered_by_name text, answered_at timestamptz)
language sql security definer set search_path = public stable as $$
  select q.id, q.asker_name, q.body, q.answer, split_part(p.full_name, ' ', 1), q.answered_at
  from public.guest_questions q join public.schools s on s.id = q.school_id left join public.profiles p on p.id = q.answered_by
  where lower(s.short_name) = lower(short) and q.answer is not null and not q.hidden
  order by q.answered_at desc limit 20;
$$;

create or replace function public.answer_guest_question(q uuid, reply text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if char_length(trim(coalesce(reply, ''))) < 2 then raise exception 'write an answer first'; end if;
  update public.guest_questions set answer = left(trim(reply), 600), answered_by = auth.uid(), answered_at = now()
    where id = q and school_id = public.my_school() and answer is null and not hidden;
  if not found then raise exception 'someone already answered that one'; end if;
end $$;

-- any student can pull an abusive question; it disappears for everyone
create or replace function public.hide_guest_question(q uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.guest_questions set hidden = true where id = q and school_id = public.my_school();
end $$;

grant execute on function public.public_schools(), public.ask_school(text, text, text), public.public_answers(text) to anon, authenticated;
grant execute on function public.answer_guest_question(uuid, text), public.hide_guest_question(uuid) to authenticated;
