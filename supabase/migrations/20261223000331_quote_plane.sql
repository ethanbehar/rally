-- a duck line Ethan asked for
insert into public.goose_quotes (body, pos)
select 'i clap when the plane lands', coalesce((select max(pos) from public.goose_quotes), 0) + 1
where not exists (select 1 from public.goose_quotes where body = 'i clap when the plane lands');
