-- The club's money is a sheet you type in: a row can be changed after it's written down. Not one that's waiting to be approved or already
-- was, since that's somebody else's decision.
do $$
declare f text := pg_get_functiondef('public.ws_ledger_save'::regproc);
begin
  if position('patch ? ''id''' in f) > 0 then return; end if;
  f := replace(f, E'  perform public.ws_need(o);\n', $b$  perform public.ws_need(o);
  if patch ? 'id' then
    update org_ledger set kind = case when patch ->> 'kind' in ('income', 'expense') then patch ->> 'kind' else kind end, amount_cents = coalesce((patch ->> 'amount_cents')::int, amount_cents),
      category = case when patch ? 'category' then coalesce(nullif(left(trim(patch ->> 'category'), 30), ''), 'other') else category end, note = case when patch ? 'note' then nullif(left(trim(patch ->> 'note'), 200), '') else note end,
      on_date = coalesce(nullif(patch ->> 'on_date', '')::date, on_date)
      where id = (patch ->> 'id')::uuid and org_id = o and status = 'recorded' returning id into lid;
    if lid is null then raise exception 'that one can''t be changed'; end if;
    return lid;
  end if;
$b$);
  if position('patch ? ''id''' in f) = 0 then raise exception 'ws_ledger_save did not take it'; end if;
  execute f;
end $$;
