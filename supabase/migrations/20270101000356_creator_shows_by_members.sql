-- A show can be added by anyone who's on a creator page, not only the person who made it: the host stays whoever posted
-- it (they can edit it), and the page it's from is creator_id.
alter table public.events add column if not exists creator_id uuid references public.profiles(id) on delete set null;
create index if not exists events_creator on public.events (creator_id, starts_at) where creator_id is not null;

create or replace function public.events_creator_card() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.creator_card := null;
  if not new.as_creator or new.creator_id = new.host_user_id then new.creator_id := null; end if;
  if new.as_creator then
    if new.org_id is not null then raise exception 'a show is from you or from a club, not both'; end if;
    if new.creator_id is not null and auth.uid() is not null and (tg_op = 'INSERT' or new.creator_id is distinct from old.creator_id) then perform public.creator_acting(new.creator_id); end if;
    new.creator_card := public.creator_card_of(coalesce(new.creator_id, new.host_user_id));
    if new.creator_card is null then raise exception 'set up your creator page first'; end if;
  end if;
  return new;
end $$;
drop trigger if exists events_creator_card on public.events;
create trigger events_creator_card before insert or update of as_creator, creator_card, creator_id, host_user_id, org_id on public.events for each row execute function public.events_creator_card();

do $$
declare d text; fn text;
begin
  d := pg_get_functiondef('public.creator_card_refresh()'::regprocedure);
  d := replace(d, 'where host_user_id = u and as_creator', 'where coalesce(creator_id, host_user_id) = u and as_creator');
  if d not like '%coalesce(creator_id, host_user_id) = u%' then raise exception 'creator_card_refresh changed shape'; end if; execute d;
  d := pg_get_functiondef('public.creator_page(text, uuid)'::regprocedure);
  d := replace(d, 'e.host_user_id = p.id and e.as_creator', 'coalesce(e.creator_id, e.host_user_id) = p.id and e.as_creator');
  if d not like '%coalesce(e.creator_id, e.host_user_id) = p.id%' then raise exception 'creator_page changed shape'; end if; execute d;
  d := pg_get_functiondef('public.early_guard()'::regprocedure);
  d := replace(d, 'exists (select 1 from creators where user_id = auth.uid())', '(new.creator_id is not null or exists (select 1 from creators where user_id = auth.uid()))');   -- whose page it is was checked above
  if d not like '%new.creator_id is not null or%' then raise exception 'early_guard changed shape'; end if; execute d;
  d := pg_get_functiondef('public.creator_show_tell()'::regprocedure);
  d := replace(d, 'new.host_user_id', 'coalesce(new.creator_id, new.host_user_id)');
  if d not like '%coalesce(new.creator_id%' then raise exception 'creator_show_tell changed shape'; end if; execute d;
end $$;
notify pgrst, 'reload schema';
