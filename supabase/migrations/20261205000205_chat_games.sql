-- Games in chats. Connect four and tic tac toe against one person in a chat: a message starts the game and is the
-- board; each move updates it; the chat list shows when it's your turn. And the goose race for a plan's chat: everyone
-- who's in sends their goose running once, and whoever's goose runs the shortest loses: they pick the place (or do
-- whatever the starter typed as the stake).
-- Moves go through game_move / goose_run only. The board message carries {type: 'game', game_id, v}; v goes up on each
-- move so everyone in the chat sees the new board straight away.

create table if not exists public.chat_games (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  message_id uuid unique references public.messages(id) on delete cascade,
  kind text not null check (kind in ('connect4', 'tictactoe', 'goose')),
  started_by uuid not null references public.profiles(id) on delete cascade,
  players uuid[] not null,                -- connect four and tic tac toe: [starter, opponent]; the goose race: whoever has run
  board text not null default '',         -- connect four: 42 cells row by row from the top; tic tac toe: 9; '.' empty, '1' or '2'
  runs jsonb not null default '{}',       -- the goose race: { user id: distance }
  turn uuid,
  winner uuid,
  loser uuid,
  draw boolean not null default false,
  stake text check (char_length(stake) <= 80),
  plan_id uuid references public.plans(id) on delete set null,
  moves int not null default 0,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());
alter table public.chat_games enable row level security;
create index if not exists chat_games_turn on public.chat_games (turn) where finished_at is null;

create or replace function public.notif_group(k text) returns text language sql immutable as $$
  select case
    when k in ('message', 'mention', 'thread_reply', 'ask', 'game') then 'messages'
    when k in ('friend', 'friend_request', 'friend_accepted') then 'friends'
    when k in ('event', 'event_update', 'comment', 'vote', 'free_food', 'guest', 'remind', 'going') then 'events'
    when k in ('org', 'org_invite', 'org_joined', 'org_approved', 'officer', 'election', 'rush', 'board', 'news', 'team', 'ra', 'incoming', 'dues') then 'orgs'
    when k in ('task', 'task_paid', 'task_review', 'task_claimed', 'booking', 'listing', 'money') then 'tasks'
    when k in ('potw', 'drop', 'quest', 'deal') then 'fun'
    else 'system' end
$$;

create or replace function public.game_label(k text) returns text language sql immutable as $$
  select case k when 'connect4' then 'connect four' when 'tictactoe' then 'tic tac toe' else 'the goose race' end
$$;

/** Who won a board: '1', '2', 'draw', or null while it's still going. */
create or replace function public.game_result(k text, b text) returns text
language plpgsql immutable as $$
declare r int; c int; p text; lines int[][]; l int[];
begin
  if k = 'tictactoe' then
    foreach l slice 1 in array array[[1,2,3],[4,5,6],[7,8,9],[1,4,7],[2,5,8],[3,6,9],[1,5,9],[3,5,7]] loop
      p := substr(b, l[1], 1);
      if p <> '.' and p = substr(b, l[2], 1) and p = substr(b, l[3], 1) then return p; end if;
    end loop;
    return case when position('.' in b) = 0 then 'draw' end;
  end if;
  -- connect four: 6 rows of 7, row 0 at the top
  for r in 0 .. 5 loop for c in 0 .. 6 loop
    p := substr(b, r * 7 + c + 1, 1);
    if p = '.' then continue; end if;
    if c <= 3 and p = substr(b, r * 7 + c + 2, 1) and p = substr(b, r * 7 + c + 3, 1) and p = substr(b, r * 7 + c + 4, 1) then return p; end if;
    if r <= 2 and p = substr(b, (r + 1) * 7 + c + 1, 1) and p = substr(b, (r + 2) * 7 + c + 1, 1) and p = substr(b, (r + 3) * 7 + c + 1, 1) then return p; end if;
    if r <= 2 and c <= 3 and p = substr(b, (r + 1) * 7 + c + 2, 1) and p = substr(b, (r + 2) * 7 + c + 3, 1) and p = substr(b, (r + 3) * 7 + c + 4, 1) then return p; end if;
    if r <= 2 and c >= 3 and p = substr(b, (r + 1) * 7 + c, 1) and p = substr(b, (r + 2) * 7 + c - 1, 1) and p = substr(b, (r + 3) * 7 + c - 2, 1) then return p; end if;
  end loop; end loop;
  return case when position('.' in b) = 0 then 'draw' end;
end $$;

/** Start a game in a chat. Connect four and tic tac toe need someone to play (in a dm, the other person). The goose
 *  race is for a plan's chat; `stake` is what the loser does (blank: picks the place). */
