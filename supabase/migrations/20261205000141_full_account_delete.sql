-- Deleting your account deletes what you made, not just your profile. Before, things with a "set null" link to the
-- person (posts, comments, messages, listings and more) stayed up with no name on them. Now everything personal
-- goes: messages you sent, your comments, posts, pins, stories, listings, services, your own events, forum posts,
-- photo of the week entries, your usage data. Things that belong to an org (an event your org held, a post on its
-- board) stay with the org, with no name on them. Totals already counted (how many people used rally last week)
-- shift a little, since your visits are gone too.
-- Also: the "you're an admin" check now looks at the team list itself (being an admin no longer depends on the
-- session's second step for this).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t text; col text; pair text[];
begin
  if me is null then raise exception 'sign in first'; end if;
  if exists (select 1 from public.admins where user_id = me) then raise exception 'you''re an admin. have another admin take that off your account first'; end if;
  if exists (select 1 from public.mods where user_id = me) then raise exception 'you''re a moderator. ask an admin to take that off your account first'; end if;
  if exists (select 1 from public.review_accounts r join public.profiles p on lower(p.school_email) = lower(r.email) where p.id = me) then raise exception 'this is the app review account and can''t be deleted'; end if;
  if exists (select 1 from public.tasks where (claimer_id = me or poster_id = me) and status in ('claimed', 'proof', 'review', 'disputed')) then
    raise exception 'finish or cancel your active tasks first';
  end if;
  perform set_config('rally.bypass', 'on', true);
  -- what they made on their own (not on an org's behalf)
  foreach pair slice 1 in array array[
    ['messages', 'sender_id'], ['comments', 'author_id'], ['stories', 'author_id'], ['pins', 'author_id'], ['listings', 'seller_id'], ['listings', 'author_id'],
    ['services', 'provider_id'], ['forum_posts', 'author_id'], ['forum_replies', 'author_id'], ['space_posts', 'author_id'], ['potw_entries', 'author_id'],
    ['visits', 'author_id'], ['guest_questions', 'author_id'], ['landlord_reviews', 'author_id'], ['service_reviews', 'author_id'], ['town_jobs', 'author_id']]
  loop
    t := pair[1]; col := pair[2];
    if to_regclass('public.' || t) is null then continue; end if;
    if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = col) then continue; end if;
    begin execute format('delete from public.%I where %I = $1', t, col) using me;
    exception when others then raise notice 'delete_my_account: % (%)', t, sqlerrm; end;
  end loop;
  -- posts and events: their own go; ones made for an org stay with the org
  begin delete from public.posts where author_id = me and org_id is null; exception when others then null; end;
  begin delete from public.events where (created_by = me or host_user_id = me) and org_id is null; exception when others then null; end;
  begin delete from public.tasks where poster_id = me and status in ('open', 'cancelled', 'completed'); exception when others then null; end;
  begin delete from public.analytics_events where user_id = me; exception when others then null; end;
  delete from auth.users where id = me;   -- cascades to the profile and everything else tied to it
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
