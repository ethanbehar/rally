-- Security pass (Dec 20): three housekeeping jobs were callable by anyone, signed in or not, because functions are
-- executable by everyone unless that's taken away. They only ever run from the schedule (as the database owner), so
-- nobody else needs them. incoming_turnover was the one that mattered: calling it removed every guide from the new
-- class's space.
revoke all on function public.incoming_turnover() from public, anon, authenticated;
revoke all on function public.open_incoming_spaces() from public, anon, authenticated;
revoke all on function public.interview_remind() from public, anon, authenticated;

-- Upload size caps on the buckets that had none (media already has 50 MB), so nobody can park huge files on rally.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets set file_size_limit = 10485760 where id = 'avatars' and file_size_limit is null;   -- 10 MB
    update storage.buckets set file_size_limit = 52428800 where id = 'chat' and file_size_limit is null;      -- 50 MB
    update storage.buckets set file_size_limit = 20971520 where id in ('verify', 'letters') and file_size_limit is null;   -- 20 MB
  end if;
end $$;
