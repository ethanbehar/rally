# Handoff: what to build next

Written December 7, 2026, at the end of a very long working session, for whoever picks this up next (a person or
a fresh Claude session). It lists the work Ethan has asked for that isn't built, in the order to do it, and the
working rules he has set. Read `docs/STATUS.md` and `docs/LAUNCH.md` for the wider picture.

## Second round, December 8 (Ethan's list of changes, built and pushed; migrations 209 to 215)

Duck wording everywhere; mods see only what they can use, and mod actions now need two-step (`mod_ok` lacked it);
admin "to do" is one page, content is five pages, and `school › people` is a logged search for mods; slim today cards
(`TodayCard` in `TodayStrip.tsx`, answers on the line); plan cards say "invited you"; the daily drop shows which
friends answered before you do, is a plain card, and "this or that" days are a tally (`DropTally.tsx`); post times
centred; the rocket duck's head in its window; a small round founding badge; mutuals and suggestions keep to the
community on screen; suggestions say why; the "you're in" card is a first-week checklist; times read "7pm"; albums
swipe (`PhotoSwiper.tsx`), add several at once, shrink uploads on the web, 30 each / 500 per album / two weeks, and can
link a Google Photos album; "most events this month" leaderboard (`EventsBoard` in `Local.tsx`); Apple-style group
pictures; the "sunset + sand + honey" palette.

Still open from this round:
- The gap on home between the snowshoe trip recap and "heard about something?" did not show with the test data.
  Needs a screenshot from Ethan.
- Photos taken in the iPhone app (not the web) are not shrunk before upload; that needs `expo-image-manipulator` in
  the next native build.
- Not decided: whether primary buttons should be rose (the palette brief) or stay dark brown (Ethan's call on the plan
  card). They stay dark brown for now.
- Not built, by Ethan's choice: achievements on profiles, a step-count competition.
- The duck spec (third push of the day, migration 216): voice lines on empty pages, loading, errors, search, empty
  chats, events nobody's going to yet, going / saved / joined, empty bio, notifications off, signing out; notifications
  for friends going, reminders, board posts and task pay; seasonal lines; `DuckSays`; 14 placeholder poses; 10 duck
  stickers in the chat sticker tray. Not done: the snow-day line (needs weather), the tagline (an idea, not placed).

## Status, December 8 (end of the build session)

Everything in "To build" and all eight items of the hardening pass below are built and pushed (migrations 197 to 208).
Each was checked in the test browser (light and dark) and against a real Postgres; none of it has been tried on a
phone or the live site. Where each piece lives:

| What | Where |
|---|---|
| Asks in chats | `src/components/Asks.tsx`, wired into `ChatView.tsx`, `chat/[id].tsx`, home's strip and the chat list; migration 197 |
| Today cards in one format | `TodayCard` in `src/components/TodayStrip.tsx`; every card on home's strip uses it |
| Quests on a schedule | release list at the top of `app/quest-admin.tsx`; migration 198 (daily job `quest_schedule_tick`) |
| Golden egg hunt | `app/egg-admin.tsx` (team, stickers), `app/hunt.tsx`, `app/egg/[code].tsx`, `src/components/EggHunt.tsx`; migration 199 |
| Founding lists, org welcome | `src/components/Founding.tsx`, `src/components/OrgWelcome.tsx`; migration 200 |
| Sample content only at Rally University | migration 201 (`keep_to_school`, the drop filler and sample notifications need the hidden school) |
| Reports on the item | migrations 202 (new report kinds) and 203 (queue, resolve, auto-hide) |
| Privacy, export, deletion | `app/privacy.tsx`, `settings.tsx`; migration 204 |
| Games in chats | `src/components/Games.tsx`; migration 205 |
| Personal rides | `PersonRide` in `GooseRide.tsx`, `src/components/RidePicker.tsx`; migration 206 |
| Notification kinds | migration 207 (plan, drawing, founding; folded into the six switches) |
| Album photo check | migration 208 and `supabase/functions/moderate` |
| Sign-up ends on the wall | `app/(auth)/onboarding.tsx` (it used to finish one step early and skip the wall) |

