-- Drawings go to a mod, so a person can send at most three for review a day (the wall and drawing weeks together).
-- Ready-made marks (you or the duck in a ride, the same rides as the + button) go straight up and aren't counted.
create table if not exists public.drawing_sends (
  user_id uuid not null references public.profiles (id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists drawing_sends_user on public.drawing_sends (user_id, at);
alter table public.drawing_sends enable row level security;   -- written and read inside drawing_submit only

create or replace function public.drawing_submit(week_ uuid, kind_ text, strokes_ jsonb default null, sticker_ text default null, color_ text default null) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s uuid := public.my_school(); w public.draw_weeks; st text;
begin
  if me is null or s is null then raise exception 'sign in first'; end if;
  if week_ is not null then
    select * into w from draw_weeks where id = week_;
    if w.id is null or not w.live or (w.school_id is not null and w.school_id <> s) then raise exception 'that drawing week isn''t on'; end if;
    if now() < w.opens_at or now() > w.closes_at then raise exception 'drawing is closed for this one'; end if;
  end if;
  if kind_ = 'draw' then
    if strokes_ is null or jsonb_typeof(strokes_) <> 'array' or jsonb_array_length(strokes_) = 0 then raise exception 'draw something first'; end if;
    if jsonb_array_length(strokes_) > 400 or length(strokes_::text) > 60000 then raise exception 'that drawing is too detailed. try fewer strokes'; end if;
    -- a person looks at every drawing before others see it, so sending new ones is kept to three a day
    if (select count(*) from drawing_sends where user_id = me and at > now() - interval '24 hours') >= 3 then
      raise exception 'that''s three drawings today · the mods need a breather. try again tomorrow';
    end if;
    insert into drawing_sends (user_id) values (me);
    st := 'pending';
  elsif kind_ = 'sticker' then
    if coalesce(sticker_, '') = '' then raise exception 'pick one'; end if;
    -- ready-made marks need no check: you or the duck in a ride ('ride:<ride>:<me|duck>'), or an older icon
    if sticker_ like 'ride:%' and sticker_ !~ '^ride:(bike|buggy|boat|plane|rocket|run):(me|duck)$' then raise exception 'pick one'; end if;
    strokes_ := null; color_ := null; st := 'approved';
  else raise exception 'unknown kind'; end if;
  delete from drawings where user_id = me and week_id is not distinct from week_;
  insert into drawings (week_id, school_id, user_id, kind, strokes, sticker, color, status) values (week_, s, me, kind_, strokes_, sticker_, color_, st);
  return st;
end $$;

-- the old icon marks (star, heart, camera…) become the person in a ride, each one steady by who they are
update public.drawings set color = null,
       sticker = 'ride:' || (array['bike', 'buggy', 'boat', 'plane', 'rocket', 'run'])[1 + abs(hashtext(user_id::text)) % 6] || ':me'
 where kind = 'sticker' and coalesce(sticker, '') not like 'ride:%';