create or replace function public.game_start(t uuid, kind_ text, opponent uuid default null, stake_ text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); th public.threads; g uuid; m uuid; pl uuid; nm text; label text;
begin
  select * into th from threads where id = t;
  if th.id is null or not public.is_thread_member(t) then raise exception 'you''re not in that chat'; end if;
  if th.kind = 'task' or th.class_year is not null or th.home_id is not null or th.kind = 'org_channel' then raise exception 'games are for chats with friends'; end if;
  if (select count(*) from chat_games where started_by = me and created_at > now() - interval '1 hour') >= 10 then raise exception 'that''s a lot of games for one hour'; end if;
  select split_part(full_name, ' ', 1) into nm from profiles where id = me;
  if kind_ in ('connect4', 'tictactoe') then
    if opponent is null and th.kind = 'dm' then select user_id into opponent from thread_members where thread_id = t and user_id <> me limit 1; end if;
    if opponent is null or opponent = me or not public.is_thread_member(t, opponent) then raise exception 'pick someone in this chat to play'; end if;
    if public.is_blocked_between(me, opponent) then raise exception 'you can''t play them'; end if;
    insert into chat_games (thread_id, kind, started_by, players, board, turn)
    values (t, kind_, me, array[me, opponent], repeat('.', case when kind_ = 'connect4' then 42 else 9 end), opponent) returning id into g;
    label := nm || ' started ' || public.game_label(kind_) || ' with ' || (select split_part(full_name, ' ', 1) from profiles where id = opponent);
  elsif kind_ = 'goose' then
    select id into pl from plans where thread_id = t and cancelled_at is null order by at desc limit 1;
    if pl is null then raise exception 'the goose race is for a plan''s chat'; end if;
    if exists (select 1 from chat_games where thread_id = t and kind = 'goose' and finished_at is null) then raise exception 'there''s already a race going in here'; end if;
    insert into chat_games (thread_id, kind, started_by, players, plan_id, stake)
    values (t, 'goose', me, '{}', pl, nullif(btrim(coalesce(stake_, '')), '')) returning id into g;
    label := nm || ' started a goose race · ' || coalesce('loser ' || nullif(btrim(coalesce(stake_, '')), ''), 'loser picks the place');
  else raise exception 'pick a game';
  end if;
  insert into messages (thread_id, sender_id, kind, body, meta) values (t, me, 'share', label, jsonb_build_object('type', 'game', 'game_id', g, 'v', 0)) returning id into m;
  update chat_games set message_id = m where id = g;
  return g;
end $$;

