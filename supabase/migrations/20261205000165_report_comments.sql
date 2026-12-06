-- The moderation queue knows what a reported comment or drop answer is, whose school it belongs to, and how to take it down.
create or replace function public.report_school(rid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case r.target_type
    when 'profile' then (select school_id from profiles where id = r.target_id)
    when 'event'   then (select school_id from events where id = r.target_id)
    when 'post'    then (select school_id from posts where id = r.target_id)
    when 'task'    then (select school_id from tasks where id = r.target_id)
    when 'pin'     then (select school_id from pins where id = r.target_id)
    when 'message' then (select t.school_id from messages m join threads t on t.id = m.thread_id where m.id = r.target_id)
    when 'org'     then (select school_id from orgs where id = r.target_id)
    when 'comment' then (select p.school_id from comments c join profiles p on p.id = c.author_id where c.id = r.target_id)
    when 'drop'    then (select p.school_id from drop_answers a join profiles p on p.id = a.user_id where a.id = r.target_id)
  end from reports r where r.id = rid
$$;

create or replace function public.mod_queue()
returns table (id uuid, created_at timestamptz, reason public.report_reason, details text, target_type public.target_type, target_id uuid, reporter text, summary text, report_count int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_mod() then raise exception 'mods only'; end if;
  return query
  select r.id, r.created_at, r.reason, r.details, r.target_type, r.target_id,
         (select full_name from public.profiles p where p.id = r.reporter_id),
         case r.target_type
           when 'profile' then (select full_name from public.profiles p where p.id = r.target_id)
           when 'event'   then (select title from public.events e where e.id = r.target_id)
           when 'post'    then (select coalesce(title, left(body, 80)) from public.posts p where p.id = r.target_id)
           when 'task'    then (select title from public.tasks t where t.id = r.target_id)
           when 'pin'     then (select body from public.pins p where p.id = r.target_id)
           when 'message' then (select left(body, 80) from public.messages m where m.id = r.target_id)
           when 'org'     then (select name from public.orgs o where o.id = r.target_id)
           when 'comment' then (select 'comment: ' || left(c.body, 80) from public.comments c where c.id = r.target_id)
           when 'drop'    then (select 'daily drop answer: ' || left(a.body, 80) from public.drop_answers a where a.id = r.target_id)
         end,
         (select count(*)::int from public.reports r2 where r2.target_type = r.target_type and r2.target_id = r.target_id and r2.status = 'open')
  from public.reports r
  where r.status = 'open' and (public.is_admin() or public.mod_ok(public.report_school(r.id)))
  order by r.created_at desc;
end $$;

-- taking one down: add the two new kinds to the resolve function as it stands (it has been adjusted since it was first written)
do $do$
declare def text; n int;
begin
  def := pg_get_functiondef('public.mod_resolve'::regproc);
  if position('when ''comment''' in def) > 0 then return; end if;
  n := length(def);
  def := replace(def, 'when ''profile'' then',
    'when ''comment'' then update public.comments set deleted_at = now() where id = r.target_id returning author_id into owner;
      when ''drop'' then delete from public.drop_answers where id = r.target_id returning user_id into owner;
      when ''profile'' then');
  if length(def) = n then raise exception 'mod_resolve: profile case not found'; end if;
  execute def;
end $do$;
