-- News access for orgs: an active org asks for a news category, a campus mod reviews it, and from then on its
-- officers can post news to the whole campus. Official orgs (registrar, dining) keep their access as before.

alter table public.orgs add column news_cat text check (news_cat in ('campus', 'deals', 'stugov', 'press', 'official'));
alter table public.posts add column news_cat text check (news_cat in ('campus', 'deals', 'stugov', 'press', 'official'));
alter table public.posts add column sub text check (char_length(sub) <= 60);   -- the small when/where line under a headline

create table public.news_requests (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.orgs (id) on delete cascade,
  category     text not null check (category in ('campus', 'deals', 'stugov', 'press', 'official')),
  why          text not null check (char_length(why) between 10 and 280),
  status       text not null default 'wait' check (status in ('wait', 'ok', 'no')),
  note         text check (char_length(note) <= 200),
  requested_by uuid references public.profiles (id) on delete set null,
  decided_by   uuid references public.profiles (id) on delete set null,
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);
create unique index news_requests_open on public.news_requests (org_id) where status = 'wait';
create index on public.news_requests (org_id, created_at desc);
alter table public.news_requests enable row level security;
create policy news_requests_read on public.news_requests for select to authenticated using (public.is_org_officer(org_id) or public.is_admin());

create or replace function public.request_news(o uuid, cat text, w text) returns uuid
language plpgsql security definer set search_path = public as $$
declare og public.orgs; rid uuid;
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  select * into og from public.orgs where id = o;
  if og.status <> 'active' then raise exception 'your org has to be approved first'; end if;
  if og.news_cat is not null then raise exception 'your org can already post news'; end if;
  if char_length(btrim(coalesce(w, ''))) < 10 then raise exception 'add a line about what you''d post'; end if;
  if exists (select 1 from public.news_requests where org_id = o and status = 'wait') then raise exception 'a request is already waiting'; end if;
  if exists (select 1 from public.news_requests where org_id = o and status = 'no' and decided_at > now() - interval '7 days') then
    raise exception 'that was declined recently. you can ask again in a week';
  end if;
  insert into public.news_requests (org_id, category, why, requested_by) values (o, cat, btrim(w), auth.uid()) returning id into rid;
  insert into public.notifications (user_id, kind, title, body, link)
    select a.user_id, 'system', og.name || ' asked to post news', left(btrim(w), 120), '/admin?tab=news'
      from public.admins a join public.profiles p on p.id = a.user_id where p.school_id = og.school_id;
  return rid;
end $$;

create or replace function public.cancel_news_request(o uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  delete from public.news_requests where org_id = o and status = 'wait';
end $$;

-- a mod approves (optionally under a different category) or declines; the org's officers hear back either way
create or replace function public.decide_news(r uuid, ok boolean, cat text default null, n text default null) returns void
language plpgsql security definer set search_path = public as $$
declare rq public.news_requests; og public.orgs; c text;
begin
  if not public.is_admin() then raise exception 'mods only'; end if;
  select * into rq from public.news_requests where id = r and status = 'wait';
  if not found then raise exception 'already decided'; end if;
  select * into og from public.orgs where id = rq.org_id;
  if og.school_id <> public.my_school() then raise exception 'not your school'; end if;
  c := coalesce(cat, rq.category);
  update public.news_requests set status = case when ok then 'ok' else 'no' end, category = c, note = nullif(btrim(coalesce(n, '')), ''), decided_by = auth.uid(), decided_at = now() where id = r;
  if ok then update public.orgs set news_cat = c where id = rq.org_id; end if;
  insert into public.notifications (user_id, kind, title, body, link)
    select m.user_id, 'system',
           case when ok then og.name || ' can post news now' else 'news request declined' end,
           case when ok then 'approved by a campus mod. post from your org tools.' else coalesce(nullif(btrim(coalesce(n, '')), ''), 'a campus mod reviewed it. you can ask again in a week.') end,
           '/org/news/' || rq.org_id
      from public.org_members m where m.org_id = rq.org_id and m.role <> 'member';
end $$;

create or replace function public.revoke_news(o uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'mods only'; end if;
  if (select school_id from public.orgs where id = o) <> public.my_school() then raise exception 'not your school'; end if;
  update public.orgs set news_cat = null where id = o;
end $$;

-- the mod page: open requests first, then decided ones, and who has access now
create or replace function public.mod_news() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() then '{}'::jsonb else jsonb_build_object(
    'requests', coalesce((select jsonb_agg(x order by x.open desc, x.created_at desc) from (
      select r.id, r.org_id, r.category, r.why, r.status, r.created_at, (r.status = 'wait') as open, o.name, o.logo_path, o.color, o.initials,
             (select count(*) from public.org_members m where m.org_id = o.id) as members,
             (select count(*) from public.org_members m where m.org_id = o.id and m.role <> 'member') as officers
        from public.news_requests r join public.orgs o on o.id = r.org_id
       where o.school_id = public.my_school() order by r.created_at desc limit 60) x), '[]'::jsonb),
    'have', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'logo_path', o.logo_path, 'color', o.color, 'initials', o.initials, 'cat', coalesce(o.news_cat, 'official'), 'official', o.kind = 'official') order by o.name)
        from public.orgs o where o.school_id = public.my_school() and o.status = 'active' and (o.news_cat is not null or o.kind = 'official')), '[]'::jsonb)) end
$$;

-- one way in for a news post: checks access, stamps the category, at most three a day per org
create or replace function public.post_news(o uuid, headline text, b text default null, s text default null, img text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare og public.orgs; pid uuid; c text;
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  select * into og from public.orgs where id = o;
  c := case when og.kind = 'official' then coalesce(og.news_cat, 'official') else og.news_cat end;
  if c is null or og.status <> 'active' then raise exception 'your org doesn''t have news access yet'; end if;
  if char_length(btrim(coalesce(headline, ''))) < 6 then raise exception 'give it a headline'; end if;
  if (select count(*) from public.posts where org_id = o and kind = 'news' and created_at > now() - interval '1 day') >= 3 then
    raise exception 'three news posts a day is the limit';
  end if;
  insert into public.posts (school_id, author_id, org_id, kind, title, body, sub, news_cat, image_paths)
    values (og.school_id, auth.uid(), o, 'news', left(btrim(headline), 90), nullif(left(btrim(coalesce(b, '')), 600), ''), nullif(left(btrim(coalesce(s, '')), 60), ''), c,
            case when img is null then '{}'::text[] else array[img] end)
    returning id into pid;
  return pid;
end $$;

-- direct inserts of news stay possible for orgs with access (official, or approved by a mod)
drop policy posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated
  with check (school_id = public.my_school() and author_id = auth.uid() and kind in ('text', 'news', 'recap')
              and (org_id is null or public.is_org_officer(org_id))
              and (kind <> 'news' or (org_id is not null and exists (select 1 from public.orgs o where o.id = org_id and (o.kind = 'official' or o.news_cat is not null)))));

grant execute on function public.request_news(uuid, text, text), public.cancel_news_request(uuid), public.decide_news(uuid, boolean, text, text), public.revoke_news(uuid), public.mod_news(), public.post_news(uuid, text, text, text, text) to authenticated;
