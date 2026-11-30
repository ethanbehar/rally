-- Storage buckets, realtime and scheduled jobs. Each block is skipped when the
-- Supabase-provided schema isn't present (e.g. a plain Postgres used for tests).

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values
      ('avatars', 'avatars', true),        -- profile photos and org logos
      ('media', 'media', true),            -- event covers, post photos, pin photos
      ('chat', 'chat', false),             -- chat photos and task proof photos
      ('verify', 'verify', false)          -- ID + selfie, deleted after review
    on conflict (id) do nothing;

    -- files live under <bucket>/<user id>/...
    execute $p$create policy "own uploads" on storage.objects for insert to authenticated
      with check (bucket_id in ('avatars', 'media', 'chat', 'verify') and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy "own updates" on storage.objects for update to authenticated
      using ((storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy "own deletes" on storage.objects for delete to authenticated
      using ((storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute $p$create policy "public read" on storage.objects for select
      using (bucket_id in ('avatars', 'media'))$p$;
    -- chat photos: readable by people in a thread that references the file
    execute $p$create policy "chat read" on storage.objects for select to authenticated
      using (bucket_id = 'chat' and exists (
        select 1 from public.messages m where m.image_path = storage.objects.name and public.is_thread_member(m.thread_id)))$p$;
    execute $p$create policy "verify read own" on storage.objects for select to authenticated
      using (bucket_id = 'verify' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  end if;
end $$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.tasks, public.notifications, public.user_locations;
  end if;
end $$;

-- auto-confirm tasks every 5 minutes (needs the pg_cron extension, on by default in Supabase)
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('rally-auto-confirm', '*/5 * * * *', 'select public.auto_confirm_due_tasks()');
  end if;
exception when others then
  raise notice 'pg_cron not available; schedule auto_confirm_due_tasks() another way';
end $$;
