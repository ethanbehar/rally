-- The daily drop (one prompt a day; you see friends' answers once you've answered) and
-- photo of the week (the recap photo people talked about most).

create table public.drop_answers (
  day        date not null default (now() at time zone 'America/New_York')::date,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now(),
  primary key (day, user_id)
);
alter table public.drop_answers enable row level security;

create or replace function public.answered_drop(d date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.drop_answers where day = d and user_id = auth.uid())
$$;
-- your own always; friends' only after you've answered that day
create policy drop_read on public.drop_answers for select to authenticated
  using (user_id = auth.uid() or (public.answered_drop(day) and public.are_friends(auth.uid(), user_id) and not public.is_suspended(user_id)));
create policy drop_insert on public.drop_answers for insert to authenticated
  with check (user_id = auth.uid() and day = (now() at time zone 'America/New_York')::date);
create policy drop_delete on public.drop_answers for delete to authenticated using (user_id = auth.uid());
create trigger no_suspended_drops before insert on public.drop_answers for each row execute function public.block_suspended();

-- the most-commented recap photo from the last 7 days at your school
create or replace function public.photo_of_week()
returns table (post_id uuid, image_path text, title text, org_name text, author_name text, comments int)
language sql stable security definer set search_path = public as $$
  select p.id, p.image_paths[1], p.title, o.name, a.full_name,
         (select count(*)::int from public.comments c where c.target_type = 'post' and c.target_id = p.id)
  from public.posts p
  left join public.orgs o on o.id = p.org_id
  left join public.profiles a on a.id = p.author_id
  where p.school_id = public.my_school() and p.kind = 'recap' and p.deleted_at is null
    and coalesce(array_length(p.image_paths, 1), 0) > 0 and p.created_at > now() - interval '7 days'
    and (p.author_id is null or (not public.is_suspended(p.author_id) and not public.is_blocked_between(auth.uid(), p.author_id)))
  order by 6 desc, p.created_at desc limit 1
$$;

grant select, insert, delete on public.drop_answers to authenticated;
grant all on public.drop_answers to service_role;
grant execute on function public.answered_drop(date), public.photo_of_week() to authenticated;
