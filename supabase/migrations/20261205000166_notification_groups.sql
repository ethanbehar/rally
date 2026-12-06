-- Notification switches that cover everything. The app sends about thirty kinds of notification; settings had
-- seven switches, and several kinds were written straight to the table without checking them. Now every kind
-- belongs to one of six groups, each group has a switch, and one rule on the table itself honours them, however
-- the notification was made. Account and safety notices always come through.
create or replace function public.notif_group(k text) returns text
language sql immutable as $$
  select case
    when k in ('message', 'mention', 'thread_reply') then 'messages'
    when k in ('friend', 'friend_request', 'friend_accepted') then 'friends'
    when k in ('event', 'event_update', 'comment', 'vote', 'free_food', 'guest', 'remind', 'going') then 'events'
    when k in ('org', 'org_invite', 'org_joined', 'org_approved', 'officer', 'election', 'rush', 'board', 'news', 'team', 'ra', 'incoming', 'dues') then 'orgs'
    when k in ('task', 'task_paid', 'task_review', 'task_claimed', 'booking', 'listing', 'money') then 'tasks'
    when k in ('potw', 'drop', 'quest', 'deal') then 'fun'
    else 'system' end
$$;

create or replace function public.notifications_respect_switches() returns trigger
language plpgsql security definer set search_path = public as $$
declare muted text[];
begin
  if public.notif_group(new.kind) = 'system' then return new; end if;
  select muted_kinds into muted from profiles where id = new.user_id;
  if new.kind = any (coalesce(muted, '{}')) or public.notif_group(new.kind) = any (coalesce(muted, '{}')) then return null; end if;
  return new;
end $$;
drop trigger if exists notifications_switches on public.notifications;
create trigger notifications_switches before insert on public.notifications for each row execute function public.notifications_respect_switches();

-- what people had switched off carries over to the group it now belongs to
update public.profiles p set muted_kinds = (select array_agg(distinct public.notif_group(k)) from unnest(p.muted_kinds) k where public.notif_group(k) <> 'system')
 where coalesce(array_length(p.muted_kinds, 1), 0) > 0;
update public.profiles set muted_kinds = '{}' where muted_kinds is null;
