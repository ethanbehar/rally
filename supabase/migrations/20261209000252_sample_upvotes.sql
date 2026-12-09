-- Sample upvotes on Rally University's interest posts, so the sample campus shows counts like a real one would. A
-- couple stay at zero (they read "upvote"); the rest get a spread, each vote from a different sample person.
do $$
declare demo uuid; ppl uuid[]; n int; r record; k int := 0; want int;
begin
  select id into demo from public.schools where name = 'Rally University';
  if demo is null then return; end if;
  select coalesce(array_agg(id order by id), '{}') into ppl from public.profiles where school_id = demo and deleted_at is null;
  n := coalesce(array_length(ppl, 1), 0);
  if n = 0 then return; end if;
  perform set_config('rally.bypass', 'on', true);
  for r in select p.id, p.author_id from public.posts p where p.school_id = demo and p.interest is not null order by p.created_at desc loop
    k := k + 1;
    want := least(n - 1, (array[14, 3, 0, 27, 8, 1, 41, 0, 5, 19])[1 + (k - 1) % 10]);
    insert into public.post_votes (post_id, user_id, created_at)
    select r.id, u, now() - make_interval(mins => (abs(hashtext(r.id::text || u::text)) % 600))
      from (select u from unnest(ppl) u where u <> r.author_id order by hashtext(r.id::text || u::text) limit want) x
    on conflict do nothing;
  end loop;
end $$;
