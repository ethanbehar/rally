-- Launch school. Add more rows as you expand.
insert into public.schools (name, short_name, email_domains, city, lat, lng)
values ('Rensselaer Polytechnic Institute', 'RPI', '{rpi.edu}', 'Troy, NY', 42.7302, -73.6788)
on conflict do nothing;
