-- Two of the sample recaps were stamped a few hours ahead of now (the event's start plus fourteen hours). Nothing is posted from the future.
update public.posts p set created_at = now() - interval '25 minutes' - (random() * interval '3 hours')
  from public.schools s where s.id = p.school_id and s.hidden and s.name = 'Rally University' and p.kind = 'recap' and p.created_at > now();
