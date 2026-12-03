-- Before the photo of the week became its own contest, a submitted photo was also filed as a "recap" post.
-- Those leftovers still show in the feed as "recap · 1 photo" with no event and no title. They were never recaps.
delete from public.posts
 where kind = 'recap' and event_id is null and title is null
   and array_length(image_paths, 1) = 1 and image_paths[1] like '%/potw/%';
