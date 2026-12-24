-- Feature unlocks by campus size (Dec 24). The milestone tables from migration 173 already hold "what a school has
-- reached" and feature_on() already answers "is it on here"; this adds the three unlocks after the daily drop, what each
-- one turns on, and one call the app makes to know what's on and what to announce.
--   people  · 30 members  · interest chats, class boards
--   tasks   · 100 members · paid tasks, the move-out swap
--   campus  · 250 members · traditions, quests and the egg hunt, the semester recap, finding people
-- The sample campus (hidden) has everything, as before. The rally team can switch any of them on early for a school
-- from the admin milestones panel (admin_milestone_force), which is unchanged.
insert into public.school_milestones (key, label, kind, goal, unlocks, note, position) values
  ('people', 'your people',      'members', 30,  'people', 'interest chats and class boards turn on', 3),
  ('tasks',  'tasks',            'members', 100, 'tasks',  'paid tasks and the move-out swap turn on. check that payouts work first', 5),
  ('campus', 'the whole campus', 'members', 250, 'campus', 'traditions, quests, the egg hunt, the recap and finding people turn on', 7)
on conflict (key) do nothing;
update public.school_milestones set position = 4 where key = 'm50';
update public.school_milestones set position = 6 where key = 'm100';
update public.school_milestones set position = 8 where key = 'm250';
update public.school_milestones set position = 9 where key = 'orgs10';

/** What's unlocked at my school, in order, and when: the app hides what isn't on yet and plays a full-screen moment
 *  for anything that turned on after I joined. No head counts go to the app, only each step's goal. */
create or replace function public.my_unlocks() returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select p.school_id, p.created_at from profiles p where p.id = auth.uid()),
       sc as (select s.id, coalesce(s.short_name, s.name) as name, coalesce(s.hidden, false) as immune from schools s, me where s.id = me.school_id)
  select jsonb_build_object(
    'school', (select name from sc),
    'school_id', (select id from sc),
    'immune', coalesce((select immune from sc), true),
    'joined_at', (select created_at from me),
    'steps', (select coalesce(jsonb_agg(jsonb_build_object('key', m.unlocks, 'label', m.label, 'kind', m.kind, 'goal', m.goal,
                 'on', coalesce((select immune from sc), true) or st.reached_at is not null,
                 'at', st.reached_at) order by m.position), '[]'::jsonb)
              from school_milestones m left join school_milestone_state st on st.key = m.key and st.school_id = (select id from sc)
              where m.unlocks in ('drop', 'people', 'tasks', 'campus')))
$$;
revoke all on function public.my_unlocks() from anon, public;
grant execute on function public.my_unlocks() to authenticated;

-- posting a paid task where tasks aren't on yet is refused on the server too, not only hidden in the app
create or replace function public.tasks_need_unlock() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('rally.bypass', true), '') = 'on' or auth.uid() is null then return new; end if;
  if not public.feature_on('tasks') then raise exception 'tasks aren''t on at your school yet'; end if;
  return new;
end $$;
drop trigger if exists tasks_need_unlock on public.tasks;
create trigger tasks_need_unlock before insert on public.tasks for each row execute function public.tasks_need_unlock();

select public.milestones_tick();
