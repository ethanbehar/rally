-- Upvotes tell the author, but never one at a time: only at the first one, then 5, 10, 25, 50, 100, 250, 500,
-- 1000 and on. Each milestone replaces the post's last unread one, so it's one line that counts up, not a pile.
-- Kind 'posts', switchable off in settings like the other kinds. Sample data (rally.bypass) doesn't notify.
create table if not exists public.post_upvote_notes (
  post_id uuid primary key references public.posts (id) on delete cascade,
  n       int not null
);
alter table public.post_upvote_notes enable row level security;   -- only the trigger touches it

create or replace function public.upvote_milestone() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.posts; n int; said int; what text;
begin
  if coalesce(current_setting('rally.bypass', true), '') = 'on' then return null; end if;
  select * into p from posts where id = new.post_id;
  if p.id is null or p.author_id is null or p.author_id = new.user_id then return null; end if;
  select count(*) into n from post_votes where post_id = new.post_id;
  if not (n in (1, 5, 10, 25, 50, 100, 250, 500) or (n >= 1000 and n % 1000 = 0)) then return null; end if;
  select pn.n into said from post_upvote_notes pn where pn.post_id = new.post_id;
  if said is not null and said >= n then return null; end if;   -- taken back and given again: already told
  insert into post_upvote_notes (post_id, n) values (new.post_id, n) on conflict (post_id) do update set n = excluded.n;
  delete from notifications where user_id = p.author_id and kind = 'posts' and link = '/post/' || p.id and read_at is null;
  what := coalesce(nullif(trim(p.title), ''), left(regexp_replace(coalesce(p.body, ''), '\s+', ' ', 'g'), 60));
  perform public.notify(p.author_id, 'posts', case when n = 1 then 'someone upvoted your post' else 'your post has ' || n || ' upvotes' end,
                        '/post/' || p.id, nullif(what, ''));
  return null;
end $$;
drop trigger if exists post_votes_milestone on public.post_votes;
create trigger post_votes_milestone after insert on public.post_votes for each row execute function public.upvote_milestone();
