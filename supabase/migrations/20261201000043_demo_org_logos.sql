-- The demo orgs that have a logo in the prototype get the same one here.
update public.orgs set logo_path = 'https://rallyu.app/demo/logos/rocket.jpg' where slug = 'demo-rocket';
update public.orgs set logo_path = 'https://rallyu.app/demo/logos/ski.jpg'    where slug = 'demo-ski';
update public.orgs set logo_path = 'https://rallyu.app/demo/logos/run.jpg'    where slug = 'demo-run';
update public.orgs set logo_path = 'https://rallyu.app/demo/logos/esoc.jpg'   where slug = 'demo-esoc';
