-- More going on over the next two weeks: events from the sample clubs, open tasks, and a handful of them on
-- Ethan's calendar (going, saved, one task he's doing) so the profile calendar has something to show.
create or replace function public.seed_more_samples() returns void
language plpgsql security definer set search_path = public as $$
declare
  sch uuid; ppl uuid[]; n int; me uuid; r record; og uuid; ev uuid; tk uuid; k int := 0;
  base text := 'https://rallyu.app/demo/';
  d0 timestamptz := date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';
begin
  select id into sch from public.schools where short_name = 'RPI';
  select array_agg(id order by school_email) into ppl from public.profiles where school_email like 'demo.%';
  n := coalesce(cardinality(ppl), 0);
  if sch is null or n < 10 or exists (select 1 from public.events where title = 'Late night pancakes' and school_id = sch) then return; end if;
  select id into me from public.profiles where lower(school_email) = 'behare2@rpi.edu';

  for r in select * from (values
    ('union',   'Late night pancakes',          'Free pancakes and coffee before finals. Bring a friend.', 1, '22:00', 'Union McNeil Room', 'cheesecake.jpg', 'going'),
    ('board',   'Codenames marathon',           'Teams of four, prizes for the top two.',                  2, '19:00', 'Union 3606',        'peoples.jpg',    'going'),
    ('run',     'Holiday lights 5k',            'Easy group run past the downtown lights. Any pace.',      3, '18:00', 'Union front steps', 'street.jpg',     'saved'),
    ('film',    'Darkroom open night',          'Develop a roll with us. Chemicals and film provided.',    4, '19:30', 'Sage Labs B12',     'sunset.jpg',     null),
    ('chess',   'Blitz tournament',             'Five minute games, swiss pairing. All levels.',           5, '18:30', 'Folsom Library 3',  'tree.jpg',       'going'),
    ('ski',     'Ski swap and wax clinic',      'Buy, sell, trade gear. Free hot wax for your board.',     6, '12:00', 'Armory',            'skitrips.jpg',   'saved'),
    ('gamedev', 'Weekend game jam kickoff',     '48 hours, any engine, teams welcome. Theme drops at 6.',  8, '18:00', 'EMPAC Studio 2',    'jump.jpg',       'going'),
    ('esoc',    'Founders coffee chat',         'Small group chat with a Troy founder. 12 seats.',         9, '10:00', 'Lally 102',         'peoples.jpg',    null),
    ('offbeat', 'Winter show',                  'Our end of semester concert. $5 at the door.',            10, '20:00', 'West Hall Auditorium', 'concert.jpg', 'going'),
    ('outing',  'Sunrise hike at Grafton',      'Vans leave at 5:30am. Hot cider at the top.',             12, '05:30', 'Union front steps', 'river.jpg',      null),
    ('robotics','Robot demo day',               'See the competition bots run. Drive one yourself.',       13, '15:00', 'JEC Atrium',        'jump.jpg',       'saved')
  ) as v(org, title, about, days, at, place, cover, mine) loop
    k := k + 1;
    select id into og from public.orgs where slug = 'demo-' || r.org;
    insert into public.events (school_id, org_id, title, description, starts_at, ends_at, location_name, cover_path, created_by, created_at)
    values (sch, og, r.title, r.about, d0 + (r.days || ' days')::interval + r.at::time, d0 + (r.days || ' days')::interval + r.at::time + interval '2 hours',
            r.place, base || r.cover, coalesce((select created_by from public.orgs where id = og), ppl[1]), now() - ((k % 5) || ' days')::interval)
    returning id into ev;
    insert into public.event_rsvps (event_id, user_id, status)
    select ev, ppl[((g + k * 3) % n) + 1], (case when g % 3 = 0 then 'saved' else 'going' end)::public.rsvp_status from generate_series(1, 4 + (k * 7) % 14) g
    on conflict do nothing;
    if me is not null and r.mine is not null then
      insert into public.event_rsvps (event_id, user_id, status) values (ev, me, r.mine::public.rsvp_status) on conflict do nothing;
    end if;
  end loop;

  -- open tasks (paid ones count as already paid for, since demo people can't pay)
  insert into public.tasks (school_id, poster_id, title, details, kind, pay_cents, reward_text, location_name, from_name, to_name, due_at, est_minutes, paid_held) values
    (sch, ppl[2], 'Help me move a dresser to the 3rd floor', 'Two people ideal, it''s heavy but not huge.', 'service', 2500, null, 'Barton Hall', null, null, d0 + interval '1 day 17 hours', 30, true),
    (sch, ppl[5], 'Grab my Chipotle from the Union', 'Order''s under Priya, stuck in lab.', 'pickup', 600, null, null, 'Union', 'JEC', d0 + interval '0 days 18 hours', 15, true),
    (sch, ppl[8], 'Proofread my cover letter', 'One page, due tomorrow morning.', 'service', 1500, null, 'online', null, null, d0 + interval '1 day 9 hours', 20, true),
    (sch, ppl[11], 'Walk my dog Saturday morning', 'Very good boy. 30 minutes around Prospect Park.', 'service', 0, 'banana bread', 'Prospect Park', null, null, d0 + interval '4 days 10 hours', 30, true),
    (sch, ppl[13], 'Return two books to Folsom', 'They''re on my porch on 15th St.', 'pickup', 500, null, null, '15th St', 'Folsom Library', d0 + interval '2 days 14 hours', 20, true),
    (sch, ppl[16], 'Photograph our club event', 'Two hours, need 30 edited photos.', 'service', 4000, null, 'EMPAC', null, null, d0 + interval '9 days 19 hours', 120, true);

  -- one he's doing, so a task shows on his calendar too
  if me is not null then
    insert into public.tasks (school_id, poster_id, title, details, kind, pay_cents, location_name, due_at, est_minutes, paid_held, status, claimer_id, step)
    values (sch, ppl[7], 'Set up chairs for the winter show', 'Forty chairs in rows, before 7.', 'service', 2000, 'West Hall Auditorium', d0 + interval '10 days 18 hours', 45, true, 'claimed', me, 1)
    returning id into tk;
  end if;
end $$;
revoke all on function public.seed_more_samples() from public, anon, authenticated;
select public.seed_more_samples();

-- the newest demo tasks show on the feed; make sure older paid demo tasks aren't stuck waiting on a payment
update public.tasks set paid_held = true
 where not paid_held and status = 'open' and poster_id in (select id from public.profiles where school_email like 'demo.%');
