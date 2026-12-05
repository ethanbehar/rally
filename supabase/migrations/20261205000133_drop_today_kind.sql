-- today's question was picked before questions had kinds: give it its kind now (only if nobody has answered yet)
update public.drop_days d set kind = p.kind, options = p.options, body = p.body
  from public.drop_prompts p
 where d.prompt_id = p.id and d.day = (now() at time zone 'America/New_York')::date
   and not exists (select 1 from public.drop_answers a where a.day = d.day);
