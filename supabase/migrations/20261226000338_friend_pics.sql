-- Your own picture for a friend (Dec 26): like the private nickname, a photo you pick for someone that only you see,
-- wherever their profile picture shows. It lives on the same private row as the nickname and note.
alter table public.person_notes add column if not exists pic_path text check (pic_path is null or char_length(pic_path) <= 300);
