-- One long page beats tabs for the basics (Ethan, Dec 9: "does it make sense for home, join, the team to all be
-- separate pages?"). On a phone people scroll; a tab hides how to join and who runs it behind a tap most never make.
-- Pages stay for things big enough to stand alone (a trip season, demo day, a project). On the sample campus, the
-- "join", "the team", "the club" and similar tabs fold into home, and home is put in the suggested order (what
-- visitors look for first, the same order the page builder suggests).
create or replace function public.fold_small_tabs(pg jsonb) returns jsonb
language plpgsql immutable as $$
declare
  small text[] := array['join', 'the team', 'team', 'the club', 'about', 'about us', 'officers', 'members', 'contact', 'join us', 'how to join'];
  first_kinds text[] := array['apply', 'join', 'buttons', 'events', 'countdown', 'meetings', 'hours', 'text', 'plans', 'subteams', 'faq',
    'photos', 'video', 'team', 'past', 'trips', 'pages', 'stats', 'quotes', 'timeline', 'goal', 'sponsors', 'socials', 'contact', 'spaces', 'list', 'note', 'official'];
  home text; gone text[]; secs jsonb;
begin
  if jsonb_typeof(pg -> 'tabs') <> 'array' or jsonb_typeof(pg -> 'sections') <> 'array' then return pg; end if;
  home := pg -> 'tabs' -> 0 ->> 'id';
  select coalesce(array_agg(t ->> 'id'), '{}') into gone from jsonb_array_elements(pg -> 'tabs') with ordinality x(t, n)
   where n > 1 and not coalesce((t ->> 'inner')::boolean, false) and lower(btrim(t ->> 'title')) = any (small);
  if cardinality(gone) = 0 then return pg; end if;
  -- blocks on a folded tab move to the first page; then the first page's blocks go in the suggested order
  -- (blocks on other pages keep their place after them)
  select jsonb_agg(s order by on_home desc, case when on_home then coalesce(array_position(first_kinds, s ->> 'kind'), 99) else 0 end, n) into secs
    from (select case when s ->> 'tab' = any (gone) then s - 'tab' else s end as s, n,
                 (coalesce(s ->> 'tab', home) = home or s ->> 'tab' = any (gone)) as on_home
            from jsonb_array_elements(pg -> 'sections') with ordinality x(s, n)) y;
  -- two of a one-per-page block can now meet on the first page: keep the first of each
  select jsonb_agg(s order by n) into secs from (
    select s, n, row_number() over (partition by case when s ->> 'kind' = any (array['join','plans','socials','stats','events','hours','countdown','past','apply','goal','official']) and coalesce(s ->> 'tab', home) = home then s ->> 'kind' else s ->> 'id' end order by n) as k
      from jsonb_array_elements(secs) with ordinality x(s, n)) z where k = 1;
  return jsonb_set(jsonb_set(pg, '{sections}', coalesce(secs, '[]'::jsonb)), '{tabs}',
    (select coalesce(jsonb_agg(t order by n), '[]'::jsonb) from jsonb_array_elements(pg -> 'tabs') with ordinality x(t, n) where not (t ->> 'id' = any (gone))));
end $$;

update public.orgs o set page = public.fold_small_tabs(o.page)
  from public.schools s where s.id = o.school_id and s.hidden and s.name = 'Rally University' and jsonb_typeof(o.page -> 'tabs') = 'array';
