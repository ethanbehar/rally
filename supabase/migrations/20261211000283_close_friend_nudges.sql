-- #57: "x is going to ..." nudges come only from your close friends once you've made a close friends list.
-- With no list yet, every friend still counts, so the nudge keeps working for people who never set one up.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.friend_going_nudge()'::regprocedure);
  if position('continue when public.is_blocked_between(f, new.user_id);' in def) = 0 then raise exception 'friend_going_nudge: block line not found'; end if;
  def := replace(def, 'continue when public.is_blocked_between(f, new.user_id);',
    'continue when public.is_blocked_between(f, new.user_id);
    continue when exists (select 1 from share_groups g join share_group_members m on m.group_id = g.id where g.owner_id = f)
      and not exists (select 1 from share_groups g join share_group_members m on m.group_id = g.id where g.owner_id = f and m.user_id = new.user_id);');
  execute def;
end $$;
