-- For now, anyone with an nyu.edu address can sign up and lands in the RPI campus.
-- When NYU gets its own campus: remove 'nyu.edu' here, add an NYU school, and move those profiles over.
update public.schools
  set email_domains = array_append(email_domains, 'nyu.edu')
  where 'rpi.edu' = any (email_domains) and not ('nyu.edu' = any (email_domains));
