-- A goal says what everyone gets when it is hit ("free pizza on the quad"). A campus goal with nothing to win read
-- as "please use the app"; the home page now only shows a campus goal that has a reward.
alter table public.campus_goals add column if not exists reward text check (char_length(reward) <= 80);

do $$
declare def text; n int;
begin
  def := pg_get_functiondef('public.goal_save(jsonb)'::regprocedure);
  n := (length(def) - length(replace(def, 'blurb = nullif(btrim(coalesce(w ->> ''blurb'', '''')), ''''),', ''))) / length('blurb = nullif(btrim(coalesce(w ->> ''blurb'', '''')), ''''),');
  if n <> 1 or position('insert into campus_goals (school_id, title, blurb,' in def) = 0 or position('values (public.my_school(), btrim(w ->> ''title''), nullif(btrim(coalesce(w ->> ''blurb'', '''')), ''''),' in def) = 0 then
    raise exception 'goal_save: not the shape expected';
  end if;
  def := replace(def, 'blurb = nullif(btrim(coalesce(w ->> ''blurb'', '''')), ''''),', 'blurb = nullif(btrim(coalesce(w ->> ''blurb'', '''')), ''''), reward = nullif(btrim(coalesce(w ->> ''reward'', '''')), ''''),');
  def := replace(def, 'insert into campus_goals (school_id, title, blurb,', 'insert into campus_goals (school_id, title, reward, blurb,');
  def := replace(def, 'values (public.my_school(), btrim(w ->> ''title''), nullif(btrim(coalesce(w ->> ''blurb'', '''')), ''''),', 'values (public.my_school(), btrim(w ->> ''title''), nullif(btrim(coalesce(w ->> ''reward'', '''')), ''''), nullif(btrim(coalesce(w ->> ''blurb'', '''')), ''''),');
  execute def;

  def := pg_get_functiondef('public.goals_list()'::regprocedure);
  if position('''blurb'', g.blurb,' in def) = 0 then raise exception 'goals_list: not the shape expected'; end if;
  execute replace(def, '''blurb'', g.blurb,', '''blurb'', g.blurb, ''reward'', g.reward,');
end $$;
