-- Photo of the week, for quiet weeks and the early days. The contest already ran itself (send in all week, vote
-- friday to sunday, the winner goes up monday, three flags take an entry out). Now:
--   - a thin week fills itself in: if fewer than four people sent a photo by friday, the vote is topped up with
--     photos people put in this week's event albums (one per person, credited to them), so there's still a contest
--   - a stale winner comes down: after four weeks with no new winner the school's own banner goes back up
--   - the winner hears about it monday, and a top-up photo's owner hears their photo is in the running
--   - rally's team can step in but never has to: pick the winner for a week, or take any entry out at once

alter table public.potw_entries add column if not exists source text not null default 'sent' check (source in ('sent', 'album'));
alter table public.potw_entries add column if not exists chosen boolean not null default false;

-- friday: top up any school whose vote would be thin
create or replace function public.potw_fill() returns void
language plpgsql security definer set search_path = public as $$
declare wk date := public.potw_week(); s record; r record; have int;
begin
  for s in select id from public.schools loop
    select count(*) into have from potw_entries where school_id = s.id and week = wk and removed_at is null;
    if have >= 4 then continue; end if;
    for r in
      select distinct on (p.author_id) p.author_id, p.image_paths[1] as img, p.title
        from public.posts p
       where p.school_id = s.id and p.kind = 'recap' and p.deleted_at is null and coalesce(array_length(p.image_paths, 1), 0) > 0
         and p.created_at > now() - interval '8 days' and not public.is_suspended(p.author_id)
         and not exists (select 1 from potw_entries x where x.author_id = p.author_id and x.week = wk)
       order by p.author_id, coalesce(array_length(p.image_paths, 1), 0) desc, p.created_at desc
       limit 6 - have
    loop
      insert into potw_entries (school_id, author_id, image_path, week, source) values (s.id, r.author_id, r.img, wk, 'album') on conflict do nothing;
      perform public.notify(r.author_id, 'potw', 'your photo is up for photo of the week', '/', 'from ' || coalesce(r.title, 'an event album') || ' · voting is open till sunday');
    end loop;
  end loop;
end $$;

-- the banner: the latest winner, by share of match-ups won. a winner rally's team chose for a week comes first.
-- nothing from the last four weeks: no photo, and the school's own banner shows instead.
create or replace function public.photo_of_week()
returns table (post_id uuid, image_path text, title text, org_name text, author_name text, comments int)
language sql stable security definer set search_path = public as $$
  with scored as (
    select e.id, e.image_path, e.week, e.created_at, e.chosen, a.full_name,
           (select count(*) from potw_ballots b where b.winner_id = e.id) as wins,
           (select count(*) from potw_ballots b where b.loser_id = e.id) as losses
    from potw_entries e join profiles a on a.id = e.author_id
    where e.school_id = public.my_school() and e.removed_at is null and e.week < public.potw_week()
      and e.week >= public.potw_week() - 28 and not public.is_suspended(e.author_id)
  )
  select id, image_path, null::text, null::text, full_name, 0
  from scored
  order by week desc, chosen desc, (wins + 1.0) / (wins + losses + 2.0) desc, wins desc, created_at
  limit 1
$$;

-- monday: tell each school's winner
create or replace function public.potw_announce() returns void
language plpgsql security definer set search_path = public as $$
declare s record; w record; wk date := public.potw_week() - 7;
begin
  for s in select id from public.schools loop
    select e.author_id into w from potw_entries e
     where e.school_id = s.id and e.week = wk and e.removed_at is null and not public.is_suspended(e.author_id)
     order by e.chosen desc,
       ((select count(*) from potw_ballots b where b.winner_id = e.id) + 1.0) / ((select count(*) from potw_ballots b where b.winner_id = e.id or b.loser_id = e.id) + 2.0) desc,
       (select count(*) from potw_ballots b where b.winner_id = e.id) desc, e.created_at
     limit 1;
    if w.author_id is not null then
      perform public.notify(w.author_id, 'potw', 'your photo is the photo of the week', '/', 'it''s the banner on everyone''s home page this week');
    end if;
  end loop;
end $$;

-- rally's team: choose a week's winner (or undo it), whatever the votes said
create or replace function public.potw_choose(e uuid, on_ boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare en potw_entries;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into en from potw_entries where id = e;
  if en.id is null then raise exception 'not found'; end if;
  update potw_entries set chosen = false where school_id = en.school_id and week = en.week;
  if on_ then update potw_entries set chosen = true where id = e; end if;
end $$;
revoke all on function public.potw_fill(), public.potw_announce(), public.potw_choose(uuid, boolean) from public, anon, authenticated;
grant execute on function public.potw_choose(uuid, boolean) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- friday 12:05 am in troy (05:05 utc), as voting opens; monday 9 am (14:00 utc) for the winner
    perform cron.schedule('rally-potw-fill', '5 5 * * 5', 'select public.potw_fill()');
    perform cron.schedule('rally-potw-announce', '0 14 * * 1', 'select public.potw_announce()');
  end if;
end $$;
