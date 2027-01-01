-- One booking page for anyone you can book, built from the same blocks as a club's page. Clubs keep their own kind of
-- page because they have members and chat; a DJ, a photographer, a tutor and someone who cuts hair all have this one.
-- A few blocks only make sense here (tracks to play, where they've played, their dates, their prices, reviews), and
-- new kinds cover everyday help. `proof` is the one line under the name that says they're good.
do $$ declare t text; begin
  foreach t in array array['creators', 'creator_drafts'] loop
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_kind_check');
    execute format('alter table public.%I add constraint %I check (kind in (''dj'', ''band'', ''photographer'', ''videographer'', ''designer'', ''artist'', ''tutor'', ''hair'', ''tech'', ''moving'', ''fitness'', ''food'', ''other''))', t, t || '_kind_check');
    execute format('alter table public.%I add column if not exists proof text check (char_length(proof) <= 80)', t);
    execute format('alter table public.%I add column if not exists page jsonb not null default ''{}''::jsonb', t);
  end loop;
end $$;

-- the same limits a club's page has (update_org_page), with the blocks a booking page can use
create or replace function public.booking_page_guard() returns trigger language plpgsql set search_path = public as $$
declare s jsonb; p jsonb := coalesce(new.page, '{}'::jsonb);
  kinds text[] := array['text','faq','photos','stats','quotes','timeline','buttons','video','sponsors','socials','listen','played','goodfor','shows','dates','prices','reviews'];
  once text[] := array['stats','socials','played','goodfor','shows','dates','prices','reviews'];
begin
  new.proof := nullif(left(btrim(new.proof), 80), '');
  if jsonb_typeof(p) <> 'object' then raise exception 'that page didn''t save'; end if;
  if pg_column_size(p) > 300000 then raise exception 'that page is too big. shorten a block or two'; end if;
  if jsonb_typeof(coalesce(p -> 'sections', '[]')) <> 'array' or jsonb_array_length(coalesce(p -> 'sections', '[]')) > 40 then raise exception 'up to 40 blocks'; end if;
  if jsonb_typeof(coalesce(p -> 'tabs', '[]')) <> 'array' or jsonb_array_length(coalesce(p -> 'tabs', '[]')) > 6 then raise exception 'up to 6 pages'; end if;
  if jsonb_typeof(coalesce(p -> 'banners', '[]')) <> 'array' or jsonb_array_length(coalesce(p -> 'banners', '[]')) > 5 then raise exception 'up to 6 banner pictures'; end if;
  for s in select * from jsonb_array_elements(coalesce(p -> 'sections', '[]')) loop
    if not coalesce((s ->> 'kind') = any (kinds), false) then raise exception 'unknown block'; end if;
    if jsonb_typeof(coalesce(s -> 'items', '[]')) <> 'array' or jsonb_array_length(coalesce(s -> 'items', '[]')) > 30 then raise exception 'up to 30 rows in a block'; end if;
  end loop;
  if exists (select 1 from jsonb_array_elements(coalesce(p -> 'sections', '[]')) x where (x ->> 'kind') = any (once) group by x ->> 'kind' having count(*) > 1) then raise exception 'that block can only be on a page once'; end if;
  new.page := p;
  return new;
end $$;
drop trigger if exists booking_page_guard on public.creators;
create trigger booking_page_guard before insert or update of page, proof on public.creators for each row execute function public.booking_page_guard();
drop trigger if exists booking_page_guard on public.creator_drafts;
create trigger booking_page_guard before insert or update of page, proof on public.creator_drafts for each row execute function public.booking_page_guard();

-- carry both through the functions that save, show and hand over a page
do $$
declare f record; src text;
begin
  for f in select * from (values
    ('public.creator_save(jsonb)', '  return (select to_jsonb(c) from creators c where c.user_id = me);', E'  if patch ? ''page'' or patch ? ''proof'' then\n    update creators set page = coalesce(patch -> ''page'', page), proof = case when patch ? ''proof'' then patch ->> ''proof'' else proof end where user_id = me;\n  end if;\n  return (select to_jsonb(c) from creators c where c.user_id = me);'),
    ('public.creator_page(text, uuid)', '''area'', c.area,', '''area'', c.area, ''page'', c.page, ''proof'', c.proof,'),
    ('public.creators_list(text)', '''area'', c.area,', '''area'', c.area, ''proof'', c.proof,'),
    ('public.admin_creator_save(uuid, uuid, jsonb)', 'media = coalesce(patch -> ''media'', x.media)', 'media = coalesce(patch -> ''media'', x.media), page = coalesce(patch -> ''page'', x.page), proof = case when patch ? ''proof'' then patch ->> ''proof'' else x.proof end'),
    ('public.admin_creators(uuid, text, text)', '''area'', d.area,', '''area'', d.area, ''page'', d.page, ''proof'', d.proof,'),
    ('public.claim_preview(text)', '''area'', d.area,', '''area'', d.area, ''page'', d.page, ''proof'', d.proof,'),
    ('public.claim_creator(text)', 'photo_path, media)', 'photo_path, media, page, proof)'),
    ('public.claim_creator(text)', 'd.photo_path, d.media)', 'd.photo_path, d.media, d.page, d.proof)')
  ) v(sig, was, now_) loop
    src := pg_get_functiondef(f.sig::regprocedure);
    if position(f.was in src) = 0 then raise exception '% has changed: fix this migration', f.sig; end if;
    execute replace(src, f.was, f.now_);
  end loop;
end $$;
