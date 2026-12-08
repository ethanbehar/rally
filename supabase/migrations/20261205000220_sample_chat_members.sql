-- The sample campus's group chats (thursday dinner crew, floor 3, gym at 7) gave their messages to sample people who
-- weren't in the chat, so one of them showed as "someone". Whoever wrote in those chats is now in them, and the fill
-- puts the same people in a chat as it has talking there. Only the hidden sample campus is touched.
insert into public.thread_members (thread_id, user_id)
select distinct m.thread_id, m.sender_id
  from public.messages m join public.threads t on t.id = m.thread_id join public.schools s on s.id = t.school_id
 where s.hidden and s.name = 'Rally University' and t.kind = 'group' and m.sender_id is not null
   and t.name in ('thursday dinner crew', 'floor 3', 'gym at 7')
   and not exists (select 1 from public.thread_members x where x.thread_id = m.thread_id and x.user_id = m.sender_id)
   and exists (select 1 from public.profiles p where p.id = m.sender_id and p.deleted_at is null)
on conflict do nothing;

do $$
declare def text := pg_get_functiondef('public.demo_thrive()'::regprocedure);
begin
  if position('ppl[1 + (i + n) % least(4, cardinality(ppl)) + 0]' in def) = 0 then raise exception 'demo_thrive: sender line not found'; end if;
  -- the people talking are the people who were added: ppl[1 + (i + k) % cardinality(ppl)] for k = 0..3
  execute replace(def, 'ppl[1 + (i + n) % least(4, cardinality(ppl)) + 0]', 'ppl[1 + (i + (n % 4)) % cardinality(ppl)]');
end $$;
