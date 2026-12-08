-- Rally's colours moved to "sunset + sand + honey". Orgs and schools that were given one of the old tile colours
-- (bright cyan, lavender, the brighter pinks, old butter) get the nearest new one, so their tiles and banners match.
update public.orgs set color = case lower(color)
    when '#b9f0f9' then '#D5E3E8' when '#c4e1ea' then '#D5E3E8' when '#c9e2e8' then '#D5E3E8'
    when '#e3d9f3' then '#D5E3E8' when '#e3d9ff' then '#D5E3E8'
    when '#ffd5d8' then '#FFD9DE' when '#f7d3e0' then '#FFD9DE'
    when '#fff0c4' then '#F8E3C2' when '#dce5d2' then '#EBD7C3' when '#f3b9a6' then '#FFD9DE'
    when '#c8878b' then '#C2737B' else color end
 where lower(color) in ('#b9f0f9', '#c4e1ea', '#c9e2e8', '#e3d9f3', '#e3d9ff', '#ffd5d8', '#f7d3e0', '#fff0c4', '#dce5d2', '#f3b9a6', '#c8878b');
update public.schools set color = '#C2737B' where lower(color) = '#c8878b';
