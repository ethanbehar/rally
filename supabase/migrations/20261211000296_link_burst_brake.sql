-- A brake on the way stolen chat accounts spread (Dec 11): a hijacked account blasts the same outside link
-- ("free nitro", "is this you?") into every chat it's in. A person sending a link to a friend or two never notices;
-- the same person, or a stolen session, dropping outside links into a 6th different chat within 10 minutes is told
-- to slow down. Links to rallyu.app itself (sharing an event) don't count.
create or replace function public.link_burst_brake() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.sender_id is null or coalesce(new.body, '') !~* '(https?://|www\.)' then return new; end if;
  if new.body !~* '(https?://|www\.)(?!(www\.)?rallyu\.app)' then return new; end if;
  select count(distinct m.thread_id) into n from public.messages m
   where m.sender_id = new.sender_id and m.created_at > now() - interval '10 minutes' and m.thread_id <> new.thread_id
     and m.body ~* '(https?://|www\.)(?!(www\.)?rallyu\.app)';
  if n >= 5 then
    raise exception 'slow down · sending links to lots of chats at once looks like spam. try again in a few minutes.';
  end if;
  return new;
end $$;
drop trigger if exists link_burst_brake on public.messages;
create trigger link_burst_brake before insert on public.messages for each row execute function public.link_burst_brake();

-- Listing your whole closet one piece at a time (Dec 11): after 10 new listings in a day, the 11th is turned away with
-- a nudge to bundle ("closet sale", one listing with every photo). The feed already shows only a seller's two best
-- listings; this keeps the marketplace itself from being one person's inventory.
create or replace function public.listing_daily_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.listings where seller_id = new.seller_id and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'that''s a lot of listings for one day · put the rest in one listing (a "closet sale" with a photo of each) and try again tomorrow';
  end if;
  return new;
end $$;
drop trigger if exists listing_daily_cap on public.listings;
create trigger listing_daily_cap before insert on public.listings for each row execute function public.listing_daily_cap();
