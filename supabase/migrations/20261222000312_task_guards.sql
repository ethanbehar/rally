-- Task guards (Dec 22). A tester could claim a task, tap straight through its steps, attach any photo, and go
-- claim the next one. Three rules, enforced on the row so no client can skip them:
--   1. claiming: not while two of your tasks are still waiting to be confirmed, and no more than 6 claims in a day
--   2. sending it in: not within 3 minutes of claiming it
--   3. the poster gets 24 hours to confirm before it confirms itself (it was 2: too short if they are asleep or away)
-- Plus a reminder to both people about an hour before a task with a set time.
create or replace function public.tasks_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'claimed' and old.status = 'open' and new.claimer_id is not null then
    if (select count(*) from public.tasks where claimer_id = new.claimer_id and status = 'review') >= 2 then
      raise exception 'two of your tasks are still waiting to be confirmed · you can claim again once one is';
    end if;
    if (select count(*) from public.tasks where claimer_id = new.claimer_id and claimed_at > now() - interval '24 hours') >= 6 then
      raise exception 'that''s 6 tasks claimed today · more tomorrow';
    end if;
  end if;
  if new.status = 'review' and old.status is distinct from 'review' then
    if old.claimed_at is not null and now() - old.claimed_at < interval '3 minutes' then
      raise exception 'that was quick · give it a few minutes before you send it in';
    end if;
    new.auto_confirm_at := now() + interval '24 hours';
  end if;
  return new;
end $$;
drop trigger if exists tasks_guard on public.tasks;
create trigger tasks_guard before update on public.tasks for each row execute function public.tasks_guard();

alter table public.tasks add column if not exists reminded_at timestamptz;

create or replace function public.task_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare tk record; n integer := 0;
begin
  for tk in select * from public.tasks where due_at is not null and reminded_at is null and status in ('open', 'claimed')
              and due_at > now() and due_at <= now() + interval '70 minutes' and created_at < now() - interval '3 hours' for update skip locked loop
    update public.tasks set reminded_at = now() where id = tk.id;
    insert into public.notifications (user_id, kind, title, body, link)
      values (tk.poster_id, 'task', case when tk.status = 'open' then 'your task is in about an hour · nobody has claimed it yet' else 'your task is in about an hour' end, tk.title, '/task/' || tk.id);
    if tk.claimer_id is not null then
      insert into public.notifications (user_id, kind, title, body, link) values (tk.claimer_id, 'task', 'the task you claimed is in about an hour', tk.title, '/task/' || tk.id);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.task_reminders() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('rally-task-reminders', '*/10 * * * *', 'select public.task_reminders()');
  end if;
end $$;
