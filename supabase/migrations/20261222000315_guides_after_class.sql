-- Guides for the incoming class join after the class itself has started to: nobody is asked to help in an empty room.
-- Guiding opens once five of the class are in, and there is room for one guide per four of them (at least five).
create or replace function public.join_as_guide() returns uuid
language plpgsql security definer set search_path = public as $$
declare p public.profiles; yr int := public.incoming_year(); t uuid; kids int; guides int;
begin
  select * into p from public.profiles where id = auth.uid();
  if p.incoming or p.school_id is null then raise exception 'guides are current students'; end if;
  if p.class_year is not null and p.class_year >= yr then raise exception 'that''s your own class'; end if;
  if not exists (select 1 from public.class_guides where user_id = p.id and class_year = yr and school_id = p.school_id) then
    select count(*) into kids from public.profiles where school_id = p.school_id and class_year = yr;
    select count(*) into guides from public.class_guides where school_id = p.school_id and class_year = yr;
    if kids < 5 then raise exception 'guiding opens once a few of the class of % have joined', yr; end if;
    if guides >= greatest(5, kids / 4) then raise exception 'the class of % has enough guides for now · check back as more of them join', yr; end if;
  end if;
  t := public.ensure_class_space(p.school_id, yr);
  insert into public.class_guides (school_id, class_year, user_id) values (p.school_id, yr, p.id) on conflict do nothing;
  insert into public.thread_members (thread_id, user_id) select id, p.id from public.threads where school_id = p.school_id and class_year = yr on conflict do nothing;
  return (select id from public.threads where school_id = p.school_id and class_year = yr and class_channel = 'ask-upperclassmen');
end $$;