/** Drop a piece (connect four: a column 0-6) or take a square (tic tac toe: 0-8). */
create or replace function public.game_move(g uuid, cell int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x public.chat_games; mark text; i int; r int; res text; other uuid; nm text;
begin
  select * into x from chat_games where id = g for update;
  if x.id is null or not public.is_thread_member(x.thread_id) then raise exception 'that game isn''t here anymore'; end if;
  if x.kind = 'goose' then raise exception 'send your goose instead'; end if;
  if x.finished_at is not null then raise exception 'that game is over'; end if;
  if x.turn is distinct from me then raise exception 'it''s not your turn'; end if;
  mark := case when me = x.players[1] then '1' else '2' end;
  if x.kind = 'tictactoe' then
    if cell not between 0 and 8 or substr(x.board, cell + 1, 1) <> '.' then raise exception 'pick an empty square'; end if;
    i := cell;
  else
    if cell not between 0 and 6 then raise exception 'pick a column'; end if;
    i := null;
    for r in reverse 5 .. 0 loop if substr(x.board, r * 7 + cell + 1, 1) = '.' then i := r * 7 + cell; exit; end if; end loop;
    if i is null then raise exception 'that column is full'; end if;
  end if;
  x.board := overlay(x.board placing mark from i + 1 for 1);
  res := public.game_result(x.kind, x.board);
  other := case when me = x.players[1] then x.players[2] else x.players[1] end;
  update chat_games set board = x.board, moves = moves + 1, updated_at = now(),
         turn = case when res is null then other end,
         winner = case when res in ('1', '2') then me end, loser = case when res in ('1', '2') then other end,
         draw = coalesce(res = 'draw', false), finished_at = case when res is not null then now() end
   where id = g;
  perform set_config('rally.bypass', 'on', true);
  update messages set meta = meta || jsonb_build_object('v', x.moves + 1) where id = x.message_id;
  select split_part(full_name, ' ', 1) into nm from profiles where id = me;
  if res is null then
    if not exists (select 1 from notifications n where n.user_id = other and n.kind = 'game' and n.link = '/chat/' || x.thread_id and n.read_at is null) then
      perform public.notify(other, 'game', 'your turn against ' || nm, '/chat/' || x.thread_id, public.game_label(x.kind));
    end if;
  else
    perform public.notify(other, 'game', case when res = 'draw' then 'a draw with ' || nm else nm || ' won ' || public.game_label(x.kind) end, '/chat/' || x.thread_id, null);
  end if;
  return jsonb_build_object('board', x.board, 'result', res);
end $$;

/** The goose race: send your goose. Each person runs once; the distance is random. Once everyone who's in on the plan
 *  has run (at least two), or the starter calls it, the shortest run loses. */
create or replace function public.goose_run(g uuid) returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x public.chat_games; d int; going int;
begin
  select * into x from chat_games where id = g for update;
  if x.id is null or x.kind <> 'goose' or not public.is_thread_member(x.thread_id) then raise exception 'that race isn''t here anymore'; end if;
  if x.finished_at is not null then raise exception 'that race is over'; end if;
  if x.runs ? me::text then raise exception 'your goose already ran'; end if;
  d := 10 + floor(random() * 91)::int;
  update chat_games set runs = runs || jsonb_build_object(me::text, d), players = array_append(players, me), moves = moves + 1, updated_at = now() where id = g;
  select count(*) into going from plan_people where plan_id = x.plan_id and status = 'in';
  if (select count(*) from jsonb_object_keys(x.runs || jsonb_build_object(me::text, d))) >= greatest(2, going) then perform public.goose_settle(g); end if;
  perform set_config('rally.bypass', 'on', true);
  update messages set meta = meta || jsonb_build_object('v', x.moves + 1) where id = x.message_id;
  return d;
end $$;

create or replace function public.goose_settle(g uuid) returns void
language plpgsql security definer set search_path = public as $$
declare x public.chat_games; lo uuid; hi uuid; nm text;
begin
  select * into x from chat_games where id = g;
  if x.finished_at is not null then return; end if;
  select (k)::uuid into lo from jsonb_each_text(x.runs) as e(k, v) order by v::int, k limit 1;
  select (k)::uuid into hi from jsonb_each_text(x.runs) as e(k, v) order by v::int desc, k limit 1;
  update chat_games set finished_at = now(), loser = lo, winner = hi where id = g;
  select full_name into nm from profiles where id = lo;
  perform public.system_message(x.thread_id, nm || '''s goose ran the shortest · ' || coalesce(split_part(nm, ' ', 1) || ' ' || x.stake, split_part(nm, ' ', 1) || ' picks the place'));
end $$;

/** The starter ends the race with whoever has run (two or more). */
create or replace function public.goose_finish(g uuid) returns void
language plpgsql security definer set search_path = public as $$
declare x public.chat_games;
begin
  select * into x from chat_games where id = g;
  if x.id is null or x.started_by is distinct from auth.uid() then raise exception 'only whoever started it can call it'; end if;
  if (select count(*) from jsonb_object_keys(x.runs)) < 2 then raise exception 'at least two geese have to run'; end if;
  perform public.goose_settle(g);
  perform set_config('rally.bypass', 'on', true);
  update messages set meta = meta || jsonb_build_object('v', x.moves + 100) where id = x.message_id;
end $$;

/** One game, for the board in the chat. */
create or replace function public.game_get(g uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', x.id, 'kind', x.kind, 'board', x.board, 'turn', x.turn, 'winner', x.winner, 'loser', x.loser, 'draw', x.draw, 'stake', x.stake,
    'finished', x.finished_at is not null, 'started_by', x.started_by, 'moves', x.moves,
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'run', (x.runs ->> p.id::text)::int) order by array_position(x.players, p.id)), '[]'::jsonb)
                  from profiles p where p.id = any (x.players)),
    'going', (select count(*) from plan_people where plan_id = x.plan_id and status = 'in'))
  from chat_games x where x.id = g and public.is_thread_member(x.thread_id)
$$;

/** Chats where a game is waiting on my move, for the chat list. */
create or replace function public.games_my_turn() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(distinct thread_id), '[]'::jsonb) from chat_games where finished_at is null and turn = auth.uid() and updated_at > now() - interval '14 days'
$$;

revoke execute on function public.goose_settle(uuid) from anon, public, authenticated;
revoke execute on function public.game_start(uuid, text, uuid, text), public.game_move(uuid, int), public.goose_run(uuid), public.goose_finish(uuid), public.game_get(uuid), public.games_my_turn() from anon, public;
grant execute on function public.game_start(uuid, text, uuid, text), public.game_move(uuid, int), public.goose_run(uuid), public.goose_finish(uuid), public.game_get(uuid), public.games_my_turn() to authenticated;
