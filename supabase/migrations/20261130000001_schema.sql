-- Rally core schema
-- Everything is scoped to a school. A user belongs to exactly one school,
-- decided by the domain of the school email they signed up with.

create extension if not exists pgcrypto;
create extension if not exists citext;

-- ---------- enums ----------
create type public.user_role        as enum ('student', 'alum');
create type public.verify_status    as enum ('pending', 'approved', 'rejected');
create type public.friend_status    as enum ('pending', 'accepted');
create type public.org_kind         as enum ('club', 'greek', 'official');
create type public.org_status       as enum ('pending', 'active', 'suspended');
create type public.join_policy      as enum ('open', 'request', 'invite');
create type public.member_role      as enum ('member', 'officer', 'owner');
create type public.member_status    as enum ('active', 'requested', 'invited');
create type public.thread_kind      as enum ('dm', 'group', 'org_channel', 'task');
create type public.message_kind     as enum ('text', 'photo', 'system', 'share');
create type public.event_visibility as enum ('campus', 'org', 'invite');
create type public.event_status     as enum ('draft', 'scheduled', 'live', 'cancelled');
create type public.rsvp_status      as enum ('saved', 'going', 'not_going');
create type public.post_kind        as enum ('text', 'news', 'new_org', 'recap');
create type public.target_type      as enum ('event', 'post', 'task', 'pin', 'profile', 'message', 'org');
create type public.task_kind        as enum ('pickup', 'service');
create type public.task_status      as enum ('open', 'claimed', 'proof', 'review', 'completed', 'cancelled', 'disputed');
create type public.pin_kind         as enum ('food', 'hang', 'need', 'alert', 'lost', 'found');
create type public.report_reason    as enum ('photo', 'name', 'not_student', 'harassment', 'spam', 'unsafe', 'other');
create type public.report_status    as enum ('open', 'actioned', 'dismissed');
create type public.ledger_kind      as enum ('task_earning', 'task_charge', 'task_refund', 'payout', 'adjustment');
create type public.location_mode    as enum ('off', 'friends', 'groups');

-- ---------- schools ----------
create table public.schools (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  short_name    text not null,
  email_domains text[] not null,               -- e.g. {rpi.edu}
  city          text,
  lat           double precision,
  lng           double precision,
  created_at    timestamptz not null default now()
);

-- ---------- profiles ----------
create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  school_id        uuid not null references public.schools (id),
  school_email     citext not null unique,
  full_name        text not null default '',
  name_changed_at  timestamptz,
  class_year       smallint check (class_year between 1990 and 2100),
  major            text,
  pronouns         text,
  bio              text check (char_length(bio) <= 150),
  hometown         text,
  dorm             text,
  avatar_path      text,
  role             public.user_role not null default 'student',
  verified         boolean not null default false,
  verified_at      timestamptz,
  personal_email   citext,
  location_mode    public.location_mode not null default 'friends',
  onboarded        boolean not null default false,
  created_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  constraint full_name_len check (char_length(full_name) <= 40),
  constraint personal_not_school check (personal_email is null or personal_email <> school_email)
);
create index on public.profiles (school_id);

-- ID + selfie verification. Images are deleted once reviewed; only the outcome is kept.
create table public.verifications (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  status        public.verify_status not null default 'pending',
  id_image_path text,
  selfie_path   text,
  name_on_id    text,
  reason        text,
  created_at    timestamptz not null default now(),
  reviewed_at   timestamptz
);
create index on public.verifications (user_id, created_at desc);

-- ---------- social graph ----------
create table public.friendships (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status       public.friend_status not null default 'pending',
  close        boolean not null default false,   -- requester marked addressee as close friend
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
create index on public.friendships (addressee_id);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

-- ---------- orgs ----------
create table public.orgs (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id),
  name        text not null check (char_length(name) between 2 and 60),
  slug        text not null,
  initials    text not null default '',
  tagline     text check (char_length(tagline) <= 40),
  about       text,
  category    text not null default 'interest',
  kind        public.org_kind not null default 'club',
  logo_path   text,
  color       text not null default '#ffd5d8',
  join_policy public.join_policy not null default 'open',
  listed      boolean not null default true,
  status      public.org_status not null default 'pending',
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (school_id, slug),
  -- official campus accounts must have a logo
  constraint official_needs_logo check (kind <> 'official' or logo_path is not null)
);

