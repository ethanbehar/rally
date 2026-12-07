-- Sample answers to the daily drop follow the person, not only the sample campus: if you have sample friends (the
-- founders and the review account do), they answer the day's question wherever you're looking at it. Answers are
-- only ever visible to friends, and a school's tally only counts its own students, so no real student sees them and
-- no real school's numbers move. On the sample campus everyone there still gets a handful, as before.
create or replace function public.drop_fill_samples(d date) returns void
language plpgsql security definer set search_path = public as $$
declare demo uuid; here uuid := public.my_school(); on_demo boolean; dd record; r record; k int := 0; pick text; nbank int; me uuid := auth.uid();
begin
  select id into demo from schools where hidden and name = 'Rally University';
  on_demo := demo is not null and here is not distinct from demo;
  if d <> (now() at time zone 'America/New_York')::date or me is null then return; end if;
  -- off the sample campus this is only for someone who has sample friends
  if not on_demo and not exists (
    select 1 from friendships f join profiles p on p.id = case when f.requester_id = me then f.addressee_id else f.requester_id end
     where f.status = 'accepted' and me in (f.requester_id, f.addressee_id) and p.school_email like 'demo.%' and p.deleted_at is null) then return; end if;
  select q.body, q.kind, q.options into dd from drop_school_days q where q.school_id = here and q.day = d;
  if dd.body is null then select x.body, x.kind, x.options into dd from drop_days x where x.day = d; end if;
  if dd.body is null or dd.kind in ('photo', 'vote') then return; end if;
  -- already done for this person today: four of their sample friends (or four sample people here) have answered
  if (select count(*) from drop_answers a join profiles p on p.id = a.user_id
       where a.day = d and p.school_email like 'demo.%'
         and (on_demo or public.are_friends(me, p.id))) >= 4 then return; end if;
  select count(*) into nbank from drop_sample_answers where prompt = dd.body;
  for r in
    select p.id from profiles p
     where p.school_email like 'demo.%' and p.deleted_at is null
       and (public.are_friends(me, p.id) or (on_demo and p.school_id = demo))
       and not exists (select 1 from drop_answers a where a.day = d and a.user_id = p.id)
     order by public.are_friends(me, p.id) desc, md5(p.id::text || d::text)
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
