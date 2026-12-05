-- Grad school and time off, worked out properly.
--   grad school, already in it: your graduation becomes the end of grad school, and you're labelled a grad student.
--   grad school, starting after you graduate: you keep your undergrad date; when it comes you don't become an alum,
--     you switch to grad student with the grad-school end as your new date.
--   time off: you say when you're back (spring or fall). till then rally doesn't ask about graduating; when you're
--     back it asks you to confirm your date again.
alter table public.profiles add column if not exists grad_student boolean not null default false;
alter table public.profiles add column if not exists grad_end_year int;
alter table public.profiles add column if not exists grad_end_month smallint check (grad_end_month in (5, 12));
alter table public.profiles add column if not exists away_until date;

-- the label shows on profiles
create or replace view public.profile_cards with (security_invoker = true) as
  select p.id, p.school_id,
         case when f.hide_name and p.id <> auth.uid() then 'Rally member' else p.full_name end as full_name,
         case when f.hide_photo and p.id <> auth.uid() then null else p.avatar_path end as avatar_path,
         p.class_year,
         case when (p.privacy ->> 'major')::boolean and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) then null else p.major end as major,
         p.pronouns, p.bio,
         case when (p.privacy ->> 'hometown')::boolean and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) then null else p.hometown end as hometown,
         p.verified, p.role,
         case when (p.privacy ->> 'interests')::boolean and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) then '{}'::text[] else p.interests end as interests,
         case when f.hide_photo and p.id <> auth.uid() then null else p.banner_path end as banner_path,
         coalesce((p.privacy ->> 'orgs')::boolean, false) and p.id <> auth.uid() and not public.are_friends(auth.uid(), p.id) as orgs_hidden,
         p.founding,
         case when f.hide_name and p.id <> auth.uid() then null else p.instagram end as instagram,
         p.grad_student
  from public.profiles p left join public.profile_flags f on f.user_id = p.id;

-- everything on the graduating page, in one save
create or replace function public.set_graduation(j jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k text := j ->> 'kind'; y int := (j ->> 'y')::int; m int := (j ->> 'm')::int;
  ey int := (j ->> 'ey')::int; em int := (j ->> 'em')::int; by_ int := (j ->> 'back_y')::int; bm int := (j ->> 'back_m')::int;
  now_y int := extract(year from now())::int;
begin
  if me is null then raise exception 'sign in first'; end if;
  if (select role from profiles where id = me) = 'alum' then raise exception 'you''ve already graduated'; end if;
  if y is not null and (y < now_y - 1 or y > now_y + 8 or m not in (5, 12)) then raise exception 'pick a semester'; end if;
  perform set_config('rally.bypass', 'on', true);
  if k = 'term' then
    update profiles set class_year = coalesce(y, class_year), grad_month = coalesce(m, grad_month),
           grad_status = case when coalesce((j ->> 'now')::boolean, false) then 'graduating' else null end,
           grad_end_year = null, grad_end_month = null, away_until = null, grad_asked_at = null where id = me;
  elsif k = 'grad' then
    if ey is null or ey < now_y or ey > now_y + 10 or em not in (5, 12) then raise exception 'pick when grad school ends'; end if;
    if coalesce((j ->> 'started')::boolean, false) then
      update profiles set class_year = ey, grad_month = em, grad_status = null, grad_student = true, grad_end_year = null, grad_end_month = null, away_until = null, grad_asked_at = null where id = me;
    else
      update profiles set class_year = coalesce(y, class_year), grad_month = coalesce(m, grad_month), grad_status = 'grad', grad_student = false,
             grad_end_year = ey, grad_end_month = em, away_until = null where id = me;
    end if;
  elsif k = 'away' then
    if by_ is null or by_ < now_y or by_ > now_y + 4 or bm not in (1, 8) then raise exception 'pick when you''re back'; end if;
    update profiles set class_year = coalesce(y, class_year), grad_month = coalesce(m, grad_month), grad_status = 'away',
           away_until = make_date(by_, bm, 1), grad_end_year = null, grad_end_month = null where id = me;
  else raise exception 'pick an answer'; end if;
  update profiles set grad_checked_at = now() where id = me;
end $$;
revoke all on function public.set_graduation(jsonb) from public, anon;
grant execute on function public.set_graduation(jsonb) to authenticated;

-- the daily moves: undergrad over for someone staying on, and people back from time off
create or replace function public.grad_transitions() returns void
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  perform set_config('rally.bypass', 'on', true);
  for p in select id, grad_end_year, grad_end_month from profiles
            where role = 'student' and deleted_at is null and grad_status = 'grad' and grad_end_year is not null
              and class_year is not null and public.term_end(class_year, grad_month) <= current_date loop
    update profiles set class_year = p.grad_end_year, grad_month = p.grad_end_month, grad_status = null, grad_student = true,
           grad_end_year = null, grad_end_month = null, grad_asked_at = null where id = p.id;
    perform public.notify(p.id, 'grad', 'congrats on finishing undergrad', '/graduating', 'you''re a grad student on rally now. everything stays as it is.');
  end loop;
  for p in select id from profiles where role = 'student' and deleted_at is null and grad_status = 'away' and away_until is not null and away_until <= current_date loop
    update profiles set grad_status = null, away_until = null, grad_checked_at = null where id = p.id;
    perform public.notify(p.id, 'grad', 'welcome back', '/graduating', 'still finishing when you thought? check your graduation date.');
  end loop;
end $$;
revoke all on function public.grad_transitions() from public, anon, authenticated;

do $$
declare def text; n int;
begin
  def := pg_get_functiondef('public.graduate_class()'::regprocedure);
  if position('grad_transitions' in def) > 0 then return; end if;
  n := length(def);
  def := regexp_replace(def, '(declare p record; n integer := 0;\s*begin)', E'\\1\n  perform public.grad_transitions();');
  if length(def) = n then raise exception 'graduate_class: start not found'; end if;
  execute def;
end $$;
