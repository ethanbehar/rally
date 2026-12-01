# Status

Written after the second build pass (backend completed and tested; screens added for it). Read this before picking
the project up (person or model).

## How it was checked

- **Database:** every migration is applied to a real Postgres 16 with a stand-in for Supabase's auth
  schema, then `supabase/tests/` runs the rules end to end as different signed-in people. Covered:
  sign-up rules and the App Store review exception, names, a full task from post → hold → claim →
  steps → proof → confirm → balance, auto-confirm, payouts and org creation gated on the check,
  friends, DMs, blocking, pins, reports, events and capacity, the public event page, account deletion,
  **moderation** (queue, remove, pause, un-pause, org approval), **org tools** (invites, requests,
  dues, check-in codes, points, removing members), **chat** (reactions, unsend, replies, polls, event
  shares, group rename/add/leave), **location groups**, **services and bookings**, **alumni
  hand-over**, and a sweep that reads every table as a student to catch rule loops. **All pass.**
  That sweep caught a real bug from the first pass: the rules for events and RSVPs referred to each
  other, so reading events would have failed in the app. Fixed.
- **App logic:** `npm test` covers the task step bar / labels and date/name formatting.
- **App screens:** type-checked against stand-in types (packages can't be installed where this was
  written). They have **not been run yet**. Expect a round of fixes on the first
  `npx expo run:ios`: a wrong prop on a library component, a layout tweak, a query shape.
- **Stripe functions:** written against Stripe's documented API and read through carefully, but never
  executed. Test the task payment, cash-out and ID check in Stripe test mode before going live.

## Built

| Area | Screens / pieces |
|---|---|
| Sign-up | school email → 6-digit code; alumni sign in with their personal email; App Store review account |
| Onboarding | name, camera-first photo, class year, major; find friends; join orgs; location ask |
| Home | feed of events, open tasks, posts/news, event updates; "still going?"; live pins; notifications |
| Events | detail, save/going, who's going, capacity, comments, host updates, report; **share into a chat**; **check-in by 4-digit code** with a list for hosts; **star rating afterwards** (hosts see the average) |
| Tasks | claim, task chat with progress, proof photo, confirm & pay, dispute, back out, rating; card held on post, charged on confirm |
| Social | task chats, DMs, groups, org channels, unread dots, realtime; **hold a message to react, reply, unsend or report**; **polls**; **group rename / add / leave** |
| Campus | search + events / orgs / tasks / people; start an org; **services you can book** |
| Orgs | page, join/leave/request/accept invite; creation with logo; **manage screen for officers: requests, invites, roles and titles, remove, dues tracking, attendance, points** |
| Pins & map | composer, map with friends + pins, hide yourself; **"groups only" location with your own groups** |
| Services | offer one (price, length, place), add open times, book a time (opens a chat with the provider), cancel from either side |
| Profile | you tab, public profile with **interests**, settings (edit, name, location, after-you-graduate email, delete account) |
| Money | balance, history, cash out, Stripe Connect onboarding, check required |
| Verification | Stripe Identity: ID + selfie; webhook approves and clears report flags |
| Moderation | **in-app screen for admins: open reports, dismiss / remove / remove-and-pause; approve or decline new orgs.** Paused accounts are hidden and can't post, message, or drop pins |
| Alumni | **daily job moves the graduating class to alumni on July 1 and switches sign-in to their personal email** |
| Website | landing, public event pages, privacy, terms, support, universal links, Vercel config |
| Push | every notification row is pushed; taps deep-link |

## Since going live (rallyu.app)

- Sign-up, onboarding, posting events and the four tabs have been run for real in the browser.
- The four tabs, the event page and event cards follow the prototype's layout (gradient header,
  poster cards, spaces rail, campus tiles, week view). Built from the prototype's source without
  seeing the running app, so expect visual fixes.
- Added: student **deals** (admins add them), **class-year spaces** (one chat per class year, joined
  automatically), **class schedule** on your profile, who's-in list, add to calendar, photo viewer,
  invite friends.
- Also added: **study spots** with check-ins, **message requests**, **move-out swap and housing**
  listings, **stories** (24 hours, friends only), the composer as a sheet with sign-ups and audience.
