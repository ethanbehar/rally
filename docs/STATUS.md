# Status

Written at the end of the first conversion from the clickable prototype. Read this before picking
the project up (person or model).

## How it was checked

- **Database:** every migration applied to a real Postgres 16 with a stand-in for Supabase's auth
  schema, then `supabase/tests/10_flows.sql` runs the rules end to end: school-email sign-up and the
  App Store review exception, the name rules (60 days, rename removes the check), a full pickup task
  from post → hold → claim → steps → proof → confirm → balance, auto-confirm, payouts gated on
  verification, org creation gated on verification, officers-only channel, friends, DMs, blocking
  (profile hidden, messages refused), pins (ride ban, expiry), reports hiding a photo after 3 people,
  event capacity, public event page, account deletion. **All pass.**
- **App logic:** `npm test` covers the task step bar / labels and date/name formatting.
- **App screens:** type-checked against stand-in types for the libraries (packages couldn't be
  installed where this was written). They have **not been run yet**. Expect a round of small fixes on
  the first `npx expo run:ios` — wrong prop names on a library component, layout tweaks.

## Built

| Area | Screens / pieces |
|---|---|
| Sign-up | school email → 6-digit code; "staff or alumni?" explainer; App Store review account |
| Onboarding | name ("the name people know you by"), camera-first photo, class year, major; find friends (photo nudge after adding); join orgs; location ask ("always" explained) |
| Home | feed of events, open tasks, posts/news, event updates for things you saved; "still going?" check-ins; "something to do" (friends out + live pins); notifications bell |
| Events | detail with host bar, cover, save/going, who's going, capacity, comments, share link, post an update (host), report |
| Tasks | claim screen ("how it goes"), task chat with pinned progress card, step bar, system lines with times, proof photo, confirm & pay, dispute, back out, rating; live bar above the tabs; card held on post via Stripe, charged on confirm |
| Social | task chats with mini step bar, DMs, group and org channels, unread dots, new message picker, realtime chat in the regular Rally style with photos |
| Campus | search + events / orgs / tasks / people; start an org |
| Orgs | page with members + friends in it, join/leave/request, upcoming events, officers; creation with logo (required for official), verification gate |
| Pins | composer tab with map preview, drag-circle selector (food/hang/need/alert/lost & found), duration, photo; map with friends + pins, hide yourself, thanks/report |
| Profile | you tab (balance, orgs, preview), public profile (message, add friend, report reasons incl. not their photo / not their real name, block), settings (edit profile, name sheet, location mode, after-you-graduate email, notifications, legal, sign out, delete account) |
| Money | balance, history, cash out (standard/instant), Stripe Connect onboarding, verified check required |
| Verification | Stripe Identity: ID + selfie matched to the ID photo; webhook approves and clears report flags |
| Website | landing page, public event pages with link previews, privacy, terms, support, universal links file, Vercel config |
| Push | tokens saved after first meaningful action; every notification row is pushed; taps deep-link |

## Not built yet (from the prototype)

Roughly in the order I'd do them:

1. **Moderation screen** for you: open reports, hide content, suspend accounts, approve pending orgs
   (orgs are created `pending`; flip `status` to `active` in the table editor for now).
2. **Org tools:** roles & titles UI, invite/approve members, dues and club money, attendance check-ins,
   recruitment, meeting notes, handoff binder, officer-only channel management.
3. **Chat extras:** replies, reactions, unsend, mentions, polls, sharing events into chats, group editor.
4. **Map extras:** groups you share with (location mode `groups`), spots/buildings, walking times.
5. **Profile extras:** schedule from SIS screenshot, calendar/day view, mutuals, preferred name with dates.
6. **Feed extras:** recaps with photo grids, photo of the week, campus unlock, off-campus picks,
   openings/bookings (services), house points for Greek life, quick ratings after events, interests card.
7. **Bookings/services, move-out swap, jobs** — separate product areas in the prototype.
8. **Alumni space** — accounts keep working with `personal_email`, but moving sign-in to that email
   when the school one expires needs an admin step (Supabase `auth.admin.updateUserById`) and the
   alumni community itself isn't built.
9. **On-device face check** on new profile photos (Apple Vision via a small native module).

## Decisions made (change if you disagree)

- Students only at launch; offices use official org accounts; advisors not included.
- Task money: poster's card is **authorized** when posting and **captured** on confirm or
  auto-confirm (2 hours after proof). Rally takes **no fee** yet (`payments/index.ts` is where to add
  an `application_fee_amount` once you decide).
- Claimers don't need the check to do tasks; they need it to **cash out**. Running an org needs it.
- Name rules: any name you go by, first + last, change once every 60 days, change removes the check.
- Reports: 3 different people reporting a photo or name hides it until the person verifies.
- Fonts: Outfit (headings) and Figtree (body) from Google Fonts, closest free match to the prototype.
