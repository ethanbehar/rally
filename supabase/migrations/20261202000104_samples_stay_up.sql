-- Sample tasks would come down after two days like real ones and leave the sample feed without any. Until the
-- samples are removed, the job that takes tasks down gives the sample ones more time first.
create or replace function public.tasks_tick() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  update tasks set expires_at = expires_at + interval '3 days', due_at = case when due_at is null then null else due_at + interval '3 days' end
   where status = 'open' and expires_at < now() + interval '6 hours'
     and poster_id in (select id from profiles where school_email like 'demo.%');
  for r in select id, poster_id, title, expires_at from tasks
            where status = 'open' and expiry_nudged_at is null and expires_at is not null
              and expires_at > now() and expires_at - now() < least(interval '3 hours', (expires_at - created_at) / 4)
            limit 200 loop
    update tasks set expiry_nudged_at = now() where id = r.id;
    perform public.notify(r.poster_id, 'task', 'no one has claimed "' || r.title || '" yet', '/task/' || r.id, 'it comes down soon · give it more time, or let it go');
  end loop;
  for r in select id, poster_id, title from tasks where status = 'open' and expires_at is not null and expires_at < now() limit 200 loop
    update tasks set status = 'cancelled', cancelled_at = now(), expired = true where id = r.id and status = 'open';
    perform public.notify(r.poster_id, 'task', '"' || r.title || '" came down', '/task/' || r.id, 'no one claimed it in time · you weren''t charged');
  end loop;
end $$;
revoke all on function public.tasks_tick() from public, anon;
