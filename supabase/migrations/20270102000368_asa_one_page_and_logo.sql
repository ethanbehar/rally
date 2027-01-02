-- African Students Association at Rally U was the page that showed every kind of card, spread over five tabs. A club has one page now
-- (Jan 2), so this makes it one a real club would have: what it is, how to join, when and where, what's coming up, photos, who runs it,
-- questions, and how to reach them. The same card in six different backgrounds is gone. Dance, food and music each open from the side.
-- It also has the club's own logo, on black, with the logo's gold on top and its red behind some of the cards. Cards somebody added or changed stay as they are.
create or replace function pg_temp.one_page(p jsonb) returns jsonb language plpgsql as $$
declare secs jsonb := '[]'::jsonb; s jsonb; k text; n int;
  ord text[] := array['show02','show19','show21','show22','show24','show03','show10','show05','show06','show14','show16','show18','show26','show04','show09','show29','show36'];
  gone text[] := array['show01','show07','show08','show11','show12','show17','show20','show23','show25','show27','show28','show30','show31','show32','show33'];
  into_ jsonb := '{"show34": "asadance", "show15": "asafood", "show35": "asamusic", "show13": "asamusic"}'::jsonb;
begin
  if p is null or jsonb_typeof(p -> 'sections') is distinct from 'array' or not exists (select 1 from jsonb_array_elements(p -> 'sections') x where x ->> 'id' like 'show%') then return p; end if;
  foreach k in array ord loop
    select x into s from jsonb_array_elements(p -> 'sections') x where x ->> 'id' = k limit 1; if s is null then continue; end if;
    s := s - 'tab';
    if k = 'show19' then
      select jsonb_set(s, '{items}', jsonb_agg(case when i.n <= 3 then i.v || jsonb_build_object('url', 'page:' || (array['asadance','asafood','asamusic'])[i.n]) else i.v end order by i.n)) into s from jsonb_array_elements(s -> 'items') with ordinality i(v, n);
    elsif k = 'show21' and (s -> 'items' -> 0 ->> 'a') = 'come to a meeting' then s := jsonb_set(s, '{items,0,b}', '"no sign-up, no experience, any major. just walk in"');
    elsif k = 'show09' then s := s || '{"layout":"icons"}'::jsonb; end if;
    -- the logo's red, behind a few of them
    if k in ('show21', 'show03', 'show06', 'show26') then s := s || '{"look":"color"}'::jsonb; end if;
    secs := secs || jsonb_build_array(s);
  end loop;
  -- anything else somebody put on it
  for s in select x from jsonb_array_elements(p -> 'sections') x loop
    k := s ->> 'id'; if k = any (ord) or k = any (gone) or into_ ? k or k like 'asain%' then continue; end if; secs := secs || jsonb_build_array(s - 'tab');
  end loop;
  secs := secs || '[{"id": "asain1", "tab": "asadance", "kind": "text", "title": "", "body": "The team rehearses Sundays at 4 in the Union and performs at both big nights. Afrobeats, amapiano, coupé-décalé. Learn it there: nobody starts out knowing it."}, {"id": "asain2", "tab": "asafood", "kind": "text", "title": "", "body": "A few times a semester somebody''s recipe takes over the kitchen and everybody eats. Bring one from home, or bring an appetite."}, {"id": "asain3", "tab": "asamusic", "kind": "text", "title": "", "body": "A choir, a few drummers and whoever has the aux. If you play anything, come say so."}]'::jsonb;
  for s in select x from jsonb_array_elements(p -> 'sections') x where into_ ? (x ->> 'id') loop
    secs := secs || jsonb_build_array(s || jsonb_build_object('tab', into_ ->> (s ->> 'id'), 'title', ''));
  end loop;
  return p || jsonb_build_object('sections', secs, 'tone', 0, 'tabs', '[{"id": "asadance", "title": "dance", "inner": true}, {"id": "asafood", "title": "food", "inner": true}, {"id": "asamusic", "title": "music", "inner": true}]'::jsonb,
    'style', '{"spot": "low", "align": "center", "theme": "#100c0c:#e3cb5b", "paper": "#100c0c", "ink": "#f4efee", "hot": "#e3cb5b", "name": "#e3cb5b", "second": "#8b090f", "tint": "#460a0d", "fromLogo": true, "font": "abril", "body": "poppins", "round": 18, "btnRound": 30, "button": "solid", "title": {"fx": "lift", "fxBy": 0.5}, "line": {"size": 1.2}}'::jsonb);
end $$;
do $$
declare o uuid;
begin
  perform set_config('rally.bypass', 'on', true);
  select g.id into o from orgs g join schools s on s.id = g.school_id where s.name = 'Rally University' and g.page::text like '%"show02"%' limit 1;
  if o is null then return; end if;
  update orgs set page = pg_temp.one_page(page), logo_path = '/demo/asa-logo.jpg', color = '#8b090f' where id = o;
  update page_drafts set draft = jsonb_set(draft, '{page}', pg_temp.one_page(draft -> 'page')) where kind = 'org' and id = o and draft ? 'page';
end $$;
