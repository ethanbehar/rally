-- Row level security. Default deny; every table opts in.
-- Rule of thumb: you see your own school's content, minus anyone you've blocked.

alter table public.schools          enable row level security;
alter table public.profiles         enable row level security;
alter table public.verifications    enable row level security;
alter table public.friendships      enable row level security;
alter table public.blocks           enable row level security;
alter table public.orgs             enable row level security;
alter table public.org_members      enable row level security;
alter table public.threads          enable row level security;
alter table public.thread_members   enable row level security;
alter table public.messages         enable row level security;
alter table public.events           enable row level security;
alter table public.event_rsvps      enable row level security;
alter table public.event_updates    enable row level security;
alter table public.posts            enable row level security;
alter table public.comments         enable row level security;
alter table public.comment_likes    enable row level security;
alter table public.tasks            enable row level security;
alter table public.task_ratings     enable row level security;
alter table public.ledger_entries   enable row level security;
alter table public.stripe_accounts  enable row level security;
alter table public.payouts          enable row level security;
alter table public.pins             enable row level security;
alter table public.pin_thanks       enable row level security;
alter table public.user_locations   enable row level security;
alter table public.reports          enable row level security;
alter table public.profile_flags    enable row level security;
alter table public.notifications    enable row level security;
alter table public.push_tokens      enable row level security;

-- schools: anyone may read (the sign-up screen lists supported schools)
create policy schools_read on public.schools for select using (true);

-- profiles
create policy profiles_read on public.profiles for select to authenticated
  using (school_id = public.my_school() and deleted_at is null and not public.is_blocked_between(auth.uid(), id));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- public-safe profile view: applies report flags (hidden photo/name) for everyone but the owner
create or replace view public.profile_cards with (security_invoker = true) as
  select p.id, p.school_id,
         case when f.hide_name and p.id <> auth.uid() then 'Rally member' else p.full_name end as full_name,
         case when f.hide_photo and p.id <> auth.uid() then null else p.avatar_path end as avatar_path,
         p.class_year, p.major, p.pronouns, p.bio, p.hometown, p.verified, p.role
  from public.profiles p left join public.profile_flags f on f.user_id = p.id;

-- verifications: only your own
create policy verifications_own on public.verifications for select to authenticated using (user_id = auth.uid());
create policy verifications_insert on public.verifications for insert to authenticated with check (user_id = auth.uid());

-- friendships
create policy friendships_read on public.friendships for select to authenticated
  using (auth.uid() in (requester_id, addressee_id));
create policy friendships_update on public.friendships for update to authenticated
  using (addressee_id = auth.uid() or requester_id = auth.uid());
create policy friendships_delete on public.friendships for delete to authenticated
  using (auth.uid() in (requester_id, addressee_id));

-- blocks
create policy blocks_own on public.blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- orgs
create policy orgs_read on public.orgs for select to authenticated
  using (school_id = public.my_school() and (listed or public.org_role(id) is not null or created_by = auth.uid()));
create policy orgs_update on public.orgs for update to authenticated
  using (public.is_org_officer(id)) with check (public.is_org_officer(id));

create policy org_members_read on public.org_members for select to authenticated
  using (exists (select 1 from public.orgs o where o.id = org_id and o.school_id = public.my_school()));
create policy org_members_officer_write on public.org_members for update to authenticated
  using (public.is_org_officer(org_id));

-- threads / messages: members only
create policy threads_read on public.threads for select to authenticated using (public.is_thread_member(id));
create policy thread_members_read on public.thread_members for select to authenticated using (public.is_thread_member(thread_id));
create policy thread_members_self on public.thread_members for update to authenticated using (user_id = auth.uid());

create policy messages_read on public.messages for select to authenticated using (public.is_thread_member(thread_id));
create policy messages_send on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid() and kind in ('text', 'photo', 'share') and public.is_thread_member(thread_id)
    and not exists (                                   -- blocked people can't message each other
      select 1 from public.thread_members m
      join public.threads t on t.id = m.thread_id and t.kind = 'dm'
      where m.thread_id = messages.thread_id and m.user_id <> auth.uid() and public.is_blocked_between(auth.uid(), m.user_id))
  );
create policy messages_unsend on public.messages for update to authenticated using (sender_id = auth.uid());

