# Handoff: what to build next

Written December 7, 2026, at the end of a very long working session, for whoever picks this up next (a person or
a fresh Claude session). It lists the work Ethan has asked for that isn't built, in the order to do it, and the
working rules he has set. Read `docs/STATUS.md` and `docs/LAUNCH.md` for the wider picture.

## Update from Ethan, 11:35 pm December 7 (after the task prompt for the next session was written)

He has now said yes to the two things the list below marked "ask first". Build them. Where this section and the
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
- When he asks "what do you think" or "should we", give an opinion and wait. Don't build.
- Number answers and suggestions so he can reply by number.
- He tests on his iPhone through the web app at rallyu.app. Nothing below has been tried on a phone by the builder.

## House rules for the app

- Interface text is lowercase; people's and places' names keep capitals (the `asis` prop). No emojis in the app.
- Palette: cream, pink, blue, brown. Outlines are beige (`c.edge`). Buttons are rounded rectangles, not pills.
- Default tile colours come from the name (`colorKey`), never an id: blue, sage, butter, pink, coral.
- Unread counts and dots use `c.alert` (terracotta).
- Times read "7 pm". A date a week or more away reads "sat, dec 20 · 7 pm".
- Don't advertise features that aren't built.
- Secrets never go in chat or in the repo. Stripe is test keys only.

## How to check work

- `cd app && npx tsc --noEmit`, then `node checks/smoke.js` (needs a web build first).
- `tools/appshot/` is the screenshot harness used so far: `build.sh` makes a static web build, `lib.js` opens a
  page against fake data from `fixtures.js`, `look.js` screenshots a list of pages
  (`PAGES='/,home;/wall,wall' PRE=x node look.js`). `ph.jpg` is the stand-in photo `lib.js` serves for images (it looks for it at `/home/claude/work/render/ph.jpg`). Paths inside assume the repo is at `/home/claude/rally` and
  the harness at `/home/claude/work/appshot`; adjust them if it lives elsewhere. Add a `case 'rpc/<name>'` to
  `fixtures.js` for any new server function a screen calls.
- Every database change so far was first run against an in-memory Postgres (pglite) with stub tables. Keep doing
  that: a migration that fails stops the backend deploy.
- Migrations live in `supabase/migrations/20261205000NNN_name.sql`. The last one is 195. `set_config('rally.bypass',
  'on', true)` gets past the guard triggers inside a security-definer function.
- After pushing: the commit status on GitHub is the site deploy; the `backend.yml` workflow run is the database.
- Gotchas met so far: pages opened from settings must be listed in `SIDE_PAGES` in `app/app/_layout.tsx` or use a
  `Modal`, or they open underneath it. Stopping touch events on an element also stops React Native Web's own
  gesture system from hearing them. Two components subscribing to one realtime channel name crash. Hooks after an
  early return crash.

## To build, in order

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

## Things only Ethan can do (unchanged)

Apple Team ID for the link file; `OPENAI_API_KEY` and `RESEND_API_KEY` in Supabase edge function secrets; the
Union's real bursar sheet; a TestFlight build; goose illustrations by one hand if he wants better than the
built-in drawn scenes; RPI's traditions written up.

## Reported and not reproduced

- In the task composer, the map's "where you are now" label and "move the pin" button hide when the panel is
  dragged to close. The pin tab is said to behave correctly. A screen recording would help.
