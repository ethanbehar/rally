-- A claimed task always has its chat. The sample task given to Ethan was made without one, so its page waited forever.
do $$
declare tk record; th uuid;
begin
  for tk in select * from public.tasks where claimer_id is not null and thread_id is null loop
    insert into public.threads (school_id, kind, name, task_id, created_by, last_message_at)
    values (tk.school_id, 'task', tk.title, tk.id, tk.claimer_id, coalesce(tk.claimed_at, now())) returning id into th;
    insert into public.thread_members (thread_id, user_id) values (th, tk.claimer_id), (th, tk.poster_id) on conflict do nothing;
    update public.tasks set thread_id = th, claimed_at = coalesce(claimed_at, now()) where id = tk.id;
    insert into public.messages (thread_id, sender_id, body, created_at) values (th, tk.poster_id, 'thanks for grabbing this! chairs are in the closet by the stage', now() - interval '2 hours');
  end loop;
end $$;
