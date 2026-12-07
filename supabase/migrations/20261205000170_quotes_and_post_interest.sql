-- The goose's lines (shown on empty pages and at the end of the feed), editable from the admin page instead of
-- living in the app's code. One list for all of Rally. An empty list means the app falls back to its built-in ones.
create table if not exists public.goose_quotes (
  id         uuid primary key default gen_random_uuid(),
  body       text not null check (char_length(body) between 3 and 90),
  pos        int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.goose_quotes enable row level security;

create or replace function public.goose_quotes() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(body order by pos, created_at), '{}') from goose_quotes
$$;

-- replace the whole list (admins only): one line each, blanks and repeats dropped
create or replace function public.set_goose_quotes(lines text[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; l text; i int := 0;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if coalesce(array_length(lines, 1), 0) > 200 then raise exception 'that''s over 200 lines'; end if;
  delete from goose_quotes;
  foreach l in array coalesce(lines, '{}') loop
    l := trim(regexp_replace(l, '\s+', ' ', 'g')); i := i + 1;
    if char_length(l) between 3 and 90 and not exists (select 1 from goose_quotes where lower(body) = lower(l)) then
      insert into goose_quotes (body, pos) values (l, i); n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.goose_quotes(), public.set_goose_quotes(text[]) from public;
grant execute on function public.goose_quotes() to anon, authenticated;
grant execute on function public.set_goose_quotes(text[]) to authenticated;
