-- Reports can name the thing itself, not only its author: a drawing (on the wall or a drawing week), a shoutout, or a
-- photo in an album. Its own migration, so the new values exist before 203 uses them.
alter type public.target_type add value if not exists 'drawing';
alter type public.target_type add value if not exists 'shoutout';
alter type public.target_type add value if not exists 'album_photo';
