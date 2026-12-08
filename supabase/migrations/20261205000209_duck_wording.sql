-- Rally's mascot is a white duck, not a goose. The words people see change; the names inside the code and the
-- database (goose_quotes, the 'goose' game kind, goose_ride) stay, so nothing that refers to them breaks.

-- the lines on empty pages: the team's saved list, with the goose-only jokes rewritten for a duck
update public.goose_quotes set body = case body
    when 'if a goose can fly, so can you' then 'if a duck can fly, so can you'
    when 'honk if you showed up today' then 'quack if you showed up today'
    when 'bring a friend. geese fly in a v for a reason' then 'bring a friend. ducks fly in a v for a reason'
    when 'even geese take the scenic route' then 'even ducks take the scenic route'
    else regexp_replace(regexp_replace(regexp_replace(regexp_replace(body, '\mgeese\M', 'ducks', 'g'), '\mGeese\M', 'Ducks', 'g'), '\mgoose\M', 'duck', 'g'), '\mGoose\M', 'Duck', 'g') end
 where body ~* '\m(goose|geese|honk)';
update public.goose_quotes set body = regexp_replace(body, '\mhonk', 'quack', 'gi') where body ~* '\mhonk';

-- sample answers on the sample campus
update public.drop_sample_answers set body = regexp_replace(regexp_replace(body, '\mgeese\M', 'ducks', 'g'), '\mgoose\M', 'duck', 'g') where body ~* '\m(goose|geese)\M';

-- the race in a plan's chat: what it says in the chat and when something goes wrong
do $$
declare f text; def text; n int;
begin
  foreach f in array array['public.game_label(text)', 'public.game_start(uuid,text,uuid,text)', 'public.game_move(uuid,integer)', 'public.goose_run(uuid)', 'public.goose_settle(uuid)', 'public.goose_finish(uuid)'] loop
    def := pg_get_functiondef(f::regprocedure);
    n := length(def);
    def := replace(def, 'the goose race', 'the duck race');
    def := replace(def, 'started a goose race', 'started a duck race');
    def := replace(def, 'send your goose instead', 'send your duck instead');
    def := replace(def, 'your goose already ran', 'your duck already ran');
    def := replace(def, '''''s goose ran the shortest', '''''s duck ran the shortest');
    def := replace(def, 'at least two geese have to run', 'at least two ducks have to run');
    if length(def) <> n or def <> pg_get_functiondef(f::regprocedure) then execute def; end if;
  end loop;
end $$;

do $$ begin
  if pg_get_functiondef('public.game_label(text)'::regprocedure) like '%goose race%' then raise exception 'game_label still says goose'; end if;
  if pg_get_functiondef('public.goose_settle(uuid)'::regprocedure) like '%s goose ran%' then raise exception 'goose_settle still says goose'; end if;
end $$;

-- a plan's invitation said "Maya asked you along"; it now says "Maya invited you"
do $$
declare def text := pg_get_functiondef('public.plan_make(text,text,timestamptz,integer,uuid[],boolean,uuid)'::regprocedure);
begin
  if position(' asked you along' in def) = 0 then raise exception 'plan_make: wording not found'; end if;
  execute replace(def, ' asked you along', ' invited you');
end $$;
