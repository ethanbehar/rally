-- No more plain-colour banners (Ethan, Dec 11): everyone already on the plain colour gets a random duck scene, the
-- same way new profiles do. Recorded as given (banner_given), not as a pick, so analytics stay honest.
alter table public.profiles disable trigger profiles_banner_pick;
with pick as (
  select id, 'scene:' || (array['matcha','books','vinyl','film','gingham','plants','butterflies','moon','mountains','waves','planets','rainy','pizza','city','parachute','beach'])[1 + floor(random() * 16)::int] as path
    from public.profiles where banner_path is null or banner_path = '')
update public.profiles p set banner_path = pick.path, banner_given = pick.path from pick where p.id = pick.id;
alter table public.profiles enable trigger profiles_banner_pick;
