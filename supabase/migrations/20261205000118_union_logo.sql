-- Rally's own icon (the goose on beige) belongs to Rally's own cards now; Union Programs gets a logo of its own
-- (official orgs always need one).
update public.orgs set logo_path = 'https://rallyu.app/demo/logos/union.svg'
where name = 'Union Programs'
  and (logo_path is null or logo_path ilike '%favicon%' or logo_path ilike '%apple-touch%' or logo_path ilike '%icon-%' or logo_path ilike '%/icon.png%' or logo_path ilike '%goose%');
