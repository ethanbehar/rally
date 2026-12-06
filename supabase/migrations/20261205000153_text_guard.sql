-- A first line of moderation that needs nothing outside the database and answers before anything is saved (or paid
-- for): slurs and abuse aimed at someone are refused everywhere; titles people browse (tasks, events, listings,
-- posts, deals, services) also can't carry swearing. The AI check (moderate function) still looks at everything after.
create or replace function public.text_flag(t text, strict boolean default false) returns text
language plpgsql immutable as $$
declare x text := lower(coalesce(t, ''));
begin
  if x = '' then return null; end if;
  -- squash look-alikes and spacing tricks: f.u.c.k, sh1t, b!tch
  x := translate(x, '013457@$!|', 'oieastasil');
  x := regexp_replace(x, '([a-z])[\.\-_\*]+(?=[a-z])', '\1', 'g');
  -- slurs, never
  if x ~ '\m(n+[i1]+g+(e+r+|a+h?|uh)s?|f+a+g+(g+o+t+)?s?|r+e+t+a+r+d+(s|ed)?|k+[i1]+k+e+s?|c+h+[i1]+n+k+s?|s+p+[i1]+c+k?s?|t+r+a+n+n+(y|ies)|w+e+t+b+a+c+k+s?|g+o+o+k+s?|d+y+k+e+s?)\M' then return 'slur'; end if;
  -- aimed at someone
  if x ~ '\m(f+u+c+k+|f+c?k+|stfu)\s*(you|u|ya|off|yourself|urself)\M' or x ~ '\m(kys|kill\s*(your|ur)\s*self)\M'
     or x ~ '\m(you|u|ur|youre|you''re|ya)(\s+(are|r))?\s*(a\s+|an\s+|such\s+a\s+|fucking\s+|stupid\s+)*(bitch|cunt|whore|slut|twat|dickhead|asshole|piece\s+of\s+shit)\M' then return 'abuse'; end if;
  -- in a title anyone can browse, no swearing at all
  if strict and x ~ '\m(fuck\w*|shit\w*|bitch\w*|cunt\w*|dickhead\w*|pussy|whore\w*|slut\w*|twat|asshole\w*|bastard\w*|cock|cocks|motherfuck\w*)\M' then return 'swearing'; end if;
  return null;
end $$;

create or replace function public.guard_text() returns trigger language plpgsql as $$
declare why text; title_col text := tg_argv[0]; body_col text := tg_argv[1]; tt text; bb text;
begin
  if current_setting('rally.bypass', true) = 'on' then return new; end if;
  tt := case when title_col <> '' then to_jsonb(new) ->> title_col end;
  bb := case when body_col <> '' then to_jsonb(new) ->> body_col end;
  why := coalesce(public.text_flag(tt, true), public.text_flag(bb, false));
  if why is not null then
    raise exception using errcode = 'P0001', message = case why when 'swearing' then 'keep the title clean · people browse these' when 'slur' then 'that word isn''t allowed on rally' else 'that reads as aimed at someone · rally doesn''t allow that' end;
  end if;
  return new;
end $$;

do $$
declare r record;
begin
  for r in select * from (values ('tasks', 'title', 'details'), ('events', 'title', 'description'), ('listings', 'title', 'body'), ('posts', 'title', 'body'),
                                 ('deals', 'title', 'detail'), ('services', 'title', 'description'), ('comments', '', 'body'), ('messages', '', 'body')) v(t, a, b) loop
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = r.t and column_name = coalesce(nullif(r.b, ''), r.a))
       and (r.a = '' or exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = r.t and column_name = r.a)) then
      execute format('drop trigger if exists guard_text on public.%I', r.t);
      execute format('create trigger guard_text before insert or update of %s on public.%I for each row execute function public.guard_text(%L, %L)',
        concat_ws(', ', nullif(quote_ident(r.a), '""'), nullif(quote_ident(r.b), '""')), r.t, r.a, r.b);
    end if;
  end loop;
end $$;

-- the same check for the app to ask before it posts (so nothing is half-made, nothing is held on a card)
create or replace function public.check_text(title text default null, body text default null) returns text
language sql immutable as $$ select coalesce(public.text_flag(title, true), public.text_flag(body, false)) $$;
grant execute on function public.check_text(text, text) to authenticated;
