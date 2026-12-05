-- Channel categories in orgs, like Discord: officers group channels under named headers, order the headers and the
-- channels inside them, and members can fold a header away. A channel with no category sits in the top group.

alter table public.threads add column if not exists category text check (category is null or char_length(category) between 1 and 30);
alter table public.threads add column if not exists position int not null default 0;
alter table public.orgs add column if not exists channel_categories text[] not null default '{}';

-- one call saves the whole layout: the categories in order, and every channel's category and place
create or replace function public.set_org_channel_layout(o uuid, cats text[], ids uuid[], cat_of text[]) returns void
language plpgsql security definer set search_path = public as $$
declare i int; clean text[] := '{}'; c text;
begin
  if not public.is_org_officer(o) then raise exception 'officers only'; end if;
  if coalesce(array_length(ids, 1), 0) <> coalesce(array_length(cat_of, 1), 0) then raise exception 'layout doesn''t line up'; end if;
  if coalesce(array_length(cats, 1), 0) > 12 then raise exception 'that''s the most categories an org can have'; end if;
  foreach c in array coalesce(cats, '{}') loop
    c := lower(trim(c));
    if char_length(c) < 1 or char_length(c) > 30 then raise exception 'category names are 1 to 30 characters'; end if;
    if not c = any(clean) then clean := clean || c; end if;
  end loop;
  update public.orgs set channel_categories = clean where id = o;
  for i in 1 .. coalesce(array_length(ids, 1), 0) loop
    update public.threads
      set position = i, category = case when nullif(trim(cat_of[i]), '') is null then null else lower(trim(cat_of[i])) end
      where id = ids[i] and org_id = o and kind = 'org_channel';
  end loop;
end $$;

-- a new channel straight into a category (at the end of it), as a chat or a threads channel
create or replace function public.create_org_channel_in(o uuid, channel_name text, officers boolean, cat text, is_forum boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  tid := public.create_org_channel(o, channel_name, officers);
  update public.threads set
    category = case when nullif(trim(cat), '') is null then null else lower(trim(cat)) end,
    forum = coalesce(is_forum, false),
    position = coalesce((select max(position) from public.threads where org_id = o and kind = 'org_channel'), 0) + 1
  where id = tid;
  return tid;
end $$;

grant execute on function public.set_org_channel_layout(uuid, text[], uuid[], text[]), public.create_org_channel_in(uuid, text, boolean, text, boolean) to authenticated;
