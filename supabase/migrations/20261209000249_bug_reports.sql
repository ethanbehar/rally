-- Bug reports that can be acted on: an optional screenshot (kept in the private verify bucket, which admins can
-- read) and context the app fills in (the screen, the last few screens before it, version, device, and errors
-- the app hit just before). Marking a bug done tells the person who reported it.
alter table public.campus_suggestions add column if not exists photo_path text check (photo_path is null or char_length(photo_path) <= 200);
alter table public.campus_suggestions add column if not exists context jsonb check (context is null or pg_column_size(context) <= 4000);

drop function if exists public.suggest_campus(text, text, uuid);
create or replace function public.suggest_campus(kind_ text, body_ text, ref_ uuid default null, photo_ text default null, ctx jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if (select count(*) from campus_suggestions where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then raise exception 'that''s a lot for one day. try again tomorrow'; end if;
  -- only your own upload, and only on a bug report
  if photo_ is not null and (kind_ <> 'bug' or split_part(photo_, '/', 1) <> auth.uid()::text) then photo_ := null; end if;
  insert into campus_suggestions (school_id, user_id, kind, body, ref, photo_path, context)
  values (public.my_school(), auth.uid(), kind_, trim(body_), ref_, photo_, case when kind_ = 'bug' then ctx end);
end $$;
revoke execute on function public.suggest_campus(text, text, uuid, text, jsonb) from anon, public;
grant execute on function public.suggest_campus(text, text, uuid, text, jsonb) to authenticated;

drop function if exists public.campus_suggestions_list();
create or replace function public.campus_suggestions_list() returns table (id uuid, kind text, body text, ref uuid, by text, created_at timestamptz, photo_path text, context jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  return query select g.id, g.kind, g.body, g.ref, split_part(p.full_name, ' ', 1), g.created_at, g.photo_path, g.context
    from campus_suggestions g left join profiles p on p.id = g.user_id
   where g.status = 'open' and g.school_id = public.my_school() order by g.created_at desc limit 100;
end $$;
revoke execute on function public.campus_suggestions_list() from anon, public;
grant execute on function public.campus_suggestions_list() to authenticated;

create or replace function public.campus_suggestion_close(s uuid, done boolean) returns void
language plpgsql security definer set search_path = public as $$
declare g public.campus_suggestions;
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  update campus_suggestions set status = case when done then 'done' else 'dismissed' end where id = s and school_id = public.my_school() returning * into g;
  if done and g.id is not null and g.user_id is not null then
    if g.kind in ('place', 'deal') then
      perform public.notify(g.user_id, 'campus', left(split_part(g.body, E'\n', 1), 60) || ' is up', '/campus',
        case g.kind when 'deal' then 'your deal was approved · it''s on the deals page now' else 'your place was approved · it''s on the campus page now' end);
    elsif g.kind = 'bug' then
      perform public.notify(g.user_id, 'campus', 'fixed: ' || left(g.body, 60), '/', 'the bug you reported is fixed. thanks for telling us');
    end if;
  end if;
end $$;