Still open from this session:
- `supabase/tests/10_flows.sql` fails at the class-year space check in `20_more.sql` ("changing year should move
  spaces"). It failed earlier still (at a two-step check) before December 8; the sign-in helper now has a two-step
  session, so it gets further. Nothing changed around class spaces.
- The chat catch-up line counts from when the chat list last loaded; opened straight from a notification it may not show.
- Join an org, make a plan, draw and post were exercised as page loads (smoke test) and in the database, not tapped
  through end to end in the test browser.
- Older screens (not built December 7) still need a dark-mode look (audit #14).

New tools: `tools/db/run.sh <db>` applies every migration to a throwaway Postgres 16 (with stand-ins for auth, cron
and net), `tools/db/people.sql` adds five RPI students and one admin, and `supabase/tests/30_*.sql` to `48_*.sql` test
each piece as different people. Sample answers for new server functions go in `app/checks/fixtures_more.js`, which
both the smoke test and `tools/appshot` read. The harness now runs from the repo (`PORT=4181 node look.js` to run two
at once). The last migration is 208.

## Update from Ethan, 11:35 pm December 7 (done December 8)

He said yes to the two things the list below marked "ask first". Build them. Where this section and the
task prompt disagree, this section is the newer instruction.

- **Games in chats: three of them.** Connect four and tic tac toe, played against one friend inside a chat (a
  message starts the game; the board is the message; each move updates it; whose turn it is shows in the chat
  list). And the goose game tied to a plan: a quick game any plan's chat can start where the loser picks the
  place (or does whatever the starter typed as the stake). Keep all three small and in Rally's look: the app's
  colours for the pieces, the goose where a mascot fits, no emojis.
- **Personal rides.** Everyone picks a ride for themselves (the same six the banner goose has: bike, beach buggy,
  boat, plane, rocket, running) from their profile editor. Their profile picture sits in it wherever people race
  or are ranked (the org leaderboard already does this with logos via `RideWith` in
  `src/components/GooseRide.tsx`), and on their profile. No duckling that grows, and nothing to collect or level
  up: he doesn't want it to copy Reddit's avatars.

## How Ethan works

- Keep going without asking permission. Do the work, check it, then report. Push commits; group them so Vercel
  isn't building every few minutes.
- When he asks "should we" or "what do you think", decide and build it, then tell him what you decided and why (Ethan,
  Dec 8: "I ask it as a question but I want you to decide and then implement automatically with no further approval").
- Number answers and suggestions so he can reply by number.
- He tests on his iPhone through the web app at rallyu.app. Nothing below has been tried on a phone by the builder.

## House rules for the app

- Interface text is lowercase; people's and places' names keep capitals (the `asis` prop). No emojis in the app.
- Palette ("sunset + sand + honey", December 8): cream and card, ink brown text; sand (`tan`/`tanInk`) for tags and
  secondary; pink (`pink`, `rose` #C2737B, `pinkInk`) as the main colour; dusty blue (`blue`/`blueInk`) second; beak
  tint (`butter`) for fills; honey (`honey` #E5B472) for small moments only. Sage is only for success. Every colour has a
  dark value in `theme.ts`; never hard-code one. Small text never sits on rose (3.4:1); use `pinkInk` or `alert`.
  In light mode, pills and tags use soft tints barely darker than the card (`pink` #F8E6E6, `blue` #E8EEF0, `butter`
  #F5EBDA, `tan` #F3E9DD, `sage` #E9EFE4) with the colour in the text (`pinkInk`, `blueInk`, `butterInk`, `tanInk`,
  `sageInk`); the stronger pastels (`pinkLight`, `blueTile`, `butterTile`, `tanTile`) are only for avatar tiles and
  the active tab. Dark mode is unchanged.
  Outlines are beige (`c.edge`); `line` is the dusty pink divider. Main text buttons stay dark brown (Ethan, Dec 8).
  Buttons are rounded rectangles, not pills.
- Default tile colours come from the name (`colorKey`), never an id: dusty blue, sand, beak tint, pink, each with its
  own ink (`inkOn`); a blank name gets `soft`.
- Unread counts and dots use `c.alert` (pink ink, #9C3D52).
- The mascot is a white duck. Code names keep "goose" (GooseRide, goose_quotes, the `goose` game kind); words people
  see say duck.
- The duck's voice (`src/lib/duck.ts`): the plain fact, then a one-to-three-word shrug. "nothing here yet. same."
  Lowercase, dry, never hype, never mean, no emoji, talks to "you". New lines go in `LINES` there. `<DuckSays>`
  (`src/components/DuckSays.tsx`) is the duck with a speech bubble. Seasonal lines (finals, move-in, spring break)
  take over the general spots by date.
- All duck pictures in `assets/duck/` (poses) and `assets/stickers/duck-*.png` (chat stickers, words baked in) are
  PLACEHOLDERS made from the current icon, which came from a stock graphic and can't be trademarked. Replace each
  file with original art of the same name (square, transparent PNG) and no code changes. Art rules: brown outline
  #8A6F5F, cream body #FAF7EF, shadow #E5D3BB, honey beak #D5A352, sand #EBD7C3; few lines, readable small.
- Times read "7pm" (and "7:30pm"), no space. A date a week or more away reads "sat, dec 20 · 7pm".
- Don't advertise features that aren't built.
- Secrets never go in chat or in the repo. Stripe is test keys only.

## How to check work

- `cd app && npx tsc --noEmit`, then `node checks/smoke.js` (needs a web build first).
- `tools/appshot/` is the screenshot harness used so far: `build.sh` makes a static web build, `lib.js` opens a
  page against fake data from `fixtures.js`, `look.js` screenshots a list of pages
  (`PAGES='/,home;/wall,wall' PRE=x node look.js`). `ph.jpg` is the stand-in photo `lib.js` serves for images. It runs from the repo now (no copying). Add a `case 'rpc/<name>'` to
  `fixtures.js` for any new server function a screen calls.
- Every database change so far was first run against an in-memory Postgres (pglite) with stub tables. Keep doing
  that: a migration that fails stops the backend deploy.
- Migrations live in `supabase/migrations/20261205000NNN_name.sql`. The last one is 208. Test them with `tools/db/run.sh`. `set_config('rally.bypass',
  'on', true)` gets past the guard triggers inside a security-definer function.
- After pushing: the commit status on GitHub is the site deploy; the `backend.yml` workflow run is the database.
- Gotchas met so far: pages opened from settings must be listed in `SIDE_PAGES` in `app/app/_layout.tsx` or use a
  `Modal`, or they open underneath it. Stopping touch events on an element also stops React Native Web's own
  gesture system from hearing them. Two components subscribing to one realtime channel name crash. Hooks after an
  early return crash.

## To build, in order (all done December 8; kept for reference)

1. **Asks in chats.** Ethan's words: in a group chat, people who show up late never scroll back, pins get
   forgotten, and nobody wants an AI summary; they only care whether anything needs them.
   - Anyone turns a message into an ask (one tap on the message, or typing "everyone:").
   - Everyone else sees a bar at the top of that chat: "Ethan asked: check in tonight with your progress", with
     done / reply / can't. It stays until they answer.
   - The asker sees who has answered ("3 of 5 · waiting on Maya, Sam") and can nudge the rest.
   - An unanswered ask is a card in home's today strip (same shape as `PlanCard` in `src/components/Plans.tsx`)
     and marks the chat in the list.
   - It ends when everyone has answered or at a time the asker sets (default: end of the next day).
   - Also: a "catch me up" line when returning to a busy chat: "2 asks waiting on you · 47 other messages". No
     summary of the 47.
2. **A visual pass on the new home cards.** Ethan called the recent additions at the top of home "ugly and wrong
   format". The cards are in `src/components/HomeExtras.tsx` (drawing week, album, goal, recap banner, milestone,
   welcome) and `PlanCard`. They should match the older today cards in `app/app/(tabs)/index.tsx` for padding,
   type sizes and button style. Ask him for screenshots of the worst ones if it isn't obvious.
3. **Quests on a schedule.** Build the list once; release one every two weeks; alert the team a few days before
   each so they can swap or skip it; hold releases until a school has about 50 active people. Quests exist
   (`quests`, `quest_stops`, `quest_marks`, `app/app/quest-admin.tsx`); milestones and admin alerts exist
   (migration 173).
4. **The golden goose egg hunt (spring).** QR stickers of golden eggs around campus. Each scan unlocks a piece;
   the first person to find them all wins something real. Needs: an admin page to make eggs and print their codes,
   a scan page, a count per person, a finish. `eggs_found` and `egg_found()` (migration 190) already record the
   hidden in-app goose and can be extended.
5. **Smaller things offered and not built:**
   - a list of founding members: one for admins (who has it, automatic or by hand), and one for everyone opened
     by tapping the badge;
   - a welcome when someone joins an org: a "Maya joined" line in #general and an optional officers' note shown
     once;
   - games in chats and personal rides: now approved, see the update at the top of this file.

## After the features: a hardening pass (all done December 8)

Ethan asked for this after the feature list (December 7, 11:37 pm). Everything built on December 7 was checked only
in a test browser with fake data.

1. **Dark mode on everything built December 7**: the wall, drawing, plans, moments, shoutouts, traditions, borrow,
   regular spots, the recap (`app/app/wrapped.tsx`), the hidden goose (`OutOfPocket.tsx`), the home cards, the
   goose rides. Several use fixed light colours.
2. **Notification kinds.** Plans, drawings and the founding badge send under the borrowed kind `org_approved`, so
   the switches in settings don't control them. Give them their own kinds and a switch each (or fold them into
   the existing six switches sensibly).
3. **Privacy policy and data export.** `app/app/privacy.tsx` doesn't mention plans, regular spots, shoutouts, or
   the phone number offered at sign-up. Check that "download my data" includes the new tables, and that deleting
   an account removes a person's rows from them (most reference `profiles` with cascade; confirm).
4. **Report the item, not the person.** Reports from a drawing, shoutout or album photo are filed against the
   author's profile (`ReportSheet` with type "profile"). Mods should see which post. `reports.target_type` is an
   enum; extending it means the report queue and its list function need the new types too.
5. **Album photos** aren't checked automatically, only their captions. Connect the existing photo check.
6. **Walk through as a brand-new student**: sign up, the wall step (new, never run end to end), the welcome card,
   join an org, make a plan, draw, post. Fix what breaks.
7. **Update the to-do page.** The launch audit artifact (`https://claude.ai/artifact/GpPgoVFBYbaSCESsErzCTZ`,
   "Rally Launch Audit") is a day behind. Read it, update its "What's left" section, republish to the same link.
8. **RPI should still be empty on purpose.** The sample content added on December 7 (`demo_thrive`, sample
   recaps) belongs to the hidden school "Rally University". Confirm in the SQL that none of it can show at RPI or
   NYU: every row is scoped by `school_id`, and plans were given a school filter in migration 192.

## Things only Ethan can do (unchanged)

Original duck art (icon, the 14 poses in `assets/duck`, the 10 stickers), drawn from scratch: the current duck can't
be trademarked. Apple Team ID for the link file; `OPENAI_API_KEY` and `RESEND_API_KEY` in Supabase edge function secrets; the
Union's real bursar sheet; a TestFlight build; goose illustrations by one hand if he wants better than the
built-in drawn scenes; RPI's traditions written up.

## Reported and not reproduced

- In the task composer, the map's "where you are now" label and "move the pin" button hide when the panel is
  dragged to close. The pin tab is said to behave correctly. A screen recording would help.

### Third round, December 8 (migrations 222–224)
- 222: `edit_post`, `event_edit` (moving time/place notifies going + saved, kind `event_update`), `task_edit` (open only, pay locked); `edited_at` on posts/events/tasks; tasks need a place unless `anywhere` (trigger `tasks_need_place`). App: `/edit?kind=post|event|task&id=`.
- 223: albums follow their event's visibility (restrictive policy `posts_album`, `can_see_album`); hosts pick `album_who` everyone / went (`event_album_who`).
- 224: "now" tasks are up for 3 hours (`task_expiry`), older ones came down.
- House rules added: explainers use `<Steps>` (one card per step, arrows, no descriptions) and as few words as possible; no handwritten font in the app (Caveat only as a flyer font choice); the sideways duck poses only where they come out of an edge; today cards are ~62pt two-liners; school-wide goals live in the feed, not "today".
- Known test-harness quirk: tools/db/people.sql adds a second RPI on top of the seeded one, so tests 40 and 43 fail locally on "more than one row"; not a migration problem.
- Decided not to build professor ratings (moderation and defamation risk, needs volume); the schedule has no professor field to link from yet.

### Analytics view, December 8 (migration 225)
- Admin dashboard › "analytics view" turns on `TapMap` (`app/src/components/TapMap.tsx`, web only): every button, tab,
  checkbox and text box on the open screen gets a badge (taps, people, or % of people who opened the screen), with
  filters for days, school, phone/computer and everyone/new this week. The admin's own taps aren't recorded while it's on.
- `track.ts` now records text boxes (`field`, by placeholder), tabs as "tab: post", and a `section` for tabs inside a
  screen (the post menu sets it with `setTrackSection`). `tapLabel` is shared by the tracker and the view.
  Server: `analytics_taps(days, school, page, section, device, who)`.
- Buttons named with capitals ("an item") are never recorded, so they get no badge.
- Task "when" is four deadline tiles: asap · tonight · this week · pick a time, with the cutoff spelled out under them.
- Post menu (Dec 8): text one step lighter across all four tabs (bold → semibold, semibold → medium), chosen chips and
  tiles are a soft fill with an ink outline instead of solid dark, and every question starts with a plain outline icon
  (`Label` in compose/kit.tsx). Only the post button stays dark. Task when: asap · by tonight · this week · schedule;
  "schedule" is one set time to do it at (not a deadline, not a range).
- Campus cleanup (Dec 8): under the main cards there's only the wall and a quiet "tell us" footer. Shoutouts are a
  kind in the post menu's post tab (still `shoutout_post`) and the newest two from the last 5 days show in the home
  feed (`ShoutoutCard`). Borrow & lend is the third tab of the marketplace (`/market?kind=borrow`, `BorrowList`), and
  the housing + services pair always shows. Traditions is the third tab of "around <town>" (`TraditionsList`).
  Regular spots is linked from social under the friends-out line. The old pages (/shoutouts, /borrow, /traditions,
  /regulars, /moments) still exist; moments are reached from home's today cards.
- After posting (Dec 8): every kind closes the menu and stays where you were; the plane takes off over the feed and the
  toast carries an "open" link (`useToast()(msg, { label, onPress })`). The layers icon beside the bell
  (`YourStuffButton`, `api.myOut`) lists what you have out: unfinished tasks, upcoming events you made, live pins,
  this week's posts. Each post kind has a colour (`tintFor` in compose/kit: task sage, event pink, pin butter, post blue).
- Task card (Dec 8): the map runs under the whole card and the details sit in a frosted card on it (design canvas
  "Rally task card: poster style", version F). Big card (`taskBigness`): open, not yours, soon (asap or due within
  2h), and within ~10 min walk when location is already allowed (`useHereQuiet`, never prompts); the feed allows one
  per six rows; campus's task list never goes big. Your own open task's page is the "what you have out" list
  (`YourStuffList`, that task first), the same list as the button beside the bell.
- The bell (Dec 8) opens the notifications page (from the right, its old wash and drop row) holding `YouPanel`: needs you (friend requests and NEEDS_YOU kinds: tasks, asks,
  plans, guests, bookings, bids), what you have out (`YourStuffList`), then new and earlier news. The bell's badge is a
  number only for what needs you, a dot for other unread news. /notifications renders the same panel as a page. The
  separate stack icon beside the bell is gone.

## Your order, trending, and how a post leaves its circle (migration 226)
- **What's recorded:** `trackItem(key, act)` in `app/src/lib/signals.ts` sends an `item` analytics event. key is `event:` / `post:` / `task:` / `org:` / `person:` + id; act is open (once a minute per thing), enlarge (full picture), share (copy/send). Detail pages record an open on mount; feed cards that don't open a page (task preview, post comments) record it on tap. Searches were already recorded (`search`).
- **feed_signals()** (one call, cached 10 min client-side) returns: your weight per org / person / category / kind (60 days, ~30-day decay; opens 1, enlarge 1.5, share 3, comment 3, vote 2, save 3, going 4, checked in 6, follow 5, member 8), orgs you've had 4+ things from on screen and never touched (`ignored`), what friends saved/upvoted/commented on in the last week (public actions only, never opens), and `trending`: the top ~15% (3–12) of events/posts by distinct people engaging in the last 24h, last 6h counted 1.5×, one person capped at 6 points, weighed against how many saw it, minimum max(3, school/100) people.
- **Feed order:** each item's time is moved up by hours: org up to 14, person 10, trending 18, friends 6 each (max 3), category 6 (posts), kind you use 3, ignored org −8, plus the older interest/free-time lift. Same org never back to back if something else is within 3. Seen/unseen split unchanged.
- **Reach (once the school has 150+):** close circle (org members/followers, interest match, friends of the poster) → a friend of yours engages → it trends → enough savers among viewers (feed_gate `wide`). Official orgs, news and events in the next 24h always go everywhere.
- **Elsewhere:** campus search ranks events, orgs, people and tasks by the same scorer; the orgs list adds your activity; "orgs to check out" skips ones you already have pull to; the trending carousel favours trending events. refresh_interests now counts opens toward categories.
- **Event cards:** full poster when trending, friends saved, yours, within 36h, 10+ saved, or an org you're in/follow; otherwise a 300-tall photo, but only once the feed has 5+ photo events.

## First-post heads-up, wall rides, drawing limit (migration 227)
- `RulesCheck` (mounted in _layout) + `await rulesOk()`: the first time someone posts a task / event / pin / post or sends a wall or week drawing, a popup says a student mod checks things, what's not ok (drawn nudity counts, even as a joke), and that repeat breaks cost the account. "go back" or "got it, post it". Remembered per device (`rally.rules.ok.v1`), logged as `rules_check`.
- Wall "pick one" is now you (your picture) or the duck in one of the six rides: sticker `ride:<ride>:<me|duck>`, no review. Old icon marks were converted to `ride:<steady pick>:me`. `DrawView` takes `who` to show the picture.
- Drawings that need review: three a day per person (`drawing_sends`), wall and weeks together.

## Not interested (migration 228)
- Hiding a feed card folds it (320ms) into a dashed "hidden · you'll see fewer like this · undo" row in its place (`HideSwap`); undo unfolds it. The row lasts for the session; next launch the card is just gone (`rally.hidden`).
- Hides are recorded as `item` act `hide` (undo = `unhide`). feed_signals counts a hide as −4 toward that org and person unless undone; hides never count toward trending or categories.

## New style, applied where it earns it (Dec 9)
- New style = picture (photo, map, or soft gradient) under the whole card, words on a frosted cream card (`frost()` in src/lib/frost.ts), no outlines, gradient squares with the icon in the colour behind them.
- Applied to: the feed recap card (photos fill it, frosted card with title/when/follow), the recap page (first photo big with a frosted card of when/host/who added; rest in the grid; Google Photos row uses a blue tile), the org albums page (frosted name strip on each album), the albums folder row (no outline), and the toast (frosted pill, a small gradient dot whose colour/icon comes from the message: pink ✕ for problems, tan for hidden/muted, butter for saved/copied, blue ✓ otherwise; action button is ink).
- Deliberately left in the old style: the post menu (Ethan wants beige), chats, settings, profile edit, lists, search, the event page body.
- Profiles and org pages (Dec 9): banner runs under the top; photo/logo, name, badges (and the org's tagline) sit on a frosted card on it. The banner's height follows the card (onLayout). Profile pills and interest chips lost their outlines.
- White blur under the status bar (Dec 9, third try): in home-screen mode the html is plain 100% and the *body* is position:fixed and stretched past the status bar, so the document has no scroll at all (before, html was the taller thing and could be nudged). Website pages (html.site) keep body static. If the strip at the bottom ever comes back, this rule is why.
- "Tell us" (Dec 9): one box (`SuggestSheet`) for an event you heard about (with a flyer photo; goes to the tips list via tipSend, credited when posted), a place, a deal, an idea, a feature, a bug. Opened from the campus footer and from "not your event? just tell us about it" in the post menu event tab. TipBox is now only used for the team's TipsPanel.

## Org page builder (migration 229)
- Blocks, not a free-form editor: every page stays readable on a phone, the same page draws in the app and on the website, and a new officer learns it in a minute. Definitions in `app/src/lib/orgBlocks.ts` (17 kinds: text, how to join, faq, officer note, upcoming events (auto), when we meet, parts of the club, numbers, timeline, the team, member quotes, sponsors, photos (carousel/grid), video, buttons, contact, spaces).
- Each block: heading, `look` (plain / frosted card / on the club colour / on a photo), optional sub-page (`tab`). Page: up to 6 sub-pages (`tabs`), `accent`, `bg` (plain / wash / photo), `banners` (with banner_path, the top cross-fades between them).
- Editing is on the org page itself: officers tap "edit page" (org tools → "build your page" opens `/org/<id>?edit=1`): + between blocks, pencil/up/down on each, "pages" and "look" sheets. Every change saves immediately through `update_org_page` (now 150 KB, 40 blocks, 6 tabs, 30 rows/block, known kinds only).
- App: `components/OrgBlocks.tsx` (`OrgPageBlocks`, `BannerCycle`). Website: `components/site/ClubBlocks.web.tsx` (tabs are #hash links, carousels scroll-snap with arrows, YouTube/Vimeo embed). The old OrgSections component is gone; old sections still render (same kinds).
- Post menu has three tabs now (Dec 9): task, event, post. Pins live inside post behind a "say something / right now, on the map" switch (`PostOrPin`); kind "pin" still exists (drafts, /compose?kind=pin) and lights up the post tab. "Heard about something" stays in the event tab: it's for someone else's *planned* event, which rally's team posts properly; a pin is for what's happening this minute.
- White blur: likely WebKit bug 305546 (iOS 26.2: after in-app navigation the status bar shows a shadow in the page's colour; no known workaround). Body-pinning attempt reverted (it cut off the bottom bar).
- Sample club pages (migration 230): the 15 sample clubs at the hidden "Rally University" get built pages (banners, numbers, photos, team, quotes, timeline, partners, join steps, sub-pages) using the /demo pictures. Merged into existing page keys; real schools untouched. Entrepreneurship Society is the showpiece (4 sub-pages).
- Event videos (Dec 9): a video an event has now plays muted and looping where its picture goes (feed card, press-and-hold, event page top) via `LoopVideo` (web: only while 40%+ on screen); the cover photo is its poster. The event page still has the player with sound. The composer nudges "a short video gets the most looks".
- Section pages, trips, membership (migration 231): a "pages" block is a set of cards (activities, projects, teams) that each open their own *inner* page (tab with `inner: true`, not in the top bar; card url `page:<id>`; removing a card removes its page and blocks; the page shows a back link to the page holding the card). "trips" (where, when chip, cost, photo, sign-up link) and "plans" (membership tiers). Limits: 80 blocks, 6 top-bar pages + 30 inner. Samples: Outing Club modeled on outing.org (activities with their own pages, club page with meetings, pit hours, dues, gear, officers; trips page), Rocket Society projects, Ski trips + membership.
- "A few facts" (stats) is a quiet line now: no heading by default, plain, small bold numbers with thin rules between (Dec 9: the coloured "by the numbers" box read as AI dashboard). Migration 232 moves it under the first text on sample pages.
- Club page header (Dec 9): like an event card, the name/logo/category/tagline sit in cream right on the banner (or the logo-blur / colour fallback) with the event card's dark-from-below shading. No frosted card. (Profiles still use the frosted card.)
- Media (Dec 9): `openPhoto(uris[], start)` swipes between photos (count at top, arrows + keyboard on web, pinch per photo); `openVideo(link)` plays YouTube/Vimeo/TikTok/Instagram/Loom in a full-screen player (iframe on web, react-native-webview on the phone, so the next native build needs it) and opens anything else as a link (`playerFor` in orgBlocks.ts). Used by club page photos and video blocks, the club gallery, the old about-us video link and the market video tour.
- Default club banner (Dec 9): no banner and no logo → the same gradient its event cards get (default-picture pastel into its ink, NameWash). Same banner everywhere: the app org page, org tools, and the public club page hero (`heroWash`, using the exported `lightPalette`).
- Weekly hours on club pages (migration 233): a "weekly hours" block (auto) shows the org's hours (OrgHoursSection, editable by officers in place) wherever the page puts it; without the block they show in their old spot. The public club page shows them too (public_org_hours, anon, active orgs only), with "open now".
- Instagram on club pages: decided not to embed a club's Instagram feed (it would pull people out to Instagram and needs Meta's API). A single reel or post can go in a video block and plays inside rally; the @handle stays a small link low on the page.
- Link-in-bio for clubs (migration 234): org tools › page has "your link" (`LinkInBio`): the public club address, copy (adds ?from=ig), share, a QR (adds ?from=qr; react-native-svg + qrcode-generator), and 30-day stats from `org_page_stats` (app + web views vs the 30 before, students, most-tapped links). Taps are logged from club page blocks (buttons, contact, trips sign-up, sponsors, socials) in the app and on the website (`log_org_click`, anon allowed, no person on web), and web views via `log_org_view_web` with ?from= or the referrer host. New blocks: "social links" (one row of labelled chips) and "a countdown" (days until a date typed like "apr 18").
- Club short links + invite links (migration 235): every org has `handle` (made from its slug when created, so mods see it with the org when verifying; no extra review). rallyu.app/<school>/<handle> → the club page (web: /clubs/..., app: /org/<id>); /<school>/<handle>/e/<code> → /e/<code> (club events share with this). Officers change the handle in org tools › your link: format + reserved words + text_flag, once per 120 days once live; the old handle redirects for 60 days then is released. Invite links: org tools › invite links (1 day / week / month / no end; 10 / 50 / anyone; up to 10 live; turn off), rallyu.app/i/<code> joins as a member (same school only); signed out it remembers the code ("rally.invite") and comes back after onboarding. vercel.json rewrites for /i/:code, /:school/:handle(/e/:code) are last.
- **Showcase club (Dec 9, Ethan's ask): Entrepreneurship Society on Rally University is the sample for every org feature from now on.** Ethan (behare2@rpi.edu) is its owner/president (the sample owner became an officer). Migration 236 gives it every block kind, 4 top-bar pages + 4 section pages (build program, pitch night, founders coffee, the founders fund), banners, wash, weekly hours, handle `esoc` (rallyu.app/ru/esoc) and a standing invite link rallyu.app/i/esocjoin. When a new org feature ships, add it to this page too. Team photos can point at a profile picture with `img: "avatar:<path>"`.
- Invite links dropped from the UI (Dec 9, Ethan: one link for everyone is simpler than Discord-style invites). Instead every copied/shared club link carries the sharer's code (?s=<ref_code>, plus from=ig/qr/share on the officer card): the share open is logged, and a visitor who signs up from the club page is credited to the sharer. The /i/<code> route and org_invites table stay (esocjoin still works) but nothing makes new ones.
- Quick links (Dec 9): the club's `page.links` (edited in org tools › quick links, up to 6) are the first thing under the header, link-in-bio style, the top one dark; on the website they are a centered stack under the hero (moved out of the sidebar). Taps are logged. Decided against a separate Linktree page: the short link already lands on the club page, and a second page would split views. Showcase club has four (migration 237).

## Club page blocks, cleaned up (Dec 9)
- The add sheet is a tile grid: "most used" (links, text, photos, upcoming events, the team, how to join), then groups (the essentials, about the club, when & where, people, pictures & video). Old kinds (note, list, contact, spaces) still render but aren't offered.
- Single-use blocks (`once` in orgBlocks.ts): how to join, dues & prices, socials, facts, upcoming events, open hours, countdown, past events. Their tiles grey out ("on this page") and update_org_page rejects a second one on the same page (migration 238).
- Edit mode: each block gets a dashed outline with a toolbar row above it (kind, up/down, edit), so nothing covers the content. A small + sits between blocks; a big "add a block" button sits at the end.
- Quick links are gone as a separate thing: migration 238 turned every `page.links` into a links block (kind buttons, id `quick`) at the top of the home page, and update_org_page strips `links`. The org tools page points officers to the block.
- 238 also fixed update_org_page's kinds list, which was missing hours, socials and countdown (pages with them couldn't be saved).
- New "past events" block (kind `past`, auto): the club's past events that have recap photos, as tiles opening /recap/<event>. Hidden from visitors until there's an album; not shown on the website. ESoc has one after its upcoming events.

## Applications (Dec 9, migrations 239–240)
- For clubs you apply to. A club runs one cycle at a time (`org_cycles`): title, about, positions to pick (`roles`),
  questions (paragraph / one line / pick one, required or not), rounds after the application (`review` = officers
  decide, `interview` = applicants book a time), deadline, state draft/open/closed/done.
- Applicants: `/apply/<cycle>` — the form (editable until it's reviewed or closes), the rounds as steps, interview time
  picker, the decision and message, withdraw. `my_applications()` lists theirs.
- Officers: `/org/apps/<org>` (club menu › applications, dashboard panel, the applications block) — set up, stage tabs
  with counts, select many and move on / accept / not this time / back, 1–5 scores and private notes per officer,
  interview times (`add_interview_slots`: a run of back-to-back times), sort by score.
- Nothing reaches applicants until "send updates" (`send_cycle_updates`): applications keep `round/status` (officers)
  and `shown_round/shown_status` (what the applicant was told). Sending notifies everyone who changed; acceptances
  become members with the club's chats. Interviews get a reminder the day before (cron `rally-interview-remind`).
- While a cycle is open or closed, joining directly is blocked (`join_org_guard` trigger) and "join" becomes "apply".
- Samples (Rally University only): Student Senate (modeled on RPI's: senate seats, class councils, judicial board,
  committees; Ethan applied and is booked for an interview), and ESoc's spring build program (Ethan's the president:
  15 applicants across 4 rounds, scores, booked times, two decisions not sent yet).

## Club page cleanup (Dec 9)
- Lists are one look everywhere: a card of rows with an icon square (links, socials, contact, when & where, coming up,
  teams & committees, the official stuff). Same on the website (`.rows`). No more pills: sub-page tabs are underlined
  text, in the page and in the bar that pins to the top once the banner scrolls away (logo, name, apply/join, tabs).
- Members count moved onto the banner (small, tappable). The live sections under the blocks (coming up if the page
  has no events block, who runs it, the board) show on the first tab only.
- New blocks: applications (auto), teams & committees (time and seats per team), fundraising goal (progress bar +
  chip-in link), the official stuff (advisor, constitution, disclaimer). "timeline" is now "steps & timeline".
- Page colours are the palette's deep inks only (`ACCENTS`, `accentOf` maps old teal/green/purple picks).
- Icon squares (GradTile, toasts, the move-out swap tile) draw the icon in the hue's own deep ink, never the background.
- Edit-mode controls are bigger (46px bar, 40px move/edit buttons, 36px plus).
- Sharing a club: `api.clubShareUrl` (short link + ?s=) everywhere; "copy link" copies only the URL. Short links and
  old /o/ links open the club in the app for anyone signed in, the public page for everyone else.

## Links (Dec 9, migration 241)
- No spaces in links: a school's part of a link is `school_key(short_name)` on the server and `schoolKey()` in the app
  (lowercase letters and digits only: "Rally U" → rallyu). 241 rewrote every function that lowercased a short name to
  use it on both sides, so an old link with a space still resolves.
- `shareUrl(url)` (src/lib/shareUrl.ts) hands out a bare link: copied on the web ("link copied" via `toastOut`), the
  share sheet on a phone with nothing but the link. Used for clubs, profiles, flyers, campus, deals and the swap.
  Wrapped still shares its summary on purpose.
- Videos: on club pages, YouTube, Vimeo and Loom play in place (tap the thumbnail); TikTok, reels and shorts are tall,
  so they still open full screen.

## Where applicants find their application (Dec 9, migration 242)
- Notifications for every update (through to a round, interview times posted or cancelled, reminder, decision).
- A faded club square in the social rail under your clubs, with a small badge (calendar for an interview round, clock
  otherwise), until you hear back; accepted becomes the real club. Taps open /apply/<cycle>.
- No DMs from a bot or an officer: questions go through "ask the officers a question" on the apply page (the officers'
  inbox), replies come back as notifications.
- 242 gives Ethan the notifications the samples would have sent (through to the Student Senate interview; three
  ESoc interview bookings).
- Share buttons open the share panel with just the link (`navigator.share` on the web app); "copy link" copies.
- Club page sections: word-heavy plain blocks sit on their own card (`BARE` lists the ones that don't), 24px between
  blocks, and the headers below the blocks (coming up, who runs it, teams, board) match block titles.

## Short links, fixed (Dec 9, migration 243)
- rallyu.app/<school>/<handle> sent signed-out visitors to the home page: the boot script in app/+html.tsx bounced any
  unknown path before the app loaded. It now lets two-part paths (and /<school>/<handle>/e/<code>) and /i/ through;
  the app's own guard in _layout still sends anything that isn't public to the front page.
- One link per club: the in-app share, the invite sheet's "share to another app", and the website's "share this club"
  all hand out the short link (with ?s= from the app). 243 adds `handle` and `school_key` to public_club.

## Short links and the public club page on phones (Dec 9)
- /<school>/<handle> and /<school>/<handle>/e/<code> are answered on the server by api/short.js with a redirect (no
  app loading screen): to /clubs/<school>/<slug>?via=short (query kept), or /e/<code>. The club page sends a
  signed-in visitor who came by short link on into /org/<id>. vercel.json now has explicit rewrites for every dynamic
  app route, since the two-part catch-all goes to the redirect.
- Public club page on phones: smaller hero, join/share above the blocks, tighter wash container, scrollable tabs,
  word-heavy blocks on cards (BARE_WEB), section titles in the display font. A clash between the directory's `.sub`
  and the blocks' `.sub` drew stray bars in facts and the countdown; the directory's is `.subclub` now.
- Countdown dates with no year ("apr 18") mean the next one; browsers had read them as 2001 ("now").
- "Maya shared this with you" (migration 244, `sharer(code)`: first name and picture for a ?s= code): on the public
  club page under the hero, and on the public event poster ("Maya invited you · tonight"). Opens with ?s= are still
  logged (share_opens) and sign-ups from them credited to the sharer (rally.ref → claim_referral), so invites are
  still counted without custom invite links.
- The club popup's "invite" card opens the same send-to-friends sheet as the small invite button.
- Public pages (/e, /o, /v) show a plain page while loading, not the app's loading screen.

## Suggested order (Dec 9)
- Editing a club's landing page shows a butter card when the blocks aren't in the order visitors look for things
  (`suggestedOrder` in orgBlocks.ts: applications/join, links, coming up, countdown, when & where, hours, about,
  dues, teams, faq, then photos, video, the team, past events… official stuff last). "use this order" reorders that
  page's blocks (undo right there); the X sets `page.order_tip_off` so it never shows again for that club.

## Feed cards in the new style (Dec 9)
- Event cards: the strip under the picture stays white, as before (Ethan: no washes on what were white cards).
- Series cards: the new design in the light palette (blurred flyer under a cream wash, ink words, frosted-white
  buttons, dates as see-through rows). Recap cards: clean photos with a white strip under them (title, when, follow).
  Post cards (interest posts etc.) and shoutouts use the event card's button layout: upvote/heart pill on the left,
  outlined square buttons on the right (comments with a count, send to friends). Older note on recaps:: the words on the photos over a shade with a glass "follow" (no frosted white card).
- Generated backgrounds are warm, not grey: a beige layer (`WARM` in OrgBanner/EventCover) over blurred logos and
  colour washes, a brown (not near-black) shade on photoless cards, and beige (`PHOTO_BG`) behind loading pictures.
- Buttons on posts aren't faded: ink words and icons on a beige chip, pink when on (upvote, comment, shoutout heart).
- Shoutout and daily drop labels are small chips; the cards themselves stay white (washes were tried and undone). Daily drop answers you haven't
  earned are sealed tiles ("answered", with a lock), not blurred text.

## Invites come up on their own (Dec 9)
- `InvitePrompt` (mounted in the tabs layout): a friend's plan invite you haven't answered comes up once as a
  half-screen sheet (who, what, when, who's in; i'm in / can't, see the plan, decide later). Swiping it away or
  "decide later" leaves it in today as before. Seen ids in AsyncStorage `rally.invitesSeen`. Not on the town scope.
- Chat day dividers are a thin line with the day in the middle again (not a pill).

## One page, not tabs, for the basics (Dec 9, migration 245)
- `fold_small_tabs(page)`: tabs named join / the team / team / the club / about / officers / members / contact fold
  into the first page, which then goes in the suggested order (a second one-per-page block is dropped). Run on the
  sample campus only; real clubs keep what they made. The pages sheet now says most clubs only need one page.

## Post menu: plan tab, heads up on the map, plan stops (Dec 9, migration 246)
- The post menu has four tabs: task, event, plan, post. "plan" is the make-a-plan form (`usePlanForm` in Plans.tsx,
  shared with home's PlanSheet). Plans go out right away (no scheduling).
- The post/pin switch is gone: choosing "heads up" offers "happening right now? put it on the map" which opens the pin
  form (with a way back). Pins are unchanged underneath.
- Plans can have up to 5 more stops (`plans.stops`, `plan_set_stops`): what, where, a time ("9 pm" reads as after the
  plan). Shown on the plan page, its today card ("then the show +1") and the invite card. No separate itinerary.
- Club page: the member / message / share / more buttons under the header are rich brown (ink).
- The invite card is in the new style (pink wash with who and what, icons for when/where/stops/who's in).
- Suggested order is now a slim butter note ("see it" / X). "see it" opens a sheet with the whole suggested order,
  how far each block moves (up in pink, down in grey), a switch to "what you have", and use / keep mine.

## Analytics view, calmer (Dec 9)
- Opening it from admin closes settings and admin (`dismissAll`) and goes home.
- One number by default: % of the people who opened the screen that tapped it (taps / people in filters). Nothing is
  drawn on what nobody used. Numbers hide while you scroll and come back when the page stops, positions snap to 2px,
  and the counts don't refetch on focus, so they hold still.
- The bar sits at the bottom and reads as one line ("% of the 42 people who opened it · 7 days"); a dark "analytics
  view · stop" pill always sits at the top center to turn it off.
- Season card dates: each row has a 50px picture (the date's own photo, or the event cards' colour wash) with the day
  on it, the title, weekday · note, and a "going" chip. Tapping a row opens /event/<id>?date=<date>, and the event
  page's schedule opens that date in a sheet (its photo, "2 of 5", note, spots, i'm going). Schedule rows are tappable.
- Season card: a cream card with a border like the other cards (no wash or blurred flyer behind it), outlined buttons,
  beige date rows; it's a Pressable,
  and every button, row and slide on it opens the card menu on press-and-hold, like other cards.
- Daily drop: tapping a friend's sealed answer (the whole tile) puts the cursor in your answer box (photo days open
  /drop).

## Post menu "list" tab (Dec 9)
- Fifth tab: list. "a service you offer" creates the service right away (same fields as /services; opens it after),
  "a place" / "a deal" send a structured note (name · where, then details) to rally's team through suggest_campus.
  The add buttons inside campus categories and "tell us" stay.

### Places and deals are added, not asked for (migrations 247, 248)
- Places and deals go straight to a moderator, who approves within a day or two, so the wording is "add it" with a "pending approval" toast, and duplicates aren't a real problem. Migration 248 dropped 247's "me too" asks list (`campus_asks`, `campus_ask_plus`, `campus_suggestion_plus`); `CampusAsks` is gone.
- Approving a place or deal (`campus_suggestion_close(s, true)`) tells the person who added it ("X is up · your place was approved").
- **New-place card:** `NewPlaceCard` at the top of the home feed, from `new_place_for_me()` (247): a place added in the last 10 days, shown only to people who like a place of the same category or are friends with whoever added it, at most one card a week, never twice (`place_cards_seen`). Rendering it marks it seen. Fixture: `rpc/new_place_for_me` when `global.NEWPLACE` is set.
- Decided against: a public suggestion board, feed posts for suggestions, and crowd "is this real?" checks.

### Bugs during launch (migration 249)
- Three sources, all in admin: (1) crashes and unhandled errors (already tracked, grouped in the errors panel with spike alerts); (2) **server errors that aren't our own messages**: `check()` in api.ts now logs any error with a Postgres/PostgREST code other than P0001 (our raised messages) and PGRST301 (expired sign-in) as `server <code>: …`; (3) **bug reports** from settings → "report a bug" → "something broke", with an optional uncropped screenshot (private `verify` bucket, `<uid>/bugs/…`; admins can read it) and context the app fills in from `bugContext()` in track.ts: current screen, the last 5 screens, version, device, and the last 3 errors this session.
- The suggestions panel shows the screenshot (signed URL) and the context box; recent errors are in rose so a report lines up with the errors panel. Marking a bug "done" notifies the reporter ("fixed: …").

### Campus categories as one loop, one place to add (Dec 9)
- `src/components/CampusCats.tsx`: `useCampusCats()` is the one ordered list (events, around town, orgs, deals, services, housing, people; services/housing hidden when the school has none). It drives the title dropdown everywhere and the swipe loop: finger left goes to the next category and wraps from the last to the first; finger right goes back to the campus page (`exitCats`).
- Categories inside the campus tab switch in place; deals, services and housing (`/market?kind=sublet`) are their own screens and use `Screen titleNode={<CatTitle/>} next onLeave`. Moving between those screens uses replace, so backing out always lands on campus. `SideFrame` takes `next`/`onLeave` for this.
- Adding goes through the post menu: "add one" in the places, deals and services headers opens `/compose?kind=list&what=place|deal|service` (with `name=` to prefill, used by search's "is it a place that should be here?"). The services page's own sheet is gone. Admins still add deals directly. Housing keeps its own listing form (dates, photos, landlord). "i went" moved from the places header into the row under the tabs.
- The "tell us" sheet is now events you heard about, ideas, features and bugs; places and deals left it.
- **No in-app student card.** Counters want the real student id, so the "rally card" sheet (avatar + QR) is gone. A deal shows what to show; "i used it" counts the use and records the tap, so the "did it work?" follow-up still runs.

### Exploring vs using (migration 250)
- Every analytics event gets `explore` set on insert (trigger `label_explore`): true in the person's first 3 visits (sessions), or the first time they open that page / tap that button / use that text box, whoever they are; false otherwise. `explore_done(user_id, at)` is when their 4th visit started. Existing rows were labelled the same way in the migration.
- Visits, not days: days miscount people who sign up and come back later, and people who learn it in an hour. A regular finding a page for the first time also counts as exploring it.
- `analytics_overview(days, school, phase)`: phase null = everything, 'settled' = only non-exploring events, and for the "what they did" counts (joins, RSVPs, messages…) only things done after `explore_done.at`; 'learning' = the opposite. The dashboard's headline numbers use everything; the "using it" section defaults to "using it" (settled) with a switch to exploring / everything, and gained a "what they do" page.
- `analytics_taps(... who)`: 'settled' / 'new' (exploring) / null. The analytics view defaults to "using it".
- `analytics_first_visits(days, school)`: the new "first visits" section: the first visit (length, pages, taps), came back / got past 3 visits, the first four pages in order, what new people try vs what people past that use (two bars each), first things they do and on which visit, the last page for people who never came back, and the buttons they tried. Fixture: `rpc/analytics_first_visits`.

### Dashboard clean-up, season card, wheels (Dec 9, migration 251)
- Usage dashboard: an "at a glance" card (active people, sign-ups, new people who got going, back in week 2, daily habit = DAU/MAU, share who hit an error), each with a dot: good / watch / low (thresholds in `Glance`), and a one-line read. Under it "worth a look" lists only what crossed a line (errors, unfinished setup, first-visit drop-off page, try-but-don't-keep features, slipping people, unopened notification kinds). Every section below starts folded to one line with its key number (`Section summary=… icon=…`, opens on tap). "What keeps people" merged into "keeping people"; notifications moved to "what's happening". The analytics view is the small "on the app" button by the school picker.
- Migration 251: `analytics_first_visits` returns `activated` (new people who joined an org, said going, added a friend, messaged or posted before their 4th visit).
- Season card: the date rows repeated the carousel's slides; now one line of date chips that jump the carousel to that date (✓ on ones you're going to). Slides are 1.05 tall instead of 1.25.
- Time wheels (compose "when"): no settling while a finger is down, and on the web the browser's snap isn't followed by a second JS snap.

### Notifications that count up, upvotes, keyboard, the Touch Grass Festival (Dec 9, migrations 252–254)
- No one-at-a-time pile-ups: upvotes notify the author at 1, 5, 10, 25, 50, 100, 250, 500, then every 1000 (`upvote_milestone`, kind `posts`, settings → "your posts"); "going" notifies the host and the org's officers at 10, 25, 50, 100, 250, 500, then every 1000 (`going_milestone`); comments collapse into one unread line per event/post that counts up ("Maya and 12 others commented on X", `notify_comment` + `comment_note_since`). Each milestone replaces the last unread one. Replies to you stay individual. Nothing notifies while `rally.bypass` is on (sample data).
- Upvote pill: "upvote" at zero, then the count, shortened past 999 (`shortCount`: 1.2k, 12k, 1.2m).
- 252: sample upvotes spread over Rally University's interest posts (a couple left at zero).
- 254: the Touch Grass Festival on the sample campus, hosted by Touch Grass Collective (Ethan is president; 4 officers; 140 joined this week), next-next Saturday on the '86 field: 540 going, 80 saved, 100 comments with replies, 1,400 share-link opens, and an announcement post with 450 upvotes, 260 reactions and 48 comments; five sample notifications for Ethan. The crowd is 600 extra sample people (`demo.crowd…`, not onboarded, so they stay out of people lists).
- Keyboard on the phone web app (`keyboardGuard.ts`): tapping a box that the keyboard would cover moves it clear first (using the last keyboard height, saved), then focuses it without letting iOS slide the page; if iOS slides it anyway the page is put back and the box moved in its own scroll area in one step. Only real taps (finger moved under 10px), never chat pages (`data-keyboard='own'`) or the website.

### Housing hub (migration 255)
- `/housing` is the campus "housing" category (always listed now; the campus tile opens it). Tabs: **places** (search, sort by top rated / cheapest / most reviewed, list or map with score + rent pins, "when to look" note), **landlords** (scored from every review of every place they rent out), **sublets** (the sublet listings; listing one, photos and the sublet map stay on `/market?kind=sublet`). "add a place" (address, kind, name, area, landlord picked or typed) then opens the rating sheet; adding an address that's already there opens it instead.
- `/housing/place/[id]`: score card (overall, would rent again, rent people paid, five category bars, top tags), "lived here? rate it" / "edit your review", the landlord, sublets there now, reviews. `?rate=1` opens the sheet.
- `/housing/landlord/[id]`: score card, their places, reviews (plus older landlord-only star reviews), phone and site.
- Reviews are set questions: overall, repairs, gets back to you, deposit back, value, quiet (1–5), rent again yes/no, rent each a month, bedrooms, school year lived there, tags from a fixed list (`housing_tags()`), optional words (600). One per person per place, editable. Readers see "a verified student · class of '27", never a name; only the same school reads them. Admins can delete any (`housing_review_delete(p, author)`).
- Tables `housing_places`, `place_reviews`; functions `housing_places_list`, `housing_landlords_list`, `housing_place`, `housing_landlord`, `housing_add_place`, `housing_review`, `place_stats`, `landlord_stats`. `/landlords` redirects to the landlords tab. Sample campus: 5 landlords, 8 places, ~45 reviews. Components in `src/components/Housing.tsx`.
- Not yet: photos on reviews, landlords replying (they aren't on rally), a dedicated roommate finder.

- List tab preview (Dec 9): `ListPreview` in compose shows where a listing goes ("campus › deals · after a mod approves it") and a mock of its card, filled in as you type.

- Campus tiles (Dec 9): 206 tall instead of 246 (pictures inside shortened to match), a round open arrow (`OpenDot`) on each top strip instead of a faint ›, a soft lift, and a press that shrinks the tile a little.
- Category banners (Dec 9): `CatBanner` (CampusCats.tsx) tops every category: the top trending thing's photo or the category's own colour wash, back, the add action, the title (tap to switch category), one line, live number pills. Used in the campus tab's categories and on deals, services and housing (those pages' old header rows are gone).
- Org catalog: its own search box (name, tagline, type, about), the type chips, and an order (for you / biggest / a–z / newest), all in the sticky row; "no org matches" when empty.
- Campus tiles: the services tile opens the catalog (not the one service), the orgs tile is the same height as the rest, the deals tile is a plain card (deal big in rose, the business, a code or where) instead of a ticket on butter, and the deals page's trending cards lost the dashed ticket and the colour washes. Tiles no longer shrink while held (that was the twitch on long press).
- Category heroes (Dec 9): `CatBanner` is edge to edge and runs up under the status bar, with the category's own pages as tabs along its bottom (`tabs` prop): around town's places / things to do / traditions, housing's places / landlords / sublets, services' kinds. On deals, services and housing it's `Screen hero={…}` (new prop: no top safe area, the hero scrolls away with the page like a website); in the campus tab it sits fixed above the list.
- Campus widgets: every tile the same size (two to a row, nearly square, from the window width), 22 radius, no outline, a soft two-layer shadow. Orgs is half width now, beside a new wall widget (`WallTile`: the number of marks, "add yours"), which replaces the wall row under the tiles.

- The wall is drawings only (Dec 9, migration 256): MarkMaker always draws; sign-up says "draw on the wall" with a real "skip, i will draw later" button; older sticker marks are hidden on the wall, do not count in its number, and their owners are asked to draw one.

- Projects from new message (Dec 9): with two or more people picked, `NewChat` offers group chat or project; a project needs a name and goes in the projects folder (`createProject`). Press and hold the projects folder: start a project, mark them all read, fold or open it. The separate button is now "a project linked to your orgs".

- Songs (Dec 9, migration 257): `src/lib/music.ts` turns a Spotify, Apple Music, YouTube or SoundCloud link into that service's own player (`Song` component, via `Player`); we never host audio. Profiles have a "your song right now" (`profiles.song_url`, in profile_cards) shown as "on repeat". The daily drop has a song kind (five prompts added, the drop editors can set one): answers must be a song link (`drop_song_answer` trigger), friends' songs play in place on the drop page, tiles say "a song on spotify". No playlists on events.
- Profile album (Dec 9, migration 258): profiles hold an album, not a song (`album_url`, album links only: `is_album_link`), plus `album_mine` ("i made this"); profiles say "the album on repeat" or "maya made this". The edit field nudges: your own album if you make music, otherwise the one you actually play most. `/albums` lists everyone's at your school (made ones first), each playing in place.
- Campus, round 3: tiles in the feed card style (cream, thin outline, rad.lg, a top line with the category icon in a small chip, name, count, new, ›; the wall tile matches with an outlined "draw yours"). Order: orgs + around town, housing + services, deals + the wall. Category heroes are shorter (116 + 40 for tabs) and, with no photo, show the category's own icons scattered faintly over its colour (`Motif`). "Trending this week" is a row of small cards (42% of the width, 168 tall) so the list starts on the first screen.
- Pictures (Dec 9, migration 259): `deals.image_path` (the team adds one with a deal), `housing_places.photo_path` (whoever adds the place uploads one, only their own path is kept). Housing places are picture-first cards (score and rent on the photo), the place page leads with it, landlord pages show thumbnails; deals' trending cards put the deal on the photo, the grid and the campus tile show it; services are a two-up grid of picture cards (their work, or them), price and openings on the picture. Sample campus deals, places and services got sample photos.
- Moderators (migration 260): `mod_remove(kind, id)` takes something down directly (mods at their school, admins anywhere), settles its reports, and logs it in admin_log. `useCanModerate()` and `ModOnly` (a small dark "mods only" mark) are in ui.tsx. For a mod, `ReportSheet` becomes "remove this?" (or "take their photo down?"), and every "report" entry point says "remove · mods only" (feed, event, profile, task, class, map pins, listings, photos); the wall and drawing pages hide "report" for mods and mark "take it down"; shoutouts and deals mark the mod's remove. Orgs still go through reports (suspending an org is an admin decision).
- Edit profile: save sits in the corner all the time (where the dots were), beige and greyed until something changed, "saved" after.

- Social page: an "interests" line under projects and folders: your interests as chips (each opens /interest/[name]) and a dashed "add" that goes to your profile.

## Dec 9: provider pages, org header, orgs folder, deals in around town
- `provider_pages` (migration 261) + `provider_page(u)` / `provider_page_save`. Screen: app/provider/[id].tsx (banner, about, links, services, a 14-day calendar of open times across all services with booking, reviews, owner edit sheet). The provider name on app/service/[id].tsx links here.
- Orgs category: search, sort (now a dropdown) and type chips live inside the banner via `CatBanner tools/toolsH`.
- Campus orgs tile: first page is `OrgFolder`, a 3x3 of org logos like a phone folder; slide for trending orgs.
- Deals are no longer their own category: they're a tab of around town (`TOWN_TABS` in CampusCats). /deals shows the around-town banner with deals selected; campus accepts `town=` to land on a tab. The deals tile on campus stays.
- Roommates (migration 262): `roommate_posts`, `roommates_list`, `roommate_post`, `roommate_close`, `mod_remove('roommate', …)`. Housing has a roommates tab (src/components/Roommates.tsx): need one more / forming a group / looking for a group, term, rent, place, how-you-live tags, DM to reply.
- Campus hours removed (the clock on the campus search bar, the "hours on campus" page entry, HoursSheet). It's in the expansion ideas tab of the audit page as a school-partner item.
- Campus cards: every category has one (events + orgs, around town + housing, services + opportunities, people + deals), and the wall is a slim strip at the end. The orgs folder shows 4 logos.
- Opportunities is a category now (CampusCats), with a banner and jobs / research / volunteer / saved tabs.
- Interest pages open as a rising sheet with a banner, like org pages.
- The wall page filters out stickers (drawings only).
- Org calendar: src/components/MonthCal.tsx (month grid, dots per day, tap a day, arrows) replaces the "coming up" list on org pages and the "events" block. `api.org` now loads the last 60 days of events too (up to 60); OrgPeek picks the next upcoming one.
- Website club page (migration 263): `public_club` returns `events` (campus-visible, scheduled/live, last 60 days to next 120; title, time and cover only, no location or attendees). `WebCal` in site/ClubBlocks.web.tsx draws the calendar on the club page and in its events block.

## Dec 9 (evening): prototype features, batch 1
- Greek recruiting (migration 264): `events.rush` (chapters only, trigger), checking in at a rush event adds you to the rush list, `rush_board(o)`, `greek_chapters()`, `my_rush()`, `schools.greek_info` + `greek_info_save` (mods). Screens: app/greek.tsx (councils, rush list, rush calendar, chapters with facts), src/components/RushDash.tsx (officer rush tab: attendance dots, filters, stand-out tips, chapter info sheet), chapter facts/quotes/rush chairs on org pages (`ChapterCard`), bid day → welcome + first week (app/bid/[id].tsx). Compose has a "rush event" switch for chapters (and `?org=&rush=1`). Chapter facts live in `orgs.page.greek`.
- Fundraisers (migration 265): `fundraisers`, gifts are `org_charges` of kind 'donation' (`fundraiser_id`, `anon`), `fund_page/save/close/log_offline/give/boost_ask/boost_decide`, `funds_live`, `org_funds`, `funds_boost_queue`. Screen app/fund/[id].tsx (`/fund/new?org=`), `FundBoostCard` on home (48h, mod-approved), `OrgFunds` on org pages, boost queue in AdminScreen.
- Sign-up sheets (migration 266): waitlist when full with 12-hour offers (`signup_tick`, run lazily from sign_up/cancel/rsvp changes/sheet/my state), `events.waiver` (typed-name signature), `events.trip` (buses, safety email), emergency contact, bus per person. `sign_up` now has `waiver_name`, `emergency` and returns 'going' | 'waitlist'. Host sheet: app/sheet/[id].tsx (filters, buses, CSV, trip sheet email to campus safety).
- Officer notifications (migration 267): `org_members.notify_mode` now/daily/all, `org_of_link`, daily rule in `notifications_respect_switches` (checked before the 'system' shortcut, since 'events' isn't in a group), `org_digest_tick` cron 23:03 UTC, "all" triggers on rsvps and post votes. UI: org menu → notifications (`OrgNotifySheet` in src/components/OrgExtras.tsx), which also holds the yearly-renewal switch.
- Club extras (migration 268): yearly renewal (`orgs.renew_yearly`, `org_lapsed`, `org_renewal_tick` Sept 1, `renew_membership`, `RenewBanner`), roles members pick (`org_teams.self_join`, `org_roles_pickable`, `org_role_pick`, `OrgRoles`, switch in the team sheet), `thread_free_grid` + src/components/FreeGrid.tsx (chat + menu), door codes that change every 30 s (`event_checkins.secret/rotating`, `checkin_code`, `set_checkin_rotating`; `check_in` accepts the current or previous window), passes with a per-minute token (`pass_secrets`, `pass_token`, `host_check_in`, `my_open_checkins`; QR on the you tab carries `?pass=`; `PassCheckIn` on profiles; "scan passes" for hosts).
- Trending (migration 269): `trending_now()` (top 3 posts by attention per hour over 3 days with a floor of 25; top 3 campus events by recent going + comments, floor 30). Feed: `useTrending` + `TrendTag` ribbon on post and event cards. Tapping a post card now opens /post/[id] (comments stay on the comment button).
- Interest chats (migration 270): one `threads` row per school + interest (`category = 'interest'`, kind group), joined/left automatically from `profiles.interests` (trigger + backfill). Social: an "interests" tile on the strip opens space `@int` (SpacePane) with a chat per interest and links to each interest page; interest chats are kept out of the messages list.

## Dec 10: things to do catalog + challenges (migration 271)
- `things` (per school; activities, not places), `thing_votes`, `visits.thing_id` (set by trigger from the activity label), `bucket_items.thing_id`. Place activities create things (trigger + backfill); every school gets 15 "anywhere"/seasonal starters. `things_catalog()` ranks by photos in the last 60 days ×3 + people ×2 + upvotes (+ in-season boost); `thing_page`, `thing_do` (check-in at a place, or a placeless post), `thing_add` (deduped), `thing_vote`, `thing_save`, `thing_hide` (mods).
- `challenges` (school_id null = every school; org_id for club ones; kinds days / amount / count with `counts` posts|things|places and optional `thing_name`; `months`; sponsor fields unused for now), `challenge_members`, `challenge_logs`. `challenge_progress` counts from join (inside dates); `challenge_check_done` notifies once; a trigger on visits finishes count challenges. `challenges_list`, `challenge_page` (streak, log, leaderboard), `challenge_join`, `challenge_log`, `challenge_save` (mods/officers), `challenge_hide`, `challenges_done`. 8 starter challenges.
- UI: src/components/Things.tsx (`ThingsCatalog` replaces the old activities list in around town → things to do; `ChallengeCard`; `ChallengeBadges` on profiles), app/thing/[id].tsx, app/challenges.tsx (also lists crawls/quests), app/challenge/[id].tsx (+ /challenge/new?org=). Org menu → "start a club challenge".
- Migration 272: things have one button, save (upvotes folded into saves; `thing_saves`), the catalog ranks with saves; `saved_at` drives the "did you do X yet?" card in the catalog. `seed_school_things` + trigger give new schools the starter things. Community crawls (quests) show as a featured banner on things to do and the challenges page.

## Dec 10 · wishlist, challenge days, fundraiser card
- **Student wishlist** (migration 273): `/wishlist` (campus tile) and `/wish/[id]`. Students post (anonymous by default, mods can still see who), upvote, filter by category. Campus mods list officials/candidates with a label (`wish_officials`, "who can adopt", mods only); listed people can take a wish on and post updates, which notify every upvoter. Rally takes no side: anyone listed can adopt anything.
- **Challenge days** (migration 274): a "days" goal is total days, never reset by a miss; streak is a bonus line. `challenge_log(..., yesterday_)` adds yesterday once, only if you'd joined by then. `challenge_card` returns `streak` and `can_backfill`. 8 pm ET nudge (`challenge_nudge_tick`, cron `rally-challenge-nudge`) for streaks ≥2 not tapped today, kind `challenge` under the "fun" switch, once per 20h. Finishing notifies friends who are in the same challenge; daily taps go to nobody.
- Home "today" strip: `useChallengeToday` shows up to two challenges waiting on today's tap; gone once tapped.
- The boosted fundraiser moved from a banner over home into the feed (position 5) as "{club} is raising money".
- **Plan chats fade** (migration 275): a plan's own chat (friends picked one by one) gets `threads.fades_at` = plan time + 1 day and drops out of `api.threads()` after that. A real message after it fades, or "keep it" (`chat_keep`), clears it. Plans made from an existing group chat still post into that chat; one chat per plan, no multi-chat send.
- **Quick plans** (migration 276): time is optional. `plan_make` with `at_ = null` → `plans.timeless`, placeholder `at` three days out; `plan_get` returns `at: null`. The form is now title → who → send, with "+ where / + time / + then… / + limit" chips; a time at the end of the title ("tacos friday 7", "gym in 20") is read as the time. After sending it closes instead of opening the plan page.
- **Location follows group chats** (migration 277): `thread_members.share_location` (off by default). On close-friends mode (`location_mode = 'groups'`), `can_see_location` also lets friends in a chat where you turned it on see you; leaving the chat removes the row, so it stops. Still friends-only, so someone who joins by invite link never sees you unless you're friends. Toggle "share my location here" in a group chat's menu (`set_chat_location`). The map's group picker now lists your group chats that have a friend out (not share_groups); share_groups are renamed "close friends" lists, private to you.
- **Wishlist elections** (migrations 278–279): `school_elections` (race + election day, per school, mods manage in the wishlist's mods-only sheet). Candidates ask to be listed (`wish_official_request`: a race, or an office they hold, plus a note); every mod at the school is notified and approves or declines in the same sheet (`wish_official_decide`). Approved candidates get "running for {race}" until the day after the election (moves if the date changes). Wishes are reportable (`target_type 'wish'`) and flow through `mod_queue`/`mod_resolve`/`mod_hide`; mods don't pre-review anonymous wishes.
- **LinkedIn + location default** (migration 280): `profiles.linkedin` (slug after /in/, pasted as a link in account), shown as a chip on profiles and on `profile_cards`. New accounts default to `location_mode = 'groups'` (close friends: lists plus chats you turn on); existing accounts unchanged.
- **Flyer → Rally** (migration 281, function `read-flyer`):
  - Flyer maker QR now opens the event itself: compose picks `flyCode` before saving, the QR is `rallyu.app/f/<code>`, and the event saves `events.flyer_code` when its cover is the flyer. `app/f/[code].tsx` → `flyer_event(code)` → `/e/<id>?s=flyer` (works signed out). Before, every flyer QR pointed at rallyu.app's home page.
  - `src/lib/qrFile.ts` `saveQR(text, name, label)`: a 1200px PNG with the link written under it (web download; phones share). Buttons: club "your link" ("download the QR code") and the event page's link row for hosts ("qr").
  - "got a flyer?" in the post menu's event tab: the photo uploads right away, `read-flyer` (OpenAI gpt-4o-mini vision, needs `OPENAI_API_KEY`, the same secret automod uses) reads title/date/time/place/host, `events_like_flyer(title, day)` finds matches at your school. Match → open it. No match → the tip is filled in, or "post it yourself" opens compose prefilled. Without the key it's the old plain tip.
- Close friend chip (`src/components/CloseFriend.tsx`) on friends' profiles and map cards, visible only to you; no lists yet → one tap makes "close friends". Daily drop photo answers are sealed (dashed card) instead of blurred. Trending posts: "trending" tag on the photo corner, no border, comment count not repeated in the talk line.
- Feed: tasks rank by due-soon (+16 under 6h, +10 under a day, +4 under 3 days) and pay (+2/+5/+8) plus a base +6, since they never collect upvotes. Campus: new row "tasks + wishlist" tiles (the wishlist bar is gone).
- Campus order: [events, orgs] → rush (in season) → [places, tasks] → [housing, services] → small chips (opportunities, find people → /friends, the wall, wishlist). The big people/wall/opportunities/wishlist tiles are gone.
- "People you may know" moved from the you tab to the top of the social tab (`src/components/MaybeKnow.tsx`, still dismissible). /friends reordered: requests (3, then "more") → people you may know (3, "see 20") → contacts → your friends (★ close friend for you, message as an icon) → open to meeting → sent requests folded into one line.
- Edit profile: "on your profile" section. An album / instagram / linkedin are dashed "+ add" chips; each becomes a card with its field and "remove". The album is picked by search (`music-search` function: Spotify's catalog with an app token if `SPOTIFY_CLIENT_ID`/`SPOTIFY_CLIENT_SECRET` are set, otherwise Apple's public iTunes search, no key), "paste a link" still works.
- Club page sections: looks are plain / card / soft band (`tint`) / colour band / photo band; bands run edge to edge. Sample ESoc uses a few (migration 282).
- "Meet the team" block: two to a row with big square photos, each tappable to the profile when linked (`BlockItem.uid`). Empty → shows the officers live; the editor has "start with your N officers" (profile photos as `avatar:<path>`, title as the role), any photo can be swapped, anyone else added by hand. With a team block on the page, OrgChart drops "who runs it" (teams stay).
- Wishlist renamed "campus wishlist", with a line that app ideas go in settings. The post menu's list tab "an idea for campus" is now "a wish for campus" and posts to the wishlist. Settings' "suggest something" is for the app.
- Launch screens (native splash.png and the web boot screen in +html, `WINTER` svg): a winter scene. Pale blue sky with snow up top, snowy hills with blue pines and a rose cabin at the bottom, snow falling (web), cream middle with the wordmark. Native splash ships with the next app build; swap the scene by season later.

## Post menu redesign + free right now (Dec 10)
- Four tabs: event, task, plan, post (list tab gone). Rose wavy band behind a frosted glass tab row: the open tab is a
  brighter pane with icon and name, the others an icon with a tiny name, all in roseInk. Bottom bar: cream drafts and
  schedule squares, the post button is clear rose glass (radial gradient on web, plain rose on native).
- Post tab (`PostForm`): where it goes first (everyone at school, or one of your interest pages, in a sheet), then one
  box, then "it's a [type] · change". Nine types (`src/lib/postType.ts`): ask, PSA, shoutout (feed) and sell, service,
  wish, place, deal, opening (stay on campus too). `guessType` picks the type from the words until you pick one by hand;
  "$15" fills the price. sell → createListing (market), service → createService, wish → wishPost, place/deal →
  suggestCampus (mod approves), ask/PSA/opening → postToCampus (tags ask/headsup/opportunity; "looking for" folded into
  ask). A PSA offers "happening right now? / free right now?" which opens the pin form. /compose?kind=list&what=… opens
  the post tab on that type.
- Task "when": asap · by tonight · this week · pick (calendar icon).
- Home "free right now" (`FreeNow.tsx`, `api.freeNow`): food pins not expired, events with a free_note on now or
  starting within 2 hours, deals with "free" in the title ending today. One today-strip card, "see all" opens the list.
- Event: a "cover" photo square left of the title (`TitleBox` `lead`), a "flyer" button beside posting as (opens the
  tell-us sheet), and "+ another event in this post" under when (turns on the existing more-than-one-date series).
- Plan: who is one even grid (group chats, then your closest friends, then "more" to search); picking a chat unpicks
  friends. "any friend can join" moved into the + chips. Hint: put a time in, like "fri 7".
- PSAs (tag headsup, label "PSA") leave the home feed after 48 hours. No referral codes for now (Ethan).
- Event form middle (Dec 10): highlights, tickets, spot limit and the media row stay hidden until added from an "add if
  you need it" chip row (tickets, sign-ups, spot limit, highlights, a video, make a flyer, free food & perks, co-hosts;
  the last two open "more options"). Sign-ups show as a row only once on.
- Feed: an open task counts as posted within the last 20 hours (just now once due within 18 hours), and if no task is
  in the first five of what you haven't seen, the best one moves to third.

## Dec 11 · overnight pass (migrations 283–286)
- Flow tests (`supabase/tests/10_flows.sql`, `20_more.sql`) caught up with newer migrations; the class-year space check
  passes again. New tests 49–51 cover the pieces below. All pass on local Postgres; a fresh build applies all 286.
- Chat catch-up line: `useMessages` keeps your last-read time (`["readBefore", id]`) before marking read, so the line
  also shows when a chat is opened from a notification.
- Tips: "write up" opens the event form with the tip's first line as the title and the tip plus its link as the
  description, and credits the tipper when the event posts (`tipClose`).
- 283 close-friend nudges: "friends going" nudges only go to people whose close-friends lists include you. Someone
  with no list still gets nudges from every friend.
- 284 member lists locked: `org_members` rows are readable only per `can_see_membership` (yourself, officers, members,
  friends, mods/admins, or people who don't hide their orgs). `member_count(orgs)` is a computed column, so headers
  count everyone active even when some rows are hidden (and no longer count requested or invited rows).
- Money names: "rally balance" and "cash out" everywhere (you tab, money, cash out, Stripe return, settings).
- 285 `analytics_features(days, school)`: per-feature people and use against the period before, an events funnel
  (opened → saved → going → checked in) with the biggest events, and orgs (most active, gone quiet). Admin → usage has
  three new folded sections and three more "needs a look" flags.
- 286 `event_host_stats(e)`: hosts see opened, shared, saved, going and came, and who said going this week, on the
  event's host tools.
- Home's move-out swap button only shows in season (`swapSoon`).
- Photos: every campus category banner falls back to its own photo (`CAT_PHOTOS` in CampusCats). `PhotoHero` puts a
  photo, back, title and one line across the top of plain pages (classes, graduating, friends, your class, where you
  live, study spots, campus guide, moments, regular spots, challenges, borrow & lend, shoutouts, your list). Photos come
  from `public/demo` (`demoPhoto`). Buttons over a photo use `GLASS`.
- Org pages: a "lately" row of the last two months' events as photo cards.
- Copy: the longest student-facing descriptions are shorter, page descriptions moved into the banner line, onboarding's
  unreachable location and notification steps are gone, and the week's "add a block" button says "classes".
- Not checked on a phone or in a browser: Playwright's browser download was blocked in this session, so none of the
  Dec 11 screens have screenshots yet.

## Dec 11 · overnight pass, round two (migration 287)
- Accessibility: labels on icon-only buttons and `hitSlop` on small tap targets across the app.
- 287 `analytics_schools(days)` (admins only): every school side by side (people, new, active, week-2 return, events,
  turnout, active orgs). Admin → usage shows a "schools" section when there's more than one school. The "hit an error"
  tile says it counts all schools when one school is picked (`errors_overview` isn't per school).
- More `PhotoHero` banners: alumni, albums, history, traditions, rep.
- Two read-throughs for bugs, about 50 fixes in all:
  - Confirm before: calling off a plan, leaving a task, ending a fundraiser, declining a bid (bid page and org page),
    removing a listing, cancelling a booking, taking down a challenge, a wall drawing or a shoutout. Tapping the pinned
    "going" pill on an event asks before switching to "just saved".
  - One tap, one save: guards on posting (compose), org manage actions, event updates, giving, cash and miles entries,
    borrow posts, launching a school and the waitlist email.
  - Stale screens: lists refresh after joining, claiming, blocking, leaving an event pod, muting, liking a place and
    starting a group.
  - Account: the "unsaved changes" check compares cleaned Instagram/LinkedIn values, so it no longer nags after a save.
  - Edit event: keeps the place name, allows events posted as an org, saves an empty place as null.
  - Tasks: "rate again" only shows once you haven't rated, rating errors reset the stars, the not-yours message fits
    the task's status.
  - Chat: editing a message keeps its @mentions.
  - Dates: "in N days" rounds across daylight saving; plan times show the date when far off or long past; money
    due dates no longer shift a day west of UTC.
  - Fundraisers: an existing fundraiser with no end keeps no end when edited; giving from your account asks for the
    student ID first when needed.
  - Waitlist: taking a spot carries over your waiver name and emergency contact.
  - Map: pin actions show errors, "i'm going" undoes itself when the rsvp fails, the share sheet ticks the right option.
  - Deals: "used N times" instead of "this month", since the count is all-time.
  - Empty states for chats (no match, empty folder, no channels) and saved places.
- Still not checked on a phone or in a browser (no Playwright browser in this session).
- Dec 11: popups (`Sheet`, `SheetScreen`) use `glassCard(c)`, the frosted cream of the home and map cards. With the
  keyboard up on the web app, a `Sheet` sits on top of the keyboard (`useVisibleArea`) and the composer's top stays
  below the status bar. The plan box no longer opens the keyboard on its own when you switch tabs.
- Location on the web never reads on its own (iOS re-asks at every launch of a home-screen app): `currentSpot({ quiet:
  true })` / `useHereQuiet` use the last spot you shared (`lastSpot`, localStorage) instead; only a tap asks.
- Map: "back to campus" pill when the middle of the map is ~1.5 km off campus (schools with several campuses keep
  their own row of areas there instead). Close-friend sheet reads "which of your lists is X in?".
- Location sheet (Dec 11): three multiple-choice cards with round buttons: share (on / for an hour / ghost), who (all
  friends / close friends), off campus (show me too / only on campus). Migration 288: `profiles.share_off_campus`,
  `is_on_campus(school, lat, lng)` (school middle or any `schools.areas`, ≥1.5 km), `set_my_location` drops your spot
  while away when it's off, `set_share_off_campus`. Opening the map updates your spot only while you share. Native
  background updates: 150 m between updates, batched up to 5 min, paused when still. A battery line explains it.
- Selling (Dec 11): the post tab's sell type has "or trade" (migration 289: `listings.trade_for`); active item listings
  from the last 5 days show in the home feed (`FeedItem` "listing", `ListingCard`, opens /market?open=id). The campus
  page lists the swap only with 8+ active items or in season (`page_counts.items` now counts active only). The swap
  button on home also shows Nov 15 to Jan 25. Recap cards: the author line sits over the top of the photos.

## Banners redone as duck scenes (Dec 11)
- The 22 pattern banners are replaced with 22 scenes of the duck doing something, drawn in the same style as the 5 original scenes: matcha café, record store, film camera, picnic, library, plant parent, mushroom forest, disco, rooftop night, space, hiking, surf, concert, late-night study, butterflies, bows & cake, dorm room, rainy day, gaming, pizza night, hoops, fall. That makes 27 in all.
- Script: tools/banners.py (cairo background, then the duck pose PNG, then props and accessories in front). Files: app/assets/banners/<key>.jpg at 1200×900.
- Keys carried over where the theme matched (matcha, vinyl, film, books, plants, mushrooms, disco, moon, planets, mountains, waves, butterflies, bows, lava, gingham). The 7 retired keys (checker, cherries, smiley, daisies, sunset, cow, sparkles) map to the nearest scene via `RETIRED` in ProfileBanner.tsx, so nobody's banner breaks.

## Banner variety + polished buttons everywhere (Dec 11)
- Banners: the duck now changes size, spot and pose from scene to scene (small and far away at the picnic and concert, a big close-up in records, space, fall, pizza; waddle, shrug, awake, hoodie and party poses). Five scenes are mirrored so the duck faces left (`FLIP` in tools/banners.py). Accessories follow each pose via `SHIFT`.
- Buttons: added `pol(c, bg)` in src/lib/frost.ts. It returns the polished pane when bg is c.soft, otherwise that colour with a clear 1px border so picked and unpicked chips stay the same size. A codemod swapped `backgroundColor: …c.soft` for `...pol(c, …)` on every Pressable/Bounce style: 253 spots in 103 files, including Chip, the round icon buttons and the ••• button in ui.tsx. Non-tappable beige (tiles, inputs, skeletons, tags) is left as is.

## Banners as "types of people" (Dec 11)
- All 22 redrawn so each one is a kind of student with a mood: bookworm (armchair under a lamp), late-night grind, matcha café, record collector, film photographer, picnic day, plant parent, fairycore, cottagecore, coquette, dorm vibes, rainy day, stargazer, life of the party, concert girlie, gamer, movie night, hooper, outdoorsy, beach person, space cadet, pumpkin spice.
- Script lives in tools/banners/ now (base.py has the kit: wings, mugs, books, windows, fairy lights, light cones, and `light_pass`, which dims the scene and adds light pools/bloom). `python3 tools/banners/run.py [names]` writes to /tmp/ban3/out. Keys are unchanged, so nobody's pick moves.
- Tags (shoutout, fundraiser, for sale) now sit above the author line.
- Daytime/outdoor banners (DAY in tools/banners/base.py) keep only a faint light pass; the dark lamp-lit ones keep the full lighting.
- Card shadows: back to a box shadow (it always follows the rounded corners). The drop-shadow filter drew square corners on iPhone, because Safari works it out from the photo's layer. Also added `clip` (frost.ts), a mask that makes Safari clip photos to rounded corners; it's on every rounded overflow-hidden photo holder in the feed cards. Not verified on a real iPhone yet.
- Banner analytics: migration 290 logs every banner change (`banner_picks`, via a trigger on profiles.banner_path). `analytics_banners(days, school)` (admins only) feeds a "banners" section at the bottom of Usage: scene vs own photo vs plain, favourite scenes, and picks in the period. Photo upload is back as an outline button with "or pick one" under it.
- tools/appshot: `ENGINE=webkit` runs the screenshots in WebKit (Safari's engine); the mock now answers CORS preflights.
- New profiles get a random duck scene (migration 291, trigger give_banner, from a pool of broadly-liked scenes; coquette/gamer/party etc. are left to pick). profiles.banner_given records it; Usage › banners shows how many kept it.
- Dark buttons: `polishedInk(c)` in frost.ts (same ink colour, faint bright rim, top highlight, soft shadow). Button kind="ink" uses it, and `pol(c, c.ink)` now returns it, so every picked chip and hand-built dark button gets it (81 more spots swapped by a codemod, on top of the 253 beige ones).
- Shoutout / fundraiser / for-sale tags moved to the right end of the author line (Author `end`).
- Claim buttons: raised-hand icon ("hand", new in Icon.tsx; the handshake stays the favour kind) + "claim" (no price; the pay is already big on the card and in the preview).
- No plain-colour banner any more: removed from the picker, and migration 292 gave everyone on the plain colour a random scene (marked as given, not logged as a pick). The colour fallback in ProfileBanner stays for safety.
- Saving an event flipped back to unsaved / vanished: the feed read every RSVP at the school in one query, which hit the 1000-row cap, so your fresh save often wasn't in it. Now it reads RSVPs only for the feed's events, plus your own separately. Also: a save no longer refetches the feed (the card updates in place), and a saved event never sorts further down than it would unsaved.
- Buttons are down to two styles: glass on photos, and the polished pane (light or dark `polishedInk`) everywhere else. The old outline buttons (borderWidth + c.line/c.edge, see-through) became polished: Button kind="outline" now looks like "soft"; codemods swapped ~93 hand-built outline buttons and 30 picked/unpicked chips (`on ? polishedInk : polished`). Dashed photo pickers and big outlined cards were left alone.
- Series cards (events with several dates) refreshed: the title and "N dates · where" sit under the author line; the dates are now tabs right above the carousel (they replace the dots and the chip row at the bottom, and follow your swipe). The first slide is "all dates", a list like a little calendar (day block, name, weekday · time · note, going check; tap to jump). Date slides are 5:6. The organiser's flyer is optional and comes last ("flyer" tab), shown whole over a blur of itself instead of cropped.
- Series card, round 2: the opening slide is now a photo (the next date's picture) with the series name, "next up · …", and every date as a glass calendar block along the bottom (tap to jump). The plain list slide is gone; tabs say "overview".
- Buttons on photos all use the event-card glass: `glassBtn` in frost.ts (and GLASS in FeedCards). Series "i'm going" and send, the date blocks, the org page's back/report buttons, the event page's more button, photo viewer buttons and the live task bar now match.
- Series, round 3 (migration 293): per-date switches on event_dates (signups_open_at, signups_closed, announce_at, hidden), enforced in date_rsvp; set_event_dates carries them; set_date_switch(d, what, val, at) for quick host toggles; date_counts(e) for going/waitlist per date; merge_events(keep, others[]) turns other events you host into dates of one series (people going move over; the others become cancelled with events.merged_into).
- Compose: "add more dates" sits right under "when" and opens an inline list (date 1 = the event itself; each date has a name, a time and "options": note, spots, sign-ups open now/at a time, announce now/at a time; weekly × 4/8/all semester).
- Feed: each series date posts on its own 5 days out once announced (FeedItem "date", DateCard). Series slides and date cards show "N spots left" (only once ≤10 left), "full · N on the waitlist", or "N going"; "sign-ups open wed 7pm" / "sign-ups closed" / hidden dates as "details soon" with no photo. The overview slide has a little month calendar (MiniCal) instead of the date blocks.
- Home feed rendered only its first 14 rows (FlatList initialNumToRender) and left a blank gap for the rest: now 60. The end-of-feed card no longer hides while refreshing, and its quote is picked once per visit.
- Event page, series: the schedule rows show the note, sign-up state and spots; tapping a date as the host opens its switches (close/open sign-ups, open at a time, hide/announce now, announce at a time). Hosts also get "combine with your other events" (CombineEvents in EventSchedule.tsx → api.combinable + merge_events). A merged event's page redirects to the series.
- Recap cards: the action is "see all ›" (or "add yours" with a "you were there" tag when you went: feed marks recap posts `went` from your RSVP/check-in). No follow button on recaps; following lives on the org page/peek. Decision: no follow buttons on feed card headers either (too many buttons on a campus feed where most posts are from your school/orgs).
- Feed ranking: posts about one of your interests +10h, recaps +8h (+24h if you were there), and a mix pass so there are never more than three events in a row while a post/recap/task is within the next six.

## Denim, wheat and oxblood (Dec 11)
- Colours consolidated (see the design canvas "Rally denim and wheat palette"): the dark blues → denim #566A7C (a hair darker than the mockup so it reads on its soft tint), soft blues → #E3E9EF; dark reds → oxblood #722C47 (a touch toward maroon, per Ethan), soft pinks → #F3E3EA; golds → wheat #D89D3F, butters → #F6E7CC; dark browns (ink, inkDeep, inkMid, btnGray…) → saddle #4E3A2E. Done by replacing those exact hexes everywhere (theme + literals). Rose #C2737B, honey, slate (map/task card) and the muted browns stay.
- New tokens in both themes: wheat, wheatInk (dark words on wheat; cream on wheat fails contrast), wheatSoft, denim, denimSoft, oxblood, oxbloodSoft. Button kind="denim"; polishedTone(c, color) in frost.ts.
- Jobs: wheat = happening now (trending tag, daily drop tag, "in 20 min" task tag); denim = people/campus/money (the "for you" switch, the active tab, the plan tab of the composer and the Plans picks); oxblood = what matters (badges/alerts, shoutouts, official). Posting events/tasks/posts stays rose.
- Series calendar: when the dates span several months it shows one line per month (1st→31st with that month's dates on it) instead of flipping a month at a time; one month keeps the grid.
- **Design rules live in docs/DESIGN.md** (colors and their jobs, surfaces, the two button styles, tags, type). Check it before styling anything; 'make it more polished' means apply those rules.

## Dec 11, 2026 (evening): Social tab, Messages-style
- **Pinned chats** ride at the top of the messages list as big faces (62px, name under, oxblood unread dot), up to 8.
  Hold any chat → "pin to the top" / "unpin" (uses the existing `thread_members.pinned`; `ThreadRow.pinned` added to
  the type). Pinned chats leave the list below.
- **Section headers** on the main list: "unread" (with an oxblood count Tag) then "chats". They only show when both
  halves have something; otherwise it's one plain list. `HeadRow` items in `listRows`.
- **People you may know** is one card (`cardFill`, rad.lg) with "N new" Tag, denim "see all", ✕. New faces get an
  oxblood ring (was rose, which is the "making things" colour); sent requests show a denim check.
- **No swipe actions on chat rows (decided):** sideways swipes on the social tab already move between pages (home ←,
  your last chat →). Row swipes would fight that, so mute / pin / folder / mark unread stay on press-and-hold.
- Appshot: `PINS=1` pins the first three fixture threads.

## Dec 11, 2026 (night): feel and consistency pass
- **Post menu buttons:** every chip, choice, tile, row and "add" box is polished; picked = dark polished (`picked()` in
  frost.ts, imported as `pk` where a local `picked` exists). `cardFill` now includes `borderWidth: 1` (its outline
  never drew before). Composer cards (`FormCard`, HostMenu, boxes) use `cardFill`.
- **App-wide outline sweep:** ~45 hand-built outlined/dashed buttons → `polished(c)` / `pk(c, on)`. Left alone on purpose:
  photo tiles, chat reaction chips, the red "tap again" confirm, schedule slots.
- **PillSwitch** (ui.tsx): the one switch. Springs, follows your finger (useSlidePick), labels cross-fade. Used by home
  (for you / my orgs, `round`), `Slide` in the composer kit, the pass sheet, the home picker. Composer tabs animate width,
  pane and labels off the slide position. `Segmented look="tabs"` has one gliding underline.
- **Instant taps:** `src/lib/queryClient.ts` (shared client + `patchCache`), `useSoon` in hooks/data.ts. `api.updateMe`
  patches the `["me"]` cache first and rolls back on error (all settings switches). Optimistic: event page RSVP, series
  date RSVPs, close-friend ticks, chat mute, likes, saved opportunities, org follow, pinning chats.
- **Sheets:** no top white rim when the sheet opens with a photo (`under`/`underHeight`).
- **Empty bio:** `lineOf("emptyBio", user.id)`: 14 lines, each person keeps theirs.
- **Org channels:** migration 294 `set_org_channel_access(t, officers)` (tested: member refused; officer 2→1→2
  members; general can't be locked). Channel hold menu (mods only): "make it officers only" / "open it to everyone".
  Board hold menu: mute / turn on board notifications (org follow), and "manage the board" (mods only).
- **Shared links:** migration 295 `sharer_to_reply(code)` (signed in, same school, not yourself; tested). Opening a
  friend's event link while signed in → `/event/<id>?from=<code>` shows "Maya shared this with you · message Maya".
  Decided: no automatic DM; one tap opens the DM.
- **Org pane:** photo albums are a slim row inside the "events" section (`AlbumsFolder slim`), not a big card.
- **Social:** switching orgs slides the list ~6px with a fade (200ms). Social keeps the tab bar compact on purpose.
- **Tab bar:** one round button morphs (+ ↔ search) and shrinks away on tabs without one. Campus icon: `nearby`.
- **Home header:** `softPane` (frost.ts) for the plan and swap buttons; the for you / my orgs switch is `round flat`.
- **Map:** markers have no outline; a cream ring only when focused (tasks, events, friends alike).
- **Press feel (one rule):** pressed buttons fade to 0.8, pressed shrink is 0.96, pressed rows use `c.press`
  (was `c.warm` in ~21 places, which equals the page colour, so those showed nothing). Feed cards: every inner piece
  (author, buttons, photo links) opens the card's menu on press-and-hold (`CardHold` context + `onLongPress={onMenu}`).
- **"get updates" → "follow"** everywhere (it puts their events and news in your feed; no notifications). The board
  hold menu says "show it in my feed" / "stop showing it in my feed".
- **Tasks:** paid and favour tasks are both denim on the map; the $ or handshake tells them apart.
- **FIX (urgent):** the event page crashed after loading (a `useState` I added for instant "i'm going" sat below the
  `if (!ev.data) return`). Moved up; scanned every file changed today for hooks after an early return.
- **Map stacks:** anything overlapping (any kinds, two friends included) shares one bubble at any zoom. A bubble in the
  middle comes into focus and opens into a row: up to 3 (faces, event photo, task squares), then +N, with a caption
  ("Kai & Jamie · Killington"); tap one to open it. `stacksRef` lets the focus logic see the bubbles.
- **One date = one event:** `/event/<id>?date=<dateId>` shows that date as its own event (name, photo, time; "i'm going"
  is just that date; "part of <series> · N dates" goes back). The map puts each date on its own pin (keyed `e.key`);
  series slides and date cards in the feed open their date.
- **Org switch in Social:** only a faint fade (0.82 → 1, 160ms), no movement.
- **No stock photos:** `PhotoHero` is now a plain title header (22 screens: classes, friends, history, etc.); campus
  category pages no longer fall back to a stock photo.
- **Home header:** swap button is its pink gradient again with `softGloss` (frost.ts); the for you / my orgs pill gets
  `softGloss` too.
- **Series post:** the opening photo lists the dates (`DateList`: frosted rows, day block, name, check if going; 4 then
  "+N more"), replacing the calendar. **Org calendar (MonthCal):** event days are filled circles, a "next · dec 14" chip
  jumps to the next event, and every event of the month is listed under it (past faded).
- **Profile:** the major alone under the bio; the degree line only for a second degree or another school (school
  names matched loosely: RPI = Rensselaer Polytechnic Institute); the pill row starts with a cap '27 pill, a thin line,
  then interests with icons (`src/lib/interestIcons.ts`, 13 new icons in Icon.tsx).
- **Social:** projects, folders and interests are one slim chip row above the chats. Empty folder names are filtered
  (that was the nameless "8" chip, and a crash once the chip label read it).
- **Org view:** logo, name, member faces and your role (glass Tag) sit on a taller banner with a soft shade; the
  happening-now, dues and waiting-on-review lines are matching cards aligned with the search row.

## Dec 11, 2026 (late): account safety and feed spam
- **Why chat accounts get hacked** (Discord): stolen session tokens (fake game/"try my app" downloads, QR-code login
  scams), fake login pages, reused passwords. Rally has no student passwords (6-digit code to the school email), so
  password reuse and fake password pages don't apply. Left: someone talking you out of your code, a stolen school email,
  a stolen session.
- Sign-in code step says "never send this code to anyone. rally will never ask you for it."
- The code email (`docs/email/sign-in-code.html`, pushed to Supabase by the backend workflow) gets one plain line:
  "never send this code to anyone. rally will never ask you for it." One change only, per the RPI filter notes; if
  codes stop arriving at RPI, this line is the first thing to take back out. "rally" is always lowercase.
- Settings: "sign out everywhere" (`api.signOutEverywhere`, `signOut({ scope: "global" })`).
- Migration 296 (tested): `link_burst_brake`: an outside link into a 6th different chat within 10 minutes is refused
  (rallyu.app links don't count); `listing_daily_cap`: 10 new listings a day, the 11th is told to bundle.
- **Feed fatigue (api.feed):** per person, each thing after their best sinks 8h more (16h per step for listings); only
  a seller's two best listings reach the feed. Org events aren't limited.
- **Combine listings (migration 297, tested):** `combine_listings(ids, title)`: two or more of your own active items
  become one listing (all photos up to 6, a line per item with its price, the cheapest price); originals deleted;
  reserved ones refused; skips the daily cap via `rally.combining`. Marketplace: on your listing, "combine with my
  other listings" opens a picker.

## Dec 12–13, 2026
- **Plans:** `answerPlan()` (Plans.tsx) is the one way to answer: the cache flips first, the server catches up, a
  refusal undoes it, and the toast says "it's in your calendar for <when>". Answered plans stay on home's today strip
  for the session (`justAnswered`), showing "you're in" (they used to vanish if the plan was later in the week). Used by
  the today card, the plans row, the invite pop-up (closes instantly) and the plan page.
- **Photo of the week (migration 298, tested):** four picks each (was eight); pairs still come from the least-seen
  photos, so nobody sees every entry. `potw_skip` = "neither" (uses a pick, no winner, pair never repeats; table
  `potw_skips`). Voting UI: a tap marks your pick instantly; "next"/"done" moves on (the vote saves behind it);
  "neither" before a pick; `PotwDone` card when you're finished.
- **Done screens:** `DoneOverlay` (mounted in the root layout) + `showDone({ title, sub, action })`: a centered card
  with a check, what happened, where it went and "see it"; fades after ~2–3s or a tap. Used for: event up/scheduled,
  task up, posts (composer `done()`), map posts, listings, photo-of-the-week entry, making a plan. Instant one-tap
  things keep toasts.
- **Feed card shadows:** outer feed cards (recaps, events, series, date cards) no longer use the `clip` mask, which
  was cutting off their shadow. Inner photos still use it.
- **Home today strip:** yours first (hosting, check-ins for what you're going to, asks and plans), then `ComingUpCard`
  (tomorrow's things, or your next three; opens /calendar), then free-now, challenges and the rest. At most five cards
  (`TodayStrip` slices).
- **Semester recap off:** `recapSeason()` returns false (old dates kept as `recapSeasonDates`). Admins open it from
  settings ("mods only" → "your semester on rally", with the rocket goose).
- **You tab:** recap, close friends and orgs widgets removed (orgs are in the Social rail and on your profile; friends
  are a tap from your card). "your calendar" title with a "month" button → `/calendar` (new full-screen month, MonthCal
  `big`). `/calendar?event=<id>` puts a multi-date event's dates on the big calendar ("see them on a calendar" on the
  series post); `?day=yyyy-mm-dd` opens on a day. MonthCal rows take `href` (tasks and plans open their own pages).
- **Press and hold on home posts → `LiftMenu`** (src/components/LiftMenu.tsx): a Modal layer; the post (drawn by
  `renderFeedCard`, now a function in home) lifts to the middle, scaled to fit, over a dimmed blurred page; the actions
  (open, edit, send, add to calendar, not interested) and the heavier ones (mute, report, block) are rounded lists
  under it. Tapping the post opens it. Decided: keep the three dots (holding is easy to miss); they open the same menu.
- **Task index cards** (`app/task-cards.tsx`): open tasks one per full-screen card, index-card style (cream paper,
  red rule). Front: pay, title, when, where. Tap flips (scaleX) to a ruled back with the details and who posted it.
  Swipe for the next; "claim it" and "ask" under the card. Home's "in paid tasks near you" strip opens it.

## Dec 20, 2026 (overnight): pre-release audit through several lenses

Reviewed the whole app as a student, an impatient reader, a club officer, a coder, a security reviewer, a designer and
a brand person. Everything below was type-checked, tested (8/8) and crawled (all 124 screens, signed in and out).

- **Security.** Migration 299 `lock_cron_jobs`: three scheduled jobs (`incoming_turnover`, `open_incoming_spaces`,
  `interview_remind`) could be run by anyone; now only the scheduler can. Upload size caps on storage buckets that had
  none. `vercel.json` sends the standard security headers. Checked and found fine: every table has row security; a
  signed-out visitor reads only `schools`; another school's student sees nothing of yours; sign-up sheets and
  emergency contacts are hosts-only; no secrets in the app bundle.
- **Local database caveat.** The test database lacks Supabase's default grants, so to test what users can see, first
  run `grant all on all tables in schema public to anon, authenticated;` (and the same for sequences).
- **Payments guard** (`src/lib/money.ts`, `paymentsLive`): the task form only offers "pay through rally" when the site
  is built with Stripe's live key (or you're an admin). Until then a task is a trade and the header says "paying in
  rally opens soon". Turns on by itself once `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` starts with `pk_live`.
- **Cleanup.** ~200 unused imports, ~125 unused variables and 46 unused components/helpers removed (about 750 lines),
  `src/lib/holidays.ts` deleted. 35 colour codes swapped for theme tokens. `app.config.ts` says "rally" in lowercase
  everywhere a phone shows it. Helper scripts: `tsc --noUnusedLocals --noUnusedParameters` finds the next batch.
- **Copy.** Long helper sentences on join, compose, new org, new chat, social, settings, alumni and hours cut to one
  short line. Rule (also in DESIGN.md): helper text is one line a person can read in two seconds.
- **Campus tiles:** the count hides when a "new" tag shows (titles were cut off); the tag is the shared `Tag`.
- **Flows run on Postgres as real users, all passing:** trip with a cap, waiver, bus, waitlist and 12-hour offer;
  sign-up sheet (hosts only); announcement (officers only, members notified); dues (officers create and mark paid);
  check-in (hosts open, rotating code, wrong code refused); task post → claim → steps → proof → confirm, with
  strangers, self-claims, double claims and direct edits to pay all refused; an unfunded paid task is hidden and
  can't be claimed.
- **Left for Ethan (not done on purpose):** demo students and the two demo cron jobs are still in the database
  (`select public.remove_demo_data()` clears them; destructive, so it's his call); Expo upgrade to clear 45
  build-tool advisories; a content security policy; revoking signed-out access to lookup helpers such as
  `is_verified`/`are_friends`; splitting `api.ts` and `compose.tsx`; the 596 `as any`; off-token corner sizes.

## Dec 20, 2026 (afternoon): matte theme, banner, sharing answers, file split

- **Matte everywhere.** `src/lib/frost.ts` tokens (`polished`, `polishedInk`, `polishedTone`, `softGloss`) are now flat
  fills with one small shadow; `matte` is the no-edge version. Post menu tabs = soft track + card thumb. Post button is
  a flat `c.roseFill` (new token, readable with cream words). `c.muted` darkened a hair for contrast. DESIGN.md §11.
- **`TopBanner`** (src/components/TopBanner.tsx): things that arrive on their own drop from the top like a phone
  notification. `InvitePrompt` uses it (was a half-screen sheet). Tap = open, pull down = detail + both answers, flick
  up or wait 7s = gone.
- **`LiftMenu`:** one list with a thicker rule before the heavy actions; the whole layer closes it (the scroller used
  to swallow outside taps on the web, so you got stuck).
- **Buttons are 44 tall** (`Button`, and 36 hand-built ones brought down from 46–52).
- **Feed:** tapping a person's post opens the comments sheet; `/post/[id]` is for links and notifications. Task and
  person-post titles are body type; text-only person posts are flat. DESIGN.md §12–13.
- **Sharing answers the group chat** (from Eventbrite's 2026 Social Study: most people find events through friends, and
  about half need the details first). Migration 301 `public_event_facts(k)` returns price, what's free, what to bring,
  spots left and sign-up deadline for public events only. Used by `api/preview.js` (the link preview's description),
  the public page `/e/[id]`, and "for the group chat" on the event page (copies one forwardable message).
  Wording lives in `src/lib/eventFacts.ts` (tested); `api/preview.js` keeps its own copy.
- **Security:** migration 300 limits ten lookup helpers about people to signed-in callers. `vercel.json` has a content
  security policy (script sources: self, Stripe, cdnjs for Leaflet, Apple MapKit). If you add a script from a new
  host, add it there or it won't load. `/tmp/cspcrawl.js`-style check: inject the header and crawl every route.
- **Files split.** `src/lib/api.ts` is now a barrel over `src/lib/api/{core,people,admin,feed,events,orgs,chat,money,
  campus}.ts`. `app/compose.tsx` keeps the sheet; forms are in `src/components/compose/{TaskForm,EventForm,PostForm,
  PinForm,shared}.tsx`. No behaviour change.
- **Dependencies:** postcss and tar pinned to patched versions (`overrides`). Branch `expo-upgrade` has Expo 53 → 58:
  web builds and passes the smoke check, advisories 43 → 8, but 32 type errors remain (tab pager, lists, splash, video,
  Stripe identity) and no phone build has been tried. Not merged.
- **Not done:** the ~490 `as any` and the off-token corner sizes. Sample data left in place as asked.

## Dec 20, 2026 (later): no shadows, hand-made touches, price for two, shares as cards

See DESIGN.md §14–15 for the look rules. What changed in code:
- `frost.ts`: no shadows on anything in the page; `fadeEdge()` for scrollers; `glassCard` is solid.
- Migration 302: `events.pair_cents`, `org_charges.seats`, `pay_start(kind_, ref, method_, seats_ default 1)`,
  `money_text()`. PaySheet offers "just me / me + a friend" when a price for two is set (EventForm has the control).
  Fixed: prices like $10 showed as $1 in `public_event_facts` (zeros were trimmed).
- `api/preview.js`: title says "<name> invited you · <event>" when the link carries `?s=<share code>`.
- Chats draw rally links as cards (`SharedLink` → `EventShare`/`TaskShare`/`PostShare` in ChatView). `ShareSheet`
  always sends events as cards, marks the chat read and refreshes it.
- Home: tape on the panel, weekly photo/drawing card under the daily drop, sticky-note answers (`DropNote`,
  `NoteWall`), task card plane opens send-to-friends.
- Social: rows 56/40, chat hold opens `LiftMenu` (folders in a small sheet), chips and rail fade at the edges.
- `Motion.tsx`: `Appear`, `Flip`.
- Still open: Expo upgrade (branch `expo-upgrade`, 32 type errors, phone build untested), ~490 `as any`, off-token
  corner sizes, converting the remaining hold sheets and adding motion to the remaining lists and menus.

## Dec 20, 2026 (evening)
- **Full-width feed TRIAL:** `src/lib/look.ts` → `FULL_WIDTH_FEED = true`. Set it to `false` to go back to inset
  cards; nothing else needs changing (`EdgeRow` in app/(tabs)/index.tsx reads it).
- `Flip` now takes `at` (the row's index) and only glides when that changes. The first version measured positions and
  set every chat row off when a chat opened or a page slid.
- Chat rows 61/44, project chats the same size with a folder mark. Home panel has a plain handle (tape removed).
- Link cards sit under the message text; a link that can't be read (Google Docs and the like) gets a small named card.
- Daily drop and photo of the week keep the warm centred look in every state; photo of the week sits further down the
  feed, is always open, votes can change until "next", three rounds (migration 303). Names have no full stop after
  the last initial (migration 304 + `shortName`). `when()` says "tmrw" and "tues".
- **Reported by Ethan, not fixed yet:** swiping between campus category pages leaves a blank page mid-swipe; banners
  on category pages (housing) sit below a blank strip at the top and the page is cut off at the bottom on his iPhone;
  pasting a link should show its card in the message box before sending; the rest of the press-and-hold sheets and
  list animations; Expo upgrade; `as any`; off-token corners.
- (Dec 20, 15:45) Feed back to inset cards (`FULL_WIDTH_FEED = false`). Campus category swipe hands over with a short
  drift and fade (`x.fade` from `useSideSwipe`, read in campus.tsx) instead of sliding a single page off and back.
  A pasted link becomes its card inside the chat's message box (`linkCard` in ChatView; the x turns it back to text).
  Chat list previews say "sent a post / task / event". Project chats are ordinary rows in the list (folder mark on
  the face, same time, hold menu and pinning); the projects chip is gone and "start a project" is in the + sheet.
  Photo of the week stays "photo a / photo b" the whole time.
- Still open: housing page inset on Ethan's iPhone home-screen app (blank strip at top, cut off at bottom; could not
  reproduce in a desktop browser, likely the standalone `html{height:calc(100% + env(safe-area-inset-top))}` rule in
  +html.tsx interacting with stack pages); hold menus for messages, channels, comments, pins; more motion; Expo
  upgrade; `as any`; off-token corners.

## Dec 20, 2026 (late): holds, motion, cleanup, and the state of the Expo upgrade
- **Holds:** `HoldSheet` (channels, the board, org events, categories, the org) and a message in a chat now use
  `LiftMenu` (it gained `top`, `right` and `keepOpen`). Menus that need typing stay small sheets. Report sheets
  (`FlagSheet`) are unchanged.
- **Motion:** `src/lib/autoFade.ts` (started in app/_layout.tsx) fades in small things that appear on a page that's
  already showing. Opt out with `data-nofade`. `Flip` for rows that move.
- **Keyboard box:** `useVisibleArea` only reports a keyboard while a text field is focused. This is the suspected
  cause of pages sitting in a pushed-down, cut-off box in the home-screen app (housing); not confirmed on a phone.
- **Types and tokens:** 228 `as any` that the checker didn't need are gone (194 left, each needed today); 55 corner
  sizes are on `rad.*` (circles and pills left alone). Scripts: /tmp/unany.py and /tmp/radii.py approach = remove all,
  run tsc, restore only where it complains.
- **Expo upgrade (branch `expo-upgrade`, NOT merged, NOT working):** 53 → 58 on today's main, type-clean, unit tests
  pass, advisories 43 → 8. But `expo export` writes pages with no `<script src>` at all with this project's
  `app/+html.tsx`, so the site never starts. An earlier note said the branch passed the smoke check: that was wrong,
  the check had been pointed at main's server on port 4173 (run it with `PORT=4199` in the worktree). Next step for
  whoever picks it up: find why `injectAssetsIntoHtml` (node_modules/@expo/cli/build/src/export/html.js) gets no JS
  assets for a route, likely a change in how web output or async routes are configured in SDK 54+; then re-test the
  tab pager (`navigateToTab` replaced `navigation.navigate` in the tab bar props) and do a phone build.

## Dec 20, 2026 (night): an event's own space (first version)
- Migration 305: `event_blocks` (sections on an event page: schedule, note, picture, links, contacts, checklist;
  `audience` everyone | going; 12 per event) and `event_block_checks` (your own ticks on a checklist, private).
  Hosts = whoever made the event or the org's officers (`is_event_host`). `event_going(e)` = rsvp going or signed up.
  Tested on Postgres as host, going, not going, another school and signed out.
- `src/components/EventSpace.tsx` renders them on `app/event/[id].tsx` under the host's updates, and gives hosts
  "add a section", edit, reorder, remove. Hosts type a section as plain lines; `src/lib/eventSpace.ts` (tested) turns
  lines into rows ("7pm · DJ Sam · main stage"). The schedule marks the row that's on now, on the event's day.
- Decided, not built: no separate live chat per event (comments and the org's channels already exist; a third place
  to look was the thing to avoid); live alerts are the existing host updates. Not built yet: polls inside the space,
  a live photo feed in the space (albums exist separately), linking real accounts in contacts, forms that carry over
  between trips, showing the next event at the top of an org's page, per-section opening times.

## Dec 20, 6pm: event space extras, hold menu, tap feedback

- **Event space (migration 306).** New section kinds on an event: `poll` (totals only, one changeable vote,
  `event_poll` / `event_poll_vote`), `people` (rally accounts picked from the org's members, or your friends for a
  personal event), `photos` (the event's album as it fills, links to /recap), `chat` (one group chat made on first
  open by `event_room_join`). A checklist line ending `| yearly` is a once-a-year form: ticked in `org_form_checks`
  per org, it shows done on every event of that org for 12 months. `event_block_open(b)` is the one visibility rule
  (same as the events read policy plus the section's audience). A planning group is an event with a going-only chat
  section; there is no separate "committee" object.
- **Org chats.** The first chat (stored as `general`) reads "main chat" (`chanName` in format.ts). While an org's
  event is on or within the hour, its chats show a slim "happening now" line under the header that opens the event,
  so the main chat is the live chat. Channels stay capped at 12 per org (already in `create_org_channel`); one with
  no message in 30 days is marked "quiet" in the list. The org page's top card falls back to the next event within
  two weeks.
- **Hold menu (LiftMenu).** On the web it is a fixed layer through a portal, not a Modal (the Modal handed focus back
  on close and the browser scrolled: the jump). It sits where you pressed, clamped to fit; blur 5px; grows from 0.9.
  While open, touchmove outside it is cancelled so the page can't scroll under a held finger.
- **Tap feedback.** `lib/pressPop.ts`: one click listener dips whatever was tapped for 200ms (css `scale`), nothing
  waits for it. Pressed scales toned down to 0.985. `data-nopop` opts out.
- **Daily drop.** `drop_rarity(d)` (migration 307): how many at your school gave your answer. With 4+ answers the
  card says "one of a kind" or "rare answer · only N of T". The card's top line is plain words (`CardKicker`).
  Photo of the week leaves the feed once you've voted and come back (`votedThisVisit`).
- **Quotes.** Seen lines are kept in localStorage and don't repeat until 80% have shown; a seasonal line shows once a
  week at most (it was 20% of every visit).
- **Removed.** The Sprints link in the bucket list and `public/sprints/` (in git history).
- Not done: `expo-upgrade` branch still exports pages without script tags; 194 loose casts; FlagSheet and map-pin
  holds still on the old sheet; none of this batch has been checked on a phone.

## Dec 20, 6:30pm: tasks and small fixes

- **Task pill** (`LiveTaskBar`): one small pill only, arrow right, tap opens the task chat; it rides `navHide` so it
  moves with the page bar. Status lines no longer start "next ·" (`NOW` in taskFlow.ts).
- **Claiming**: the card's claim button opens the task page only; the page's button claims in one tap (the second
  confirm sheet is gone, so is the "how it goes" strip). While you're on a task every claim button is pale and says
  "finish the task you're on first" (`useBusyOnTask`). The claim icon is a tick in a ring.
- **Doing a task**: the card over the task chat has a "directions" button (Apple/Google Maps to the pin) and the
  exact spot. The task chat swipes back like any chat. NOT built: a map view of the task or sharing the doer's
  live location; the three taps of a pickup (picked up / on my way / delivered) are unchanged because they mirror
  `task_steps()` in the database.
- **Hold menu**: `lib/holdState.ts` is true while it's open; `useSideSwipe` and the tab pager won't start a swipe.
- Around town: the three buttons have room under them and the place search sticks to the top. An org you've applied
  to has a hold menu on the rail. Messages list bottom padding 96 -> 76 (the "too much white space under the chats"
  report is not confirmed fixed).

## Dec 20, 7pm: posting made plain

- The + sheet opens on **post**: one text box, then one row of small buttons under it (type, who sees it, photo).
  Nothing has to be picked before typing. Tab order is post, event, task, plan. Every kind is rose (plan no longer
  turns the sheet blue) and the tab strip has no tray behind it, only the open tab is filled.
- Daily drop and photo of the week are ordinary white cards with rally's author line (`CardKicker`).
- Durations: `aboutMins` in format.ts ("~30m", "~1h 30m").
- The claim icon (`hand` in Icon.tsx) is a rounded square with a tick breaking out of the corner.
- Not built: an in-app photo picker (a web app can only open the phone's own picker, it can't show the camera roll
  inside the page) or photo search; the daily drop answers page as a campus-wall board.

## Dec 20, 7:10pm: albums

- `AlbumTile` (rounded-square tile, who added photos along the top with friends first) is used on an org's albums
  page and on the new `/albums` page (every album at the school you can see, friends' ones first; linked from the
  campus links row and from an org's albums page). `Album` now carries `who` and `org`; `campusAlbums()` in
  api/people.ts. No join button: anyone who went to the event can add (`add_event_photos`, unchanged).
- NOT built yet: albums for friend groups / chats (the plan: an album belongs to a chat, so everyone in the chat is
  in it; photos only, capped per album; an upload queue with a progress bar that keeps going while you use the app;
  "make an album?" when several photos are sent in a DM; a "yours" section on /albums).

## Dec 20, 7:40pm: albums for chats (migration 308)

- `chat_albums` / `chat_album_photos`: an album belongs to a chat, so its members are the chat's members (RLS via
  `is_thread_member`). Photos only (path must end in an image extension), 500 an album, 20 albums a chat. The files
  are in the private `chat` bucket under `<uid>/<thread>/…`, with a storage read policy for album members; screens
  ask for signed links (`api.albumUrls`). That storage policy could not be tested locally (no storage schema here).
- `/albums`: "yours" (chat albums) above "on campus"; `?chat=<id>` shows one chat's. "new album" = a name and a chat.
  `/album/[id]`: add up to 50 at a time, view, hold your own to remove; the maker can delete the album.
- `lib/albumQueue.ts` uploads one at a time outside any screen; `AlbumUploadBar` (root layout) shows progress
  everywhere. A chat's menu has a "photo albums" button.
- Not built: "make this an album?" when several photos are sent in a DM (chat sends one picture at a time today).
- Report sheets (`FlagSheet`) use the lifted hold menu. The event page's details fade from the cover picture's own
  colour (`lib/imageTint.ts`, `SheetScreen tint`); not checked on an event that has a cover. Casts: the removal
  script was re-run, 194 remain and each one is needed by the type checker as the code stands.

## Dec 20, 7:45pm: task money, multi-photo, pill

- Migration 309: `task_fee_cents(pay)` = 10% + $1, charged to the poster on top of the task's pay (the `payments`
  function holds pay + fee; the doer still earns the full pay). `request_payout`: $2 fee under $25, free at $25+,
  instant still adds 1.5%. Client mirrors: `taskFee`, `cashOutFee` in taskFlow.ts (tested). The Stripe side is NOT
  tested (no Stripe here; payments are still on test keys). NOT built: keeping $1 when a poster cancels after a
  claim, an automatic payout before Stripe's balance time limit, the fee on tasks paid from a rally balance
  (`hold_task_from_balance`). Balances are still a ledger on rally's own Stripe account, not in each student's
  connected account; that is the open legal question, not changed here.
- Chats: pick up to 30 photos; 1 to 3 send straight in, 4+ asks "send them" or "make an album" (album made for the
  chat, photos queued, a message with its link).
- `LiveTaskBar` sits at the left, level with the + button, and shrinks to a face when the page bar tucks. The +
  opens `/compose` (a plain post), not the task form. Selected tab is brown; claim icon is a person with arms up;
  event tab icon is the calendar.

## Dec 20, 8pm

- Daily drop: a this-or-that day is one board split left and right (`SplitBoard` in DropNotes.tsx) with friends'
  faces under their side; notes are one colour; the corner duck is gone (rally's author line has it).
- Share sheet: a grid of faces with a check ring, then copy / share / send along the bottom.
- Plan form: the standard search box above the friends (the dashed "more" circle is gone); selection is brown.
- Home header: "for you / my orgs" are two plain words, the open one underlined; the plan button has no bubble.
- Task pill: the + button's twin on the left, a 58 circle with the pay, same move and shrink; open, it has a tail
  with the other person's face (a dot when there's news) and an arrow. Not seen on screen (no active task in the
  sample data).
- Task card: price and favour both hang from the top right at one title line's height, so a one-line title leaves
  no gap; a favour is set like a price ("banana bread" over a small "favor"). The task chat slides in.
- Claim icon: one outline of a person with arms up.
- Keyboard: iOS leaves a see-through strip (its arrows-and-tick bar) between a web page and the keys; the feed
  showed through it under the post sheet and popups. A filler in the sheet's colour now sits behind that strip
  (compose.tsx, `Sheet` in ui.tsx). Not checked on a phone.
- Migration 310: a task paid from a rally balance holds pay + fee and refunds exactly what was held. A poster can
  only cancel while a task is open, so "keep $1 after a claim" has nothing to apply to.
- Decided, not built: no scroll bars (they're hidden app-wide on touch screens on purpose); map pins open on tap
  and have no hold menu. The white space under the last chat measured 86px here (room for the page bar), so the
  phone-only extra space is still unexplained.
- Hold menu placement: the pointerdown listener now records the top edge of the pressed row/card and the lifted
  copy sits exactly over it (it used to jump up: the parent's layout overwrote the preview's measured height with
  the whole group's). It only moves when it has to, to fit the menu on screen; it lifts from 0.96, not 0.86.
  Measured only on a tall feed card (which has to move to the top); not confirmed on a chat row.
- Open question for Ethan: chat style. Recommendation is bubbles for DMs and small groups, rows (as now) for org
  channels. Not built.
- Chat bubbles: `ChatView bubbles` (on for DMs, groups of up to 12, task chats). Yours on the right in wheat, theirs
  on the left in a bordered card; in a group the first message of a run carries a small first name and a 28px
  face; cards, photos and stickers align to the side without a bubble. Org channels keep rows.
- Task pill: the circle is the other person's face; the open tail is the status and an arrow; no dollar amount.
- Task cards: when / where / how long are stacked one under another; a favour reads "paid in" over the thing, as in
  the task popup; the unavailable claim button is 0.55 opacity (browner). Claim icon is head and raised arms only.
- Daily drop and photo of the week: `FromRally` (the small rounded square) as the author line, title left-aligned
  at 20.
- 24 more end-of-feed lines in quotes.ts ("that's everything, the outside is still loading").

## Dec 20, 9pm

- Messages: one list. Pinned chats come first with a small pin by the name (the row of big pinned faces is gone);
  the interest chips are gone from here (interests are on the rail's star); folder chips show only if you have
  folders. The task row answers a hold.
- Task cards: when and where in a row; how long it takes is under the price ("$40 / for ~2h"); a favour keeps the
  time in the row. Event cards stack when and where.
- Task circle (`LiveTaskBar`): the other person's face filling the circle, a dot for news, a small arrow while the
  bar is open; shown only on home and campus. It no longer has a tail (the tail's tap area sat over the home tab).
- A task you're doing shows a map of the spot at the top of its chat (`MapWindow`), tap for directions.
- Bubbles: long links wrap. Cash-out explains the $2 in one line. task-cards and flyer screens fade up on arrival.
- Decided: orgs that aren't on rally stay on the website catalogue, not in the app's org list.
- Event and task forms: the section labels, the "add more dates" card with its paragraph, the end-time hint, the
  campus caption and the "more options" subtitle are gone; "more dates" is one of the small add-ons. Title, when and
  where now fit on the first screen of the event form.

## Expo upgrade (branch `expo-upgrade`, not merged)

- Cause of "site never starts" found: Expo 58's static export writes the bundles but no <script> tags.
  `app/scripts/inject-entry.js` adds the module loader, shared bundle and entry bundle to every page; `build:web`
  and the Vercel build command run it. @types/react bumped to ^19.3.4 so `npm ci` resolves.
- With main merged in (Dec 20, 9:20pm): type check clean, 16 tests, smoke check 47 screens and 5 flows on PORT=4199.
  Not run there: the 125-route crawl, a phone, a native build. Merging deploys the new framework to rallyu.app.

## Dec 21, 1am: Expo 58 is on main

- `expo-upgrade` merged. Before pushing: clean `npm ci`, type check, 16 tests, smoke check (47 screens, 5 flows),
  the 125-route crawl, tab switching and the hold menu on the new build. After: GitHub `checks` green and
  rallyu.app/schools and /sign-in load and fetch data in the cloud browser. Not checked: a phone, a native build.
  To undo: `git revert -m 1 de79208` and push.
- `tools/appshot/build.sh` runs `scripts/inject-entry.js` too (without it the crawl silently tests pages that never
  start). The harness always serves one placeholder picture for storage URLs, so faces look blank in its shots.
- Casts: Profile, Org and Task gained the columns screens were reading through `as any`, and so did the school and chat-row types; 194 -> 131.
- The crash screen and empty states already carry the duck; nothing added there.
- Task cards (Dec 21): one right-hand block for money and favours alike: the value in display type, then how long
  it takes at 14 bold with 5px above it. A favour no longer says "paid in" or keeps its time in the row.
- Messages (Dec 21): a pinned chat shows a small filled pushpin right before its time (the map pin read as a
  place). Interest groups are ordinary rows in the chat list with a small star by the name; the rail's star still
  gathers them; "join an interest group" is in the + sheet on the rail.
- Task chat (Dec 21): one "add a photo" button (the camera square beside "choose a photo" is gone; the phone's
  picker offers both); the top card is the app's flat card (no drop shadow), title 17 bold over two lines, price 22.
  Not seen on screen: the harness has no task in progress.

## Dec 21, 3am batch: pushpin, link cards outside bubbles, toast, task value block, finish button

- **Pushpin**: new leaning `pushpin` icon in `Icon.tsx`. Used before the timestamp on pinned chats, in the chat hold menu ("pin to the top" / "unpin"), on the pinned-message bar and in the channel sheet.
- **Chat bubbles**: the bubble wraps only the words. A link's address is hidden and its card sits on its own under the bubble (or alone when the message was only a link), like iMessage. `firstUrl` / `wordsOnly` in `ChatView.tsx`.
- **Photo sends**: the cause of "cannot add three photos" is NOT found. A failed send now shows the real reason in the toast (`couldn't send: …`), so the next failure on a phone will say why.
- **Toast** (`ui.tsx`): a dark rounded bar with cream text, no icon circle.
- **Home header**: "for you / my orgs" are two plain words, no underline; the chosen one is bold ink.
- **Task cards** (`FeedCards.tsx`): the value and the time under it are pinned to the card's top right and measured (`valW`), and the title and when/where row keep clear by that width. The earlier fixed-height box clipped favour words and the time on iPhones.
- **Finishing a task** (`app/task/[id].tsx`): one button in two steps, "add a photo to finish", then the photo beside "send it in". No separate greyed-out finish button.
- **Daily drop input**: 1.5px outline; placeholder "be as specific as you like" (song drops keep "paste a song link").
- **Scroll bars**: `+html.tsx` hides them on phones except lists marked `data-bars`. Marked: the messages list and the message list inside a chat. The 64px org rail stays without one (too narrow).
- Checks: type check clean, 16 tests, smoke all good, 125-route crawl. Not checked on a phone.
- Scroll bars (3:30am): the org rail is marked `data-bars` too. All marked lists use `scrollbar-width: thin` and a half-clear beige thumb (`+html.tsx`). iPhones may still draw their own bar colour if the Safari version ignores `scrollbar-color`.

## Dec 21, 3:45am: photo uploads fixed, small plus row, filled icons

- **Photo uploads on the web app were blocked by our own security policy.** `connect-src` in `app/vercel.json` did not allow `data:` / `blob:`, and a picked photo is read with `fetch()` from exactly such an address, so Safari said "Load failed". Added `data: blob:`. This broke every photo upload since the policy went in. Not confirmed on a phone yet.
- **Chat plus** (`ChatView.tsx`): opens as one small row of round choices (photos, stickers, poll, to-do list, who's free, game). Stickers open under the row only when tapped (`stick`).
- **Icons**: `Icon` draws a small set filled by default (`FILLED`: chat, lock, bell, megaphone, camera, pin, pushpin); pass `solid={false}` for the outline. Solid drawing fills closed shapes (even-odd, so holes stay) and keeps open lines as lines. Hearts, stars and bookmarks keep outline = off.
- **Hashtag**: new square `hash` icon replaces the text "#" beside channel names (6 places).
- Channel lists: the org column and the rail already scroll when longer than the screen (measured in the harness); nothing changed there.

## Dec 21, 4am: avatars, drop box, search keyboard, chat bubbles

- **Default picture letters** (`Avatar`, `SpaceAvatar` in `ui.tsx`): no letter spacing (it pushed the pair left), fixed line height, full-width centred text, and `text-box-trim` on the web so the capitals sit dead centre.
- **Daily drop text box**: `rad.md`, not a pill (DESIGN 3b: fields are rounded rectangles).
- **Search keyboard** (`lib/keyboardNow.ts`): iPhones only raise the keyboard for a focus made inside the tap, so the tap focuses an unseen field first and the real box takes over. Called from the social and campus search buttons. Not confirmed on a phone.
- **Chat bubbles** (`ChatView.tsx`): rows carry `last` as well as `first`. A run of bubbles from one person sits 2px apart with tight corners on their side; only the run's ends are fully round. 14px between runs. Theirs is a soft beige fill with no outline; yours stays wheat.
- **Shared cards**: `ShareNote` drops the words above a shared post/task/event when they only repeat its title (old shares did this). A real note still shows.

## Dec 21, 4:30am (unattended): chat time and cards, terms

- **Chat** (`ChatView.tsx`): rows carry `quiet` (minutes since the message before). In bubble chats the time sits centred above a run after 30 quiet minutes and is no longer beside each name; a 30-minute gap also starts a new run. Shared post/task/event cards are 264 wide with 18px corners; photos are 228 square with 18px corners and no outline.
- **Terms** (`app/terms.tsx`, section 6, dated Dec 21): added the fees as built (10% + $1 service fee on a paid task; cash-out $2 under $25, free at $25+, $5 minimum, instant 1.5% min 25¢) and a paragraph on damage or loss during a task (between the two students; rally doesn't insure or decide who owes). **Not reviewed by a lawyer.** If the fee rules change, this text must change with them.
- Loose casts: still 131 by `/tmp/unany.py`; the rest need real types, not removal.
- Still open: a full sweep for screens that open without sliding in; pull-to-expand on the chat plus sheet; a bubble tail. Phone-only bugs (feed jump after voting, housing page cut off) still need recordings.

## Dec 21, 5am: tail, plus pull, flat screens

- **Bubble tail**: the last bubble of a run has a small tail on the sender's side (an SVG tucked into the bottom corner, `tail` in `ChatView.tsx`).
- **Chat plus**: pulling up on the row opens the stickers (same as tapping "stickers").
- **Screens that opened flat** now sit in `SideFrame` (slide in, swipe back): `org/dues/[id]`, `quest/[id]`, `organize/[id]`, `bid/[id]`. Every other in-app screen already used `Screen`, `SheetScreen`, `Overlay` or its own slide; the rest of the list were website pages and redirects. `vote/[id]` left alone (election; needs the Union supervisor's OK).
- "Teams": decided not to add a separate teams concept; see the chat reply of this date.

## Dec 21, afternoon: committees in the rail, projects you can make and share, video on posts

- **Committees already exist** (migration 067: `orgs.parent_id`, `org_family`, ask/approve in org manage). UPAC General / Cinema / Comedy = one parent org with committees. New: in the rail, committees you're in sit right under their parent, joined by a short line (`social.tsx` regroups; `Rail.tsx` `sub`). No fixture has a committee, so this is NOT seen on screen.
- **Projects = a chat shared between orgs** (migration 084). New: every member sees a "projects" section in the org column with "new project" (pre-linked to that org, `onNewProject`); holding a project you're in offers "rename or share with other orgs" (sheet in `OrgPane.tsx`, uses `link_project_org` and the new `rename_project`, migration 311, tested on Postgres: member renames, short name / non-project / outsider / signed-out refused). You can only tick orgs you're in; someone in the other org adds theirs.
- **Video on ordinary posts**: the post form's media button takes a photo or a video up to a minute and 50MB. The video's path is stored in `posts.image_paths[0]`; `FeedCards.tsx` plays a `.mp4/.mov/.webm` path muted and looping in the feed and with controls on the post's page. Listings (sell / service) stay photos only. `moderate` edge function drops video paths before the picture check, so a video post's words are still checked but **the video itself is not checked automatically**. Not tried on a phone or against real storage.
- Why Ethan's video "didn't go through" is not known: before this, ordinary posts could not take a video at all (the picker was photos only); events could, with a 50MB cap.
- Class and interest spaces no longer show "no channels yet" under their channels.

## Dec 21, 4:30pm: avatar letters, pinned org banner, rally's own scroll bar, lower profile pop-ups

- **Default picture letters**: the `text-box-trim` + one-line clip from the morning cut the tops off on iPhones. Removed both; the letters sit in a line box 1.4x their size with nothing clipping.
- **Org column**: `OrgPane` has parts `head` (banner only) and `body` (everything under it). `social.tsx` pins `head` above the list and scrolls `body` + channels + foot under it.
- **Scroll bars**: the browser's bars are hidden again on phones, and on `data-bars` lists everywhere. `lib/thinBars.ts` (started in `app/_layout.tsx`) draws one shared 2px beige bar at the right edge of whichever `data-bars` list is moving, fading out after 0.7s. It overlays, so it takes no room.
- **Profile pop-ups**: `SheetScreen` takes `lower`; person (`u/[id]`) and org (`org/[id]`) pop-ups start 72px further down.
- Dec 21, 6pm: filled icons undone at Ethan's request. `FILLED` in `Icon.tsx` is empty; only callers passing `solid` fill (the pushpin). The square `hash` icon stays.
- Dec 21, 6:15pm: org column scrolls in two stages (`TwoStage` in `social.tsx`): the list under the banner scrolls first, then the whole column including the banner. Checked with a mouse wheel in the harness, not with a finger on a phone. The org strip has no scroll bar again; the chat list and chats keep the thin one.
- Dec 21, 6:30pm: two-stage org scroll taken back out (banner pinned, list scrolls and bounces). `LiveTaskBar` takes `show` and pops in/out with the same spring as the + and search buttons (opacity + scale 0.4→1, bounce on the way in only); it keeps the last task while it shrinks away.

## Dec 21, evening: posting made calmer, compose close, project menus

- **Compose forms are flat** (`compose/kit.tsx` `FormCard` = a hairline and space, no white outlined card). `Choice` chips are smaller, beige, no outline.
- **Title + details read as one note** (`TitleBox` in `compose/shared.tsx`, and `PostForm`): the title is 21px display bold with no line, star or card under it; return in the title moves the cursor into the details. Title limits unchanged (60, or 100 on a plain post).
- **Event form**: the "more options" row is gone; a "more" chip at the end of the extras row opens the same options. No "when" heading; "same as last time" shows only once the date picker is open.
- **Task form**: the amount is an underlined number you type in, with $5 / $10 / $20 beside it ($40 and "other" removed); posting needs at least $5. Paid tasks are off in the fixtures, so this is NOT seen on screen.
- **Compose sheet**: the post button is rose (`c.rose`, same as the +), sized to its words at the right with the clock beside it, drafts at the left. Closing (x, swipe down, after posting) sinks and fades over 210ms (`out`, and `closer` in `compose/shared.tsx` for `afterPost`). With the keyboard up the card keeps its width and corners.
- **Sheets**: when the keyboard opens, the focused field is scrolled to the top of the popup body (`revealFocused` in `lib/keyboard.ts`, called from `Sheet`). Fixes the new-channel popup's name box sitting half under its top edge.
- **Projects**: "new project" lives in hold menus: hold "projects", hold "channels" (officers: "add a project"), or hold the org banner ("add a channel", "new project"). The row button is gone. Projects use the `link` icon, not a folder. The board uses a new `board` icon.
- **Duck on the +**: fades and grows with the button (`shown`) and fades as the + turns into search (`morph`).
- **Task circle**: pops in/out like the + (see 6:30pm note). Org banner pinned; two-stage scroll removed.

## Dec 21, 9pm: stuck org strip, event space first, board buttons

- **Org strip would not scroll after a hold**: holding an org locks the strip (`onLock(true)`) so it can be dragged; closing the hold menu never unlocked it. `OrgMenu`'s `onClose` now calls `drop(false)`. This is the likely cause of "the left side doesn't move"; not confirmed on a phone.
- **Board icon** simplified to a board with one note (`board` in `Icon.tsx`).
- **Event space first**: events opened from inside their org (`OrgPane` links carry `?space=1`) show the event's space right under the name/date/place, under an "event space" heading, with a one-line empty state for non-hosts (`EventSpace` `empty`). Opened from the feed, the page is unchanged. The space is still sections on the event page, not a separate channel.
- **Board announcement buttons**: `posts.meta.button` = `dues` | `org` | `link` (+ `url`). The board composer has "add a button"; the post shows one button (pay your dues → `/org/dues/<org>`, the org page, or an https link). No migration: `post_to_board` already stores `extra` as `meta`. Not tried against the real backend.

## Dec 22, 1am: posting forms, second pass (after looking at how other apps do it)

What other composers do, applied here: a small face and name above the words rather than a "posting as" box; fewer borders and more space (Discourse's 2026 composer redesign lists exactly that); attachments as a row of icons under the text rather than a button beside the title; settings as plain rows on hairlines; a large title (Luma).
- `HostMenu` (`compose/shared.tsx`): a slim line (26px face, name, small chevron), no card, on all three forms (the post form gained it, `fixed`).
- `TitleBox` takes `media` ({uri, onPick, onClear, label}): a camera is the first icon in the tool row under the words; a picked photo shows as a 96px thumbnail above the row. The event form's 64px "cover" square beside the title is gone; the task form's camera is there too (its "a photo" chip only appears once photos are added).
- Post form: the type / audience / photo chips are one plain row under a hairline, camera first.
- Event date: a plain row ("add a date and time" … "now"), not two buttons. "have a flyer?" is a small text link. Task "when" heading removed.
- Kept: the beige extras chips, the footer (drafts, clock, post).
- Dec 22, 1:30am: wording by reader. A wave reads "you waved" for the sender and "waved at you" for the other person, in the chat (`GooseNote` `mine`) and in the chat list preview (`preview` in `social.tsx`). The list also says "you sent a photo / task / post / event" and "you unsent a message" for your own.
- Dec 22, 1:45am, task form: no "you'll give / you'll pay" heading. The reward is one row (heart, the trade text, "pay instead"), or when paying: the underlined amount, $5/$10/$20, "or trade". The deadline is one row (calendar, then asap · by tonight · this week · pick as words, the chosen one bold and underlined) instead of four tiles. The paid row is NOT seen on screen (paying is off in the fixtures); the "paying in rally opens soon" note was dropped with the heading.

## Dec 22, 2am: compose over the keyboard, plan tab, task guards, chat photos and plus

- **Compose + keyboard**: the card eases (240ms) to full width and runs 40px under the keyboard, square at the bottom, so the post row sits on the keys (Apple Maps / Fizz). The iOS bar with the arrows and tick above the keyboard cannot be removed from a web app.
- **Plan**: home's "make a plan" opens `/compose?kind=plan`. The plan form is flat (big first line, hairlines, no friends card, beige chips).
- **Place suggestions** (`compose/Where.tsx`) sit in the page flow; floating, the extras chips showed through them.
- **Task form**: duration above location; "add a location"; fee line on two lines; "comes down after 3 hours".
- **Daily drop choices**: 1.5px outline, `rad.md`.
- **Task guards** (migration 312, tested on Postgres): trigger `tasks_guard`: no claim while 2 of your tasks wait to be confirmed; 6 claims per 24h; proof not within 3 minutes of claiming; auto-confirm window 24h (was 2). `task_reminders()` every 10 min: one notification to poster (and claimer) about an hour before `due_at`. Copy and terms say 24 hours.
- **Task circle** (`LiveTaskBar`): hidden while you only wait for the other person to confirm (returns on a new message); shows once, with a dot, for a task confirmed in the last 12 hours (`myJustDoneTasks`, seen ids in `rally.doneSeen`) so you can rate it on the task page.
- **Task page**: the two helper lines under the details are gone. **DM header**: no "direct message".
- **Home header**: a camera button opens the photo of the week sheet.
- **Chat**: everything sent in is 232 wide (photos 200); photos you pick wait in the message box (thumbnails with x, tap to open) and go with the next send; photo-only messages from one person within 2 minutes draw as one stack (`PhotoStack`: 2 side by side, 3 as one tall + two, 4+ as 2x2 with +n). Each photo is still its own message underneath (so each is still checked and reportable). The plus rotates to an x and its choices slide up in the page under the message box (no popup). A camera-roll grid like Discord's is not possible in a web app.

## Dec 22, 2:40am: profile order, chat opens at the bottom, nicknames in chats, org page at half height

- **Profile** (`u/[id]`): major and year are one text line ("computer science · '27"); the buttons come before the interests; interest chips are flat beige (shared ones oxblood).
- **Chat open**: the list is placed at the newest message before it is shown and stays pinned while link cards and photos load (`placed`, `stuck`, `shownList` in `ChatView.tsx`). It used to appear at the oldest message and glide down.
- **Nicknames**: the private nickname on a profile (`person_notes.nickname`) now replaces the name in your DMs, group chats and the chat list (`useNicknames`). Never in org channels, never for anyone else. Org names are not editable; orgs keep roles only.
- **Org taps** (`peekOrg`): the small org popup is gone; the org page opens at ~half height (`SheetScreen peek`) and a pull or scroll opens it fully. Not seen on screen here (no fixture link found); check on a phone.

## Dec 22, 3am: chat message box, header, timer, bubble colours

- **Message box** (`ChatView.tsx`): 54px tall rounded rectangle (18px corners, hairline, soft shadow); no beige band or line around it. The chat fades and blurs out behind it (gradient + backdrop blur + mask on the wrapper, which overlaps the list by 26px).
- **Chat header** (`chat/[id].tsx`): 46px row, top inset trimmed by 12px.
- **Timer**: plus → "timer" (10/25/45/60 min) sends `[[timer:<ends ISO>|<mins>]]`. `TimerNote` counts down for everyone; tap for full screen with stop / again / 5 min break, each of which sends a new timer message (or `[[timer:stop]]`); only the newest timer in the chat runs. No table or migration. Chat list preview says "started a 25 min timer". Not tried with two phones.
- **Bubbles**: yours `#EBD3AE`, theirs `#ECE8E2` (light mode values; dark mode not tuned). Names above bubbles are plain weight.
- **Profile buttons**: message and friend buttons share the row equally (`flexBasis: 0`).
- NOT fixed: a chat sliding in appears under the page bar. I couldn't find what lifts the bar above the incoming screen.
- NOT possible in a web app: a camera-roll grid inside the plus panel (only the phone's own picker can read photos), and hiding the iOS bar with arrows and a tick above the keyboard.
- Dec 22, 3:10am: sender names above bubbles are plain weight (this had NOT landed in the 3am commit; it has now). Group info sheet (`chat/[id].tsx`): five even beige tiles with one-word labels (add, plan, invite, alerts/muted, photos), shorter helper lines, and "events shared here" only shows when there are some (`SharedEvents heading`). Profile: the class year is a small beige chip beside the major; "interests" has a heading like mutuals and positions.
- Dec 22, 9am: a confirmed task keeps its chat in the list and its circle on home until you press "done · clear this chat" on the task page (`lib/taskClosed.ts`, kept on the device; `justDoneTasks` covers the last 12 hours, after which it clears itself). Opening the task no longer clears the circle.

## Dec 22, 9:40am: chat opening, message box, plus list, org events button
- (previous push, not noted then) Peek pop-ups (`SheetScreen peek`) follow the finger and pull down from the top of their scroll; the plan page is an invitation card; `useNavAway()` drops the page bar away when a chat opens.
- Chat open "flash": the social tab prefetches the messages of the top 8 chats, and the list fades in over 140ms.
- Message box: no band of page colour, no grab bar (an invisible 10px strip above the box still takes the pull for the next chat), + and send have no rings.
- The + in a chat on the web is a small floating list above the box. The camera-roll panel waits for a native app.
- Person popup in chats: the picture and name open the profile; the "profile" tile and the "on my way" buttons are gone (those stay on the map).
- Migration 313 `messages_sender_read`: sending marks the chat read for the sender (an "on my way" from the map left your own chat unread). Tested on Postgres.
- Org view: a calendar button with a count sits beside invite and opens a list of what's coming up; the "coming up" rows left the foot (albums stay). The next-up widget at the top was already there.
- Recap card: tighter top padding, 4px between its three lines. Plan card on home: wheat tint and the tilted calendar leaf.
- `LiftMenu` keeps its content while closing (no more empty card over the reactions) and shrinks back; holding a message takes 170ms.
- Chat header sits 7px lower.

## Dec 22, 10am: typing, whiteboard drop, answer cards, services kinds
- Typing: `useTyping(threadId, myId)` in `hooks/data.ts` (a broadcast on channel `typing:<thread>`, nothing stored, lapses after 5s). ChatView shows "Maya is typing…" above the box. Anyone who knows a thread id could listen for the user ids typing in it; move to a private channel if that matters.
- Daily drop: `Whiteboard` in `DropNotes.tsx` (white, metal frame, marker line, tray) wraps `SplitBoard` and the picked state of `PickTally`. Tapping a face opens `DropCard` (index card: name, their answer, message; name/picture opens the profile). Host is mounted in `app/_layout.tsx`; `dropPrompt.now` carries the day's question.
- Today strip: `TodayCard` tile is tilted, flat, shadowed; title in the display face; `bare` for a thumb that draws itself. `PlanCard` leads with the host's face, a small date leaf, and the faces of who's in.
- Page picker drag: `pagerLean` / `pagerLeanEnd` in `nav.ts`. The row of pages leans (real neighbours showing) by `0.16 * (1 - 1/(1 + 0.8d))` pages, so it eases off and never stops dead.
- Decided, not changed: tapping a tab from a small page bar still opens the bar (a new page starts at its top, where the bar is always full).
- Profile: "this is what others see" removed; one degree in the same major as the profile no longer repeats as a degree line; with 2+ degrees the lone major line is hidden.
- Empty group chat: only the duck's rotating line (more lines added; "you're the only one here" removed). DMs keep "this is the start".
- Org view: dues line is the same slim card as "waiting on review"; that card says "only officers see this".
- Services: migration 314 adds kinds `food` and `fitness` and 19 sample listings with pictures and open times on the sample campus. The listing form has a kind picker and now saves the picked photo (it was dropped before). Every kind is a tab; the tab row scrolls.
- `nameAmong()` in `format.ts`: first name, last initial only on a clash. Used in the typing line and the plan page; chat sender names already did this. Not yet applied to the other ~50 places.
- `LiftMenu` close and the 170ms hold are in the 9:40 push.

## Dec 22, 10:15am: holds, posting forms, feed ageing, today squares
- Chat: a hold now works on shared cards, timers, polls and photos (the message wrapper times the hold from raw touches, `HOLD_MS` 190). Every `delayLongPress` in the app is 200 (was 300-380); `Bounce` default too.
- Message box sits higher (26px under it, 14px sides, radius 26) when the keyboard is down.
- `LiftMenu` preview clips 1px off each edge so a card's hairline border doesn't read as a white outline.
- Posting forms: the post form has the same "who · line" top as event and task; date row says "add a date" and lines up; the map pin is a button at the end of the location row (`WhereField right`); the event's photo is a named "add a cover photo" button (`media.big`); the selected type tab is a translucent tint.
- Decided, not changed: "who sees it" stays a row that opens its list (it is already a drop-down in effect); the three small buttons in home's header stay.
- Open tasks page (`task-cards`): pull down to leave; a "yours" link to history.
- Home feed ageing (`api/feed.ts`): a task leaves once its due time passes or after 7 days with nothing due within 14; it only counts as "posted today" for 3 days. Recaps leave after 10 days, other posts after 21. Items you've already seen leave from under the "caught up" line after 4 days. Events are untouched.
- Daily drop: the answer card host is mounted on the drop page and home (from the root it opened behind the page); "see their profile" removed; the "earlier this week" list of your own answers removed (`week` query and `past` state are now unused in `drop.tsx`).
- Today strip: with 3 or more cards it is a row of small squares (`SquareCtx`, up to 12). The "still going?" card in `FeedCards.tsx` draws itself and is not a square yet.

## Dec 22, 10:40am: profile buttons, peek pull, guides
- Profile: the friend button always says "friends" in the plain style (it named one list, in blue). In its sheet, taking someone out of a list needs a second tap. Class chip: your own year is wheat and opens `/social?space=class` (the class space, not `/class`); another year is a quiet outline and does nothing.
- `SheetScreen peek`: the half/full pull is read on the whole card (a pull from the banner never reached the scroller). At full, the pull-down handler returns it to half instead of closing; `drag.y` is not shown while full.
- `floatCorners` / `floatGap`: an iPhone with a tall screen counts as round-cornered even when the bottom inset reports 0.
- Class space rows: board icon is `board`; the notes on the right ("slow mode", "one topic each") are gone.
- Migration 315 `join_as_guide`: guiding the incoming class opens once 5 of that class have joined and is capped at one guide per four of them (at least 5). Tested on Postgres. The incoming year already rolls over by itself each Aug 15 (`incoming_year()`).

## Dec 22, 10:50am: floating message box, tools, today squares v2, names
- Message box is `position: absolute` over the list (messages scroll and blur behind it; no page colour under it). The list's end padding is the box's measured height (`boxPad`). `toEnd()` also sets the scroller's `scrollTop` directly, because the list's own scroll-to-end landed short on the web. Box radius is 18 again (26 read as an oval; text boxes are rectangles).
- Plus list: photos, stickers, tools, game. "tools" swaps the list to poll, to-do list, who's free, timer. Stickers open as a wide panel in the same spot.
- `SharedLinkM` / `PhotoMsgM` (memo) so embeds and photos don't redraw on each keystroke.
- Today squares: flat tiles (tilt and shadow removed everywhere), a day chip (`at`: "today 7pm" in rose, "tmrw", weekday), faces of who's in (`faces`).
- Channel names keep their spaces ("main chat", "class chat"); the two create/rename sheets no longer turn spaces into dashes. The chat list's hold title uses the shown name, no "#".
- Org info sheet: tile labels sit under the squares; "page" with a globe; "settings" is a tile for officers, "insights" moved into the list. "only officers see this" shows only when the review card is open. No "projects" heading without a project. Board icon is a rounded square with two lines.
- Hold menus (`LiftMenu`): icon first, then the words.
- Campus category drop-down closes on any touch outside it.
- Bell: `NEEDS_YOU` leaves out paid/finished task notices. Migration 316 rotates the "$X earned" line (6 lines). Tapping a paid notice goes to `/task/<id>`; the reported "does nothing" was not reproduced.
- `polaroid` icon for photo of the week (home header, hero credit, drop page, the sheet).

## Dec 22, 11:30am: services listing and paid bookings, channel menu, org events
- Migration 318 (tested on Postgres): `book_slot(slot, note, pay)` holds the price from the booker's rally balance; `release_due_bookings()` (cron, twice an hour) pays the provider a day after the appointment ends, less `service_fee_cents` (10%, at least 50 cents); `confirm_booking` pays early; `cancel_booking` refunds a held payment and refuses once paid out. `services.experience` and `services.includes`. Card payment is not built: see docs/LAUNCH.md, Part 3.
- Listing page (`app/service/[id].tsx`): a provider card (major and year, stars and review count, times booked, experience, their headline), "what you get", a time picker with days across the top and that day's times under it, and a booking sheet that offers "pay now" (only when the balance covers it) or "pay them directly". The owner's editor has experience and what's included. Not seen with real data here: the test fixtures have no full service.
- Migration 317: five sample events on the sample campus (three for Touch Grass Collective, one co-hosted).
- `api.org()` lists events an org co-hosts as well as its own.
- Org events sheet: a cover (or a date leaf) per event, and "add an event" for officers (`/compose?kind=event&org=`).
- Channel hold menu: no "invite", "events shared here" or "photos"; title is the shown name. Delete is at the bottom for every channel but the first.
- `rocket` icon for plans (compose tab and home header).
- Decided, not changed: the board stays newest-first (it is announcements); the org banner keeps search and its buttons below it (on the banner they would sit on a photo and crowd the name).

## Dec 22, 2pm: org settings hub, goal rewards, around town on one page, search
- `/org/manage/[id]` opens on a grouped list ("settings", laid out like Discord's server settings): settings (overview, page, channels, apps), people (members, rush for greek orgs, inbox, announce), money (dues), activity (attendance, insights, albums, handoff binder). Each row opens the section; a "settings · <section>" link goes back. "overview" holds the welcome note and the group / joining / org family cards that used to sit under the member list. `?tab=` still deep-links (people, dues, attendance, rush, overview); `/org/tools/[id]?tab=` now honours channels and insights. Elections are not linked from it.
- Migration 319 (tested): `campus_goals.reward`; `goal_save` and `goals_list` carry it. Home only shows a campus goal that has a reward (an org's own goal still shows); the card says "when we hit it: …". The team's goal form has the field.
- Around town (`TownOverview`): a first tab "all" with a shelf each for places, things to do and deals plus a traditions row, each with "see all". Tapping a place opens the places tab (places have no page of their own); a thing opens `/thing/<id>`.
- `finds()` in `format.ts`: words in any order, a club's letters ("upac"), no punctuation or accents. Used by the org catalog (exact and starts-with names rank first) and the services page, which now has a search box and "soonest opening" / "lowest price".
- Service listing leads with a full-width cover (price on it, a strip to switch photos), then the name and chips for length, place and kind.
- Campus events tile opens the events catalog, not the one event.
- Peek pop-ups: a pull down from full height closes (no stop at half); the loading state opens at the same size as the loaded one (it opened tall and then dropped).
- Whiteboard: no grey frame or tray; a hairline white board, the marker line, one marker in the corner.

## Dec 22, 2:30pm: today squares v3, class pinboard, date and time rows, tab icons
- Today squares are one size (`SQ` 124). With a `cover` (an event's picture) or `faces` paths (a plan's people) the art fills the square under a dark wash with the words on top; without, the small tile and words. The day leads the small line ("today 7pm · you're hosting"); no separate chip. `useTodaySquare()` lets `CheckInCard` ("still going?") draw as a square too.
- Migration 320 (tested): `space_posts.image_path` and `kind` (note / flyer / announcement); `post_to_space(b, image, k)`; nine sample posts per class year on the sample campus. `app/class.tsx` shows the board as cork with pinned cards in two columns; the composer has "flyer" and "announcement". Not seen with posts here (the fixtures have none).
- Event form: "add date" and "add time" are two rows; how far off it is ("in 2 days") sits on the date row; the end time is on the time row. Both open the same picker.
- Icons: `home` (separate roof, no dot), `nearby` (ring clear of the pin), `polaroid` (no print under the camera).
- Tab pages get `will-change: transform` on the web to smooth the slide between pages. A guess at the cause; not measured.
- Decided, not changed: the three small buttons stay in home's header (the "today" row disappears when it is empty, and they would go with it).
- Home feed: whether an event card is drawn small is decided once per event and kept (`sizeKept`). Saving a small card used to make it "matter", so it grew to full height under the thumb and shrank again on unsave (the "feed jumps when I save" recording).
- `ChanIcon` draws the icon on every channel row (chat list, board row, class space): the selected board no longer looks different from a selected channel. Home icon is the old house without its dot. The selected tab is `tanInk`. DESIGN.md has a new part, "One look per kind of thing".

## Dec 22, 3:15pm
- Feed event card: when and where sit on one line again (they wrap only if they must). `PHOTO_WASH` is the one shade over every picture with words on it and `ON_PHOTO` the soft shadow on those words (four cards each had their own gradient). Home icon has a small arched door.
- Chat bubbles: a run is one person's messages within 15 minutes (`RUN_GAP_MIN`); the time shows only after a quiet hour (`TIME_GAP_MIN`); the time, name and bubble sit closer together.
- `when()`: two to six days out reads "thurs, dec 24 · 7pm" (weekday plus the date), never a bare weekday. Tests cover it, `finds()` and `nameAmong()` (18 tests now).
- Chat folders are views over one inbox: a filed chat still shows under all messages. Two ready-made views, "unread" and "groups", show once you have six chats. Hold a chat and drag: a bar of drop targets appears (pin / each folder / out of its folder); letting go without moving opens the menu as before. Web only; not tried on a phone.
- `LiftMenu` opening: the held thing is solid from the first frame and starts where it was; the list scales out of its top-left corner 50ms later, the reactions 140ms later; the page behind dims with almost no blur. Icons in it are 19px.
- Chat hold menu: pin, unread (new `unread` icon), mute, move, and copy link only for groups and channels. "notification settings" removed.
- Muting a chat shows no toast: the row gains a small crossed bell (`ThreadRow.muted`, read with the chat list).
- Menus trimmed (Dec 22 sweep of every menu with six or more options): the pencil's "new" sheet is three rows (new group chat, join an interest group, find or start an org); the org page's menu has one "settings" row for officers instead of six; the channel menu lost "reorder channels" (it's in the category menu) and its words are shorter (read, unread, mute, pinned, rename, move); the org hold menu lost "new project"; message menu says "pin" and "copy". The settings hub gained "dashboard" and "club challenge".
- A Design canvas with four mockups of home's today section exists outside the repo ("rally today section options").
- Category, org hours and member menus: shorter words; the category menu lost its fold row (tapping the heading folds it).
- Home's today section is one card now (`TodayStrip`): the first thing as a banner with its picture, the next three as flat rows, and, past four things, a bottom line of counts (plans, events, asks; passed in from home as `counts`) or "see all" that opens the whole list in a sheet. The squares and the sliding cards are gone. `TodayCard` draws itself as banner or row from `ModeCtx`. An event you host no longer also shows as "still going?". Order is still yours first, not by time, so the banner isn't labelled "next up".

### Dec 22, 5:30pm
- Feed event card: the picture is only a picture now (host and tags on it). Under it: a when line ("starts in 35 min", "happening now", or the date), the name, where, then the buttons in the plain post style.
- Event form: date and time are labelled boxes (starts / at, ends / at), a "repeats" drop-down (doesn't repeat, weekly, every other week, pick the dates myself) fills in the dates editor, and a "how it will look" card shows at the bottom once there's a name and a time. "more dates" chip removed. The title box was left as it was.
- Today card on home slimmed again: banner plus one line (counts, or "see all today"). Rows only show in the pop-up.
- Home header: for you / my orgs moved to its own line over the today card; the plan, photo and swap buttons sit in one soft bar. Plan icon is two pins joined by a dotted path (still named `rocket`).
- End of feed card: the line itself is the title, no "you're all caught up", no quote marks.
- Chat list hold: it's only a drag once the finger moves 10pt; holding still opens the menu after a beat; the page can't scroll while a chat is held (document touchmove blocked).
- Chat: day dividers carry the time ("today 4:32pm"), a time shows after 30 quiet minutes, the hold preview shows when a message was sent, other people's bubbles are a warm beige, photos open in the app's full-screen viewer (a stack swipes between its photos).
- Class page is only the pinboard with a floating box at the bottom (`Screen` gained a `floating` slot). Chat, people and threads are reached from the class space on social.
- Pull to refresh gives up after 8 seconds; the home banner scales from its top as far as you pull.
- The route crawl now takes about 4 minutes; give it a 400s limit.
- Dec 22, 6pm: wordy rows shortened in the smaller menus (org owner rows, event qr and recap, task "i can't do this", class space rows). Chat bubbles have dark-mode colours. Tapping a single chat photo swipes through the chat's other photos (ten either side). `nameAmong` now names people in group chat titles, the share sheet and the invite prompt; the other first-name spots show one person at a time and stay first names. Nine loose casts the type checker didn't need were removed (246 left; the rest need real types).
- Dec 22, 6:15pm: the feed's event card is the poster again (everything on the photo). The only thing kept from the redesign is the when line in words ("starts in 35 min", "thurs, dec 24 · 5pm"), with no icon, right over the name; where stays under the name with its pin. The today card has the same top line as a post: your face, "you", "today".

### Dec 22, 7pm
- Migration 321: interest chats are made and joined at the campus on screen too (a team member viewing another campus had none there, so the interests space asked them to add interests). Tested on Postgres. This is a best guess at the user's report, not confirmed on his account.
- Event form: three chips plus "more" (the rest show once it's open), chips line up with the boxes, "where" is a labelled box (`WhereField boxed`), one divider above "who sees it".
- Posting sheet keeps every tab you've opened mounted (hidden), so switching back is instant and keeps what you typed.
- Keyboard: `useVisibleArea` waits 220ms before deciding the keyboard is gone while the screen is still short (the sheet dropped and rose again for a frame as it opened).
- Chat list drag: no panel at the top. A dashed "drop here to pin" slot opens at the top of the list and folder chips are the drop targets (they grow and darken under the finger). Holding opens the menu; moving after that closes it and starts the drag.
- Folders are views, not hiding places: a chat in a folder is still in the main list, and its folder chip shows a dot when it has something unread.
- Off-campus space shows your neighborhood's channel; the others fold under "N other neighborhoods" unless one is unread.
- Class board: opens without waiting (year from your profile, posts warmed from the social tab), fills the page with no frame, paper and pins in the app's colours, and the pin button counts down the one-a-minute wait.
- Plan icon: two bigger pins, three dots. Whiteboard marker removed. Today card's "you · today" line sits on the banner.
- The class board is called the pinboard (row in the class space, page title, empty line) with a pin icon, so it isn't confused with an org's board.

### Dec 22, 7:30pm
- Messages list: "people you may know" moved under the chats; the "unread" chip is gone (the unread section already does that job).
- Org board posts read like channel messages (face, name line, text, hairline between), not cards.
- Renaming the main chat fills in "main chat", and saving it unchanged does nothing (the channel keeps its real name, "general").
- Icons: `rocket` (plans) is a pin with a second pin half hidden behind it; `album` (a stack, like Photos' collections) on album rows; `image` (frame, sun, hill) for adding a photo from your library (cover photo, chat's photos row); `polaroid` is squarer.
- Home header: hairlines between the bar's buttons; for you / my orgs is a `PillSwitch subtle` (no track, faint pill, draggable).
- Feed hold menu: no "open" (tap the lifted card), no "mute <org>". "edit" on an org's event shows for that org's officers only; on a personal one, for whoever posted it. Tapping the lifted card waits for the close (200ms) before the page opens.
- Canvas "rally today section options" gained "event poster, calmer" (two alternatives beside the current card). Nothing built from it.
- Event card (option C): a calendar icon leads the when line, no pin on the place. `ON_PHOTO` is a small faint shadow (0.28, radius 4); a wide blur clips into a grey box behind clamped lines.
- Event card (mockup B): name at 28 (24 on the short card), date a small light label over it, place lighter, glass buttons 32 tall. The date turns rose when the event is today, tomorrow or trending (`accent`).
- Home icon is the original again: the house with the dot in the middle.
- Event card words back to full weight (date black 13.5, place bold 14, no opacity); only the bigger name stays from mockup B. `PHOTO_WASH` is darker under the words (five stops) and `ON_PHOTO` is 0.45/radius 5.

### Dec 22, 10pm — local businesses (from the doc "rally: local business playbook")
- Migration 322 (tested on Postgres: booking, refunds, first-visit rule, check-in, pausing, spots, mod tools, payouts).
  Tables `business_leads`, `businesses`, `biz_classes`, `biz_sessions`, `biz_bookings`, `biz_payouts`; all read and
  written only through functions. Weekly classes get their dates for the next two weeks from `biz_make_sessions()`
  (cron every six hours, and on every class save). Four sample studios on the sample campus.
- Students: `/classes` (tickets at the top with a QR and code, featured classes first, then by day; book from a rally
  balance; full refund until 24 hours before; student price is first visit only when the class says so; friends
  going). A "classes" shelf leads around town's "all" tab.
- Businesses: `/biz/<key>` is their own page, opened with a private link, no account: door (roster, tick names or type
  a ticket code, change spots, skip a date), classes (weekly or a one-off night, prices, spots, first visit only),
  money (owed, sent), details (about, contact, show/hide on rally, the agreement). `biz` is in `PUBLIC` in `_layout`.
- Website: `/for-businesses` is the class-spots pitch with a form (`business_lead`, open to signed-out visitors,
  rate limited). Free listings and deals are a short section at the end.
- Mods only: `/biz-admin` (linked from the admin page): who wrote in, add a business and get its link, feature a
  class, mark money sent, pause a business.
- Not built, needs Stripe: paying by card, paying businesses automatically, the 3% + 50 cent fee on club tickets
  (`ticket_fee_cents` exists, nothing charges it). See docs/LAUNCH.md.
- Not built from the doc: the 12-hour release is only "booking closes" (rally can't hand a spot back to a studio's own
  system), flat-fee food drops, sponsored quests.
- The screenshot tool has fixtures for these pages (classes_list, my_class_bookings, biz_portal, biz_admin).

### Dec 22, 11pm — creator booking profiles
- Migration 323 (tested on Postgres: becoming a creator, handles, tapping dates, requesting, mark booked, review
  prompts, reviews). Tables `creators`, `creator_dates` (only dates the creator has touched; untouched weekends are
  open, weekdays hidden), `creator_requests`, `creator_reviews`. Review prompts go out by cron the day after.
- `/creator` ("i take bookings", from settings and from "book someone"): switch, type, handle, bio, price range,
  where, up to six media items (photos and a video clip upload; an audio track is a link), the calendar (one tap a
  date: open → booked → open; a weekday goes open → booked → hidden), "show weekdays as open too".
- `/c/<handle>` is the creator's page and works signed out (`c` is in `PUBLIC`). `rallyu.app/@handle` redirects to it
  (vercel.json `redirects`). Request to book opens a sheet (event, where, hours, budget, message) and then a normal
  chat whose first item is a card (`BookRequestCard`, a system message with `meta.type = "book_request"`). The
  creator sees "mark booked" on the card; it turns the date red. No payment, nothing auto-confirms.
- `/book` ("book someone", a page on the campus tab's page list): type filters and light cards. A profile with
  bookings on shows a "book <name>" line. Posting an event as an org shows "need a DJ or photographer? book one on
  rally".
- `/creator-review?r=<request>`: stars and a line, once each; reviews about a creator show on their page.
- Three sample creators (a DJ, a photographer, a tutor) are on the sample campus, on three existing sample accounts.
  The user asked for them "in the RPI community"; they were put on the sample campus because migration 201 keeps
  sample people out of real schools. Move them only if he confirms he wants sample accounts at RPI itself.
- Not built: paying a creator through rally (the spec called it optional, later).

## Dec 22, 11:30pm — creator booking pages and services are one thing

Ethan asked if creator booking profiles were meant to be the same as services; they overlapped, so they are merged behind one door.

- **Browse**: `/services` is the one place. People who take bookings by date show first in a "book by date" row (photo, name, kind, stars, price), with the time-slot listings under "book a time". The kind tabs filter both (`KIND_OF` in `app/app/services.tsx`: tutoring → tutors, photo → photographers and videographers, music → DJs). Search covers both. "i take bookings" sits on that row.
- **`/book`** now redirects to `/services` (with `?cat=` for an old `?kind=`). The separate "book someone" entry is gone from `CampusCats`. The event form's "need a DJ or photographer?" line goes to `/services?cat=music`.
- **One page per person**: migration 324 makes `creator_page` also return the person's active `services`, and `stars`/`reviews` now combine `creator_reviews` with `service_reviews` on their listings (`creators_list` stars too). `/c/<handle>` shows a "book a time" list linking to `/service/<id>`. `/provider/<id>` sends visitors to `/c/<handle>` when that person has an active booking page (the owner still sees their own provider page to edit hours).
- Both ways of booking are unchanged: request-a-date stays a DM, time slots still use the existing service booking and payment.
- Checked: migration on a fresh Postgres (`rally_m`, all 324 applied; one listing + one review of each kind gave 1 service, 2 reviews, 4.0 stars, signed out), tsc, tests, build, smoke, crawl, and fixture screenshots of `/services` and `/c/dj.maya`. Not checked on a phone.
- Left as is: someone with listings but no booking page still has only the old provider page; service detail pages don't link back to the person's booking page except through the provider link.

### Dec 22, late — new front page (website chat)
- `components/site/Home.web.tsx` is rewritten and `HomeHero.web.tsx` is new. It sells the feeling, not the features:
  hero → "you were going to stay in." → a couch note you can claim → people → one look at the app → spring 2027 → email.
  Feature copy lives on `/features`; don't put it back on the front page.
- The hero is pinned for 1.5 screens. One rAF loop runs springs and writes only transform and opacity; it sleeps when
  settled. The middle print is laid out full size and starts scaled down so it's sharp when it fills the screen.
- Sticky needs `html.site body` to be `overflow-x: clip` while `.rs.home` is in the page (`hidden` breaks it).
- Every hydration ends in React error #418 on all public pages (it did before this too), which redraws the page. The hero
  carries on its opening from where it was (`--e`) instead of playing twice. The cause is still worth finding.
- Photos in `public/site/home/` are stand-ins (centre.jpg is a stock photo). Replace a file with the same name. A video for the
  middle print: set `CENTRE_VIDEO`.
- With less motion asked for, nothing pins and the first scene is a still (`.calm`).
## Dec 22, midnight — split again: "talent" and "help"

Twenty minutes after the merge Ethan asked for two places instead of one: a DJ or photographer shouldn't sit in the same list as everyday help, and "services" read like a utility directory. This replaces the browse part of the entry above (one page per person and one set of reviews still stand).

- **talent** (`app/app/talent.tsx`, `/talent`, in the campus switcher): DJs, photographers, videographers, designers, artists, other. Picture first: each person is a big card of their work (one large piece plus two beside it when they have three), then name, kind, stars, price and "book". Opens `/c/<handle>`. Banner action is "show my work" (or "my page").
- **help** (`app/app/services.tsx`, still at `/services`; only the name people see changed): a compact list. Tutors who take bookings by date sit at the top of it; time-slot listings follow, one row each (title, who, next opening, price). The photo and music tabs are gone from help; listings in those kinds still show under "all".
- Migration 325: creator kinds gain `designer` and `artist`; `creators_list` returns `work` (first three photos). `api.TALENT_KINDS` = every kind except tutor.
- `/book` redirects to `/talent` (`?kind=tutor` goes to `/services?cat=tutoring`). The event form's "need a DJ or photographer?" goes to `/talent`.
- Name choices were mine: "talent" from his list; "help" rather than "tasks" because tasks already means requests people post, and these are offers.
- Checked: migration on Postgres (`rally_m`), tsc, tests, build, smoke, crawl, fixture screenshots of both pages. Not checked on a phone.
- Not done: the campus tab has no tile for talent yet (it is in the category switcher and reachable from the event form and `/book`); photo and music time-slot listings by people without a talent page still live only in help.

## Dec 22, late — talent: the two leftovers

- The campus tab has a wide talent tile under housing/help: three people's work side by side with name and kind, opening `/talent`. Hidden when nobody has a talent page.
- Photo and music time-slot listings moved from help to talent: they show under "book a time" below the cards (only for people without a talent page, since a page already lists its own). Help, its count, and the campus help tile leave those two kinds out.
- Reran the page crawl on the code combined with the other chat's new front page.
- Decided not to auto-create talent pages for people who only have listings: a public page at rallyu.app/@handle should be something the person makes.

## Dec 22, late — event feed card: photo left clean, details on paper (single events)

Ethan said the event posts "lost their spark" and passed on a spec from Gemini. Applied to `OneEventCard` in `FeedCards.tsx`:

- Who posted (avatar, name, time, more) sits once above the photo, on the card.
- The photo has nothing on it except a small tilted date tag in the corner ("fri 25 · 5pm"); the tag is rose when the event is today, tomorrow or trending. No dark wash, no words, no glass buttons. Height 330 (230 compact), 92 without a photo.
- Under it on paper with a 1px hairline around the card: the name (display, 25, tight), then one line with when in words (bold, rose when soon) and where; trending and highlights as small flat tags.
- A dashed ticket line, then a quiet row: save (or going / signed up), invite once saved, comments, send. Icons and text, no pills.
- The caption no longer repeats the host's name.
- This is close to the under-photo layout he undid at 5:47pm the same day; the poster version is in git at `0a86c95` if he wants it back. The series card (events with several dates) and the today banner still use the poster look.
- Checked: tsc, tests, build, smoke, crawl; seen only in fixture screenshots, where stored photos don't load, so not seen with a real picture.


### Dec 22, late: the rest of the website (website chat)
- Every public page now uses one frame: `SiteShell` (a wall of coloured paper via `tone`, optional `pins`, a ripped edge, cream paper,
  a short footer). Moving parts and paper props are in `components/site/motion.web.tsx`; `SitePage` takes `says` (headline), `tone`,
  `pins`, `small`. `title` stays the plain one search engines get. `Block`, `P`, `List`, `Address` draw plain HTML on the web, so
  pages no longer go unreadable for visitors whose phone is in dark mode.
- Fixed: moving between website pages stacked the old page above the new one. `+html.tsx` forced `display:block` on every page that
  holds `.rs`, including the hidden ones. It now skips anything with `display: none`.
- `useSiteScroll` opens a new page at its top and brings you back to where you were.
- Fixed: `/for-businesses` opened directly sent signed-out visitors to the front page (missing from the boot script's `pub` list). A new
  public page needs adding there as well as in `PUBLIC`.
- `/features`, `/for-orgs` and `/join` no longer use the `/tour/` screenshots; only sign-in does.
- Not changed, for the app chat: every public page is drawn twice on load (React #418). Two causes: `ToastLayer.web.tsx` draws the
  toast on the server but a portal in the browser (return null until mounted), and `Root` in `_layout.tsx` returns null until fonts load.
## Dec 22, 11:20pm — event feed card: back to the original poster, one new line

Ethan looked at the paper-under-photo card and asked to go "all the way back". `OneEventCard`, `PHOTO_WASH` and `ON_PHOTO` are restored to what they were at `5c12c53` (before any of Dec 22's card changes: title 21, glass buttons 36 tall, four-stop wash). The one thing kept, which he said he loves: when and where are one line under the name, the time bold and the place right after it in regular weight, no icons. The entry above this one no longer describes the card.


### Dec 22, 11:40pm: what the front page leads with (website chat)
- Ethan: it read as if rally were a tasks app. The order now follows the outreach sheet and the vision doc: people find out too late
  ("it was thursday. you saw it friday."), because it's posted all over (`HomeScatter.web.tsx`: four scraps become one card), then
  an ordinary night, then clubs with a line for officers. The paid task is a small aside near the end. Keep that order.
- The duck in the website's header goes to `/`; signed-in people get `/welcome`, since `/` is their app.
- `public/site/home/app.jpg` is the new event card, from the screenshot tool with `serviceWorkers: "block"` (without it the service
  worker takes the image requests and every photo comes out blank).

## Dec 22, 11:50pm — RPI club pages filled in

Ethan sent a scrape of the Union's club directory (names and links only; the descriptions hadn't come through) and asked to fill RPI's blank club pages. I read each club's public directory page and migration 326 gives every unclaimed RPI club a short tagline and a one or two sentence `about`, written fresh (not copied), plus the club's own website / Facebook / Discord under `page.links` and its Instagram where listed.

- Only touches clubs that are still `unclaimed` with no `about`; never overwrites a page a club has written. Existing `page.links` / `page.instagram` are kept.
- Left out on purpose: officer names and emails, logos (they're the clubs' own; officers add them when they claim the page), and anything dated.
- Not filled: Student Senate, Executive Board and their committees, UPAC and Union Show Techs (Ethan's rule: Union and student-government things need his supervisor's OK first). Also eight clubs in rally that aren't in the Union's directory any more (Colleges Against Cancer, Design for America, a second "Outing Club", RPI Juggling and Unicycling, RPIgnite, Red Zone, Sigma Delta Sorority, Student Government Communications Committee).
- Tested on Postgres with the clubs loaded as in production: 178 of 198 filled, a claimed club and a club with its own Instagram were left untouched.

## Dec 23, 12:10am — NYU's clubs loaded

Migration 327 adds 257 NYU clubs as unclaimed pages, the same way RPI's were first loaded: every university-wide club and Greek organization from NYU's public directory (engage.nyu.edu has an open search endpoint that returns all 958 organizations). Each has a category, `source_url` back to its Engage page and a one-line `about` written fresh from the club's public summary. Skips any club whose name already exists at NYU, so it is safe to run again.

- Not included: the ~700 school-specific groups (Stern, Tisch, Dentistry, Law…), departments, residence halls and class-year groups. `/tmp` scripts aren't kept; to add a school's clubs later, read the same endpoint and filter by `BranchId`.
- No logos, websites or Instagram: the search endpoint doesn't return links, and logos are the clubs' own.
- Tested on Postgres: 257 inserted, 27 Greek, unique slugs, share codes set, second run adds nothing, `public_club_directory('NYU')` returns them.

## Dec 22, midnight — event feed card: fully back to the original

Ethan asked to put the event posts "fully back to how they were, with the icons". `OneEventCard` is now byte-for-byte what it was at `5c12c53`: calendar icon + when, pin icon + place, both semi-bold on one wrapping row. The bold-time-then-place line from an hour earlier is gone.

## Dec 23, 12:30am — the officer workspace

Ethan's spec: a workspace inside every club where the e-board runs it, opening on a dashboard, with one tab row and a club switcher so it never feels like nine tools. Officers only.

**Where it is.** `/org/workspace/<org id>?tab=home|events|tasks|members|money|notes|calendar` (`app/app/org/workspace/[id].tsx`, data in `src/lib/api/workspace.ts`). `/org/workspace/all` is every club you're an officer of. Ways in: a "workspace" row above "org inbox" in the club (officers only), a workspace tile on each club in "orgs you run", and "your tasks" at the top of that sheet (`src/components/YourTasks.tsx`; red dot on the run avatars when a task of yours is due by tomorrow or a reimbursement is waiting).

**Database (migration 328, safe to run twice).** New tables, all row-security-on with no policies (functions only, each checks `is_org_officer`): `org_tasks` (officer to-dos; with `event_id` it is a line on that event's checklist; with `note_id` an action item), `org_task_templates` (six built in: general meeting, trip, fundraiser, social, workshop, tabling; clubs save their own), `org_ledger` (budget lines, receipts, reimbursement requests), `org_content` (content calendar), `org_handoffs`. New columns: `org_notes.held_on/decisions/attendee_ids/event_id`, `org_members.stage/stage_manual`, `orgs.pinned_post_id/ws_started`, `events.thanked_at`, `polls.anonymous/closes_at`. Functions are all `ws_*`: `ws_home` (dashboard), `ws_mine` (switcher, all-clubs, your tasks), `ws_tasks/_task_save/_task_done/_task_remove`, `ws_templates/_template_save/_apply_template`, `ws_events`, `ws_members/_set_stage/_message`, `ws_pin`, `ws_pass_on`, `ws_money/_ledger_save/_ledger_decide/_ledger_remove`, `ws_export`, `ws_notes/_note_save`, `ws_content/_content_save`, `ws_calendar`, `ws_search`, `ws_poll`. Two cron jobs: `rally-workspace-morning` (tasks due today, posts due tomorrow, closes polls past their time) and `rally-workspace-hourly` (thanks people who checked in and asks for a rating).

**What each tab does.**
- home: today's line, then cards (next event with a checklist ring, your tasks, members, money, latest announcement with seen-by, open poll, content calendar, last event's turnout), each with one number and one button, and the semester's numbers with an export.
- events: every event with RSVPs vs capacity, waitlist count, RSVP close time, turnout and rating once it's past; tap to open its checklist, pick a template, add a task, plan a post, save the list as your own template. Check-in, the QR and the sign-up list stay on the event's own page (linked).
- tasks: overdue / this week / later / done, everyone's or mine; assign to an officer (they get a notification), due date, optional event.
- members: the ladder (interested, came once, regular = 2+, officer) counted from check-ins and editable by hand; filters (active, inactive 30+ days, unpaid dues, new this month); "message these N"; per person: ladder, profile, role, and for the president "pass the club on".
- money: in / out / left this semester, dues with "remind unpaid", event fees, reimbursements to approve (treasurer = `handles_money`, or the president), the budget by category with receipt photos, CSV exports (dues, budget, attendance, members).
- notes: meeting notes with who was there (pulled from an event's check-in), decisions, and action items that become tasks; links to the club's links, albums and the handoff binder.
- calendar: events, meetings, posts and task due dates on one list; a content calendar with posted checkboxes.
- header: club switcher (logo, name, chevron; red dot per club that needs you; "all my clubs"), search (members, events, tasks, notes, expenses), and a + that adds to the tab you're on (on home it asks: event, task, announcement, poll, expense, meeting note, post).
- members' side: a pinned announcement shows at the top of the club. Nothing else changed for members.

**Sample data (migration 329).** Entrepreneurship Society on the sample campus: president + treasurer + social chair, 27 members across the ladder, Kickoff and Founder fireside with attendance, Pitch night with a half-done checklist and ten sign-ups, Spring dues with some unpaid, seven budget lines (one waiting for approval), two meeting notes, six officer tasks, an open poll, five planned posts. Runs once.

**Checked.** Migrations on Postgres with a test club: every function called as the president, a plain member refused, the sample data on a stand-in sample campus, both migrations run twice. tsc, tests, build, smoke, crawl. Seen only in fixture screenshots (all seven tabs and all-my-clubs).

**Not in yet (told to Ethan).**
- Sign-up sheets with limited slots for rides, gear sizes, shifts and food choices. Today's sign-up list has capacity, waitlist, waiver and bus only; slots need a new table and a member-side picker on the event page.
- Importing members by CSV or pasted emails from inside the workspace: the members tab links to the existing invite screen instead.
- "Anonymous" on a poll is stored but the chat's poll view still shows who voted; closing time works.
- Elections are untouched (existing `org/elections` screen; Ethan's supervisor rule) and not linked from the workspace.
- Announcements to a filtered group go out as notifications from the members tab ("message these N"), not as a post with seen-by.
- A date picker: dates use quick picks and a day stepper.

## Dec 23, 3:30am — private claim links for club pages

The rally team builds a club's page and hands it to the real officer with a one-time link. Nothing else can take over an unclaimed page any more.

- **Database (migration 330).** `org_claim_links` (code, 14-day expiry, used_by/at, revoked_at; functions only). `orgs.claimed_by/claimed_at/made_by_rally`. A trigger (`orgs_claim_guard`) refuses turning `unclaimed` off unless it comes from `claim_club` or an admin, which also closes the old "is this your club?" takeover in `create_org`. Admin-only (`is_admin()`, i.e. the founders with a strong session): `admin_club_create(school, name, about, logo_path, category, tagline)`, `admin_club_save`, `admin_club_event`, `admin_club_event_remove`, `admin_clubs(school, q, state)`, `admin_claim_link` (replaces any unused link), `admin_claim_revoke`, `admin_claim_undo` (owner and officers back to members, page unclaimed again). For the officer: `claim_preview(code)` (works signed out; says only ok / used / expired / gone) and `claim_club(code)` (must be signed in at the club's school; makes them owner "president", joins the club's chats, marks the link used).
- **`/claim/<code>`** (`app/app/claim/[code].tsx`, public, vercel rewrite added): the banner "this page was made for X. claim it to make it yours.", one button, the page preview (logo, about, upcoming events, "managed by rally"). Signed out: it remembers itself (`src/lib/nextPage.ts`, AsyncStorage `rally.next`, only `/claim/…` and `/c/…` paths, two days) and sends them to `/join`; `_layout` opens it again once they're signed in and onboarded. Used: "this page has already been claimed". Expired or revoked: "this link has expired".
- **`/club-builder`** (admins; row "club pages" in the admin screen's tools): pick a campus, search, filter by unclaimed / link sent / claimed. Each club shows its status, who claimed and when. Per club: make claim link (copies it), copy, revoke, make a new one, add an event, edit the page, open it; for a claimed club: remove the owner. The + makes a new page (name, logo, one line, about, kind).
- **No public claim button.** `org/new.tsx` no longer offers "yes, it's mine"; if the name matches a page that's already up it says to email hello@rallyu.app for a private link. The website's "run this club? ask for a claim code" box is now the small text "managed by rally", which also shows on the unclaimed club's page in the app.
- **Checked on Postgres:** make, replace (old link dies), preview signed out, non-admin refused, wrong school refused, claim, second use refused, admin sees who, undo, expired link refused; migration run twice. tsc, tests, build, smoke, crawl; fixture screenshots of the claim page and the admin screen. Not tried end to end on the live site, and the sign-up-then-land-back step was not run through a real sign-up.
- **Known gaps:** events added from the admin screen take a name, place, day and an hour from a short list (no photo or end time there; open the event to add them). The claim button lowercases the club's name like every button.

## Dec 23, 5:40pm — a duck line

Added "i clap when the plane lands" to the built-in list (`app/src/lib/quotes.ts`) and to `goose_quotes` (migration 331, safe to run twice).

### Dec 24: front page wording (website chat)
- Ethan said the copy sounded like AI: it was all short two-part punchlines ("look once. then go."). Rewritten as plain sentences a student would text.
  Keep it that way: no paired fragments, no clever turn at the end of a line, say the ordinary thing. Design unchanged.

## Dec 24, 1am — the four composer tabs made into one system

From Ethan's spec ("unify the 4 posting composer tabs"); he picked "build all of it now".

**Shared by all four (post, event, task, plan)**
- **One top row** (`HeadRow` + `Audience` in `compose/shared.tsx`): who it's from on the left (`HostMenu`), an audience pill on the right. Post: the pill opens "where it goes" (campus or an interest page). Event: campus / members / invite only (this replaced the three-stop "who sees it" line; the invite list and the notes still show under "more" when they apply). Task: "campus", not tappable (tasks always go to campus). Plan: invite only / any friend can join (replaced the chip at the bottom; default unchanged = invite only).
- **One chip look**: soft beige with no border when off, espresso with cream words when picked. `kit.Chip` now draws like `kit.Choice`; the task's underlined asap / by tonight / this week / pick are chips.
- **Tabs**: every tab is icon + name on one line at the same size; the open one gets the soft pane and a heavier name and is only slightly wider, so nothing jumps.
- **Bottom**: 32px under the last row so nothing sits under the bar. Buttons read `post`, `post event`, `post task`, `make plan`.

**Per tab**
- post: the kinds are one row of chips (question, news, shoutout, sell / trade, …) instead of "add a type"; a poll button beside the camera (2 to 4 options; plain posts only).
- event: order is title → when → where → a slim "doesn't repeat" row → perks at the door (always showing now) → the option chips. One flyer entry: a "flyer" tool beside bold and bullets opens a sheet with "i have a flyer" and "make one" ("have a flyer?" at the top and the "make a flyer" chip are gone).
- task: a row of kind chips (errand, moving, ride, tutoring, other), saved as `tasks.tag` (migration 332) and shown on the task card.
- plan: the time it reads from your words shows as a pill under the line ("tomorrow 7pm · dec 25 ×"); × drops it until the words change. Tighter spacing above and below the friends grid.

**Polls on feed posts (migration 333)**: `posts.poll` (the options) and `post_poll_votes` (one vote each, functions only): `post_poll_set`, `post_poll`, `post_poll_vote`. `src/components/PostPoll.tsx` draws it on the post card: tap to vote, shares show once you have, tap another to change.

**Also**: home's "for you / my orgs" pill is a little tighter (height 27, width 178).

**Checked**: both migrations on Postgres (twice each; poll set / vote / change / refusals), tsc, tests, build, smoke, crawl, fixture screenshots of all four tabs, the poll boxes, the time pill and the audience sheet. Not posted for real, not seen on a phone.

## Dec 24, 1:20am — pop-ups slide away however they are closed

`SheetScreen` (the org pop-up and every page that opens the same way) only animated out on a drag down. A tap outside, or pulling down from fully open, closed it at once. Both now run the same 230ms slide (`out()` in `ui.tsx`) before closing. Checked in a headless browser that the page is still there 90ms after the tap and gone by 500ms; not on a phone.

## Dec 24, 1:40am — post tab: unpicking a kind chip left its boxes behind

From a screen recording: tap "shoutout", tap it again, and the shoutout's extra box stayed while the camera and poll buttons were gone. Unpicking only cleared `chosen`; `type` stayed "shoutout". It now also sets the type back to what the words suggest, or a plain post. Replayed the taps in a headless browser: after unpicking, no extra box, camera and poll back, "what's up?".

### Dec 24: front page headline (website chat)
- Ethan wrote it: "what's going on RIGHT NOW?" (his capitals), then small and handwritten "near you", then smaller "that you actually want to go to". Do not reword it.

## Dec 24, 2am — composer simplification pass, and the invite blink

From Ethan's second spec ("one final simplification pass … calmer").

- **Three pieces, used everywhere** (`compose/kit.tsx`): inputs are a soft beige box with no border or shadow; chips are one height, beige off and espresso on, words only; an optional detail is a `ValueRow` (name left, value and chevron right). Small text actions use `Link`.
- **No hairlines.** `Hair` is now a 4px gap and `FormCard` has no rule above it; the tool rows and the event's deeper sections lost their top borders too. The gap between sections went from 10 to 12.
- **Bottom padding** is 96 so the last row always clears the bar.
- **post:** four kinds on one line (question, news, shoutout, sell) plus "more", which opens a short list of the rest. The "happening right now?" card is a soft box.
- **plan:** the search box is the soft box (was white with a shadow); the rules above "who" and above the chips are gone.
- **task:** the price is in a soft box (no underline) with $5 / $10 / $20 and a "trade" chip; "pick" has no icon; duration, category, location and pay are one line each. Location opens the place box with drop-off, map pin and "from anywhere" inside it; pressing post with no place opens it and points at it. The category chips left the top of the form.
- **event:** starts and ends are two slim rows with the label on the left; repeats is a compact row. Perks now sit fully above the bar on a phone-sized screen.
- **Invite blink:** press and hold on a saved event card redraws the card as a lifted copy, and the invite button faded in again (`Appear`) each time. A card that is drawn already saved now shows it at once.
- Checked: tsc, tests, build, smoke, crawl; fixture screenshots of the four tabs; opened the task's location and category rows in a headless browser. The task's price row wasn't seen (the test account can't pay), and none of it on a phone.

## Dec 24, 3am — event tab brought down to the task tab's restraint

Ethan: task and plan are the standard; make event match.

- One toggle: a "more options" row (chevron down) that reads "fewer options" (chevron up) when open. The dark "fewer" chip and the "fewer options" link are both gone.
- Perks at the door is the only chip row. Tickets, sign-ups, spot limit, highlights and a video are `ValueRow`s under "more options" (none / off / add on the right); tapping one opens its section as before. Anything already turned on still shows when the options are closed.
- The sign-up form link and the co-host search are the soft beige box (the form link was a white bordered box, the search an open row with an underline).
- Comments is a small switch on its own line instead of a full-width on / off bar.
- The DJ / photographer line has its own row height and space above it.
- Plan's chips were already the same height and padding as the task's (34 high, 11 at the sides); the repeats row is the same `ValueRow` as the task's duration, category, location and pay. No change needed for either.
- Checked: tsc, tests, build, smoke, crawl; fixture screenshots collapsed and open. Not on a phone.

### Dec 24: front page, people section (website chat)
- Ethan's lines: "those damn cell phones" (handwritten) over the jump photo, then "get off your phone and actually go". The hero tag says "starts in 10 mins".

## Dec 24, 3:10am — home pill

"for you / my orgs": a touch taller and a little narrower (height 29, width 164).

## Dec 24, 3:20am — campus tab icon, and a plan for unlocks

- The campus tab uses a new `campus` icon: the same pin on its ring without the dot inside (`nearby` is unchanged where else it is used).
- `docs/MILESTONES.md`: a proposal for which features to hold back until a campus is big enough and what unlocks when. A plan only; nothing gated beyond the daily drop yet.

## Dec 24, 3:30am — DJ line tucked away

The "need a DJ or photographer?" line on the event tab only shows once "more options" is open. (Ethan re-sent the event spec; its seven points were already in from the entry above. Confirmed each in the code.)

### Dec 24: calmer hero (website chat)
- Ethan found the opening overwhelming because things overlapped. He did not want anything taken away: all the prints, the flyer and both tags stay, hung around the words (down the right side on phones, sized from `--h`). Photos may touch each other, never the words.
- Place things in the hero by `svh` (what you can see), never `lvh`: iPhone Safari's bars make lvh about 150px taller, which had pushed the print into the text. Desktop browsers and the test browsers have svh = lvh, so test by swapping `lvh` for a bigger px value.
## Dec 24 · "new this week" card on home, and what's always on

- Ethan asked for a way to see a small campus getting busier. Migration 334 adds `school_pulse()`: the last seven days' new people, newly made or claimed orgs, new upcoming events, plus up to five new faces (demo accounts, blocked people and yourself left out).
- `PulseCard` in `HomeExtras.tsx`, shown on home under the today card: "6 new people this week" over "2 new orgs · 5 new events", tap goes to campus, × hides it until next week (`rally.pulseSeen`). It hides itself when nobody and no org is new, and once a school has 500 people. It is not inside the today card because that card only shows its first item.
- No "X joined" posts per person: one roll-up only.
- `docs/MILESTONES.md`: the wall, talent and help moved to always on (Ethan's call). The gating itself is still not built.
- Checked: migration on Postgres as a signed-in student, tsc, tests, build, smoke, a screenshot with fixture data.


- Dec 24: no "trivia at the rat" on the website: Ethan says it is strange and not relatable. The example event is night skiing.
## Dec 24 · two ways to come to an event, and the blue home switch

- Ethan: Pitch Night lets you sign up to pitch or just watch, and the app only did one. Decision: "i'm going" stays as it is for people watching; a host can add one "take part" sign-up on top (pitch, perform, play, speak, volunteer or their own word) with a spot count and one optional question.
- Migration 335: `events.part` (`{label, spots, ask}`), table `event_parts` (functions only), `event_part_save` (hosts), `event_part`, `part_take` (also marks you going, tells the event's creator), `part_leave` (yourself, or a host removing someone). What people answer is for hosts only; the line-up of names is public to the school.
- `components/EventPart.tsx`: the card on the event page, its sign-up sheet, the line-up sheet, and the host's set-up sheet (hosts can add it to an event that's already posted). `PartFields` is shared with the composer: "take part" under more options on the event tab.
- Not done: taking part isn't offered per date on multi-date events, the feed card doesn't mention it, and people taking part don't count against the event's own spot limit check (they are added as going regardless).
- Home's for you / my orgs switch is back to the blue pill from Dec 11 (`tone={c.denim} height={30} round flat`, 164 wide).
- Checked: migration on Postgres (non-host refused, spots fill, notes hidden from others, host removal, direct table read refused), tsc, tests, build, smoke, crawl (routes 136), screenshots with fixture data.

## Dec 24 · composer: one row style everywhere, lines back

- Ethan's feedback on the posting menu. All tabs: details placeholder is "add details"; `ValueRow` has its hairline again; `Hair` is a line again.
- Event: starts / ends are two `ValueRow`s (no boxes, no "now"); where is a row with its name on the left and the typing on the right (`WhereField boxed`); perks chips lost their title; the tool row puts cover photo + flyer on the left and B + list on the right; "more options" is itself a row, and guests, sign-up form, co-hosts, comments, sign-ups close and "a dj or photographer" are rows in that same list (they were separate blocks with titles and help text). Kept as a dropdown: eleven rows always open would make posting an event look like a form.
- Task: when is a row that opens the picks; the $5/$10/$20 picks are gone ("trade instead" is a text link); the total is one line.
- Plan (composer tab only, the sheet is unchanged): "what's the plan?", no help line, no "who ·" title until someone is picked, and when / where / spot limit / another stop are rows instead of chips.
- Post: the audience reads "campus" (was "everyone at <school>"), and its popup is the same plain list as the other tabs.
- Checked: tsc, tests, build, smoke, screenshots of event, task and plan with fixture data. The task price row still can't be seen in fixtures (the sample account can't pay).

## Dec 24 · "TypeError" on the live app, and the error screen

- Ethan got a screen that said TypeError and wouldn't load (about 10:00 UTC). Not reproduced: the build runs clean in Chrome with fixtures, the live signed-out page loads in both engines, and there is no access to the live error log from here (it's in admin → errors). The fixture tool does not intercept requests in the Safari engine, so signed-in Safari can't be tested here.
- Hardened anyway: `initials()` takes a missing name; the "new this week" card drops faces with no name (migration 336 does the same in `school_pulse`).
- The error screen no longer prints the raw error. It's the duck with "oops." and "something went wrong. try again in a bit." and the go back button. The error is still logged.
- `friendlyError` turns raw app or connection errors ("TypeError: Load failed") into the same plain line, so toasts don't show them either.
- `docs/MILESTONES.md`: the three home header buttons arrive one at a time with the unlocks (plan only).

## Dec 24 · feature unlocks built, composer dropdowns, small fixes

- Unlocks: see "Built (Dec 24)" at the end of `docs/MILESTONES.md` for the whole map. Migration 337 (tested on Postgres: steps in order, `my_unlocks()` as a student, a task refused while locked and accepted once the step is reached). Fixtures: `rpc/my_unlocks` (everything on by default; `UNLOCKED=drop,people` to lock the rest, `UNLOCK_NEW=tasks` to make one fresh so the moment plays).
- Composer dropdowns: one `Panel` (kit) for whatever a row opens, directly under that row, ending on the same hairline. Tickets, sign-ups, spot limit and highlights used to open elsewhere on the event form; they're under their rows now, and rows toggle open and shut. `SoftField` is the text box inside panels. A hairline sits under the author row on every tab (`HeadRow`). Event date and time are separate boxes again on a faint fill.
- Home's for you / my orgs is the subtle pill again (Ethan tried the blue one and switched back).
- Event and task feed cards: the pin sits 2.5px closer to its text so it matches the calendar's gap.
- Composer top: content gap back to 10 and the author row tightened, since the title had drifted down.

## Dec 24 · unlock previews in admin, "+ interest", no fade between posting tabs

- Admin → numbers → milestones: a "preview the unlock screens" card (opens `/unlocked?k=…`), and each step that turns something on lists what, in the unlock screen's own words.
- Post tab: the pill at the top right is "+ interest" (a post always goes to campus; the only choice is adding an interest page). It shows the interest with a star once picked; listings still show where they go. The doubled line under the author row on that tab is gone, and its details box says "add details".
- Posting tabs no longer fade when you switch: the pages were direct children of the menu's `data-fabin` wrapper, whose opening fade re-ran each time a page went from hidden to shown. They sit inside one plain wrapper now. Measured: full opacity 60ms after a switch.

## Dec 26 · your own photo for a friend; share-overlay mockups (not built)

- Ethan asked whether people should be able to set custom profile pictures for friends. Decision: yes, private, like the nickname. Migration 338 adds `person_notes.pic_path` (same owner-only row and policy as nicknames; tested: the owner sees it, the friend doesn't).
- `src/lib/friendPics.ts` holds the map (loaded once by `FriendPicsLoader` in the tabs layout, cleared on sign-out). `Avatar` uses your picture for a person when you have one (round avatars with an `id` only, so org logos are untouched). Set or remove it from a friend's profile → the … menu. Files go to `avatars/<you>/friends/`.
- Not checked: a real upload (fixtures can't store photos). Big header photos that aren't drawn with `Avatar` still show the person's own picture.
- Share overlays (Strava-style): mockups only, as a Design canvas "rally share overlays". Nothing built. Ethan wants to see them before any build.

## Dec 26 · share overlays built (from the approved mockups)

- What it is: your photo, one line about what you did, a tiny duck and "rally", saved at 1080 × 1920 for a story. Nothing is posted for you.
- Where it's offered:
  - a tradition, the moment you mark it done (`app/traditions.tsx`)
  - a challenge, when a log finishes it (`app/challenge/[id].tsx`, `Things.tsx`)
  - a thing to do, after "did it", with the photo you just added already in place (`app/thing/[id].tsx`)
  - an event you hosted, once it's over and 3 or more came: "share how it went" on the event page
  - your month: a quiet line on the you tab once you have 3 or more events and quests this month (migration 339, `my_month()`)
- Screens: `app/overlay.tsx`. No photo yet = the offer ("put it on your story", pick a photo / not now). With a photo = preview, change photo, three looks (words low, big number, sticker), the small line is editable, save / share to story.
- Code: `components/ShareOverlay.tsx` (`OverlayPreview`, `openOverlay`, `ShareMonthLine`), `lib/overlay.web.ts` (draws it on a canvas, mirrors the preview at 1080/390; shares with the phone's share sheet where the browser can share a file, saves otherwise), `lib/overlay.ts` (native fallback, does nothing yet), `lib/overlayTypes.ts`.
- Checked in a headless browser with a real photo: the offer, picking and cropping a photo, all three looks saved as 1080 × 1920 JPEGs that match the preview. Not checked: the share sheet on a real iPhone, and an event cover drawn from storage (needs the storage server to allow it to be read into a canvas).

## Dec 28 · sign-ups closed until launch; a scan of the public site

- Ethan: the website is going public but the app isn't open, so nobody may sign up except him, Cristina and the test account. Migration 340:
  - `launch_gate` (one row, `signups_open`, default false), `signups_open()`, `admin_signups_set(open)` (admins).
  - `handle_new_user` refuses a new account while closed unless the email is on the let-in list (`review_accounts`, which already holds the app-review test account). People with accounts sign in as before.
  - `email_check` sends a new person at RPI or NYU to that school's waitlist while closed, so sign-in and /join need no change.
  - Admin → "who can join" has the switch, above the existing let-someone-in list.
  - Tested on Postgres: new RPI email → waitlist, and the account insert is refused; existing account → sign in; let-in email → account made; a student can't flip the switch; an admin can, and then sign-ups work.
- Site scan (live, signed out, phone width, 19 pages): every page loads with a title, one h1 and a description; no broken images, no sideways scrolling, no dead internal links, no stray text. Found: a React hydration warning (#418) on every page (the page still renders; not fixed here, it's in the site's shared shell), and "Rally for clubs" as a browser title (fixed in `Site.tsx`: a title starting with rally stays lowercase).

## Dec 28 · closed sign-ups land on the waitlist in one step; confirmation reworded

- Someone who types an RPI or NYU email while sign-ups are closed is put on that school's waitlist straight away (sign-in sends them to `/join?email=…`, which now joins for them; the join form was already one tap). Migration 341: `email_check` also returns the school's short name for this case.
- The confirmation (`app/join.tsx`, web branch): "you're on the list." · "rally isn't open at RPI yet. you're number 12 on the list. we'll email <their email> the day it opens." · "bring your people" with their share link. The "longest lists open first" line and the campus-rep ask are only for schools rally isn't at yet.
- Where Ethan sees them: admin → waitlists. RPI and NYU show as their own lists ("a school on rally, waiting for sign-ups to open"); tap one for every email, with "copy all emails". Emailing them when it opens is the existing button on that list, not automatic.
- Checked: migration on Postgres, tsc, tests, build, smoke, the page read back signed out with fixture data (`SOON=1`).

## Dec 28 · the for-businesses page is unlinked

- Ethan: keep `/for-businesses` but remove every link to it. Taken out of the site footer (`SiteChrome.web.tsx`), the not-found page's suggestions (`NotFound.web.tsx`) and the sitemap list (`scripts/site-data.mjs`). The page itself still loads at its address.

## Dec 29 · creators: a request form anyone can send, and a gig tracker

- From a customer-discovery interview with a DJ: she moves people out of DMs into a form, and built her own small tracker for gigs.
- Already there before today: the booking page (`/c/<handle>`), availability calendar, the structured request (date, event, where, hours, budget, message) into a chat, mark booked, reviews.
- New (migration 342, tested on Postgres):
  - `request_booking_guest`: someone with no rally account sends the same request from the public page with their name and where to reply. Limits: 20 guest requests per creator a day, one per contact a day. The creator is notified with a link to `/gigs`.
  - `creator_requests` gains `guest_name`, `guest_contact`, `price`, `paid_at`, `creator_note`, `manual`, `done_at`; statuses are requested, booked, done, passed.
  - `creator_gigs()`, `gig_save`, `gig_add` (a gig booked somewhere else), `gig_remove` (only ones the creator added). Booking or finishing a gig holds its day on the public calendar; passing on a booked one frees it.
- `app/gigs.tsx`: the tracker. New, coming up, done (paid or not), passed; money coming up and not yet paid at the top; each gig opens to the details, the chat or the guest's contact, price agreed, private notes, and a calendar file. Linked from "i take bookings" (`app/creator.tsx`) as "my gigs".
- `app/c/[handle].tsx`: signed-out visitors get the form with "your name" and "where to reply" (it used to send them to sign in), then a "sent." confirmation.
- Checked: tsc, tests, build, smoke, crawl, screenshots of the tracker, an open gig and the signed-out form with fixture data. Not checked: a real guest request on the live site.

## Dec 29 · club officers with a claim link can join before launch

- Problem: sign-ups are closed, so an officer who opened a claim link went to the waitlist and couldn't claim.
- Migration 343 (tested on Postgres end to end):
  - `claim_pass(code, email)`: an unused, unexpired, unrevoked link to an unclaimed club is a pass for one new account with an email at that club's school. An earlier attempt on the same link that never signed in (a typo) doesn't use it up.
  - `handle_new_user` reads the claim code from the sign-up's metadata; while closed, a pass is the only way in besides the let-in list. The link records who used its pass (`signup_user`, `signup_email`, `signup_at`). The profile gets `early = true`.
  - `email_check(e, claim)` returns open for a pass, so sign-in and /join don't send the officer to the waitlist.
  - `is_limited()` = early and sign-ups still closed. `my_access()` gives the app `{limited, orgs}`. `early_guard` on posts, tasks and events refuses a limited account's posts and tasks, and any event that isn't for a club they run.
  - Launch needs nothing: once `admin_signups_set(true)`, `is_limited()` is false for everyone.
- App: the claim code rides along from the remembered claim page (`pendingClaim()` in `lib/nextPage.ts`) into `email_check` and `sendCode` (`options.data.claim`). `hooks/access.ts` + the gate in `app/_layout.tsx` send a limited account to `app/early.tsx` ("opens in january": open your club, add an event, sign out) from anything except its own club's pages (`/org/...` with its id), the composer (event tab only, hosted by the club) and event pages.
- Tested: the whole sequence on Postgres (no link → waitlist and refused; wrong school refused; typo then the real officer; a second person refused; claim; post refused; someone-else event refused; club event made; page edited; link spent; limits lift when sign-ups open). In a phone-sized browser from signed out with sample data: open link → join → sign-in (the sign-up request carries the claim code) → back on the link → claim → club page; home, campus, another club and "new club" all land on "opens in january"; the composer shows only the event tab.
- Not tested: a real email code on the live site, and the club's settings screens with sample data (the fixtures don't have that club; the edit itself was proven in the database). Reading other pages' data directly from the database is not blocked for a limited account, only the app's screens and the three kinds of posting.
- `supabase/tests/00_supabase_shim.sql`: the stand-in `auth.users` has `last_sign_in_at` and `raw_user_meta_data` like the real one.

## Dec 29 · "get the app" banner (switched off), and "clubs already on rally"

- Banner: `components/GetAppBanner.web.tsx` (native stub beside it), mounted in `app/_layout.tsx`. A small card at the bottom on phones in a browser: "get the rally app · so you get event reminders", a get button, and × (hidden for two weeks). Not shown from the home screen app, on desktop, over the composer, sign-in, onboarding, the share overlay or an unlock screen. Lifted above the tab bar on the tabs.
- It draws nothing until a store link exists: `lib/appLinks.ts` (`ios`, `android`), or `EXPO_PUBLIC_IOS_APP_URL` / `EXPO_PUBLIC_ANDROID_APP_URL` at build time. Put the links there and deploy; that is the whole switch.
- Checked by building once with made-up links and an iPhone user agent: shows on a public event page and on home, stays closed after ×. With no links (what's deployed) it does not show.
- Clubs already here: migration 344 `claimed_clubs(school, skip)` counts clubs with a real owner at a school (not unclaimed pages rally made, not demo ones). `components/ClubsHere.tsx` shows "7 clubs at RPI are already on rally" with their logos on the claim page, and "7 other clubs are also on rally" on the early screen; tapping goes to the public clubs directory. Hidden under three clubs.

## Dec 30 · the rest of NYU's clubs (migrations 345, 346)

Ethan sent NYU's full Engage directory (957 organizations). 256 were already loaded by migration 327; migration 345 adds
505 more as unclaimed pages, the same shape as before: category, one fresh line about the club, a link back to its
Engage page, a colour from the usual eight. NYU now has 762 pages. 15 names over the 60-character limit were shortened.

- Left out (196): residence halls, offices, departments, centers, degree programs, advising, class-year boards, council
  sub-committees, the dental school's academic societies, test entries, blank entries, and one duplicate.
- The directory's contact emails (about 520) were not loaded anywhere. They stay in Ethan's file; if he wants them next
  to each club in the club builder, that needs a private table and his say-so.
- Migration 346: `admin_clubs` stopped at 400 rows in no order; it now returns up to 1500 in name order.
- No app code changed, so no build or crawl this time. Not checked: how the club builder scrolls with 762 rows on a phone.

## Dec 31 · creator pages with a private claim link, "band", and shows (migration 347)

- **creator pages (mods only, admins):** admin → "creator pages" (`app/creator-builder.tsx`). Make a DJ's / band's / anyone's page,
  then a one-time link (14 days, a new one ends the old one, revoke, delete, "wrong person" takes it back).
  Pages wait in `creator_drafts`, links in `creator_claim_links`. Same address as clubs: `/claim/<code>`.
- **Unlike a club's page, a waiting creator page is private.** Only its claim link shows it, because it's about a person.
- The link is a sign-up pass while sign-ups are closed (`claim_pass` covers both kinds). One account per link, that
  school's email only. The account is limited until sign-ups open: `/creator`, `/gigs`, its own `/c/<handle>`, and the
  event tab. `my_access` returns `creator`; `early_guard` allows only their own shows; `/early` now moves people into the
  app by itself once sign-ups open (it never did; that was true for club officers too).
- **"band"** is a creator kind. Creators have a stage or band `name` and `photo_path`. Names carry `stage: true` so
  `lib/names.ts` doesn't shorten them ("The Quad Cats" was turning into "The C").
- **Shows:** `events.as_creator`; a trigger writes `creator_card` (can't be faked) and refreshes it when the page changes.
  `asHost()` in `api/core.ts` puts the stage name where the host's would be. 10 campus-wide shows a week, separate from the
  two personal posts. Shown on their page (`ShowRows`). "post it as an event" on a booked gig fills in the event, day, time
  and place, never the client or price. Tickets are a link.
- **Fixed on the way:** (1) `admin_claim_link` couldn't find `gen_random_bytes` with the live layout (it's in `extensions`), so
  making any club claim link failed; (2) creator settings and gig price/notes never saved on the web (`onEndEditing` is
  native only → `SaveField`); (3) the composer opened underneath side pages (gigs, services, deals); (4) icons within 32pt of
  the screen edge ignored a tap on the icon itself (`EDGE` in `+html.tsx`); (5) the "it's up" card was hidden behind side pages.
- Test: `supabase/tests/53_creator_claims.sql`. Phone walk with sample data: `NOAUTH=1 EARLY_CREATOR=1`.

## Dec 31 · the website for every school, and matching colours (migration 348)

- Links that went straight to RPI (join page, 404, the old footer) now go to your own school once your email says which it
  is, and to the picker (`/visit`, `/clubs`) until then. Don't link the site to one campus by name.
- `/visit/<school>`: the real club count and category mix from `public_club_mix` (it said 60 for everyone, the cap on the
  list). A club's tile takes the colour of its category chip (`Avatar tile=`). Sample flyers that name RPI places show only for RPI.
- `lib/siteScroll.ts` `paintBar()`: the strip behind the phone browser's bars (`--bar` on html, and theme-color) follows the
  full-width band at the top of the screen. It was always kraft tan. Not checked on a real iPhone.

## Dec 31 · listed vs on rally, and crashes from old saved data (migration 349)

- **"clubs" = everything listed. "on rally" = its own officers have the page** (`unclaimed` false, no sample clubs). The look-around
  page, the comparison and the directory all use that. The "on rally" number shows on the look-around page from 5 up.
- **When a query's result changes shape, rename its key** (or read the new field safely). Phones keep a saved copy of query
  results across deploys (`lib/cachePersist.ts`). `/visit` gained `mix` today and crashed for anyone with yesterday's copy.
- A crash on the web now forgets the saved copy and reloads the same page once by itself; "oops." shows only if it breaks
  again within a minute. Before, leaving the page wrote the broken copy back, so the crash could follow you around.
- The old "do you run this org? enter a code" box and `claim_org` / `set_org_claim_code` are closed. A private link is the only way in.
- Site wording: no "the Union's list" (not every school has one). Listed clubs sit under "more clubs"; people who run one email us.

### Jan 1: about page (website chat)
- `/about` is two cards, Ethan and Cristina, each a strip of poses that flips like a flipbook (`public/site/about/`). Cristina's is
  a group photo for now (Ethan checked with the people in it), in three framings; swap in her own poses (440x550 frames side by side) and fill `says` when she sends them. Don't write her blurb for her.
- Leave out Ethan's Union and RPI marketing jobs. The company block stays (Apple checks it).

## Jan 1 · add your club with proof, better club search, and a left page picker on desktop (migration 350)

- **Anyone can add a club, listed or not.** One form (`ClubForm` in `site/Clubs.web.tsx`, `AskClub` in the app): club, name, role,
  school email, proof. It lands at the top of admin → club pages. "send the link" makes the page if there isn't one, makes the
  one-time link and emails it (`claim-mail` function, Resend; without a key it opens an email to send by hand). "no" deletes it.
  Nothing is handed over by pressing a button.
- **Starting an org inside the app** still puts it up right away, in review, and now needs proof, shown in the review queue
  (`org_proofs`). Typing the name of a club we list no longer takes that page over; it says to ask for it.
- **Club search** knows initials and loose words: "asa", "ski club", plurals. `lib/fold.ts` `found()` in the app and site, `club_hit`
  in the database for admin.
- **Desktop:** from 900px wide the tabs are a strip down the left (`Rail` in `(tabs)/_layout.tsx`); phones keep the bottom bar.
- Tests: `54_club_asks.sql`; `10_flows` and `20_more` updated for the new create_org.

## Computers, the admin home page, and the full club editor (Jan 1)
- **Width on a computer** lives in `src/lib/wide.ts`: pages and tabs keep to a centred 760 column (`COL`), admin 1000, the club editor 1120, popups 520, popup pages and the composer 640. `Screen`/`SideFrame` take `width`. New full-screen pages with their own frame use `useGutter()`. The wheel works over the empty sides (`useWheelAnywhere`).
- The left strip (`Rail` in `(tabs)/_layout.tsx`) opens out with the page names on hover, over the page.
- **Admin has no tabs.** `/admin` is a home page: "waiting on you", then named groups of buttons. Every admin page is `/admin?tab=x`, pushed, so back goes to the home page. Add a new tool as one line in `homeView`.
- **Any school's club opens for admins**: `api.org` falls back to `admin_club_page` (351) when the school rule hides the row. A page that can't open says so with "try again".
- **`/club-edit?id=`** edits a whole unclaimed page (pictures, words, links, blocks, events), details beside a live page on a computer. Saves through `admin_club_save` + `update_org_page`, which now also lets an admin in while the club is unclaimed. Claimed pages stay their officers'.
- The sign-in email has one safety line, not two (line removed only, nothing added, per the RPI filter notes).

## Social on a computer, and one booking page for everyone (Jan 1)
- **Social is side by side from 900px** (`components/ChatBeside.tsx`): orgs, then chats or channels, then the open chat or board, and from 1240px who's in it. The chat is the same `chat/[id]` page inside `PeekCtx` with `docked: true` (no back arrow, no slide, takes clicks; plain `peek` is still the untouchable swipe preview). `openChat`/`openBoard` in `social.tsx` decide between beside and a page.
- **Mouse and keyboard in chats**: enter sends, shift + enter is a new line, pointing at a message shows three reactions, reply and more, right click opens the full menu. Wide windows only.

## Every page is blocks; admin is five pages; settings combined (Jan 1)
- **One full-screen editor** (`components/PageEditor.tsx`) for club pages (`/club-edit?id=`: officers, or admins while unclaimed) and booking pages (`/creator` for your own, `/booking-edit?id=&school=` for the rally team). Every part looks like a block. The parts every page has (the top, about) show a lock: edit only. Changes save as they're made.
- **Old fixed fields are blocks now**: a club's main button, video, instagram and gallery go through `liftLegacy` (lib/orgBlocks.ts) when a page is read, and the next save keeps them as blocks. Nothing was migrated in the database. `org/tools` "page" tab is just the edit button, link in bio and goals.
- **Booking pages (352)** are for anyone you can book (DJ to hair to tutoring): `creators.page` + `creators.proof`, same shape as `orgs.page`. Booking-only blocks: listen, played, goodfor, shows, dates, prices, reviews (the last four fill themselves via `BookCtx` slots, `useBookingSlots`). `bookPage()` lays out a page nobody has arranged; `mediaOf()` keeps the talent page's pictures in step. `lib/bookKinds.ts`: what each kind is asked, and which campus list it's in. `area` is no longer asked for or shown.
- **353 `org_top_save`**: officers can change their logo and kind (they never could); only the rally team changes names.
- **Photo blocks take photos and videos, many at once** (`lib/pickMedia`; the browser version doesn't wait on a video loading, which could hang the whole pick). A clip is stored as its path; `ownClip()` tells them apart.
- **Admin is five full-width pages** (`HUBS` in AdminScreen), each with a few tabs; a tab can hold two or three panels. Other tools show inside a tab with `<Embedded.Provider value>`, which makes `Screen` draw only its contents. New tool: add its panel to a tab, don't add a row to the front page.
- **Settings**: privacy and location are one popup, sign out is one row with a popup (here / everywhere), your data and wall mark live in history, support/privacy/terms are three buttons in a row.

## The computer layout, properly (Jan 1)
- **The strip of pages stays on every page.** `Rail` is drawn in a portal and `Overlay` leaves 76px for it (`useRailUp`). An inside page that was refreshed has no tabs under it, so `LoneRail` in `app/_layout.tsx` puts the strip up. The logo lives on the strip there, not on banners. Pages move up and down between tabs, and inside pages just shift 24px.
- **Home**: the banner runs the whole width, the feed is 640 in the middle, `HomeSides` fills the sides (orgs and missed boards, friends out, what's new, people you may know). They scroll up with the banner and hold. Panels hide when there's under 220px for them.
- **Menus stay on the left**: `SideMenu` (admin, settings). `Pane` is a popup on a phone and the right-hand side on a computer.
- **Admin is**: to do (everything waiting, one number on the phone's front page), clubs/bookings/businesses, banner/daily drop/events, sign-ups/numbers/ideas, setup/team/changes. There's no safety or people page.
- **Popups on a computer** are boxes in the middle that fade in: no handle, `POP_LOOK` corners.
- **Chat hover is css only** (`data-msgrow`/`data-msgbar` in +html), and `DayCell` must stay outside the component: inline it rebuilt every row and the faces blinked. `PopMenu` is the small menu at the pointer.
- `useNavAway(off)`: a chat drawn beside the list must not hide the bar (it hid the post button everywhere).
- **Photo blocks**: large, medium or small; plain, on cards or like prints (`frame`).


## Editing a page happens on the page (Jan 1)
- `PageEditor`: the top (photo, name, one line) and the about are typed on right where they are, nothing framed. Saves go in one line, in order, and the big photo always rides with the newest blocks.
- A block opens **in place** on a phone. On a computer it's a website builder: blocks to add, pages and look on the left (`AddTiles`), the page in the middle, what you picked on the right (`BlockForm`). Changes show as you type and save 0.9s after you stop. Removing has undo. No save buttons, no popups.
- `OrgPageBlocks` keeps `newest` (a ref) so two changes in one breath don't undo each other, and a reload never lands on one still saving.
- **Sizing on a computer**: every title at the far left (`PhotoHero` too), big buttons stop at 360px inside pages (`InPage`), campus and you banners run the full width, and the people list beside a chat is a size up.
- `Overlay` uses one layer on a computer with or without the strip. Swapping layers left a refreshed board stuck halfway in.
- `slideIn(x)` in `lib/wide.ts` is how a page arrives.

## Home on a computer is a bulletin board (Jan 1)
- `components/HomeSides.tsx`: `Board` deals cards into 2 or 3 columns, `Pinned` is the pin, the tilt and (on hover) the straightening. The photo of the week is a taped print, today is a note in the middle, then your orgs, what's new, people, and the feed. One page that scrolls: no side panels, no full-width banner, nothing moved from the scroll position (that was the glitch). Phones keep the single feed.
- Switching pages on a computer is a 120ms fade with no travel. Up/down and sideways were both confusing next to a strip of icons.
- A friend's invite doesn't drop over home on a computer: it's already in the today note.

## Campus on a computer (Jan 1)
- Up to 1240 wide: the photo is a picture with the title and search on it, the quest sits beside it at the same height, then six tiles three across (`Tiles`, `Pair`, `THIRD` in campus.tsx). Category pages keep the 760 column. The org folder shows eight.
- The strip's names are always drawn full width behind its edge, so they don't read "ho…" while it opens.

## Pages have vibes (Jan 1)
- **One pick sets the whole look** (`lib/vibes.ts`): scrapbook, film, zine, darkroom, gallery, or rally's own (the default, nothing stored). A vibe is paper, lettering, how photos are framed, how words sit, and motion. Each has 4 or 5 colour pairs (`page.tone`) and **shuffle** (`page.seed`) re-rolls every tilt and overlap. No fonts, hex codes or margins to set, on purpose.
- `components/Vibe.tsx`: `VibePage` repaints everything inside it by providing colours (`PaintCtx`, read by `useColors`) and lettering (`LetterCtx`, read by `T`). `Plain` puts the app's look back for editor controls; `useAppColors` does the same for a single colour. Fonts only load when a page that uses them opens. Textures, hovers and reveals are css (`VIBE_CSS`) and respect reduced motion.
- **Photo layouts**: messy, edge to edge, film strip, uncropped, one at a time, two or three across. Uploaded clips play silently on repeat while they're on screen.
- **New blocks**: moving words, stickers, right now; text can be huge. Migration 354 allows them for clubs and booking pages.
- An empty page offers three starts: just photos and links, a poster, the whole story.
- Blocks drag by the two-line grip (arrows still there for keyboards). 
- The public website draws a page with a vibe using the app's own blocks (`ClubBlocks` → `OrgPageBlocks`), so it's identical.

## Making a page takes 30 seconds (Jan 1)
- **The page is the editor.** No labels, boxes or arrows round blocks. Tap a part and its words become typeable where they are (`W` and `InlineCtx` in OrgBlocks: give any new block's words an `at`), tap a picture to swap it, and one `Strip` under it has the one or two things that block needs, plus drag, remove, done. Everything else is behind "more" (on the right on a computer).
- **An empty page asks for three things**: photos, links, a style (`QuickStart`). Pasted links name themselves. Stickers, moving words and the rest sit behind add › everything else.
- **Always near the top**: join / message / share, then the next event and the first link (`TopFacts`), whatever the style.
- **Styles can't break**: `nameSize` brings long names down to fit, stickers never sit on words, captions are never covered, moving words fade at the edges.

## Computer, second pass (Jan 1, afternoon)
- **The page strip** is slim (60): home, social, campus, notifications, you; under a line, messages and the first four orgs; settings at the bottom. Staying on it about a quarter second opens it (226) with every name and everything else you're in (other orgs, class, interests, where you live). The hover is listened for on the DOM element, because the orgs are portalled in by social and React's own pointer events don't see them as inside it. Notifications open as a drawer beside it (`BellDrawer`, `bellDrawer` in `lib/wide.ts`) and close with the x, Esc or a click outside; `/notifications` is still the phone's page. The gear on "you" and the bell on home are phone-only.
- **Home**: the feed is the phone's feed. Only the notes either side are pinned (`HomeSides`).
- **Social's right side** (from 1240 wide): search at the top, then the org's people, the group's people, or the one person's card. People are sorted friends by closeness, then your year or major, then by name, **never by who's online** (rally doesn't show that), with one line each: role, where they are if they share it, or year and major.
- **`openPerson(id)`** (`PersonCard.tsx`): a card where you clicked on a computer, the profile page on a phone.
- Switching communities closes the open chat, org and folder, and folders with no chats here are hidden.
- `PickBox`: type what you do / what kind of club, pick from what drops down. Officers have "officer workspace" on the club's page.
- The loading screen's winter scene fills any width (`WINTER_WIDE`).

## Jan 1 (evening): page looks, search, home on a computer
- **Looks are built like band websites** (`lib/vibes.ts`, `components/Cover.tsx`): one photo or clip fills the screen, the name big on it, links as brand marks (`lib/brandIcons.ts`), one button. Nine: backstage, poster, roadtrip, album, velvet, haze, frame, typed, quiet. The older five names map on through `WAS`. On a computer backstage keeps its photo down the left while the page scrolls. The website's club page (`site/Clubs.web.tsx`) draws the same `CoverPage`. What the cover shows (links, first button, sub-pages) isn't repeated below (`underCover`).
- **Search** (`SearchPanel`) is a small box where the bar is, as tall as what's in it, not a full page.
- **Home's sides** are plain words (this month and coming up on the left; lately and people you may know on the right), inside the list header so they scroll away. Past the header the background takes a soft tint that changes every 1,700px (`HomeTint`).
- The settings icon is nearly a circle with soft waves.

## Jan 1 (late): creator pages with more than one person, org photos, the map from day one
- **Creator pages** (355, 356; `components/CreatorParts.tsx`, `app/creator.tsx`, `app/c/[handle].tsx`): up to 12 people on one page, asked first. Once they say yes they're named on it and can edit it, post as it and add its shows. Only whoever made it adds or removes people, and they can leave their own name off. People follow a page and are told about its posts and shows (three a day at most). DJs, bands and artists have no price or calendar unless they add one, and their button says message (`shows()` in `lib/bookKinds.ts`). A post made as a page carries `meta.creator`, which only `creator_post` can write; `api.asPage` puts its name on the card.
- **A show by a member** keeps them as host (they can edit it); `events.creator_id` says whose page it's on.
- **Org photos** (357; `app/org/photos/[id].tsx`): a "photos" row under the board. It shows every picture sent in channels all members can see, grouped by sender, with event albums on top. "add photos" sends them to the org's own photos channel (`threads.photos`, made on first use, muted for everyone, left out of the channel list).
- **The map** is on from the start with events, places and tasks. Friends on it come with the "your people" unlock, or as soon as one of yours is sharing.
- **Page editor on a computer**: edit / phone / computer above the page. Phone and computer show the page as visitors get it (`PreviewWide` in `lib/wide.ts` tells `useWide` which); the computer one is drawn at 1180 and shrunk to fit. Blocks and styles can still be changed while looking. Not offered on a phone, where the editor already is the phone's view.

## Jan 1 (night): three depths, Canva-style editor
- **Depths on a computer** (`lib/shade.tsx`): strip deepest, side panels (chat list, who's in the chat, settings, admin, editor tools) a step lighter, what you're reading lightest. Wrap in `<Shade depth>` and everything inside takes its colours from it. Dark is now judged by brightness (`lib/isDark.ts`), not by matching the cream exactly.
- **Strip** is 76 wide again, pages start at 100 from the top.
- **Side menus** (settings, admin) are 240 wide with 34px rows, one-line names, and the page's title at their top.
- **Page editor on a computer**: add / style / pages / setup down the left, what they open beside them, a block's own form in the same place, no right column. Blocks are an icon and a name, with a search box.
- **Home on a computer**: the banner holds still and the feed slides up over it, as on a phone.
- **3D campus** (358; `app/sim.tsx`, `components/CampusSim.tsx`, clips in `public/sim`): a student's fan project (rpi-simulator.vercel.app, by u/guic3). Its clip is the campus header and a row (phone) or button (computer) opens it full screen inside rally, in a frame. Only the rally team sees any of it until `schools.sim_on` is switched on in admin (the school's setup list), which waits on its maker saying yes.
- **Profile banner**: on a computer "you" shows it as a picture at the top of the column (264 tall, scrolling with the page), not a strip across the window. `ProfileBanner` keeps the top of someone's own photo; drawn scenes sit a little lower because their tops are empty sky.

## Jan 1 (late): page editor drafts, style, templates
- **Drafts** (359; `page_drafts`, `page_draft`, `page_draft_save`): editing a page saves a draft as you go. Nothing changes for visitors until "publish". One draft a page, shared by everyone who can edit it. A page's handle, small picture and kind still change right away. `PageEditor` wraps the inner `Editor` and holds the draft.
- **Header**: save, preview, share, publish, and a more menu to throw the draft away. Phone / computer is an icon slider in the corner of the canvas.
- **Left rail**: templates, style, then shelves of things to add (`EditorTools.tsx`). "pages" is now a bar over the canvas (`PageBar`); "setup" is style's "details" tab.
- **Style** (`page.style`, `PageStyle` in `lib/vibes.ts`): a template sets colors, fonts, background and corners; anything changed on top is kept in `page.style` and merged by `vibeOf(page)`. Always pass `vibeOf` the page, not the key, or the changes are lost.
- **Templates**: 15. `card` and `badge` put the words on the page and not the photo: use `offPhoto(look)`.
- **A block being edited** has a pill over it (move, copy, delete) and its look in the bar over the canvas.
- **Admin on a computer**: five things in the side menu, each one's tabs across the top, all with icons.

## Jan 1 (evening): templates from references, editing on the card, orgs column, never stuck
- **Templates**: 31 (`lib/vibes.ts`), grouped by `VIBE_GROUPS`. New layouts: `flyer`, `split`, `scatter` (windows or prints round the name), `pair`. New: `say` (the one line in a script), `sticker`, `pills`, `mark`, `rim`, `blockFx`.
- **Color first**: style > templates starts with one color and light / bold / dark; `fromColor` makes a readable set for each template, kept as `style.theme`.
- **Photo effects** (`components/PhotoFx.tsx`): vintage (faded film, light leak, grain, old photo, dust, film border), light, printed. On the big photo (`style.fx`) and on photo blocks (`section.fx`). All CSS: the photo is never changed. `edge` shapes the bottom of the big photo.
- **Names** are fitted by measuring the real lettering (`wordWidth`), so a word never breaks. `useFace` redraws when the font lands.
- **Blocks**: backgrounds for a block include grid paper, dotted paper and poster board. Each block in the shelves is drawn small (`BlockArt.tsx`).
- **Editing on a computer** happens on the card; the left column never changes when you pick one. `Under` is the small bar beneath it. Dragging moves the block with the pointer (`grab`). `landing()` decides where a new one goes and a line shows it. Undo/redo live in `PageEditor` (ctrl+z, ctrl+shift+z, ctrl+y, ctrl+s); copy/cut/paste/duplicate/delete in `OrgBlocks`. A copied block is text starting `rally-block:`.
- **Pages bar** is at the bottom of the canvas.
- **Creators and services** are two things: creators (`MAKER_KINDS`) have pages people follow; services are listings with a price and times. Nothing people see says "bookings". Code names are unchanged.
- **Admin** is sorted by what you came to do: answer, add to rally, home page, people and setup, how it's going.
- **Social on a computer**: orgs have their own column again. Photos, events and projects open beside the list like a channel (`ChatBeside`). The right side lists who can open the channel you're in, friends first; where someone is only shows for friends. No right side in a chat with one person.
- **One club dashboard**: `/org/workspace/:id`. `/organize/:id` redirects to it.
- **Never stuck**: `PageGuard` keeps a broken page to itself (strip stays; try again / go back / home). `WATCH` in `+html.tsx` offers a way out if the screen is empty for six seconds. `checks/smoke.js` fails if a page with an id has no rule in `vercel.json` (twelve didn't, including the club dashboard).
- **Right click** (`lib/rightClick.ts`) does whatever holding does, at the pointer; `onContext` for something's own menu; otherwise a small page menu.
- **Friends** is a popup (`openFriends()`); `/friends` still works for links.

## Jan 1: old polish in the new looks, and the flyer editor
- `vibes.ts`: templates have `words: "card"` by default, a soft card around each block like the old sample pages; the louder templates keep `words: "line"`. Headings, `stats` and `quotes` are much bigger on pages with a look (`OrgBlocks.tsx`), and quotes stay off the card.
- `FlyerMaker.web.tsx` has two layouts sharing `stageEl`, `editEl` and `panelEl`. On a computer it matches the page editor: rail, panel, gray canvas, undo and redo in the header. Words are edited in a bar right under them (`nearEl`). Phone layout is the same plus undo and redo.
- Keys: ctrl+z, shift+z, y, c, v, d, delete, arrows; pasting a picture adds it. History starts at the first click so the automatic look isn't an undo step. Escape is also swallowed on keyup, because the react-native-web Modal closes on keyup.

- Org settings uses its own icon, `orgGear` (a clipboard with a gear); your own settings keep `gear`.

## Jan 1, evening: one place to run a club, photos as a chat, pages slide in once
- Everything officers do is in `/org/workspace/:id`. `tab` and `sub` in the address pick the part (`SUBS`); settings is the clipboard button in the header. `OrgManage` and `OrgDesk` are the old settings and tools pages, drawn one part at a time inside it. `/org/manage/:id` and `/org/tools/:id` only redirect, so old links and notifications still work.
- The club's sidebar has one officer row (with how many questions are waiting). The popup under its name is for everyone: page, notifications, people. Nothing in it repeats the buttons above the channels.
- The photos channel (`threads.photos`) opens as a chat: `ChatView photos` draws pictures large and swaps the plus for a photos button. `/org/photos/:id?all=1` is the grid behind "all".
- `SideFrameReal` slides in before the first paint and once per route (`slid`), so a lazy page's loading stand-in and the page itself don't both slide.
- Admin's five pages are inbox, pages, home, people, stats. `gear` is redrawn.

## Jan 1, night: editing a page from a phone
- `PageEditor` on a phone now uses the same editor as a computer with `builder.phone`: the page on a gray canvas and one row at the bottom (`PhoneTray`). Nothing picked: the tool shelves. Something picked: that block's tools, and a check to let go. Panels rise above the row and the page stays in view. Nothing floats over the page.
- First tap picks a block, second tap types. The cursor isn't put in by code on a phone, because an iPhone won't open the keyboard for that.
- The phone/computer switch on a computer is one button, bottom right.
- `/calendar` shows what home's small month has dots for (yours, clubs' weekly hours, campus). Home's side columns hold still until the feed covers the banner.

## Jan 1, late: menus fill the screen on a computer
- `Screen full` covers the strip of pages (settings, admin, club dashboard), with an x and Escape to leave. `SideMenu` is the bar plus what's beside it.
- Settings and admin share one bar (`SettingsMenu.tsx`); moving between them swaps the page without a slide. Money, history and the creator page open beside it.
- The club dashboard on a computer lists every part down the left (`groups` in `org/workspace/[id].tsx`). Applications, albums and the binder are drawn inside it with `Embedded`.

## Jan 1, later still: content / top / style / add, campus as pictures
- The page editor has four tools on a phone and a computer (`Tool` in `EditorTools.tsx`): content (`ContentList`: everything on the page, press to work on it, drag to move), top (`TopLayouts` sets `style.spot`, photo effects, small picture and kind), style (a list showing what's set; each row opens its own page), add (`AddList`). Typing still happens on the page.
- `style.spot` lays the top out differently from the template's own. `vibeOf` keeps the name readable when it moves between photo and page.
- Campus's front page: every category is a `PicRow` (up to three pictures with names on them). A picture opens that thing, the title opens the category.
- Home: the banner is cut off at the edge of the page sliding over it. Notifications has no "what you have out" when nothing is out. Pressing any page on the strip closes notifications.
- Posting prompts are invitations ("say something", "ask something", "name your event"), not questions.

## Jan 1 (night): quieter choices, and the page editor settles down
- **One look for choices.** `pickBox`/`PickWord` (theme.ts, ui.tsx): off is plain words (or a hairline when it's a switch), on is a soft `edge` fill. Solid ink is for the button that does the thing, and for "which page/tool am I on" in the page editor. `Segmented`, `Chips` (now one file), `Chip`, the composer's chips and the small hand-made ones all use it. Admin tabs are words without icons; a secondary choice (school, device) is a `PickButton` beside the main row, not a row of its own.
- **Editor.** `Tool` is content / style / add. The top is the first card in content; cards open in place (`ContentList` `form`, `top`). Pressing anything on the page opens its card, including blocks that fill themselves (`keys.current.press`). `topOn` = the top is open. A plus shows between cards on hover.
- **Nothing moves when you pick a block**: no strip under it, no pill over it, no added heading box, and `InlineCtx.lean` hides the optional empty boxes (they're in the card). Everything is in the bar pinned over the canvas (`builder.bar`), which shows template/colors/fonts/background when nothing is picked.
- **The canvas shows the page as it is.** No notes on it. A block with nothing in it is drawn faint from `SAMPLE` (orgBlocks.ts) or `EG` (BookingSlots.tsx) and is left off the real page. The photo buttons live in the top's card on a computer.
- `QuickLinks`: press instagram, discord, website… and type the name. In "add" and in the socials card.
- `faceOf()` (Cover.tsx): with no photo the cover is their profile picture, crisp where framed, blurred where it fills the screen. It follows the picture, so a page made for someone fills in when theirs is set.
- Photo layout `steps` ("on display"): prints on stepped blocks. Square corners there come from `data-flat` / `data-sq`.
- **Photos channel**: `PhotoAlbums` along the top on a phone, down the right on a wide screen; the message bar can put what you send in an album too. Words typed with photos go on the first one.
- Composer: every row is edited on its line or in a popup; clicking outside closes it, and asks (save a draft / keep editing / delete) if there's something in it.
- Home's side columns are CSS sticky now, so they no longer bounce.

## Jan 1 (later): popups for settings, a simpler admin, pages made for someone
- **`Screen full="pop"`** (settings, admin, club dashboard): a big popup on a computer over a dimmed app (`Overlay.tsx` `Beside pop`). `full` is for editors (page editor): over everything. Anything opened from either also covers the strip of pages. `Beside` is z 9998, one under `Sheet`'s 9999: sheets made before their page was on the screen used to open behind it (invite friends, send feedback).
- `MenuItem.subs`: a section's parts sit under it in the left bar. Settings starts with profile and account (`AccountInfo`: name, emails, check, signing in, delete). Sign out is `SignOutSheet`.
- **Admin**: inbox (one list with the buttons on it, `AdminInbox`), pages, home, people, stats (`SimpleStats`, sentences; the old panel is behind "every number"), and "everything else" (`REST`) for what's rarely opened.
- **Smaller on a computer**: `tight.on` in ui.tsx (text 95%, shorter buttons, boxes, rows). Text on club pages isn't affected.
- **Browser tab names**: `src/lib/title.ts`. `Screen title` sets it; `useTitle` for anything else.
- **Editor**: autosaves (the small mark by the name), discard, no save button; `AddList` is one scroll with jump words; effects are one look (`FX_LOOKS`) plus extras (`FX_OVER`); reset puts one part back to the template.
- **Migration 360** `page_people`: who a page is for (people or emails). Named people only can claim; a club's link lets the other named people in as officers after the first. Nobody named = the old rule, one claim per link. `react_post` takes any emoji.
- Board's right side is `BoardSide` (dates, polls, liked). Questions show as a mail button by the club's search only while some wait.
- `/your-page` on the site. New public paths go in Splash.tsx SITE, _layout PUBLIC, +html BOOT, sitemap.xml.

## Jan 1 2027, late: campus on a computer, back arrow, admin
- Admin has no "everything else" page. Each rare panel is a section in the left bar under what it belongs to (inbox, pages, home, people, schools, stats). Rule from Ethan: never lay pages out as pills or boxes of buttons.
- Campus on a computer: `CampusFrame.tsx` has `CampusMenu` (categories down the left, via `Screen beside` or the campus tab) and `Deck` (a grid on a computer, one column on a phone). `CatBanner` on a computer is a plain title, quiet numbers, one button and word tabs.
- Back from a category is one move: `toCampus()` uses `dismissTo`, or `replace` when the page was opened from a link or refreshed. The old `dismissAll` + `navigate` pair left you where you were.
- Campus home's extra pages are plain rows.

## Jan 1 2027, night: one settings popup, friends on social, the page editor rebuilt (migration 361)
- **Settings/admin** (`SettingsHost.tsx`, `lib/settingsHost.ts`): one popup on a computer. Both halves stay mounted; `host.go({open|tab})` turns it, nothing remounts. /account, /money, /history and /admin all open it. `SideMenu parts` puts a section's parts one under another: the bar follows the scroll and a press scrolls to one. Use `scrollBox()` (lib/scrollDom), never `el.scrollTo({top})` on a React Native scroll view: its own scrollTo ignores `top`. Rows are one line, no descriptions. Appearance is the "theme" row in account.
- **Pickers**: `Segmented` and `Chips` are a small dropdown everywhere. `look="row"` (words in a row) is only for the page editor and yes/no.
- **Social on a computer** (`FriendsHome.tsx`): "friends" first in messages; beside it plans you're asked to, the map and who's out. A space with no open chat opens its first channel (`SpacePane onFirst`).
- **Page editor**, one job per area: the page is where you edit (a pill on the picked block: look dot, up, down, trash; "+ one more" inside the block via `InBlock`), the left is outline and style only, the top bar is the whole page (saved cloud, archive = discard, phone/computer, preview, share, gear, publish). Adding is `AddPop`. No faded examples: an empty block is one dashed button, and it's left out of preview and the live page (`bare()`), placeholders are one or two words (`shortPh`). Header layouts are six. A theme never adds or removes blocks. Colors are background + accent (`theme` is `#bg:#accent`; older `#x:light|bold|dark` still reads).
- Shows, things to book, reviews and dates can be typed on a page nobody has claimed (items on the block). Typed reviews say where they're from and never count toward the star rating. Dates move to `creator_dates` on claim.
- **Page settings** (`PageSettings.tsx`): link, share picture/title/line (`page.share`, read by api/preview.js, which now answers /c/ links), notifications (`page.tell`).

## Jan 1 2027, later: notes and dots, six-tab dashboard, themes by feel (migrations 362, 363)
- `Notes.tsx`: a note anyone can drop (40 letters, 1 to 12 hours) and an online dot for friends. `people_now(ids)` decides what you may see; the dot is reciprocal (`privacy.hide_online`) and no time is ever returned. Lists of people in chats: friends here first; notes, then dots, then officers, then the rest. No location in those lists (the map is separate and opt in).
- Club dashboard: six places, each with its parts side by side at the top. Today is one row per thing that needs somebody, then only the cards that have something in them, then words to add the rest.
- The row over an org's channels is search, calendar, invite. The dashboard is in the popup behind the club's name (a dot by the name when questions wait). Report and leave are for members only.
- Profile = what people see (name included). Account = private (emails, where you live, signing in, theme).
- Themes: filters are feels only, order depends on club/creator/services (`vibesFor`), three circles flip every thumbnail light/bold/dark. What you do is free text (`page.does`).

## Jan 1 2027, 11pm: the editor's bars
- `ToolPill` sits on the picked thing's top right edge. Header: photo, video, layout, effects, color dot (accent, background, eight textures). Blocks: look dot, heading, photo effects, copy, up, down, trash. Its own corners survive a theme (`[data-toolpill]` is left out of the theme's corner rule).
- `TextBar.tsx` floats over whatever words have the cursor (`data-fmt`): color, side, size, bold, capitals. Saved as `page.style` for the header (name, align, size, line) and `section.fmt` for blocks; the public site reads `fmt` for headings and text.
- Pages are a menu by the name in the top bar. Press the cloud to see the draft and discard it. Phone view is the page inside a phone.
- Admin page rows: press a row or "open" to open it; "make claim link" opens the popup, which only hands the page over.

## Jan 2 2027, past midnight: campus hub, home on a computer, pills, messages
- Campus home: full-width rows (`PicRow`), things happening first (events, tasks), then orgs, town, housing, services, creators. Empty ones are one line with "post" (`BareRows`). Six quick jumps under the search. The hero is 156 on a computer, 186 on a phone, and scrolls with the page.
- Home on a computer: the banner is in the page (`heldHero`, sticky inside a clipped box) so it can't lag behind a fast scroll. `HomeTint` blends as the banner is covered and drifts after that; the strip follows through `--home`.
- `PageTabs` in ui.tsx is the pill for going between pages side by side. `Segmented look="tabs"` uses it up to six; filters stay menus.
- Messages on a computer aren't buttons (`MsgBox`): words can be selected, clicking does nothing.
- Admin parts open one at a time (`SideMenu one`); settings still scrolls.

## Jan 2 2027, 12:20am: words with their own looks, a side panel, the editor's rail
- `TextLook` can hold font, italic, underline, crossed out, highlight (`back`), effects (`fx`, `fxBy`, `fxColor`), letter texture (`tex`) and `parts` (pieces of the words, as [from, to, look]). All of it is in `lib/textLook.ts`; `Runs.tsx` draws them and has `RichBox`, the box you type in on a computer. With words picked out the bar changes only those, with none the whole box. Parts move along as the words change (`moveParts`).
- The name and the line keep theirs in `page.style` (`headLook`, `withHead`); a block's lines keep theirs on the item (`item.fmt`) or the block (`fmt`).
- `SidePanel.tsx`: font, color, effects, layout, header background and photo effects open over the left panel. Size and side are little popups. Colors can be see-through (#rrggbbaa).
- The bar over a block or the header hides while words have the cursor (`data-texting`).
- Undo: a change made from the bar is its own step (`step.k`), and ctrl+z works with the cursor in the words.
- Left of the editor is a rail again: outline, style, settings. Outline icons are the group's. Style has "corners and buttons" (`round`, `btnRound`, `button`: solid, line, soft, hard).
- Empty blocks sit on the page's card. The links block draws as real buttons when a theme is on.
- Past events takes your own (`items`), with photos. Socials in the add popup is one folder (`LinkFolder`).
- Pressing away from a block only lets go of it; it never opens "add" (`letGo`).
- Admin parts are a pill across the top, not a list under the name.

## Jan 2 2027, 12:45am: moving photos, the club page's buttons, every card
- `Pix.tsx`: a picture's place is kept on its path (`…#at=across,down,zoom`). The whole picture goes up; "move or zoom" (`framePhoto`) opens it in the shape it's shown in, any time. Use `Pix` wherever a page draws a picture.
- The header has one photo button; with a photo on it opens change, move or zoom, take it off. Video the same.
- Toasts on a computer sit low in the middle of the page (or the editor's canvas), not the window.
- A club's page has one row of buttons: join, follow, then message, share and edit as pictures.
- Migration 364 puts one of every club card in the African Students Association's draft (RPI). It isn't published. The draft from before is inside it under `_was`.

## Jan 2 2027, 1:45am: headers, sharing, the club page
- Thirteen header layouts (`TOPS`): ten with photos first (background, long photo, carousel, a few small, placed about, sticking up, side by side, two photos, framed, round photo), three without (logo, name, name at the left). `MANY` says which take several photos. Picking one lets go of a side set by hand.
- `shareUrl` opens the in-app share popup for anyone signed in (`ShareHost`, `shareHost`); `shareOut` is the phone or computer's own. Signed out it still goes straight there.
- A club's page: the role is a glass tag by the name, buttons sit on the banner on a computer and under it on a phone, "open" goes to its chats. Fundraiser and leave are in the dots.
- Campus tiles have the logo and words on the picture, and a club with no photo gets its own gradient.
- The search over messages stays put; it only steps aside inside an org.

## Jan 2 2027, 1am: campus as cards again
- `Bento`: categories in threes, one big card on half and two on the other, sides swapping each time. Each shows its top thing (`why`: trending, most liked, pays the most). The card opens the category, the words open that thing. Empty ones are one line under them.
- Migration 365 adds January events, tasks and services from the sample accounts, since the older ones had passed.

## Jan 2 2027: the page editor on a phone
- The page fills the screen edge to edge and runs under the status bar (`Screen bleed`). The top row has no bar: back, the four tools and publish each float on their own glass.
- `still` on Screen/SideFrame/Overlay: the keyboard covers the bottom of the page instead of lifting it, so the tools stay put. The keyboard guard keeps the box you're in between the floating buttons (`data-clear`) and the keys.
- `useTurn`: a swipe goes to the page's next or previous page. Right from the first one closes the editor, as on any other screen; the draft is already saved.

## Jan 2 2027: the white blur under the clock (found)
- Cause: `apple-mobile-web-app-status-bar-style: black-translucent`. On iOS 26 a home-screen app with it always gets the system blur over its top, whatever the page draws. (The Dec 9 guesses, a nudged page and bug 305546, were wrong.) It's `default` now: **don't put it back**. iOS reads it once, when the icon is added, so an icon added before this keeps the blur until it's deleted and added again.
- The page now starts below the clock (top safe area is 0 there). iOS paints the strip behind the clock from a fixed, full-width, 11px invisible line, `#rl-strip` (`lib/statusStrip`), in the colour of whatever is at the top: page, popup shade, or the top of the photo. Something drawn rather than a photo says its colour with `data-strip`. Under 10px or without the line, the blur comes back.
- Not seen on a real iPhone yet; the home-screen mode can't be run here.
- Same night: a flat strip over a photo read as a bar. iOS's blur sits on top of the whole app, so nothing can be drawn over it; instead the photo melts into the strip's colour at its top edge (`[data-stripfade]::after`, colour from the photo before its shades). Put the fade on the photo's positioned box, never on expo-image's plain inner wrapper: giving that a position hides the photo.

## Jan 2 2027, small hours: clubs, claiming, the editor
- **Unlocks** read `my_school()` (the school being viewed), not the account's own: Rally U always has everything on.
- **Claiming**: "i run this club" is the RA popup's twin (role + screenshot into the private `verify` bucket). The team approves in the inbox (`admin_club_ask_approve`) and it's theirs; no link. Someone asking from the website has no account, so they're still emailed one. Claiming by link switches a team member back to their own school, and makes the club's first two chats. The claim page is one bar over the real page (`ClubLook`).
- A club at a school you aren't viewing comes through `admin_club_page`, which now includes its members: without them its owner was offered join/follow/message. The pencil takes the flag's place on a page that's yours. Owners (not officers) can rename. "run by …" under the members line.
- **African Students Association**: the every-card showcase lives at Rally U; RPI's real club is back to unclaimed with its directory words.
- **Rally U samples** for every campus category (365 put them at RPI, where there are no sample people, so did nothing).
- **Campus**: no icon row (each category has its card). A card leads with the newest or the most popular, whichever scores higher; being new wears off over four days.
- **Editor**: the header stays on every page; one "media" button; one "background" panel (color, texture, photo effects); words pick from the page's colors only and have no font of their own (style sets fonts); effects on the header's name only; one very soft gradient; no moving strip (`ticker` is never drawn); one card per thing in "add", with search words (`ALSO`), and its tabs follow the scroll.
- Public pages: `keyboard.ts` was sending the document back to the top. A page picked on a cover scrolls its content up.
- **Later that night**: no-logo clubs show all their letters (`clubInitials`, four at most; people still get two). Countdown and fundraising goal are typed on the card. The editor's top bar: computer, phone and preview are one control at the left (`Views`), undo and redo at the right, everything a size smaller. `PhoneFrame` is the phone on a computer, for editing and preview (give what scrolls inside it `flex: 1`, or Chrome paints square corners).
- The team card finds people on rally (`FindPerson`): photo, name, year and major fill in from what their profile shows you, all editable; being on it gives no access. `update_org_page` tells anyone new on it once the page is published (367).
- Stickers are retired like the moving strip. Photos' "mess" is a tidy collage. Pressing a mark on the header while editing opens the socials card.
- Campus cards keep their spot and grow: in each pair the one with more going on is tall (`heat`).

## Jan 2 (late night): one page per club, the same buttons on every page, colours from the logo
- **Phone top**: home's logo is gone before the page reaches it and comes back in ink after; no grey smear in between. Anything that scrolls under the clock fades out (`#rl-stripfade`, `lib/statusStrip.ts`), home-screen app only.
- **One page**: `onePage()` in `lib/orgBlocks.ts` (run by `noStrip`/`liftLegacy`) flattens old tabs in order; `PageBar`, `TabsSheet` and swiping between pages are gone. The header's links are `jumpsOf()` (up to 4, pages with 6+ cards) and scroll to `[data-sec]`. "Sections" cards and "see all N" (`fewOf`) open in `SideDrawer`; long text has "read more". The website does the same (`ClubBlocks.web.tsx`).
- **Limits**: `maxOf(kind, field)` is the one place for how long words can be.
- **Buttons**: `PageActs.tsx` (`Act`, `ActRow`, `SampleActs`) is the line on every club and creator page, always rally's look. The cover has no button or social marks of its own. Socials card has list, small, icons, large. Everything else is behind the dots at the top right, report too. Owners see the page as everyone does.
- **Colours**: `lib/logoColors.ts` reads a picture: black or white behind, the clearest colour as accent, the other as `style.second` (behind filled-in cards). Set when a logo is uploaded unless colours were picked by hand (`fromLogo`).
- **Short names**: `orgs.short_name` (369), `org_shorts()`, `shortOf`/`tight` in `lib/format.ts`.
- **Dashboard**: one icon (grid); settings is its last tab. **Admin** is its own dashboard again on a computer, with admin | mod in its header row.
- Also: albums row as pictures, photo albums off campus, channel names all open the channel menu, hold menus lift only the words, sideways cards have arrows (`Sideways.tsx`), the drag handle sits on a card's edge, board off the club page, words no longer clipped by round corners (`[dir=auto]` in `VIBE_CSS`).
- 368 makes ASA at Rally U one page, with its logo. Next migration is 370.
- **Later the same night**: the phone editor's bar floats like the app's tab bar (a white pill slides to the open tool) and its panels are the app's floating popups, drag down to close (`PhoneTray`). A picked card lightens itself (`data-face`), no ring. Tabs inside settings, admin and the club dashboard are words with a soft block behind (`SoftTabs`); the lists under a name in the side menu are gone, they're that row now. Admin and the club dashboard are each their own popup. Edit profile is a short list that opens in place (`Fold.tsx`). History: events, tasks, posted.
- **Coming later**: housing, the campus wishlist and the semester recap are in admin > home > coming later (`components/Later.tsx`); their pages are wrapped in `later()` so only admins open them. Opportunities stayed.
- **Admin**: 32 tabs became 18, grouped, with "find a tool" over the list. Bug button on the you tab and in the strip (`BugButton.tsx`). The tab's title is set again after a page closes (`lib/title.ts`).
- **Edit profile**: degree, graduation and class year are one "school" row that saves itself (`Programs.tsx` + `GradLine.tsx`); the semester your degree here ends sets your class year. `/graduating` only opens from home's reminder.
- **Text boxes**: `boxLook(c)` and `{...inBox}` in `ui.tsx` are the one look (soft ring while typing). Use them for any new box.
- **Home on a computer** keeps its one colour; the two bottom corners darken as you scroll (`HomeTint`).

## Jan 2 · editor, club pages, links (370, 371)
- **Nothing for running a club is on its public page.** Officers see what everyone sees. Report is a flag for everyone else. Dashboard and edit are in the dashboard; elections, notes, house calendar and leave are in the org popup on social (`OrgPane`); changing an owner and editing an unclaimed page are in admin › clubs (`OwnerPick`, mods only).
- **Jump links are gone** from every cover (`navOf`, `jumpsOf`, `jumpTo` removed).
- **Editor on a computer** has no top bar: back and the name sit over the tools, everything else floats on the page. One button flips phone and computer, one flips black and white behind the page (`turn` in `PageEditor`, goes back to exactly what was there). No preview: the canvas is the page.
- **Picking a card never moves the page.** What you can add hangs under the card (`InBlock`, absolute). Quotes stay a row, a question's answer opens only when it's the one you're on, button and social links are typed in the hanging bar.
- **Dragging** (`lib/itemDrag.ts`): anything in the open card (press and move; hold first on a phone), and whole cards by any part. The landing place is a dashed box. It finds the things by `data-nth` / `data-shot`, so a new kind of card needs nothing else.
- **People** are one sideways row of tall photos with the name over them. The empty one at the end adds somebody; typing a name searches rally (`NameHits`).
- **Colors** use `ColorWell`, never `<input type=color>`. Fonts show one until pressed.
- **Side drawer** opens inside the popup it came from (`PopHost`).
- **Club basics** (`ClubBasics`): logo, name, slogan, short name, kind in dashboard › settings › page, and the logo in the org popup. Goals and fundraisers moved to money › goals.
- **Links**: once a semester wherever it's changed (`org_link_until`, 371), asked about first (`useLinkChange`). A shared link's words are always the page's own name and line; only its picture can be picked.
- **Fade at the top** (`statusStrip.under`): every scrolled page fades into the strip, or into its own title bar.

## Jan 2 · albums, the club dashboard, small things (372, 373)
- **Albums** (372): a day or a range (`DayRange`), a link when it lives in Google Photos, folders. `PhotoPicks` is the grid everywhere (chat albums and event albums): select, all, save or share or download (`lib/savePhotos`, zip on a computer), folder, remove. Anyone in the album can look, add and save, and take out their own. Officers and whoever made it can sort, rename and take out any (`keeps_album`).
- **Photos channel**: "also add to an album" shows once there are photos picked, in words. Messages say which album; adding on the album's page says so in the channel (`album_said`, one line per half hour).
- **Today** (`ClubToday.tsx`): tasks as a stack (`TaskDeck`), the month (`ClubMonth`), who's on what (`WhoDoes`), money as a sheet you type in (`MoneySheet`; a recorded line can be changed, 373). Goals and fundraisers are in money.
- **Inbox**: a line over the channels while questions wait, and a tile in the org popup.
- **People you may know**: five a day, no "see 20", and adding one doesn't deal another. Search finds anyone.
- **One calendar**: home's month is gone, "coming up" stays. Yours is on your page.
- "Orgs you run" is gone from social. The flag to report a bug is beside settings on your page.
- On a computer the left icons are 23, org pictures are 12% smaller (`RAIL_ZOOM`), and orgs drag with a mouse.
- Admin's tabs change what's shown in place (`setParams`), never `push` or `replace` to `/admin` from inside it.

## Jan 2, later: admin pages, one edit button, your pages, sample pages, club log

- **Admin popup** (`app/admin.tsx`): on a computer it holds its own place (`SpotCtx` + `host.go`), so going between its pages turns the one popup. `router.setParams` changed the address but never redrew it. A phone pushes an address per page, so back works.
- **Public club page**: whoever can change it (its officers; rally admins while it's unclaimed) gets one pencil top right. Everyone else gets 3 dots: report, and "i run this club" while it's unclaimed.
- **Page editor**: the text bar and the header/card bars stay below the floating undo/publish buttons. They read `data-clear` off the canvas.
- **Your pages** (`app/pages.tsx`, settings › pages): creator page and ones you're on, services, clubs you run, and "add another". One creator page per person still (`creators.user_id` is the key).
- **Sample clubs** (374): the 15 at Rally University have one-page designs, each in its own theme. What they had is in `org_page_old`.
- **Club log** (375): `org_log`, written by `zz_org_log` triggers; `ws_log(o, kind, before)` for officers. Nothing about elections is logged. The log never blocks the action it describes.
- Next migration is 376.

## Jan 2, evening: dashboard cleaned up, campus bottom, school form

- **Dashboard rows**: `DashRow.tsx` (`DashBox`, `DashHead`, `DashRow`) is the one list style: name first, the rest on the same line, no descriptions. Tasks are small cards (`TaskCard`/`TaskShelf`), never checkbox rows.
- **New** (was "add"): a small menu under the button naming what it makes (`PopMenu`), on a phone too.
- **People**: everyone (title, role, stage, points and removing are all in one person sheet, `MemberSheet`) · invites and teams · rush · elections (the same page as `/org/elections`, wording untouched) · handing over (`ClubPass.tsx` + the binder, `OrgNotes only="handoff"`). `?handoff=1` opens handing over.
- **Log** under today (`ClubLog.tsx`, `ws_log`).
- **Org popup**: elections shows only while a vote is open. Before, `closed_at` didn't exist on an election so it always said "vote now".
- **Campus bottom**: `CampusGlance.tsx`, two columns: the wall, people you may know (`useFiveToday`, shared with friends), opportunities, the interest of yours somebody posted in last.
- **Left bar**: `RAIL_ZOOM` 0.94, every tile 50 with `CORNER` 14.
- **School form**: one line each (where, degree, major, after that). `PickBox` shows seven at most from a long list; `clears` lets emptying it mean none.
- **Page editor**: the light/dark and phone/computer buttons show what you are on now, not what pressing them gives you.
- **History**: nine tabs. Comments, drawings and drops (wall mark, weekly drawings, daily drop answers, shoutouts), photos, places, sent to rally and mod actions (mods only) come from `my_history(kind)` (376), which only ever returns the signed-in person's own rows.
- **Settings on a computer**: notifications and "download my data" live in account; privacy moved up into "you". A phone keeps notifications as its own row. Money is one line for the balance and one-line rows (`DashRow`).
- Next migration is 377.

## Jan 2, 8am: campus on a phone, bug icon

- **Campus on a phone**: everything about twice as tall (`Bento` 316/208, quest 264, the wall 380), with bigger words and the faces shown on every card. A computer is unchanged.
- **Icons**: `bug` is rally's own bug and ideas button; `flag` is only for reporting people, clubs and what they post.
- **Fade at the top of scrolled pages** (`statusStrip.ts` `under`): the fade is now put right after the scroller in the page itself, so a floating logo or button is always in front of it. It used to sit over the whole app and wash them out.
- `agoSaid()` for sentences ("just now", "5m ago"), `ago()` for the short form.

## Jan 2: editor swipe, trying themes, one corners control, campus full width, photo looks, light pages
- `EDGE` in `+html.tsx` holds the screen's edges over text boxes too while `[data-canvas]` is open: a swipe in from the edge closed the page editor.
- Pressing a theme only tries it on (`tryOn`/`trying` in `OrgBlocks`). "use this theme" keeps it, "put it back" restores the look from before. The style list is always the first thing on a phone, with the header as one row in it.
- One "corners" slider. It sets cards and buttons together; `btnRound` still reads from old pages but is cleared the next time corners move.
- Campus on a phone: every category is one full-width card.
- `BakedPhoto.web.tsx` paints a photo's look (film, grain, two inks…) into it once. Filters and blends left purple squares in a scrolling strip on an iPhone. `PhotoFx` takes `photo` for a single still; clips and headers still use CSS. If a photo can't be painted (no CORS) it falls back to CSS.
- Light pages (`onWhite` in `vibes.ts`): paper is white with a breath of the page's colour, cards are white, words are nearly black, accents deepen without going muddy (`deeper`), patterns are quieter. Pages already turned white get it when read.

## Jan 2: people on pages, dashboard row, club header
- Migration 377 (`page_faces`): per page, a person's own choice to be shown (`listed`), whoever runs it leaving them off (`page_off`), order, and a blurb and contact for that page alone. `page_people_of(kind, id)` is the only way to read it; people who are hidden only come back to editors and themselves. Triggers strip a hidden person's card from a page's own "team" block on every save and put it back when they show themselves again. (`page_people` is an older, different table: builders before launch.)
- `PageFaces.tsx`: `ByLine` (one person on a creator page), `FaceRow` (officers on clubs; "members" for bands, "team" otherwise; six then "see all"), the person's card (side on a computer, bottom on a phone), `MyPlace` (your own toggle and words). "run by" is gone.
- Making someone an officer tells them, with `/org/<id>?me=1` opening their own settings for the page.
- The club popup on social has page, notifications and "you on its page". "dashboard" is a row over the channels with a count: unanswered questions, expenses to approve, my tasks due by tomorrow.
- `OrgBanner` draws plain `<img decoding="sync">` on the web: expo-image took a few frames, so the popup rose with bare colour where its picture goes.
- The role is one pill on the club's header and in its popup.

## Jan 2: the dashboard you can work in, channels, swiping off the board
- Migration 378: `org_tasks.stage` (todo, doing; done is still `done_at`), `ws_task_move` (column + order), `org_stars` with `ws_star`/`ws_stars` (shared by a club's officers), `org_inbox.handled_at` with `ws_question_handled`, `orgs.photos_off` with `ws_photos`.
- `TaskBoard.tsx`: three columns; words, who and day all change on the card. Used on tasks and inside each event. `lib/boardDrag.ts` does the lifting (mouse moves, finger holds 260ms) for it and for `DashPanels.tsx`, the today page's boxes, whose order and which are hidden is kept per device. `carrying.on` keeps a drag from counting as a page swipe.
- `Stars.tsx`: `StarHost` wraps the dashboard, `Star` goes on any row. Starred things are gathered on today.
- Events, meeting notes and posts to make can be edited where they are.
- Channels: board is always first, photos second when the club has it (dashboard > settings > channels, or hold the row), then the club's own in its order. An empty list ends cleanly for members; officers get "new channel".
- Swiping left on a board carries campus in beside it, the way a chat already did (`useSideSwipe` needs `{ next: true }` for that).

## Jan 2: campus on a phone
Quest card, then `PickRow` (straight to any category), then `Featured` (up to three, one each from the three busiest categories, never moves by itself), then every category at 190 tall in one fixed order. What's in `Featured` isn't repeated on its category's card when there's another to show. A computer keeps its `Bento`.

## Jan 2: about page
Both founders' cards have their own words (`US` in `app/about.tsx`), lowercased to match the site.

## Jan 2: two-step setup
`TwoStep.tsx` names each app on a phone: Passwords (`apple-otpauth:`), Google Authenticator (an Android intent that falls back to its Play page; on an iPhone the key is copied and the app opened), or another app. On a computer the code says how to scan it in each: an Android camera only copies the text.

## Jan 2: one share popup
- `PageShare.tsx` is behind every page's share button (club and creator editors, admin's two lists, an unclaimed club's page). Two cards: "share the page" (its public link) and, by who you are, "hand it over" (rally team: who it's for, the one-time link), or "add people to run it" (officers, or whoever's on a creator page).
- It's only mounted once opened: on a phone the editor is a modal, and a popup mounted ahead of it opens underneath.
- Migration 379: `officer_asks`, `org_editors`, `org_editor_add`, `org_editor_remove`. Somebody added is asked, and becomes an officer when they say yes. The verified check rule stands: without it they wait, are told, and are promoted by a trigger the moment they have it. `admin_page_claim(kind, page)` says where a claim stands.

## Jan 2: the dashboard in blocks, real finances, planning an event
- Migration 380. `org_dash(org_id, spot, blocks)`: `spot` is the club for the today page or an event for that event's plan. `DashBlocks.tsx` draws them (three columns from 880 wide, two from 600, one on a phone), "customize" adds, changes and takes away, and any block moves by its heading. Shared by everyone who runs the club. Each change is applied to what's on the server at that moment, one after another, so two officers don't undo each other. Blocks of their own: spreadsheet (`BlockSheet.tsx`: paste from Excel works, number columns add up, csv), links, embeds (`lib/embeds.ts` is the whole list of what may be framed), note, photo, countdown, goal.
- `ClubMoney.tsx` is the money page: by semester, in/out by month, a budget for each category (`org_budgets`), to approve, to pay back (`org_ledger.paid_back_at`), by event, and the sheet with search and filters. `org_money` has what was in the bank to start and whether dues and fees paid on rally count themselves in (`auto` lines, never stored). Budgets, the start and paying back are the treasurer's or president's (`ws_need_money`).
- `EventPlan.tsx`: pressing an event in the dashboard opens its own page (tasks, its money, a list to fill in, links, posts, notes). "plan" in an event's host tools goes there.
- Computer layouts: `Two`, `SideCard`, `CountBar` in `DashRow.tsx`. Questions and notes open beside their list.
