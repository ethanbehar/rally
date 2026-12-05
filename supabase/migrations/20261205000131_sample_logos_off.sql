-- The sample clubs' drawn logos (a music note, a dice board...) read like placeholder icons. Sample clubs use the
-- same default tile as any club without a logo (its initials on its colour). Union Programs keeps its own: an
-- official office needs a logo.
update public.orgs set logo_path = null
 where kind <> 'official' and (logo_path ~ '/demo/logos/(offbeat|board|chess|film|outing|poly)\.svg$' or logo_path ~ '^logos/(offbeat|board|chess|film|outing|poly)\.svg$');
