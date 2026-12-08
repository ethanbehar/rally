-- The golden goose egg hunt. The team hides QR stickers of golden eggs around a campus. Scanning one opens
-- /egg/<code> and unlocks a piece of the picture; the first student to find them all wins the prize.
--   egg_hunts   one hunt (a school has at most one live at a time)
--   hunt_eggs   the stickers: an unguessable code, a note only the team sees saying where it is, the piece it unlocks
--   hunt_finds  who has scanned which
--   hunt_misses wrong codes, so they can't be guessed by trying lots
-- Students never see codes or hiding places. Nothing here makes a hunt anywhere: the team makes each one by hand.
-- (The hidden in-app goose, eggs_found in migration 190, is separate and unchanged.)

create table if not exists public.egg_hunts (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id) on delete cascade,
  title      text not null check (char_length(title) between 2 and 60),
  prize      text not null check (char_length(prize) between 2 and 120),
  blurb      text check (char_length(blurb) <= 240),
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz,
  live       boolean not null default false,
  winner_id  uuid references public.profiles (id) on delete set null,
  won_at     timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists egg_hunts_one_live on public.egg_hunts (school_id) where live;
create table if not exists public.hunt_eggs (
  id         uuid primary key default gen_random_uuid(),
  hunt_id    uuid not null references public.egg_hunts (id) on delete cascade,
  code       text not null unique check (code ~ '^[A-Za-z0-9]{8,16}$'),
  label      text check (char_length(label) <= 120),
  position   int not null,
  created_at timestamptz not null default now()
);
create index if not exists hunt_eggs_hunt on public.hunt_eggs (hunt_id, position);
create table if not exists public.hunt_finds (
  egg_id  uuid not null references public.hunt_eggs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  at      timestamptz not null default clock_timestamp(),
  primary key (egg_id, user_id)
);
create index if not exists hunt_finds_user on public.hunt_finds (user_id);
create table if not exists public.hunt_misses (
  user_id uuid not null references public.profiles (id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists hunt_misses_user on public.hunt_misses (user_id, at);
alter table public.egg_hunts enable row level security;
alter table public.hunt_eggs enable row level security;
alter table public.hunt_finds enable row level security;
alter table public.hunt_misses enable row level security;

-- ---------- inside helpers (not callable from the app) ----------

/** Ten letters and digits nobody could guess, without the ones that look alike. */
create or replace function public.hunt_code() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare abc constant text := 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; b bytea; c text; i int;
begin
  loop
    b := gen_random_bytes(10); c := '';
    for i in 0 .. 9 loop c := c || substr(abc, 1 + get_byte(b, i) % length(abc), 1); end loop;
    exit when not exists (select 1 from hunt_eggs where code = c);
  end loop;
  return c;
end $$;

/** Everyone hunting, with how many they have and when they got their latest. The Rally team can scan stickers to
 *  test them, but they are never counted, placed or made the winner. */
create or replace function public.hunt_counts(h uuid) returns table (user_id uuid, n int, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  select f.user_id, count(*)::int, max(f.at)
    from hunt_finds f join hunt_eggs e on e.id = f.egg_id
   where e.hunt_id = h and not exists (select 1 from admins a where a.user_id = f.user_id)
   group by f.user_id
$$;

/** Where someone finished (1 = first), or null if they haven't found them all. */
create or replace function public.hunt_place(h uuid, u uuid) returns int
language sql stable security definer set search_path = public as $$
  with tot as (select count(*)::int as t from hunt_eggs where hunt_id = h),
       fin as (select c.user_id, row_number() over (order by c.last_at, c.user_id)::int as place from hunt_counts(h) c, tot where tot.t > 0 and c.n = tot.t)
  select place from fin where user_id = u
$$;

/** If nobody has won yet and someone now has every egg, the earliest of them is the winner, and the team is told. */
create or replace function public.hunt_settle(h uuid) returns void
language plpgsql security definer set search_path = public as $$
declare hu egg_hunts; w uuid; at_ timestamptz; tot int; nm text; sch text;
begin
  select * into hu from egg_hunts where id = h for update;
  if hu.id is null or hu.won_at is not null then return; end if;
  select count(*) into tot from hunt_eggs where hunt_id = h;
  if tot = 0 then return; end if;
  select c.user_id, c.last_at into w, at_ from hunt_counts(h) c where c.n = tot order by c.last_at, c.user_id limit 1;
  if w is null then return; end if;
  update egg_hunts set winner_id = w, won_at = at_ where id = h;
  select full_name into nm from profiles where id = w;
  select coalesce(short_name, name) into sch from schools where id = hu.school_id;
  insert into admin_alerts (kind, school_id, title, body)
  values ('hunt', hu.school_id, coalesce(nullif(nm, ''), 'someone') || ' found every golden egg at ' || coalesce(sch, 'their school'),
          'first to finish "' || hu.title || '" · the prize is ' || hu.prize || ' · get in touch to hand it over');
end $$;
revoke execute on function public.hunt_code(), public.hunt_counts(uuid), public.hunt_place(uuid, uuid), public.hunt_settle(uuid) from anon, public, authenticated;

-- ---------- for students ----------

/** The hunt that's on at my school right now, and how I'm doing. Never a code or a hiding place. */
create or replace function public.hunt_now() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); s uuid := public.my_school(); hu egg_hunts; tot int; mine int[]; team boolean;
begin
  if me is null or s is null then return null; end if;
  select * into hu from egg_hunts where school_id = s and live and starts_at <= now() and (ends_at is null or ends_at > now());
  if hu.id is null then return null; end if;
  select count(*) into tot from hunt_eggs where hunt_id = hu.id;
  select coalesce(array_agg(e.position order by e.position), '{}') into mine from hunt_finds f join hunt_eggs e on e.id = f.egg_id where e.hunt_id = hu.id and f.user_id = me;
  team := exists (select 1 from admins where user_id = me);
  return jsonb_build_object(
    'id', hu.id, 'title', hu.title, 'prize', hu.prize, 'blurb', hu.blurb, 'ends_at', hu.ends_at,
    'total', tot, 'found', to_jsonb(mine),
    'hunters', (select count(*) from hunt_counts(hu.id)),
    'done', tot > 0 and cardinality(mine) = tot,
    'place', public.hunt_place(hu.id, me),
    'won', hu.won_at is not null,
    'i_won', hu.winner_id is not null and hu.winner_id = me,
    'winner_name', case when hu.won_at is not null then coalesce((select nullif(split_part(full_name, ' ', 1), '') from profiles where id = hu.winner_id), 'someone') end,
    'team', team);
end $$;

/** Scanned a sticker. Records it once and says what happened. A code that isn't an egg in a hunt that's on at my
 *  school comes back as ok = false (rather than an error, so wrong guesses can be counted and slowed down). */
create or replace function public.hunt_scan(code_ text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s uuid := public.my_school(); eg hunt_eggs; hu egg_hunts; fresh boolean := false; tot int; mine int[]; done boolean; pl int;
begin
  if me is null then raise exception 'sign in first'; end if;
  if (select count(*) from hunt_misses where user_id = me and at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('ok', false, 'why', 'slow');
  end if;
  select * into eg from hunt_eggs where code = btrim(coalesce(code_, ''));
  if eg.id is null then
    insert into hunt_misses (user_id) values (me);
    return jsonb_build_object('ok', false, 'why', 'none');
  end if;
  select * into hu from egg_hunts where id = eg.hunt_id;
  if s is null or hu.school_id <> s or not hu.live or hu.starts_at > now() then return jsonb_build_object('ok', false, 'why', 'none'); end if;
  if hu.ends_at is not null and hu.ends_at <= now() then return jsonb_build_object('ok', false, 'why', 'over'); end if;
  -- one scan at a time per hunt, so two people finishing in the same second can't both be first
  perform pg_advisory_xact_lock(hashtext('hunt:' || hu.id::text));
  insert into hunt_finds (egg_id, user_id) values (eg.id, me) on conflict do nothing;
  fresh := found;
  select count(*) into tot from hunt_eggs where hunt_id = hu.id;
  select coalesce(array_agg(e.position order by e.position), '{}') into mine from hunt_finds f join hunt_eggs e on e.id = f.egg_id where e.hunt_id = hu.id and f.user_id = me;
  done := cardinality(mine) = tot;
  if done then perform public.hunt_settle(hu.id); select * into hu from egg_hunts where id = hu.id; pl := public.hunt_place(hu.id, me); end if;
  return jsonb_build_object(
    'ok', true, 'first', fresh, 'piece', eg.position, 'mine', cardinality(mine), 'total', tot, 'found', to_jsonb(mine),
    'title', hu.title, 'prize', hu.prize, 'done', done, 'place', pl,
    'i_won', done and hu.winner_id is not null and hu.winner_id = me,
    'winner_name', case when hu.won_at is not null then coalesce((select nullif(split_part(full_name, ' ', 1), '') from profiles where id = hu.winner_id), 'someone') end,
    'team', exists (select 1 from admins where user_id = me));
end $$;

-- ---------- for the team ----------

/** Every hunt at the school I'm looking at, newest first, with its eggs, their codes and how many found each. */
create or replace function public.hunt_admin_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s uuid := public.my_school();
begin
  if not public.is_admin() then raise exception 'team only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', h.id, 'title', h.title, 'prize', h.prize, 'blurb', h.blurb, 'starts_at', h.starts_at, 'ends_at', h.ends_at, 'live', h.live,
      'won_at', h.won_at, 'winner_id', h.winner_id, 'winner_name', (select full_name from profiles where id = h.winner_id),
      'hunters', (select count(*) from hunt_counts(h.id)),
      'eggs', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'code', e.code, 'label', e.label, 'position', e.position,
                  'finds', (select count(*) from hunt_finds f where f.egg_id = e.id and not exists (select 1 from admins a where a.user_id = f.user_id))) order by e.position)
                from hunt_eggs e where e.hunt_id = h.id), '[]'::jsonb)) order by h.created_at desc)
    from egg_hunts h where h.school_id = s), '[]'::jsonb);
