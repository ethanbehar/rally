-- What a shared event link needs to answer before anyone in the group chat has to ask: what it costs, what's free,
-- what to bring, how many spots are left and when sign-ups close. Only for events the public page already shows
-- (same rule as public_event: whole-campus, scheduled or live, published). Counts only, never names.
create or replace function public.public_event_facts(k text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'price', case when coalesce(ev.ticket_cents, 0) > 0 then '$' || trim(to_char(ev.ticket_cents / 100.0, 'FM999990.00'), '.00') when nullif(trim(ev.ticket_link), '') is not null then null else 'free' end,
    'free_note', nullif(trim(ev.free_note), ''),
    'highlights', coalesce(to_jsonb(ev.highlights), '[]'::jsonb),
    'bring', nullif(trim(ev.what_to_bring), ''),
    'signup', coalesce(ev.signup_required, false),
    'closes_at', case when ev.signups_close_at > now() then ev.signups_close_at end,
    'spots_left', case when ev.capacity is not null then greatest(0, ev.capacity - greatest(
        (select count(*) from public.event_rsvps r where r.event_id = ev.id and r.status = 'going'),
        (select count(*) from public.event_signups s where s.event_id = ev.id and not coalesce(s.waitlisted, false))))::int end
  )
  from public.public_event(public.event_by_key(k)) p join public.events ev on ev.id = p.id
$$;
revoke all on function public.public_event_facts(text) from public;
grant execute on function public.public_event_facts(text) to anon, authenticated, service_role;