- **Greek rush** (interested → invited → bid → accept, officers-only list) and **live votes** at events
  (secret ballots, tally shown to hosts live and to everyone once closed).
- A real **map on the website** (OpenStreetMap via Leaflet) with layers and friend cards; **chat
  folders**; **wrapped** (your year, from your own activity); motion (cards lift in, presses spring,
  tab pill slides, save pops, loading shimmer).
- **Guest view** at `/visit/RPI` (campus events and listed orgs, no account, no people) and a
  **flyer maker** for event hosts (four styles, optional photo).
- **Big-screen live vote** page for projecting (`/vote/<event id>`), **meeting notes** for members and an
  officers-only **handoff binder**.
- **Officer elections** (run, one secret vote each, counts on close) and **recaps** (hosts post up to
  ten photos after an event; the feed shows them as a grid).
- **Daily drop** (a prompt a day; friends' answers unlock when you answer), **photo of the week**, a
  recap **album viewer**, and the home header tucking into a slim bar on scroll.
- **Organizer dashboard** at `/organize/<org id>`: a wide page for officers on a laptop.
- **Notifications** for new messages (one per chat until opened), friend requests, event updates and
  comments; per-kind switches in settings; mute a chat from its bell; see and undo blocks.
- **Opportunities** board (jobs, research, internships, volunteering; officers and admins post) and
  **scheduled events** ("post it later" in the composer).
- **Banners**: photo headers on every tab (event photos on home, the live map on social, a campus
  photo on campus and org pages, your own banner on your profile); admins set the school's banner.
- Database updates and function uploads now run from GitHub (`.github/workflows/backend.yml`) on
  every push that touches `supabase/`; no local commands needed.
- The prototype has about 110 screens. Still to port: restyling org page, composer, task chat, map;
  chat folders; Greek rush and bid day, live vote, flyer maker, wrapped, guest/prospective-student mode, schedule import from a SIS screenshot.

## Not built yet

1. **Paying for dues and bookings in the app.** Dues are tracked (officers mark who paid) and
   bookings are pay-in-person. Taking that money through Stripe is its own piece of work: club bank
   accounts for dues, holds and no-show rules for bookings.
2. **Org extras from the prototype:** recruitment, meeting notes, handoff binder, managing channels.
3. **Chat:** @mentions.
4. **Map:** building/spot directory, walking times.
5. **Profile:** schedule from a SIS screenshot, calendar/day view, mutual friends.
6. **Feed:** recaps with photo grids, photo of the week, campus unlock, off-campus picks.
7. **Move-out swap, jobs** — separate product areas in the prototype.
8. **Alumni community** — accounts carry over; an alumni-only space isn't built.
9. **On-device face check** on new profile photos (Apple Vision via a small native module).
10. **Android.** The code is cross-platform but only iOS and web are configured.

## Decisions made (change if you disagree)

- Students only at launch; offices use official org accounts; advisors not included.
- Task money: poster's card is **authorized** when posting and **captured** on confirm or
  auto-confirm (2 hours after proof). Rally takes **no fee** yet (`payments/index.ts` is where to add
  an `application_fee_amount` once you decide).
- Claimers don't need the check to do tasks; they need it to **cash out**. Running an org needs it.
- Name rules: any name you go by, first + last, change once every 60 days, change removes the check.
- Reports: 3 different people reporting a photo or name hides it until the person verifies.
- Dues and bookings don't move money in the app yet (see above).
- Reactions are five icons (like, love, funny, yes, no), not emoji, to match the rest of the app.
- Nobody is told which location groups they're in.
- Fonts: Outfit (headings) and Figtree (body) from Google Fonts, closest free match to the prototype.

## Matching the prototype (Dec 1)

The app is now checked against the prototype by rendering both side by side and measuring the prototype element by element.

Compared and matched: the four tabs (home, social, campus, profile), the tab bar (including the tuck-on-scroll pill with the + docking beside it), the event page, and the task and event composers.

Not yet compared this way: chat, org pages, task page, map, notifications, settings, the pin composer, and the smaller screens (deals, study, market, services, opportunities). They render correctly and share the same components, but nobody has laid them next to the prototype yet.

Known differences kept on purpose: campus keeps the + (the prototype shows a search button there), social keeps the story strip, and the profile week starts from today.
