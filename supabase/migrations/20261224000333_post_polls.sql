-- a quick poll on a feed post: two to four options, one vote each, counts shown once you've voted.
-- the options live on the post; votes are in their own table (functions only).
alter table public.posts add column if not exists poll jsonb;
create table if not exists public.post_poll_votes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  option_idx smallint not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_poll_votes enable row level security;

create or replace function public.post_poll_set(post uuid, options text[]) returns void language plpgsql security definer set search_path = public as $$
declare opts text[];
begin
  select array_agg(left(trim(o), 60)) into opts from unnest(options) o where char_length(trim(o)) > 0;
  if coalesce(array_length(opts, 1), 0) not between 2 and 4 then raise exception 'a poll needs 2 to 4 options'; end if;
  if not exists (select 1 from posts where id = post and author_id = auth.uid() and deleted_at is null) then raise exception 'not your post'; end if;
  if exists (select 1 from post_poll_votes where post_id = post) then raise exception 'people have already voted'; end if;
  perform set_config('rally.bypass', 'on', true);
  update posts set poll = jsonb_build_object('options', to_jsonb(opts)) where id = post;
end $$;

create or replace function public.post_poll(post uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select case when p.poll is null then null else jsonb_build_object('options', p.poll->'options',
    'counts', (select jsonb_agg((select count(*) from post_poll_votes v where v.post_id = p.id and v.option_idx = i.n - 1) order by i.n) from jsonb_array_elements(p.poll->'options') with ordinality as i(o, n)),
    'total', (select count(*) from post_poll_votes v where v.post_id = p.id),
    'mine', (select option_idx from post_poll_votes v where v.post_id = p.id and v.user_id = auth.uid())) end
  from posts p where p.id = post and p.deleted_at is null and (p.school_id = public.my_school() or p.author_id = auth.uid()) $$;

create or replace function public.post_poll_vote(post uuid, idx int) returns jsonb language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if public.is_suspended() then raise exception 'your account is paused'; end if;
  select jsonb_array_length(p.poll->'options') into n from posts p where p.id = post and p.deleted_at is null and p.poll is not null and p.school_id = public.my_school();
  if n is null then raise exception 'no poll here'; end if;
  if idx < 0 or idx >= n then raise exception 'pick one of the options'; end if;
  insert into post_poll_votes (post_id, user_id, option_idx) values (post, auth.uid(), idx)
    on conflict (post_id, user_id) do update set option_idx = excluded.option_idx, created_at = now();
  return public.post_poll(post);
end $$;
grant execute on function public.post_poll_set(uuid, text[]), public.post_poll(uuid), public.post_poll_vote(uuid, int) to authenticated;