create table public.org_members (
  org_id    uuid not null references public.orgs (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  role      public.member_role not null default 'member',
  title     text,
  status    public.member_status not null default 'active',
  joined_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on public.org_members (user_id);

-- ---------- chat ----------
create table public.threads (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references public.schools (id),
  kind       public.thread_kind not null,
  name       text,
  org_id     uuid references public.orgs (id) on delete cascade,
  task_id    uuid,                                -- fk added after tasks
  officers_only boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table public.thread_members (
  thread_id    uuid not null references public.threads (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  muted        boolean not null default false,
  pinned       boolean not null default false,
  joined_at    timestamptz not null default now(),
  primary key (thread_id, user_id)
);
create index on public.thread_members (user_id);

create table public.messages (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references public.threads (id) on delete cascade,
  sender_id  uuid references public.profiles (id) on delete set null,   -- null = system message
  kind       public.message_kind not null default 'text',
  body       text check (char_length(body) <= 4000),
  image_path text,
  reply_to   uuid references public.messages (id) on delete set null,
  meta       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.messages (thread_id, created_at desc);

-- ---------- events ----------
create table public.events (
  id               uuid primary key default gen_random_uuid(),
  school_id        uuid not null references public.schools (id),
  org_id           uuid references public.orgs (id) on delete cascade,
  host_user_id     uuid references public.profiles (id) on delete cascade,
  title            text not null check (char_length(title) between 2 and 80),
  description      text,
  starts_at        timestamptz not null,
  ends_at          timestamptz,
  location_name    text,
  lat              double precision,
  lng              double precision,
  is_online        boolean not null default false,
  link             text,
  cover_path       text,
  capacity         integer check (capacity is null or capacity > 0),
  signup_required  boolean not null default false,
  signups_close_at timestamptz,
  ticket_cents     integer not null default 0 check (ticket_cents >= 0),
  free_note        text,                           -- "free food", "free candy"
  visibility       public.event_visibility not null default 'campus',
  status           public.event_status not null default 'scheduled',
  publish_at       timestamptz,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  check (org_id is not null or host_user_id is not null),
  check (ends_at is null or ends_at >= starts_at)
);
create index on public.events (school_id, starts_at);

create table public.event_rsvps (
  event_id      uuid not null references public.events (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  status        public.rsvp_status not null default 'saved',
  checked_in_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index on public.event_rsvps (user_id);

create table public.event_updates (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 500),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- posts / news ----------
create table public.posts (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id),
  author_id   uuid references public.profiles (id) on delete set null,
  org_id      uuid references public.orgs (id) on delete cascade,
  kind        public.post_kind not null default 'text',
  title       text check (char_length(title) <= 120),
  body        text check (char_length(body) <= 4000),
  image_paths text[] not null default '{}',
  event_id    uuid references public.events (id) on delete set null,
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index on public.posts (school_id, created_at desc);

create table public.comments (
  id          uuid primary key default gen_random_uuid(),
  target_type public.target_type not null check (target_type in ('event', 'post', 'task', 'pin')),
  target_id   uuid not null,
  author_id   uuid references public.profiles (id) on delete set null,
  parent_id   uuid references public.comments (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 1000),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index on public.comments (target_type, target_id, created_at);

create table public.comment_likes (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  primary key (comment_id, user_id)
);

-- ---------- tasks ----------
create table public.tasks (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null references public.schools (id),
  poster_id       uuid not null references public.profiles (id) on delete cascade,
  title           text not null check (char_length(title) between 3 and 80),
  details         text check (char_length(details) <= 1000),
  kind            public.task_kind not null default 'service',
  pay_cents       integer not null check (pay_cents >= 500 and pay_cents <= 50000),
  location_name   text,
  from_name       text,
  to_name         text,
  lat             double precision,
  lng             double precision,
  due_at          timestamptz,
  est_minutes     integer check (est_minutes is null or est_minutes between 5 and 600),
  status          public.task_status not null default 'open',
  step            smallint not null default 0,   -- index into the step list for this kind
  claimer_id      uuid references public.profiles (id) on delete set null,
  claimed_at      timestamptz,
  proof_path      text,
  submitted_at    timestamptz,
  auto_confirm_at timestamptz,
  completed_at    timestamptz,
  cancelled_at    timestamptz,
  payment_intent_id text,                         -- Stripe; set by the payments function
  paid_held       boolean not null default false, -- true once the charge is authorized
  thread_id       uuid references public.threads (id) on delete set null,
  created_at      timestamptz not null default now(),
  check (claimer_id is null or claimer_id <> poster_id)
);
create index on public.tasks (school_id, status, created_at desc);
create index on public.tasks (claimer_id);
alter table public.threads add constraint threads_task_fk foreign key (task_id) references public.tasks (id) on delete cascade;

create table public.task_ratings (
  task_id     uuid not null references public.tasks (id) on delete cascade,
  rater_id    uuid not null references public.profiles (id) on delete cascade,
  ratee_id    uuid not null references public.profiles (id) on delete cascade,
  would_again boolean not null,
  tags        text[] not null default '{}',
  created_at  timestamptz not null default now(),
  primary key (task_id, rater_id)
);

-- ---------- money ----------
create table public.ledger_entries (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  amount_cents integer not null,                  -- + credit to the user, - debit
  kind         public.ledger_kind not null,
  task_id      uuid references public.tasks (id) on delete set null,
  stripe_ref   text,
  note         text,
  created_at   timestamptz not null default now()
);
create index on public.ledger_entries (user_id, created_at desc);

create table public.stripe_accounts (
  user_id           uuid primary key references public.profiles (id) on delete cascade,
  account_id        text not null unique,          -- Connect account (payouts)
  customer_id       text unique,                   -- Customer (paying for tasks)
  payouts_enabled   boolean not null default false,
  updated_at        timestamptz not null default now()
);

create table public.payouts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 500),
  fee_cents    integer not null default 0,
  instant      boolean not null default false,
  status       text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  stripe_transfer_id text,
  created_at   timestamptz not null default now()
);

-- ---------- pins ----------
create table public.pins (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references public.schools (id),
  author_id     uuid not null references public.profiles (id) on delete cascade,
  kind          public.pin_kind not null,
  body          text not null check (char_length(body) between 2 and 80),
  location_name text,
  lat           double precision not null,
  lng           double precision not null,
  image_path    text,
  expires_at    timestamptz,                      -- null = until resolved (lost & found)
  resolved_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index on public.pins (school_id, created_at desc);

create table public.pin_thanks (
  pin_id  uuid not null references public.pins (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (pin_id, user_id)
);

-- ---------- live location ----------
create table public.user_locations (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  lat        double precision not null,
  lng        double precision not null,
  place_name text,
  updated_at timestamptz not null default now()
);

-- ---------- safety ----------
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  target_type public.target_type not null,
  target_id   uuid not null,
  reason      public.report_reason not null,
  details     text check (char_length(details) <= 1000),
  status      public.report_status not null default 'open',
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  unique (reporter_id, target_type, target_id)
);
create index on public.reports (target_type, target_id, status);

-- profile fields hidden after enough reports, until the person verifies
create table public.profile_flags (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  hide_photo  boolean not null default false,
  hide_name   boolean not null default false,
  updated_at  timestamptz not null default now()
);

-- ---------- notifications ----------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null,
  title      text not null,
  body       text,
  link       text,                                 -- deep link path, e.g. /task/<id>
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

create table public.push_tokens (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  token      text not null,
  platform   text not null check (platform in ('ios', 'android', 'web')),
  created_at timestamptz not null default now(),
  primary key (user_id, token)
);
