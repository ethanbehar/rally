-- Automod: what someone types into a task, post, event, pin or comment is checked before it's saved.
--   block  → it isn't saved, and the person is told why in plain words
--   review → it is saved, and it lands in the admins' report queue marked "automod"
-- Only things people type are checked (never migrations, sample data or scheduled jobs).
-- Rides: New York licenses app-arranged rides for pay as "transportation network companies" (Vehicle and Traffic
-- Law art. 44-B); a shared-expense carpool is not one. So a paid ride can't be a task here.

create or replace function public.mod_norm(t text) returns text
language sql immutable as $$
  select regexp_replace(translate(lower(coalesce(t, '')), '013457@$!', 'oieastasi'), '[^a-z ]+', ' ', 'g')
$$;

-- '' = fine, 'block: …' or 'review: …'
create or replace function public.automod_check(kind text, t text) returns text
language plpgsql immutable as $$
declare s text := ' ' || public.mod_norm(t) || ' ';
begin
  if s ~ '\m(n+i+g+(e+r+|a+)s?|f+a+g+(o+t+)?s?|r+e+t+a+r+d+(e+d+)?s?|k+i+k+e+s?|c+h+i+n+k+s?|s+p+i+c+s?|t+r+a+n+n+(y|i+e+)s?|w+e+t+b+a+c+k+s?|c+o+o+n+s?|d+y+k+e+s?)\M' then
    return 'block: that has a word we don''t allow here';
  end if;
  if s ~ '\m(kys|kill (yo)?u(rself)?|i ll kill|gonna kill|shoot up|bomb threat|rape (yo)?u)\M' then
    return 'block: that reads as a threat, so it can''t be posted';
  end if;
  if s ~ '\m(sell(ing)? (my )?nudes?|nudes? for|send nudes?|escort service|sugar (daddy|baby))\M' then
    return 'block: that isn''t something rally can host';
  end if;
  if s ~ '\m(fake ids?|sell(ing)? (weed|coke|xans?|xanax|adderall|addy|molly|shrooms|acid|percs?|carts?|vapes?|nic|juuls?)|(weed|coke|molly|shroom|perc) plug)\M' then
    return 'block: that isn''t something rally can host';
  end if;
  if kind = 'task' then
    if s ~ '\m((drive|ride|lift|uber|drop) me\M|pick me up (from|at)|need a (ride|lift|driver)|ride (to|from) |rides? (home|back)|airport (run|ride|drop|pickup|pick up)|(to|from) the airport|designated driver|be my (dd|driver)|drive my car|drive (us|me|my friends))' then
      return 'block: paid rides can''t be a task (the state licenses those) · post it as a carpool and split the gas instead';
    end if;
    if s ~ '\m((take|do) my (exam|test|quiz|final|midterm|homework|hw|assignment|problem set|pset|lab report)|write my (essay|paper|thesis|lab report)|exam answers|test answers)\M' then
      return 'block: schoolwork someone else hands in for you can''t be a task · tutoring and proofreading are fine';
    end if;
    if s ~ '\m(buy (me |us )?(alcohol|beer|liquor|booze|a handle|handles|white claws?|seltzers?|vodka|tequila|wine|cigs|cigarettes|a vape|vapes|nic)|liquor (run|store run)|beer run)\M' then
      return 'block: buying alcohol or nicotine for someone can''t be a task';
    end if;
  end if;
  if s ~ '\m(weed|edibles?|shrooms|adderall|xanax|percs?|cocaine|ketamine|guns?|firearms?|knife|knives|venmo me first|pay (me )?(up ?front|first)|cash ?app me|whore|slut|bitch(es)?|ugly|loser|stalk(ing|er)?|address is|home address)\M' then
    return 'review: worth a look';
  end if;
  return '';
end $$;

create or replace function public.automod_text() returns trigger
language plpgsql security definer set search_path = public as $$
declare txt text; r text; kind text := tg_argv[0]; tt public.target_type; tid uuid;
begin
  if auth.uid() is null then return new; end if;   -- migrations, sample data, scheduled jobs
  txt := case kind
    when 'task'    then concat_ws(' ', to_jsonb(new) ->> 'title', to_jsonb(new) ->> 'details', to_jsonb(new) ->> 'reward_text')
    when 'post'    then concat_ws(' ', to_jsonb(new) ->> 'title', to_jsonb(new) ->> 'body')
    when 'event'   then concat_ws(' ', to_jsonb(new) ->> 'title', to_jsonb(new) ->> 'description')
    else to_jsonb(new) ->> 'body' end;
  r := public.automod_check(kind, txt);
  if tg_when = 'BEFORE' then
    if r like 'block:%' then raise exception '%', substr(r, 8); end if;
    return new;
  end if;
  if r like 'review:%' then
    if kind = 'comment' then tt := (to_jsonb(new) ->> 'target_type')::public.target_type; tid := (to_jsonb(new) ->> 'target_id')::uuid;
    else tt := kind::public.target_type; tid := new.id; end if;
    if not exists (select 1 from reports where reporter_id is null and target_type = tt and target_id = tid and status = 'open') then
      insert into reports (reporter_id, target_type, target_id, reason, details)
      values (null, tt, tid, 'other', 'automod · ' || case when kind = 'comment' then 'a comment: ' else '' end || left(txt, 300));
    end if;
  end if;
  return new;
end $$;

create trigger automod_block  before insert or update of title, details, reward_text on public.tasks    for each row execute function public.automod_text('task');
create trigger automod_review after  insert or update of title, details, reward_text on public.tasks    for each row execute function public.automod_text('task');
create trigger automod_block  before insert or update of title, body on public.posts    for each row execute function public.automod_text('post');
create trigger automod_review after  insert or update of title, body on public.posts    for each row execute function public.automod_text('post');
create trigger automod_block  before insert or update of title, description on public.events   for each row execute function public.automod_text('event');
create trigger automod_review after  insert or update of title, description on public.events   for each row execute function public.automod_text('event');
create trigger automod_block  before insert or update of body on public.pins     for each row execute function public.automod_text('pin');
create trigger automod_review after  insert or update of body on public.pins     for each row execute function public.automod_text('pin');
create trigger automod_block  before insert or update of body on public.comments for each row execute function public.automod_text('comment');
create trigger automod_review after  insert or update of body on public.comments for each row execute function public.automod_text('comment');
