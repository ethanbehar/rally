-- The "you got paid" notification said "look at you" every time. It now picks one of a few lines.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.complete_task_internal(uuid,boolean)'::regprocedure);
  if position(''' earned. look at you.''' in def) = 0 then raise exception 'complete_task_internal: line not found'; end if;
  execute replace(def, ''' earned. look at you.''',
    '(array['' earned. look at you.'', '' earned. nice work.'', '' earned. easy money.'', '' earned. dinner''''s on you.'', '' earned. the duck is impressed.'', '' in your pocket.''])[1 + floor(random() * 6)::int]');
end $$;
