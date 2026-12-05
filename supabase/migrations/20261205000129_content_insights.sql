-- What people respond to: the daily drop's questions, the photo of the week, and what gets posted (events, tasks,
-- posts): which kinds, which words come up, and which got the most interest. For the admin page's "content" tab
-- and a summary on the numbers tab. Admins see every school (or one); moderators their own.
create or replace function public.content_words(texts text[]) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('w', w, 'n', n) order by n desc, w), '[]'::jsonb) from (
    select w, count(*)::int as n from (
      select distinct t.i, x.w from unnest(texts) with ordinality t(s, i), regexp_split_to_table(lower(coalesce(t.s, '')), '[^a-z0-9]+') x(w)
    ) d
    where char_length(w) > 3 and w !~ '^[0-9]+$' and w <> all (array['this','that','with','from','have','your','will','just','what','when','where','about','into','they','them','then','than','there','their','some','come','like','need','anyone','someone','help','would','could','should','been','were','more','also','only','very','here','over','after','before','every','each','other','because','while','tonight','today','tomorrow','week','night','first','free','join','time','make','want','looking','please','thanks','event','events'])
    group by w having count(*) >= 2 order by count(*) desc, w limit 18
  ) z
$$;

create or replace function public.content_insights(days int default 30, school uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s uuid; since timestamptz := now() - make_interval(days => greatest(1, least(days, 365))); res jsonb;
begin
  if public.is_admin() then s := school;
  elsif public.is_mod() then s := public.my_school();
  else raise exception 'admins and moderators only';
  end if;

  select jsonb_build_object(
    -- daily drop: each day's question and how many answered, then the questions that drew the most
    'drops', jsonb_build_object(
      'days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'body', d.body, 'answers', d.n) order by d.day desc) from (
          select dd.day, dd.body, (select count(*) from drop_answers a join profiles p on p.id = a.user_id join schools sc on sc.id = p.school_id
                                    where a.day = dd.day and (s is null or p.school_id = s) and not sc.hidden)::int as n
            from drop_days dd where dd.day >= since::date) d), '[]'::jsonb),
      'top', coalesce((select jsonb_agg(x order by x.avg desc) from (
          select dd.body, count(*)::int as times, round(avg((select count(*) from drop_answers a join profiles p on p.id = a.user_id where a.day = dd.day and (s is null or p.school_id = s))), 1) as avg
            from drop_days dd group by dd.body order by avg desc limit 10) x), '[]'::jsonb)),
    -- photo of the week, week by week
    'potw', coalesce((select jsonb_agg(w order by w.week desc) from (
        select e.week, count(*)::int as entries, count(*) filter (where e.source = 'sent')::int as sent, count(*) filter (where e.source = 'album')::int as album,
               count(*) filter (where e.removed_at is not null)::int as removed,
               (select count(distinct b.voter_id) from potw_ballots b join potw_entries x on x.id = b.winner_id where x.week = e.week and (s is null or x.school_id = s))::int as voters,
               (select count(*) from potw_ballots b join potw_entries x on x.id = b.winner_id where x.week = e.week and (s is null or x.school_id = s))::int as votes
          from potw_entries e join schools sc on sc.id = e.school_id
         where e.week >= (since::date - 7) and (s is null or e.school_id = s) and not sc.hidden
         group by e.week) w), '[]'::jsonb),
    'events', (select jsonb_build_object(
        'total', count(*),
        'kinds', coalesce((select jsonb_agg(k order by k.n desc) from (
            select coalesce(o.category, 'no org') as k, count(*)::int as n, coalesce(sum((select count(*) from event_rsvps r where r.event_id = e2.id and r.status = 'going')), 0)::int as going
              from events e2 left join orgs o on o.id = e2.org_id join schools sc on sc.id = e2.school_id
             where e2.created_at >= since and (s is null or e2.school_id = s) and not sc.hidden group by 1 order by 2 desc limit 10) k), '[]'::jsonb),
        'top', coalesce((select jsonb_agg(t order by t.score desc) from (
            select e2.id, e2.title, (select count(*) from event_rsvps r where r.event_id = e2.id and r.status = 'going')::int as going,
                   (select count(*) from event_rsvps r where r.event_id = e2.id and r.status = 'saved')::int as saved,
                   (select count(*) from comments c where c.target_type = 'event' and c.target_id = e2.id and c.deleted_at is null)::int as comments,
                   (select count(*) from event_rsvps r where r.event_id = e2.id and r.status <> 'not_going') + (select count(*) from comments c where c.target_type = 'event' and c.target_id = e2.id) as score
              from events e2 join schools sc on sc.id = e2.school_id
             where e2.created_at >= since and (s is null or e2.school_id = s) and not sc.hidden order by score desc limit 8) t), '[]'::jsonb),
        'words', public.content_words(array_agg(e.title)))
      from events e join schools sc on sc.id = e.school_id where e.created_at >= since and (s is null or e.school_id = s) and not sc.hidden),
    'tasks', (select jsonb_build_object(
        'total', count(*),
        'claimed_pct', case when count(*) > 0 then round(100.0 * count(*) filter (where t.claimer_id is not null) / count(*)) end,
        'avg_pay', round(avg(t.pay_cents) / 100.0, 2),
        'hours_to_claim', round((extract(epoch from percentile_cont(0.5) within group (order by t.claimed_at - t.created_at)) / 3600)::numeric, 1),
        'kinds', coalesce((select jsonb_agg(k order by k.n desc) from (
            select t2.kind::text as k, count(*)::int as n, round(100.0 * count(*) filter (where t2.claimer_id is not null) / count(*))::int as claimed_pct, round(avg(t2.pay_cents) / 100.0, 2) as avg_pay
              from tasks t2 join schools sc on sc.id = t2.school_id where t2.created_at >= since and (s is null or t2.school_id = s) and not sc.hidden group by 1) k), '[]'::jsonb),
        'words', public.content_words(array_agg(t.title)))
      from tasks t join schools sc on sc.id = t.school_id where t.created_at >= since and (s is null or t.school_id = s) and not sc.hidden),
    'posts', (select jsonb_build_object(
        'total', count(*),
        'kinds', coalesce((select jsonb_agg(k order by k.n desc) from (
            select p2.kind::text as k, count(*)::int as n from posts p2 join schools sc on sc.id = p2.school_id
             where p2.created_at >= since and p2.deleted_at is null and (s is null or p2.school_id = s) and not sc.hidden group by 1) k), '[]'::jsonb),
        'top', coalesce((select jsonb_agg(t order by t.score desc) from (
            select p2.id, coalesce(p2.title, left(p2.body, 60)) as title, p2.kind::text as kind,
                   (select count(*) from post_reactions r where r.post_id = p2.id)::int as reactions,
                   (select count(*) from comments c where c.target_type = 'post' and c.target_id = p2.id and c.deleted_at is null)::int as comments,
                   (select count(*) from post_reactions r where r.post_id = p2.id) + (select count(*) from comments c where c.target_type = 'post' and c.target_id = p2.id) as score
              from posts p2 join schools sc on sc.id = p2.school_id
             where p2.created_at >= since and p2.deleted_at is null and (s is null or p2.school_id = s) and not sc.hidden order by score desc limit 8) t), '[]'::jsonb),
        'words', public.content_words(array_agg(coalesce(p.title, '') || ' ' || coalesce(p.body, ''))))
      from posts p join schools sc on sc.id = p.school_id where p.created_at >= since and p.deleted_at is null and (s is null or p.school_id = s) and not sc.hidden)
  ) into res;
  return res;
end $$;
revoke all on function public.content_insights(int, uuid), public.content_words(text[]) from public, anon;
grant execute on function public.content_insights(int, uuid) to authenticated;

-- the daily drop list on the admin page also says how many people answer each question, on average
create or replace function public.drop_prompts_admin() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() or public.is_mod() then coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'body', p.body, 'last', (select max(x.day) from drop_days x where x.prompt_id = p.id),
                                        'times', (select count(*) from drop_days x where x.prompt_id = p.id),
                                        'answers', (select round(avg((select count(*) from drop_answers a where a.day = x.day)), 1) from drop_days x where x.prompt_id = p.id))
                     order by p.position, p.created_at)
      from drop_prompts p), '[]'::jsonb) end
$$;