-- events
-- helpers that look across events and rsvps without tripping each other's policies
create or replace function public.has_rsvp(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.event_rsvps r where r.event_id = e and r.user_id = auth.uid())
$$;
create or replace function public.event_school(e uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from public.events where id = e
$$;

create policy events_read on public.events for select to authenticated
  using (school_id = public.my_school() and (
    (status in ('scheduled', 'live', 'cancelled') and (publish_at is null or publish_at <= now()) and (
       visibility = 'campus'
       or (visibility = 'org' and public.org_role(org_id) is not null)
       or (visibility = 'invite' and public.has_rsvp(id))))
    or created_by = auth.uid()
    or (org_id is not null and public.is_org_officer(org_id))));
create policy events_insert on public.events for insert to authenticated
  with check (school_id = public.my_school() and created_by = auth.uid() and (
    (org_id is null and host_user_id = auth.uid()) or (org_id is not null and public.is_org_officer(org_id))));
create policy events_update on public.events for update to authenticated
  using (created_by = auth.uid() or (org_id is not null and public.is_org_officer(org_id)));
create policy events_delete on public.events for delete to authenticated
  using (created_by = auth.uid() or (org_id is not null and public.is_org_officer(org_id)));

-- rsvps: who saved an event is visible to the school (powers "Maya + 12 others saved");
-- writes go through rsvp() for capacity rules, except clearing your own
create policy rsvps_read on public.event_rsvps for select to authenticated
  using (public.event_school(event_id) = public.my_school() and not public.is_blocked_between(auth.uid(), user_id));
create policy rsvps_delete_own on public.event_rsvps for delete to authenticated using (user_id = auth.uid());

create policy event_updates_read on public.event_updates for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id));
create policy event_updates_write on public.event_updates for insert to authenticated
  with check (created_by = auth.uid() and exists (
    select 1 from public.events e where e.id = event_id
      and (e.created_by = auth.uid() or (e.org_id is not null and public.is_org_officer(e.org_id)))));

-- posts
create policy posts_read on public.posts for select to authenticated
  using (school_id = public.my_school() and deleted_at is null and not public.is_blocked_between(auth.uid(), author_id));
create policy posts_insert on public.posts for insert to authenticated
  with check (school_id = public.my_school() and author_id = auth.uid()
              and (org_id is null or public.is_org_officer(org_id))
              and (kind <> 'news' or (org_id is not null and exists (select 1 from public.orgs o where o.id = org_id and o.kind = 'official'))));
create policy posts_update on public.posts for update to authenticated
  using (author_id = auth.uid() or (org_id is not null and public.is_org_officer(org_id)));

-- comments
create policy comments_read on public.comments for select to authenticated
  using (deleted_at is null and not public.is_blocked_between(auth.uid(), author_id));
create policy comments_insert on public.comments for insert to authenticated with check (author_id = auth.uid());
create policy comments_update on public.comments for update to authenticated using (author_id = auth.uid());
create policy comment_likes_all on public.comment_likes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy comment_likes_read on public.comment_likes for select to authenticated using (true);

-- tasks: open tasks are visible to the school; once claimed, only the two people involved
create policy tasks_read on public.tasks for select to authenticated
  using (school_id = public.my_school() and not public.is_blocked_between(auth.uid(), poster_id) and (
    status = 'open' or auth.uid() in (poster_id, claimer_id)));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (school_id = public.my_school() and poster_id = auth.uid() and status = 'open' and claimer_id is null);
create policy tasks_update_open on public.tasks for update to authenticated
  using (poster_id = auth.uid() and status = 'open') with check (poster_id = auth.uid() and status = 'open');

create policy ratings_read on public.task_ratings for select to authenticated using (true);

-- money: read your own only; writes happen in functions
create policy ledger_own on public.ledger_entries for select to authenticated using (user_id = auth.uid());
create policy stripe_own on public.stripe_accounts for select to authenticated using (user_id = auth.uid());
create policy payouts_own on public.payouts for select to authenticated using (user_id = auth.uid());

-- pins: live ones at your school
create policy pins_read on public.pins for select to authenticated
  using (school_id = public.my_school() and resolved_at is null and (expires_at is null or expires_at > now())
         and not public.is_blocked_between(auth.uid(), author_id));
create policy pins_update_own on public.pins for update to authenticated using (author_id = auth.uid());
create policy pins_delete_own on public.pins for delete to authenticated using (author_id = auth.uid());
create policy pin_thanks_all on public.pin_thanks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy pin_thanks_read on public.pin_thanks for select to authenticated using (true);

-- live location: you, and accepted friends when you're sharing with friends
create policy locations_read on public.user_locations for select to authenticated
  using (user_id = auth.uid() or (
    public.are_friends(auth.uid(), user_id)
    and (select location_mode from public.profiles where id = user_id) <> 'off'
    and updated_at > now() - interval '2 hours'));
create policy locations_delete_own on public.user_locations for delete to authenticated using (user_id = auth.uid());

-- reports: write via report(); you can see your own
create policy reports_own on public.reports for select to authenticated using (reporter_id = auth.uid());
create policy flags_read on public.profile_flags for select to authenticated using (true);

-- notifications / push tokens: yours
create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark on public.notifications for update to authenticated using (user_id = auth.uid());
create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- grants ----------
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant select on public.schools to anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.system_message(uuid, text, jsonb) from authenticated;
revoke execute on function public.complete_task_internal(uuid, boolean) from authenticated;
revoke execute on function public.auto_confirm_due_tasks() from authenticated;
revoke execute on function public.approve_verification(uuid) from authenticated;
revoke execute on function public.hook_before_user_created(jsonb) from authenticated;
