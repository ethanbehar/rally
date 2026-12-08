-- "Download my data" covers what was added in December: plans, asks, regular spots, shoutouts and hearts, borrow and
-- lend, album photos, drawings, traditions, daily drop answers, egg hunt finds, and whether a phone number was added
-- (Rally keeps only a one-way code of it). Games in chats and the ride you pick for your profile are added by their own
-- migrations. Deleting an account already removes all of these: each references the profile with on delete cascade.

CREATE OR REPLACE FUNCTION public.export_my_data()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  return jsonb_build_object(
    'made_at', now(),
    'about', 'everything rally holds that you made or that is about you. questions: hello@rallyu.app',
    'profile', (select to_jsonb(p) - 'view_school_id' from profiles p where p.id = me),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('with', case when f.requester_id = me then f.addressee_id else f.requester_id end, 'status', f.status, 'since', f.created_at)) from friendships f where me in (f.requester_id, f.addressee_id)), '[]'::jsonb),
    'blocked', coalesce((select jsonb_agg(b.blocked_id) from blocks b where b.blocker_id = me), '[]'::jsonb),
    'orgs', coalesce((select jsonb_agg(jsonb_build_object('org', o.name, 'role', m.role, 'title', m.title, 'status', m.status)) from org_members m join orgs o on o.id = m.org_id where m.user_id = me), '[]'::jsonb),
    'events_you_made', coalesce((select jsonb_agg(to_jsonb(e)) from events e where e.created_by = me), '[]'::jsonb),
    'events_you_saved', coalesce((select jsonb_agg(jsonb_build_object('event', e.title, 'starts_at', e.starts_at, 'status', r.status)) from event_rsvps r join events e on e.id = r.event_id where r.user_id = me), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(to_jsonb(p)) from posts p where p.author_id = me), '[]'::jsonb),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from comments c where c.author_id = me), '[]'::jsonb),
    'pins', coalesce((select jsonb_agg(to_jsonb(p)) from pins p where p.author_id = me), '[]'::jsonb),
    'tasks_you_posted', coalesce((select jsonb_agg(to_jsonb(t) - 'payment_intent_id') from tasks t where t.poster_id = me), '[]'::jsonb),
    'tasks_you_did', coalesce((select jsonb_agg(jsonb_build_object('title', t.title, 'status', t.status, 'claimed_at', t.claimed_at)) from tasks t where t.claimer_id = me), '[]'::jsonb),
    'money', coalesce((select jsonb_agg(to_jsonb(l)) from ledger_entries l where l.user_id = me), '[]'::jsonb),
    'my_list', coalesce((select jsonb_agg(to_jsonb(b)) from bucket_items b where b.user_id = me), '[]'::jsonb),
    'messages_you_sent', coalesce((select jsonb_agg(x) from (select jsonb_build_object('at', m.created_at, 'chat', m.thread_id, 'text', m.body) x from messages m where m.sender_id = me and m.deleted_at is null order by m.created_at desc limit 5000) q), '[]'::jsonb),
    'plans_you_made', coalesce((select jsonb_agg(jsonb_build_object('what', pl.what, 'place', pl.place, 'at', pl.at, 'cancelled', pl.cancelled_at is not null)) from plans pl where pl.host_id = me), '[]'::jsonb),
    'plans_you_were_asked_to', coalesce((select jsonb_agg(jsonb_build_object('what', pl.what, 'at', pl.at, 'your_answer', pp.status)) from plan_people pp join plans pl on pl.id = pp.plan_id where pp.user_id = me and pl.host_id <> me), '[]'::jsonb),
    'asks_you_made', coalesce((select jsonb_agg(jsonb_build_object('at', k.created_at, 'ends_at', k.ends_at, 'text', m.body)) from chat_asks k join messages m on m.id = k.message_id where k.asker_id = me), '[]'::jsonb),
    'asks_you_answered', coalesce((select jsonb_agg(jsonb_build_object('at', x.at, 'answer', x.answer)) from chat_ask_answers x where x.user_id = me), '[]'::jsonb),
    'regular_spots', coalesce((select jsonb_agg(jsonb_build_object('place', r.place, 'since', r.created_at)) from regular_spots r where r.user_id = me), '[]'::jsonb),
    'shoutouts_you_wrote', coalesce((select jsonb_agg(jsonb_build_object('to', s.to_name, 'where', s.to_where, 'text', s.body, 'at', s.created_at)) from shoutouts s where s.from_id = me), '[]'::jsonb),
    'shoutouts_you_hearted', coalesce((select jsonb_agg(h.shoutout_id) from shoutout_hearts h where h.user_id = me), '[]'::jsonb),
    'borrow_and_lend', coalesce((select jsonb_agg(jsonb_build_object('kind', b.kind, 'what', b.what, 'note', b.note, 'at', b.created_at)) from borrows b where b.user_id = me), '[]'::jsonb),
    'album_photos', coalesce((select jsonb_agg(jsonb_build_object('album', mo.title, 'photo', ph.image_path, 'caption', ph.caption, 'at', ph.created_at)) from moment_photos ph join moments mo on mo.id = ph.moment_id where ph.user_id = me), '[]'::jsonb),
    'drawings', coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'sticker', d.sticker, 'status', d.status, 'at', d.created_at)) from drawings d where d.user_id = me), '[]'::jsonb),
    'traditions_done', coalesce((select jsonb_agg(jsonb_build_object('tradition', tr.title, 'at', td.at)) from tradition_done td join traditions tr on tr.id = td.tradition_id where td.user_id = me), '[]'::jsonb),
    'daily_drop_answers', coalesce((select jsonb_agg(jsonb_build_object('day', a.day, 'answer', a.body)) from drop_answers a where a.user_id = me), '[]'::jsonb),
    'golden_eggs_found', coalesce((select jsonb_agg(jsonb_build_object('hunt', h.title, 'egg', e.position, 'at', f.at)) from hunt_finds f join hunt_eggs e on e.id = f.egg_id join egg_hunts h on h.id = e.hunt_id where f.user_id = me), '[]'::jsonb),
    'hidden_goose_found', coalesce((select jsonb_agg(jsonb_build_object('egg', g.egg, 'at', g.at)) from eggs_found g where g.user_id = me), '[]'::jsonb),
    'phone_number', case when exists (select 1 from phone_hashes ph where ph.user_id = me) then 'added (rally keeps only a one-way code made from it, not the number)' else 'not added' end,
    'location', (select to_jsonb(l) from user_locations l where l.user_id = me),
    'notifications', coalesce((select jsonb_agg(x) from (select jsonb_build_object('at', n.created_at, 'kind', n.kind, 'title', n.title) x from notifications n where n.user_id = me order by n.created_at desc limit 500) q), '[]'::jsonb)
  );
end $function$;
