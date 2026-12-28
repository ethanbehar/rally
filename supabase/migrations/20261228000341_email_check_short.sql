-- The closed-school answer also carries the school's short name ("RPI"), so the join page can say "almost open at
-- RPI" and not the full name. Otherwise unchanged from migration 340.
create or replace function public.email_check(e text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare dom text := public.email_domain_of(e); m public.edu_domains; k text; n int; em text := lower(btrim(e)); sname text; sshort text;
begin
  if dom = '' or position('.' in dom) = 0 then return jsonb_build_object('state', 'other'); end if;
  if exists (select 1 from public.review_accounts where email = em) then return jsonb_build_object('state', 'open'); end if;
  select s.name, s.short_name into sname, sshort from public.schools s where dom = any (s.email_domains) limit 1;
  if sname is not null then
    if public.signups_open() or exists (select 1 from public.profiles p where p.school_email = em and p.deleted_at is null) then
      return jsonb_build_object('state', 'open');
    end if;
    m := public.edu_match(dom);
    k := coalesce(m.school_key, dom);
    select count(*) into n from public.waitlist where school_key = k;
    return jsonb_build_object('state', 'waitlist', 'key', k, 'name', coalesce(m.name, sname), 'count', n,
      'joined', exists (select 1 from public.waitlist where email = em), 'closed', true, 'short', sshort);
  end if;
  m := public.edu_match(dom);
  if m.domain is null and dom not like '%.edu' then return jsonb_build_object('state', 'other'); end if;
  -- a school we already run, reached through one of its other domains (alum.rpi.edu): let the normal sign-in decide
  if m.domain is not null and exists (select 1 from public.schools s, public.edu_domains d where d.school_key = m.school_key and d.domain = any (s.email_domains)) then
    return jsonb_build_object('state', 'other');
  end if;
  k := coalesce(m.school_key, regexp_replace(dom, '^.*\.([^.]+\.edu)$', '\1'));
  select count(*) into n from public.waitlist where school_key = k;
  return jsonb_build_object('state', 'waitlist', 'key', k, 'name', m.name, 'count', n,
    'joined', exists (select 1 from public.waitlist where email = em));
end $$;
