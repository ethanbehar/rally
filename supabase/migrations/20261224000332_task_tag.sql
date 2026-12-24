-- a task can say what kind it is (errand, moving, ride, tutoring, other), so the feed is quicker to scan. optional.
alter table public.tasks add column if not exists tag text check (tag is null or tag in ('errand', 'moving', 'ride', 'tutoring', 'other'));
