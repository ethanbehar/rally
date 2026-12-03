-- The sample events and posts shared a dozen photos, so a chess night could show autumn leaves. Each now has a
-- picture of the thing it is. Sample tasks also say roughly when they're wanted, like real ones can now.
do $$
declare b text := 'https://rallyu.app/demo/ev/'; r record;
begin
  for r in select * from (values
    ('pickup soccer', 'soccer2'), ('Chess Club open night', 'chess'), ('Blitz tournament', 'chess3'),
    ('Learn to ski or snowboard', 'snowboard2'), ('Late night pancakes', 'pancakes'), ('Pie a Brother for St. Jude', 'pie2'),
    ('Open play', 'pickleball2'), ('Night of Demos', 'rocket'), ('Spring launch planning', 'rocket3'), ('Avionics workshop', 'circuit'),
    ('Codenames marathon', 'boardgames'), ('Friday game night', 'boardgames3'), ('Finals week chill night', 'boardgames2'),
    ('Trivia night at the Rathskeller', 'trivia2'), ('Need 4 more people for Saturday''s build', 'trail'),
    ('Weekend game jam', 'hack2'), ('Weekend game jam kickoff', 'hack3'), ('Holiday lights 5k', 'nightrun'), ('Midnight glow run', 'nightrun2'),
    ('Greek week bbq', 'bbq2'), ('Alpha Nu Delta dance marathon', 'dance'), ('Writers meeting', 'news'), ('Open house', 'news2'),
    ('Snowshoe trip', 'snowshoe2'), ('Darkroom open night', 'film2'), ('Fall founders summit', 'conf2'), ('Demo day kickoff', 'conf'),
    ('Pitch night', 'conf'), ('Golden hour photo walk', 'photog'), ('Sunset hike up Prospect Park', 'hike2'), ('Sunrise hike at Grafton', 'hike3'),
    ('Winter show', 'choir'), ('Spring auditions', 'mic2'), ('Founders coffee chat', 'coffee'), ('Robot demo day', 'robot2'), ('Gear swap', 'gear')
  ) as t(title, pic) loop
    update public.events set cover_path = b || r.pic || '.jpg' where title = r.title and cover_path like 'https://rallyu.app/demo/%';
  end loop;
  for r in select * from (values
    ('open play every thursday at 5', array['pickleball']), ('darkroom nights + sunday photo walks', array['film']),
    ('catan, codenames and the long ones', array['boardgames2']), ('fall showcase was packed', array['dance2', 'choir2', 'choir']),
    ('sunrise hike, no regrets', array['hike3', 'hike', 'hike2', 'trail']), ('block party recap', array['street', 'bbq2']),
    ('Late night at Commons is back, open till 1 am', array['pancakes'])
  ) as t(title, pics) loop
    update public.posts set image_paths = (select array_agg(b || p || '.jpg' order by o) from unnest(r.pics) with ordinality u(p, o))
     where (title = r.title or title like left(r.title, 30) || '%') and coalesce(image_paths[1], '') like 'https://rallyu.app/demo/%';
  end loop;
  -- sample tasks with no exact time: a spread of "tonight", "tomorrow" and "this week"
  update public.tasks t set when_hint = (array['tonight', 'tomorrow', 'week'])[1 + (abs(hashtext(t.id::text)) % 3)]
   where t.status = 'open' and t.due_at is null and t.when_hint is null
     and t.poster_id in (select id from public.profiles where school_email like 'demo.%');
end $$;
