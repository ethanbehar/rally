# Features and milestones (a plan, not built yet)

Written Dec 24 from a conversation with Ethan. Today only the daily drop is gated (15 people active in a week).
Everything below "always on" is a proposal for what else to hold back until a campus is big enough.

## The rule

- Gate a feature only if it is bad when empty.
- Never gate what the first users and clubs need.
- A full-screen moment happens only on an unlock. Ordinary app updates stay a small card.
- Nobody is ever asked to invite people.
- The rally team can switch any feature on early at a school (the admin milestones panel already does this).

## How it is counted

- members: students signed up at the school
- active: people who opened rally in the last 7 days
- supply: enough people offering the thing (pages, listings)

## Always on, from the first person

- events
  - the feed, event pages, saving and going
  - sign-ups, check-in, tickets
- clubs
  - club pages and the directory
  - club chat and announcements
  - the officer workspace
- posting
  - posts, shoutouts, polls
- friends
  - messages and group chats
  - plans
- campus
  - deals
  - housing
  - classes from local businesses
  - the wall (Ethan, Dec 24: open from the start, so everyone fills it in and you can see the campus growing)
  - talent and help (Ethan, Dec 24: he is asking people to set up pages and listings by hand before launch, so they won't be empty)
- you
  - profile, calendar

## Unlocks, in order

1. **daily drop** · 15 active (built)
   - the daily question
   - photo of the week
2. **your people** · 30 members
   - interest chats
   - class pinboards
3. **tasks** · 100 members and 40 active
   - post a task, take a task, get paid
4. **the whole campus** · 250 members
   - traditions
   - quests and the egg hunt
   - the semester recap
   - find people

## Milestones that only celebrate (no feature)

- 10 members
- 500 members
- 1,000 members

## What the full-screen moment shows

- one line: "[school] just unlocked [feature]"
- one line on what it is
- one button that opens it
- one tap anywhere to close
- shown once per person

## Where the next unlock shows

- one quiet line on the you tab ("next: tasks")
- no number of people left, no banner, no invite button

## Open questions

- Should a locked feature be hidden completely, or shown greyed out?
- Should RPI and NYU start with everything on, since the team is seeding them by hand?
- Are 30 / 50 / 100 / 250 right for a school RPI's size? NYU is about seven times larger.

## Seeing the campus grow (built Dec 24)

- a "this week at [school]" card on home
  - new people, new orgs, new events in the last seven days
  - a couple of first names
  - once a week, only when someone or some org is new
  - stops once a school passes 500 people
- new orgs already get their own post in the feed
- hitting a member milestone already shows a card

## The three buttons at the top of home (Ethan, Dec 24: plan only, not built)

- Yes: they arrive one at a time, each right after its unlock is announced, so the header grows with the campus.
  - make a plan: there from the start (it only needs your own friends)
  - photo of the week: with "your people" at 30 members (it needs enough people to send photos and vote)
  - the third button (the box): with "tasks" at 100 members
- Until a button arrives its place is empty, not greyed out.

## Built (Dec 24)

- Steps, in order: daily drop (15 active in a week), your people (30 members), tasks (100 members), the whole campus (250 members). The "40 active" second condition for tasks was dropped: one number per step.
- Where it lives: `school_milestones` rows `people`, `tasks`, `campus` (migration 337), `my_unlocks()`, `app/src/hooks/unlocks.ts` (`useUnlocks().on(key)`, and the one list of what each step turns on), `app/src/components/Unlocks.tsx`.
- Locked things are hidden, not greyed out. A link straight to a locked page shows a short "isn't on yet" page.
- The sample campus has everything (hidden schools are immune). RPI and NYU are counted like any school.
- The team can turn a step on early for a school: admin → milestones (unchanged).
- The moment: full screen, one colour per step, shown once per person, only for something that turned on after they joined and within the last two weeks. `/unlocked?k=people|tasks|campus|drop` replays any of them.
- The "next" line is on the you tab and opens the whole path. No head counts, nothing to invite with.
- What each step hides until it's on:
  - drop: the photo of the week button at the top of home (the daily drop itself was already gated)
  - people: interest chats, the class chat and class board (incoming students keep theirs)
  - tasks: the task tab in the composer, tasks in the feed, the task cards page, the move-out swap button; the server refuses a new task too
  - campus: traditions, quests and challenges, the egg hunt, the semester recap, the people tile on campus
- Not gated on the server apart from tasks: the rest is hidden in the app only.
