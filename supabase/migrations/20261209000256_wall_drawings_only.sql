-- The wall is drawings only. Older picked stickers (your photo or the duck on a ride) stop counting toward the wall's
-- number, and someone whose mark was a sticker is asked to draw one, like someone who hasn't added one yet. Their
-- sticker rows stay; the app no longer shows them.
create or replace function public.home_look() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'banners', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'path', b.image_path, 'credit', b.credit) order by b.position, b.created_at), '[]'::jsonb) from school_banners b where b.school_id = public.my_school() and b.active),
    'ride', (select goose_ride from schools where id = public.my_school()),
    'art', (select coalesce(jsonb_object_agg(a.key, a.image_path), '{}'::jsonb) from app_art a),
    'week', (select to_jsonb(w) from (
       select dw.id, dw.prompt, dw.blurb, dw.scene, dw.opens_at, dw.closes_at, dw.banner_from, dw.banner_until,
              (now() between dw.opens_at and dw.closes_at) as open, (now() between dw.banner_from and dw.banner_until) as showing,
              (select count(*)::int from drawings d where d.week_id = dw.id and d.school_id = public.my_school() and d.status = 'approved') as n,
              (select d.status from drawings d where d.week_id = dw.id and d.user_id = auth.uid()) as mine
         from draw_weeks dw
        where dw.live and (dw.school_id is null or dw.school_id = public.my_school())
          and now() between least(dw.opens_at, dw.banner_from) and greatest(dw.closes_at, dw.banner_until)
        order by dw.opens_at desc limit 1) w),
    'wall', (select d.status from drawings d where d.week_id is null and d.user_id = auth.uid() and d.kind <> 'sticker'),
    'wall_n', (select count(*)::int from drawings d where d.week_id is null and d.school_id = public.my_school() and d.status = 'approved' and d.kind <> 'sticker'),
    -- a head-count milestone the school reached in the last few days: home marks it once with the fireworks
    'party', (select jsonb_build_object('key', m.key, 'goal', m.goal, 'reached_at', st.reached_at)
                from school_milestone_state st join school_milestones m on m.key = st.key
               where st.school_id = public.my_school() and m.kind = 'members' and m.goal >= 50 and st.reached_at > now() - interval '5 days'
               order by st.reached_at desc limit 1))
$$;
