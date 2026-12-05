-- Rally's own icon (the goose on beige) belongs to Rally's own cards now; Union Programs goes back to its initials.
update public.orgs set logo_path = null
where name = 'Union Programs'
  and (logo_path ilike '%favicon%' or logo_path ilike '%apple-touch%' or logo_path ilike '%icon-%' or logo_path ilike '%/icon.png%' or logo_path ilike '%goose%');
