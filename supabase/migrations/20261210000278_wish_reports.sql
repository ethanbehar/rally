-- wishes can be reported like posts
alter type public.target_type add value if not exists 'wish';