end $$;

/** Make a hunt, or change one: w = { id?, title, prize, blurb?, starts_at?, ends_at? }. A new one starts as a draft. */
create or replace function public.hunt_save(w jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare s uuid := public.my_school(); h uuid := nullif(w ->> 'id', '')::uuid;
  t text := btrim(coalesce(w ->> 'title', '')); p text := btrim(coalesce(w ->> 'prize', '')); b text := nullif(btrim(coalesce(w ->> 'blurb', '')), '');
  st timestamptz := coalesce(nullif(w ->> 'starts_at', '')::timestamptz, now()); en timestamptz := nullif(w ->> 'ends_at', '')::timestamptz;
begin
  if not public.is_admin() then raise exception 'team only'; end if;
  if s is null then raise exception 'pick a school first'; end if;
  if char_length(t) < 2 then raise exception 'give it a title'; end if;
  if char_length(p) < 2 then raise exception 'say what the prize is'; end if;
  if en is not null and en <= st then raise exception 'it has to end after it starts'; end if;
  if h is null then
    insert into egg_hunts (school_id, title, prize, blurb, starts_at, ends_at, created_by) values (s, t, p, b, st, en, auth.uid()) returning id into h;
  else
    update egg_hunts set title = t, prize = p, blurb = b, starts_at = st, ends_at = en where id = h and school_id = s;
    if not found then raise exception 'that hunt isn''t at this school'; end if;
  end if;
  return h;
end $$;

/** Add a sticker. `label_` is the team's own note about where it's hidden. */
create or replace function public.hunt_egg_add(h uuid, label_ text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare hu egg_hunts; e hunt_eggs;
begin
  if not public.is_admin() then raise exception 'team only'; end if;
  select * into hu from egg_hunts where id = h and school_id = public.my_school() for update;
  if hu.id is null then raise exception 'that hunt isn''t at this school'; end if;
  if hu.won_at is not null then raise exception 'someone has already won this one · start a new hunt for more eggs'; end if;
  if (select count(*) from hunt_eggs where hunt_id = h) >= 40 then raise exception 'that''s plenty of eggs for one hunt'; end if;
  insert into hunt_eggs (hunt_id, code, label, position)
  values (h, public.hunt_code(), nullif(btrim(coalesce(label_, '')), ''), (select coalesce(max(position), 0) + 1 from hunt_eggs where hunt_id = h)) returning * into e;
  return jsonb_build_object('id', e.id, 'code', e.code, 'label', e.label, 'position', e.position, 'finds', 0);
end $$;

create or replace function public.hunt_egg_label(e uuid, label_ text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'team only'; end if;
  update hunt_eggs x set label = nullif(btrim(coalesce(label_, '')), '') from egg_hunts h where x.id = e and h.id = x.hunt_id and h.school_id = public.my_school();
  if not found then raise exception 'that egg isn''t at this school'; end if;
end $$;

/** Take a sticker out (it was torn down, say). The pieces are renumbered; a live hunt keeps at least three. */
create or replace function public.hunt_egg_remove(e uuid) returns void
language plpgsql security definer set search_path = public as $$
declare hu egg_hunts;
begin
  if not public.is_admin() then raise exception 'team only'; end if;
  select h.* into hu from egg_hunts h join hunt_eggs x on x.hunt_id = h.id where x.id = e and h.school_id = public.my_school();
  if hu.id is null then raise exception 'that egg isn''t at this school'; end if;
  perform pg_advisory_xact_lock(hashtext('hunt:' || hu.id::text));
  if hu.live and (select count(*) from hunt_eggs where hunt_id = hu.id) <= 3 then raise exception 'a live hunt needs at least three eggs'; end if;
  delete from hunt_eggs where id = e;
  update hunt_eggs x set position = r.n from (select id, row_number() over (order by position, created_at)::int as n from hunt_eggs where hunt_id = hu.id) r where x.id = r.id and x.position <> r.n;
  -- with one fewer to find, someone may already have them all
  if hu.live then perform public.hunt_settle(hu.id); end if;
end $$;

/** Turn a hunt on or off. One live hunt per school; it needs at least three eggs. */
create or replace function public.hunt_set_live(h uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
declare hu egg_hunts;
begin
  if not public.is_admin() then raise exception 'team only'; end if;
  select * into hu from egg_hunts where id = h and school_id = public.my_school() for update;
  if hu.id is null then raise exception 'that hunt isn''t at this school'; end if;
  if on_ then
    if (select count(*) from hunt_eggs where hunt_id = h) < 3 then raise exception 'add at least three eggs first'; end if;
    if hu.ends_at is not null and hu.ends_at <= now() then raise exception 'its end date has passed · change that first'; end if;
    if exists (select 1 from egg_hunts where school_id = hu.school_id and live and id <> h) then raise exception 'another hunt is live at this school · end that one first'; end if;
  end if;
  update egg_hunts set live = coalesce(on_, false) where id = h;
end $$;

/** Who has found how many, most first; for people who finished, where they placed. */
create or replace function public.hunt_standings(h uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare tot int;
begin
  if not public.is_admin() then raise exception 'team only'; end if;
  if not exists (select 1 from egg_hunts where id = h and school_id = public.my_school()) then raise exception 'that hunt isn''t at this school'; end if;
  select count(*) into tot from hunt_eggs where hunt_id = h;
  return coalesce((select jsonb_agg(x.j order by x.n desc, x.last_at, x.user_id) from (
      select c.user_id, c.n, c.last_at, jsonb_build_object('user_id', c.user_id, 'full_name', p.full_name, 'avatar_path', p.avatar_path, 'n', c.n, 'last_at', c.last_at,
        'done', tot > 0 and c.n = tot, 'place', public.hunt_place(h, c.user_id), 'winner', (select winner_id from egg_hunts where id = h) = c.user_id) as j
      from hunt_counts(h) c join profiles p on p.id = c.user_id order by c.n desc, c.last_at limit 200) x), '[]'::jsonb);
end $$;

/** Delete a hunt that isn't live, with its eggs and everyone's finds. */
create or replace function public.hunt_delete(h uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'team only'; end if;
  if exists (select 1 from egg_hunts where id = h and live) then raise exception 'end it first'; end if;
  delete from egg_hunts where id = h and school_id = public.my_school();
  if not found then raise exception 'that hunt isn''t at this school'; end if;
end $$;

revoke execute on function public.hunt_now(), public.hunt_scan(text), public.hunt_admin_list(), public.hunt_save(jsonb), public.hunt_egg_add(uuid, text),
  public.hunt_egg_label(uuid, text), public.hunt_egg_remove(uuid), public.hunt_set_live(uuid, boolean), public.hunt_standings(uuid), public.hunt_delete(uuid) from anon, public;
grant execute on function public.hunt_now(), public.hunt_scan(text), public.hunt_admin_list(), public.hunt_save(jsonb), public.hunt_egg_add(uuid, text),
  public.hunt_egg_label(uuid, text), public.hunt_egg_remove(uuid), public.hunt_set_live(uuid, boolean), public.hunt_standings(uuid), public.hunt_delete(uuid) to authenticated;
