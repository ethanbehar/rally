-- A LinkedIn link on profiles, stored as the part after linkedin.com/in/.
alter table public.profiles add column if not exists linkedin text check (linkedin ~ '^[A-Za-z0-9-]{3,100}$');

-- Location is Life360, not Snapchat: new accounts start on close friends (your lists and the group chats you turn it
-- on in), because "friends" on a campus app fills up with people you've met once. All friends stays a choice.
alter table public.profiles alter column location_mode set default 'groups';

-- the card everyone else reads carries it, hidden with the name like instagram
create or replace view public.profile_cards with (security_invoker = true) as
 SELECT p.id,
    p.school_id,
        CASE
            WHEN f.hide_name AND p.id <> auth.uid() THEN 'Rally member'::text
            ELSE p.full_name
        END AS full_name,
        CASE
            WHEN f.hide_photo AND p.id <> auth.uid() THEN NULL::text
            ELSE p.avatar_path
        END AS avatar_path,
    p.class_year,
        CASE
            WHEN ((p.privacy ->> 'major'::text)::boolean) AND p.id <> auth.uid() AND NOT are_friends(auth.uid(), p.id) THEN NULL::text
            ELSE p.major
        END AS major,
    p.pronouns,
    p.bio,
        CASE
            WHEN ((p.privacy ->> 'hometown'::text)::boolean) AND p.id <> auth.uid() AND NOT are_friends(auth.uid(), p.id) THEN NULL::text
            ELSE p.hometown
        END AS hometown,
    p.verified,
    p.role,
        CASE
            WHEN ((p.privacy ->> 'interests'::text)::boolean) AND p.id <> auth.uid() AND NOT are_friends(auth.uid(), p.id) THEN '{}'::text[]
            ELSE p.interests
        END AS interests,
        CASE
            WHEN f.hide_photo AND p.id <> auth.uid() THEN NULL::text
            ELSE p.banner_path
        END AS banner_path,
    COALESCE((p.privacy ->> 'orgs'::text)::boolean, false) AND p.id <> auth.uid() AND NOT are_friends(auth.uid(), p.id) AS orgs_hidden,
    p.founding,
        CASE
            WHEN f.hide_name AND p.id <> auth.uid() THEN NULL::text
            ELSE p.instagram
        END AS instagram,
    p.grad_student,
    p.ride,
        CASE
            WHEN f.hide_name AND p.id <> auth.uid() THEN NULL::text
            ELSE p.album_url
        END AS album_url,
    p.album_mine,
        CASE
            WHEN f.hide_name AND p.id <> auth.uid() THEN NULL::text
            ELSE p.linkedin
        END AS linkedin
   FROM profiles p
     LEFT JOIN profile_flags f ON f.user_id = p.id;
