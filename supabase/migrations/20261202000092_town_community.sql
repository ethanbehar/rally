-- The Troy community side, for admins only while it takes shape. It's built around three things people in town
-- struggle with: hiring someone reliable for a job (and students who'd do it), finding local businesses neighbors
-- actually vouch for, and knowing what's on around here through the year (fireworks, beaches, festivals, rec leagues).

-- jobs people in town need done; students could pick them up
create table if not exists public.town_jobs (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id) on delete cascade,
  title       text not null check (char_length(title) between 3 and 80),
  details     text check (char_length(details) <= 600),
  kind        text not null default 'help' check (kind in ('help', 'yard', 'moving', 'painting', 'cleaning', 'tutoring', 'childcare', 'tech', 'other')),
  pay_text    text check (char_length(pay_text) <= 40),
  when_text   text check (char_length(when_text) <= 60),
  area        text check (char_length(area) <= 60),
  contact     text check (char_length(contact) <= 80),
  status      text not null default 'open' check (status in ('open', 'taken', 'done')),
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

-- local businesses and tradespeople, with neighbors vouching for them
create table if not exists public.local_pros (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id) on delete cascade,
  name        text not null check (char_length(name) between 2 and 80),
  trade       text not null check (trade in ('painter', 'plumber', 'electrician', 'contractor', 'roofer', 'handyman', 'cleaner', 'landscaper', 'movers', 'hvac', 'auto', 'other')),
  area        text check (char_length(area) <= 60),
  phone       text check (char_length(phone) <= 30),
  website     text check (char_length(website) <= 200),
  about       text check (char_length(about) <= 300),
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  unique (school_id, name, trade)
);
create table if not exists public.pro_vouches (
  pro_id      uuid not null references public.local_pros (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  again       boolean not null default true,             -- would hire them again
  fair        smallint check (fair between 1 and 3),     -- 1 pricey, 2 fair, 3 a deal
  note        text check (char_length(note) <= 280),
  job         text check (char_length(job) <= 60),       -- "repainted our living room"
  created_at  timestamptz not null default now(),
  primary key (pro_id, user_id)
);

-- what's on around here, through the year
create table if not exists public.town_guide (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools (id) on delete cascade,
  title       text not null check (char_length(title) between 3 and 80),
  kind        text not null check (kind in ('holiday', 'outdoors', 'market', 'festival', 'club', 'other')),
  when_text   text check (char_length(when_text) <= 80),
  where_text  text check (char_length(where_text) <= 80),
  blurb       text check (char_length(blurb) <= 240),
  months      smallint[] not null default '{}',          -- 1-12; empty means any time of year
  link        text check (char_length(link) <= 200),
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['town_jobs', 'local_pros', 'pro_vouches', 'town_guide'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_admin', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

create or replace function public.local_pros_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'trade', p.trade, 'area', p.area, 'phone', p.phone, 'website', p.website, 'about', p.about,
      'vouches', (select count(*) from public.pro_vouches v where v.pro_id = p.id),
      'again', (select round(100.0 * avg(case when v.again then 1 else 0 end)) from public.pro_vouches v where v.pro_id = p.id),
      'fair', (select round(avg(v.fair), 1) from public.pro_vouches v where v.pro_id = p.id),
      'mine', exists (select 1 from public.pro_vouches v where v.pro_id = p.id and v.user_id = auth.uid()),
      'notes', coalesce((select jsonb_agg(jsonb_build_object('note', v.note, 'job', v.job, 'again', v.again, 'name', split_part(pr.full_name, ' ', 1), 'at', v.created_at) order by v.created_at desc)
                 from public.pro_vouches v join public.profiles pr on pr.id = v.user_id where v.pro_id = p.id and (v.note is not null or v.job is not null)), '[]'::jsonb))
    order by (select count(*) from public.pro_vouches v where v.pro_id = p.id) desc, p.name), '[]'::jsonb)
  from public.local_pros p where public.is_admin() and p.school_id = public.my_school()
$$;
grant execute on function public.local_pros_list() to authenticated;

-- a few things that happen around Troy every year (dates move, so each says when to check)
do $$
declare s uuid;
begin
  select id into s from public.schools where 'rpi.edu' = any (email_domains);
  if s is null or exists (select 1 from public.town_guide where school_id = s) then return; end if;
  insert into public.town_guide (school_id, title, kind, when_text, where_text, blurb, months) values
    (s, 'Victorian Stroll', 'festival', 'early december · check the date', 'downtown Troy', 'Troy''s holiday street festival: carolers, costumes, food and shops open all day.', '{11,12}'),
    (s, 'Fourth of July fireworks', 'holiday', 'july 4th · check this year''s spots', 'around the Capital Region', 'find where fireworks are this year, and where to watch from without the crowd.', '{6,7}'),
    (s, 'Troy Waterfront Farmers Market', 'market', 'saturdays · year-round', 'downtown, indoors in winter', 'local farms, bakers and food trucks every saturday.', '{}'),
    (s, 'Troy Night Out', 'festival', 'last friday of the month', 'downtown', 'shops and galleries stay open late with music on the street.', '{}'),
    (s, 'Grafton Lakes State Park', 'outdoors', 'beach open in summer', '25 min drive', 'swimming beach, kayaks and trails. the closest real beach day.', '{6,7,8}'),
    (s, 'Peebles Island State Park', 'outdoors', 'spring through fall', '15 min bike', 'river loop where the mohawk meets the hudson.', '{4,5,6,7,8,9,10}');
end $$;
