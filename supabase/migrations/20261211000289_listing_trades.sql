-- Sell or trade (Dec 11): a listing can ask for a trade instead of (or as well as) money. "what would you take?"
alter table public.listings add column if not exists trade_for text check (trade_for is null or char_length(trade_for) between 1 and 80);

-- the campus page shows the swap only with enough to look alive (8+), so count the ones still up
create or replace function public.page_counts() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'study', (select count(*) from study_spots where school_id = s),
    'opportunities', (select count(*) from opportunities where school_id = s and (closes_at is null or closes_at >= current_date))
                   + (select count(*) from posts where school_id = s and tag = 'opportunity' and deleted_at is null and created_at > now() - interval '45 days'),
    'services', (select count(*) from services where school_id = s and active),
    'sublets', (select count(*) from listings where school_id = s and kind = 'sublet'),
    'items', (select count(*) from listings where school_id = s and kind = 'item' and status = 'active'),
    'deals', (select count(*) from deals where school_id = s and starts_at <= now() and (ends_at is null or ends_at > now())),
    'greek', (select count(*) from orgs where school_id = s and kind = 'greek'),
    'alumni', (select count(*) from profiles where school_id = s and role = 'alum'))
  from (select public.my_school() s) x
$$;
