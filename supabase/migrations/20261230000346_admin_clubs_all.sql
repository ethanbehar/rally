-- NYU now has 762 club pages, and the admin club list stopped at 400 picked in no order, so nearly half were missing
-- unless you searched. The list now holds up to 1500, taken in name order.
create or replace function public.admin_clubs(school uuid, q text default null, state text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k text := '%' || lower(trim(coalesce(q, ''))) || '%';
begin
  perform public.claim_need_admin();
  return (select coalesce(jsonb_agg(x order by x->>'name_l'), '[]'::jsonb) from (
    select jsonb_build_object('id', o.id, 'name', o.name, 'name_l', lower(o.name), 'slug', o.slug, 'logo_path', o.logo_path, 'color', o.color, 'initials', o.initials, 'about', o.about, 'tagline', o.tagline,
      'category', o.category, 'made_by_rally', o.made_by_rally,
      'events', (select count(*) from events e where e.org_id = o.id and e.status = 'scheduled' and e.starts_at > now() - interval '1 day'),
      'state', case when not o.unclaimed then 'claimed' when l.id is not null then 'sent' else 'unclaimed' end,
      'link', case when o.unclaimed and l.id is not null then jsonb_build_object('code', l.code, 'expires_at', l.expires_at, 'created_at', l.created_at) end,
      'owner', case when not o.unclaimed then (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'email', p.school_email, 'at', coalesce(o.claimed_at, m.joined_at), 'by_link', o.claimed_by = p.id)
                 from org_members m join profiles p on p.id = m.user_id where m.org_id = o.id and m.role = 'owner' and m.status = 'active' order by m.joined_at limit 1) end) x
    from orgs o
    left join lateral (select * from org_claim_links c where c.org_id = o.id and c.used_at is null and c.revoked_at is null and c.expires_at > now() order by c.created_at desc limit 1) l on true
    where o.school_id = school and o.status = 'active' and o.slug not like 'demo-%' and (trim(coalesce(q, '')) = '' or lower(o.name) like k)
      and (admin_clubs.state is null or admin_clubs.state = case when not o.unclaimed then 'claimed' when l.id is not null then 'sent' else 'unclaimed' end)
    order by lower(o.name) limit 1500) s);
end $$;
