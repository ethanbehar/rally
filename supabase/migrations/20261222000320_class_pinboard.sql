-- The class board as a pinboard: a post can be a note, a flyer (a picture) or an announcement.
-- The sample campus gets a board with some of each, for every class year that has sample students.
alter table public.space_posts add column if not exists image_path text;
alter table public.space_posts add column if not exists kind text not null default 'note' check (kind in ('note', 'flyer', 'announcement'));

drop function if exists public.post_to_space(text);
create or replace function public.post_to_space(b text, image text default null, k text default 'note') returns uuid
language plpgsql security definer set search_path = public as $$
declare me public.profiles; pid uuid; kind_ text := case when k in ('note', 'flyer', 'announcement') then k else 'note' end;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.class_year is null then raise exception 'add your class year in settings first'; end if;
  if public.is_suspended() then raise exception 'your account is paused · email support'; end if;
  if char_length(trim(coalesce(b, ''))) < 1 and image is null then raise exception 'write something first'; end if;
  if image is not null and (image like '%..%' or image !~ '^[A-Za-z0-9/_.-]{5,200}$') then raise exception 'that picture didn''t upload'; end if;
  if exists (select 1 from public.space_posts where author_id = me.id and created_at > now() - interval '60 seconds') then
    raise exception 'slow mode · wait a minute between posts';
  end if;
  insert into public.space_posts (school_id, class_year, author_id, body, image_path, kind)
  values (me.school_id, me.class_year, me.id, left(trim(coalesce(b, '')), 600), image, case when image is not null and kind_ = 'note' then 'flyer' else kind_ end) returning id into pid;
  return pid;
end $$;
grant execute on function public.post_to_space(text, text, text) to authenticated;

do $$
declare demo uuid; base text := 'https://rallyu.app/demo/'; yr int; who uuid[]; i int;
begin
  select id into demo from public.schools where hidden and name = 'Rally University';
  if demo is null then return; end if;
  for yr in select distinct class_year from public.profiles where school_id = demo and class_year is not null loop
    continue when exists (select 1 from public.space_posts where school_id = demo and class_year = yr and body = 'ring orders close friday. the table is in the union lobby, 11 to 2.');
    who := array(select id from public.profiles where school_id = demo and class_year = yr and school_email like 'demo.%' order by created_at, id limit 8);
    continue when coalesce(cardinality(who), 0) = 0;
    i := 0;
    insert into public.space_posts (school_id, class_year, author_id, body, image_path, kind, pinned, created_at)
    select demo, yr, who[1 + (v.n % cardinality(who))], v.body, case when v.pic is null then null else base || v.pic end, v.kind, v.pinned, now() - (v.n * interval '7 hours')
    from (values
      (0, 'announcement', true,  'ring orders close friday. the table is in the union lobby, 11 to 2.', null),
      (1, 'flyer',        false, 'class trivia night, thursday at 8. teams of four, winners get the good pizza.', 'ev/karaoke.jpg'),
      (2, 'note',         false, 'anyone else in the two 8ams next semester? looking for a walking buddy.', null),
      (3, 'flyer',        false, 'spring formal tickets are up. early price through sunday.', 'ev/dance2.jpg'),
      (4, 'note',         false, 'selling a barely used calc textbook, $20. message me.', null),
      (5, 'announcement', false, 'housing lottery numbers come out monday. the info session is wednesday at 6 in the dcc.', null),
      (6, 'flyer',        false, 'saturday hike, leaving the union at 9. we have room in two cars.', 'ev/hike2.jpg'),
      (7, 'note',         false, 'found a blue water bottle in the library, second floor. it''s at the front desk now.', null),
      (8, 'note',         false, 'study group for the stats final? thinking sunday afternoon.', null)
    ) as v(n, kind, pinned, body, pic);
  end loop;
end $$;
