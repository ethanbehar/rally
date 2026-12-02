-- How lively an org's chat is, for its popup: messages today and when someone last posted. Members only.
create or replace function public.org_activity(o uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from public.org_members m where m.org_id = o and m.user_id = auth.uid() and m.status = 'active') then
    jsonb_build_object(
      'today', (select count(*) from public.messages x join public.threads t on t.id = x.thread_id where t.org_id = o and not t.officers_only and x.kind <> 'system' and x.created_at > now() - interval '24 hours'),
      'last_at', (select max(x.created_at) from public.messages x join public.threads t on t.id = x.thread_id where t.org_id = o and not t.officers_only and x.kind <> 'system'))
  end
$$;
grant execute on function public.org_activity(uuid) to authenticated;
