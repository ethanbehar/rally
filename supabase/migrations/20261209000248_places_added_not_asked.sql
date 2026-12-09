-- Places and deals are added, not asked for: a moderator approves each one within a day or two, so there's nothing
-- to pile "me too"s onto. Drop the asks list and tell just the person who added it when it's up.
drop function if exists public.campus_asks(text);
drop function if exists public.campus_ask_plus(uuid, boolean);

create or replace function public.campus_suggestion_close(s uuid, done boolean) returns void
language plpgsql security definer set search_path = public as $$
declare g public.campus_suggestions;
begin
  if not (public.is_admin() or public.is_mod()) then raise exception 'admins and moderators only'; end if;
  update campus_suggestions set status = case when done then 'done' else 'dismissed' end where id = s and school_id = public.my_school() returning * into g;
  if done and g.id is not null and g.kind in ('place', 'deal') and g.user_id is not null then
    perform public.notify(g.user_id, 'campus', left(split_part(g.body, E'\n', 1), 60) || ' is up', '/campus',
      case g.kind when 'deal' then 'your deal was approved · it''s on the deals page now' else 'your place was approved · it''s on the campus page now' end);
  end if;
end $$;

drop table if exists public.campus_suggestion_plus;
