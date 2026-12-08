-- The duck's voice in notifications: the plain fact, then a one-to-three-word shrug. ("Maya is going to trivia night.
-- just saying.") And duck stickers in chats ([[duck:same]]) read as their words in notifications, not as code.

/** What a sticker says, for notifications: [[duck:same]] → "same", [[on my way]] → "on my way". Other text as it is. */
create or replace function public.sticker_text(body text) returns text
language sql immutable as $$
  select case
    when body ~ '^\[\[duck:[a-z0-9]{1,12}\]\]$' then coalesce((select v from (values ('no', 'no'), ('same', 'same'), ('omw', 'omw. slowly.'), ('busy', 'can''t. busy.'), ('8am', '8am. why.'),
        ('finals', 'finals. help.'), ('maybe', 'see you there. maybe.'), ('cool', 'wow. cool.'), ('coming', 'who''s coming?'), ('food', 'free food??')) s(k, v)
        where k = substring(body from '^\[\[duck:([a-z0-9]{1,12})\]\]$')), 'sent a sticker')
    when body ~ '^\[\[[^\]]{1,24}\]\]$' then substring(body from '^\[\[([^\]]{1,24})\]\]$')
    else body end
$$;

do $$
declare def text;
begin
  -- messages: a sticker reads as its words
  def := pg_get_functiondef('public.notify_message()'::regprocedure);
  if position('else public.mention_text(new.body) end' in def) = 0 then raise exception 'notify_message: text line not found'; end if;
  execute replace(def, 'else public.mention_text(new.body) end', 'else public.sticker_text(public.mention_text(new.body)) end');

  -- a friend is going (and if a few are, how many)
  def := pg_get_functiondef('public.friend_going_nudge()'::regprocedure);
  if position('who || '' is going to '' || e.title' in def) = 0 then raise exception 'friend_going_nudge: title not found'; end if;
  execute replace(def, 'who || '' is going to '' || e.title',
    'case when (select count(*) from event_rsvps x join friendships ff on ff.status = ''accepted'' and f in (ff.requester_id, ff.addressee_id) and x.user_id = case when ff.requester_id = f then ff.addressee_id else ff.requester_id end where x.event_id = e.id and x.status = ''going'') >= 3
       then (select count(*) from event_rsvps x join friendships ff on ff.status = ''accepted'' and f in (ff.requester_id, ff.addressee_id) and x.user_id = case when ff.requester_id = f then ff.addressee_id else ff.requester_id end where x.event_id = e.id and x.status = ''going'')::text || '' friends are going to '' || e.title || ''. just saying.''
       else who || '' is going to '' || e.title || ''. just saying.'' end');

  -- the hour-before reminder for something you said you'd go to
  def := pg_get_functiondef('public.events_remind()'::regprocedure);
  if position('r.title || '' starts at '' || replace(lower(to_char(r.starts_at at time zone ''America/New_York'', ''FMHH12:MIam'')), '':00'', '''')' in def) = 0 then raise exception 'events_remind: title not found'; end if;
  execute replace(def, 'r.title || '' starts at '' || replace(lower(to_char(r.starts_at at time zone ''America/New_York'', ''FMHH12:MIam'')), '':00'', '''')',
                       'r.title || '' starts at '' || replace(lower(to_char(r.starts_at at time zone ''America/New_York'', ''FMHH12:MIam'')), '':00'', '''') || ''. you said you''''d go.''');

  -- an org you're in posted to its board
  def := pg_get_functiondef('public.post_to_board(uuid,text,text,text,text[],jsonb)'::regprocedure);
  if position('org.name || '' posted to the board''' in def) = 0 then raise exception 'post_to_board: title not found'; end if;
  execute replace(def, 'org.name || '' posted to the board''', 'org.name || '' posted. you''''ll want to see this. probably.''');

  -- paid for a task
  def := pg_get_functiondef('public.complete_task_internal(uuid,boolean)'::regprocedure);
  if position('''+$'' || (tk.pay_cents / 100.0)::numeric(10,2) || '' added to your balance''' in def) = 0 then raise exception 'complete_task_internal: title not found'; end if;
  execute replace(def, '''+$'' || (tk.pay_cents / 100.0)::numeric(10,2) || '' added to your balance''',
    '''$'' || case when tk.pay_cents % 100 = 0 then (tk.pay_cents / 100)::text else (tk.pay_cents / 100.0)::numeric(10,2)::text end || '' earned. look at you.''');
end $$;

-- the lines on empty pages: if the team's saved list is still the built-in one, it becomes the new built-in one
do $$
begin
  if exists (select 1 from public.goose_quotes)
     and not exists (select 1 from public.goose_quotes where body not in ('if a duck can fly, so can you', 'quack if you showed up today', 'nobody ever regretted going to the thing',
       'the group chat won''t plan itself', 'one small plan beats ten big ideas', 'go where the free food is', 'you miss every event you don''t save',
       'bring a friend. ducks fly in a v for a reason', 'today is a good day to say hi first', 'a little chaos is how the best nights start',
       'even ducks take the scenic route', 'be the one who makes the plan')) then
    delete from public.goose_quotes;
    insert into public.goose_quotes (body, pos) values
      ('that''s everything. go outside.', 1), ('all caught up. impressive.', 2), ('the group chat won''t plan itself. just saying.', 3),
      ('free food exists somewhere. probably.', 4), ('one plan beats ten ideas. allegedly.', 5), ('you could go to the thing. or not.', 6),
      ('nobody regrets going. mostly.', 7), ('say hi first. no pressure.', 8), ('someone saved you a seat. maybe.', 9), ('it''s quiet out there. suspiciously.', 10);
  end if;
end $$;

-- the sample campus's free-food notification, in the duck's voice
update public.notifications set title = 'free food at the union. you''re welcome.' where kind = 'free_food' and title = 'free food nearby';
do $$
declare def text;
begin
  def := pg_get_functiondef('public.sample_notifications_on_start()'::regprocedure);
  if position('''free food nearby''' in def) > 0 then execute replace(def, '''free food nearby''', '''free food at the union. you''''re welcome.'''); end if;
exception when undefined_function then null;
end $$;
