# Rally's look: the rules

The one place to check before styling anything. "Make it more polished" means **apply these rules**, not invent a new
look. If something on screen doesn't follow them, it's the thing to fix. (Written Dec 11, 2026, with Ethan.)

The palette board with every old shade and what it became: the design canvas "Rally denim and wheat palette"
(https://claude.ai/artifact/LtaNvf5kJXtHMrsBkfPZCC).

## 1. Colors: every color has one job

Use the theme tokens (`useColors()` → `c.*`). Never type a new hex: if a shade seems missing, one of these covers it.

| Token | Hex (light) | Job |
|---|---|---|
| `c.bg` | #FAF6EE | the cream page background |
| `c.card` | #FFFDF6 | cards and sheets |
| `c.ink` (saddle) | #4E3A2E | text, the dark buttons, the neutral default |
| `c.muted2`, `c.muted` | #6E5A50, #8A6450 | secondary text |
| `c.wheat` + `c.wheatInk` | #D89D3F + #3A2A1C | **happening now**: trending, daily drop, "in 20 min", streaks, live |
| `c.wheatSoft` | #F6E7CC | soft wheat background |
| `c.denim` | #566A7C | **people, campus and money**: amounts, links, the selected switch, the active tab, plans |
| `c.denimSoft` | #E3E9EF | soft denim background |
| `c.oxblood` (also `pinkInk`, `alert`, `roseInk`) | #722C47 | **what matters**: badges and counts, shoutouts, official, errors |
| `c.oxbloodSoft` (also `pink`) | #F3E3EA | soft oxblood background |
| `c.rose` | #C2737B | **making things**: the + button and the posting sheet (events, tasks, posts) |
| `fx.slate` / `c.map` | #3F4A5C | the dark map and task-card background |
| `honey` | #E5B472 | the duck's beak only |

Rules:
- **Wheat is always a fill** with `c.wheatInk` words on it. Never wheat text, never cream on wheat (it fails contrast).
- Denim, oxblood and saddle are dark enough to be text on cream and on their soft tints.
- A screen picks its accent by what it's about. Posting something is rose; making plans with people is denim (the
  composer's plan tab turns denim). Everything neutral stays saddle.
- Dark mode has its own values for the same tokens; always go through the token.

## 2. Surfaces

- **Page:** cream `c.bg`.
- **Cards:** flat `c.card` via `cardFill(c)` (src/lib/frost.ts): a very faint outline plus a soft shadow. No
  gradients on cards, no colored frames, no grey wash. Photo cards drop the outline (`borderWidth: 0`).
- **Popups and sheets:** the frosted cream `glassCard` (`Sheet`, `SheetScreen` in ui.tsx). No colored bands or waves
  across the top: tab rows sit on a polished glass pane with the faintest tint of the screen's accent (the composer).
- **Radius:** `rad.sm` 8 for chips and small buttons, `rad.md` 12 for cards and buttons, `rad.lg` 16 for big panels.
- Shadows always follow the rounded corners: `boxShadow`, never a `drop-shadow` filter (square on iPhone).
- A rounded box that clips a photo also gets `...clip` (frost.ts), or Safari shows the photo's square corners.

## 3. Buttons: two styles, nothing else

1. **On a photo: glass.** `glassBtn` (frost.ts) or `GLASS` (FeedCards): see-through cream, light rim, blur, cream
   words and icons. Picked or going: the pink glass `rgba(245,184,189,0.55)`. Every button on any picture uses this.
2. **Everywhere else: polished.**
   - light: `polished(c)`, a white pane with a bright rim, hairline plus soft shadow, and a highlight along the top
   - dark: `polishedInk(c)` (saddle), or `polishedTone(c, c.denim)` for denim
   - for a background that switches (picked, pressed), use `pol(c, bg)`: it returns the polished pane for `c.soft` and
     the dark one for `c.ink`
   - `Button` kinds: `ink` (dark), `soft`/`outline` (light: both are polished now), `denim`

Never: flat beige buttons, see-through outlined buttons, flat brown blocks. Picked chips are polished dark
(`on ? polishedInk(c) : polished(c)`) and stay the same size when picked.

Every button gets an icon, matched to its neighbours: 13–15 px icon, `gap: 6`, `paddingHorizontal: 12`, height 36
(feed) or 42–48 (sheets). Icons stay visually the same size: a "full-square" icon like the raised hand goes 2 px
smaller. Don't repeat a number the card already shows big (the claim button says "claim", not "claim · $20").

## 3b. Fields (text boxes)

- Rounded rectangles, never pills: `rad.md` for fields, `rad.lg` for the big message and comment bars.
- Same polished pane as the light buttons (`...polished(c)`): white, bright rim, soft shadow. `Field` (ui.tsx), the
  chat bar, the comment bar and search boxes all use it. Search over a photo or banner uses the frosted glass box.
- Round is only for avatars, the send button and other icon-only buttons.

## 4. Tags and small labels

- Pills: height 24–26, `rad.sm`, black weight, 12–13 px.
- On a photo: `GlassTag` (cream). Happening now: wheat fill with wheatInk. Post types (shoutout, fundraiser, for
  sale): on the **right end of the author line** (Author's `end`), never stacked above it.
- Counts and seats: "6 spots left" only when 10 or fewer are left, else "12 going"; full is "full · 3 on the waitlist".

## 5. Type and words

- Titles: Outfit bold (`weight="display"`); body: Figtree. `T` snaps sizes to the app's scale.
- Copy is lower case, short and plain ("you're all caught up", "see all ›"). No emoji in the interface.

## 6. Pictures

- Real photos of real people and things.
- Default profile pictures: initials on one of the soft tints (soft denim, soft wheat, soft oxblood, tan) with that
  family's dark ink. A group chat without its own picture: its members' faces on a glassy soft-denim circle
  (`GroupAvatar`).
- Map task tiles: denim with a cream $ (favours: soft denim with a denim handshake).
- Illustrations are the duck's doodle style: brown outlines, soft pastels, paper grain. The duck shows up in
  scenes (banners: tools/banners/) and stickers.
- No placeholder art, no stock gradients.

## Before calling something "polished"

- Only theme tokens, with each color doing its job.
- Cards are flat cream with the soft shadow; popups are frosted cream.
- Buttons are glass on photos, polished everywhere else, each with an icon.
- Tags sit where section 4 says.

## 7. Shared pieces (use these, don't rebuild them)

- `Tag` (src/components/Tag.tsx): every small label. `tone`: now (wheat), people (denim), matters (oxblood), neutral,
  glass, light (on photos). Same size everywhere. `GlassTag`, `TrendTag` are just Tags.
- `Button` (ui.tsx) kinds ink / soft / denim; `polished(c)`, `polishedInk(c)`, `polishedTone(c, color)`, `pol(c, bg)`,
  `glassBtn`, `cardFill(c)`, `clip` (frost.ts).
- Toggled on (saved, picked, selected) on a light background: the dark polished button with cream words. The one
  exception is right next to the screen's main dark button (the event page's "i'm going"): there "saved" is a filled
  icon. No pastel fills for "on".

### One look per kind of thing (Dec 22)

If two things are the same kind of thing (two channel rows, two cards in the today row, two hold menus), they are drawn
by the same component with the same tokens. Do not give one of them its own colour, line weight or size. When a new
case does not fit, change the shared piece for all of them. Shared pieces added since this list was written:

- `ChanIcon`: the icon at the start of every channel row (chat, board, class space). Selected or unread is `muted2`, otherwise `muted`, 16px, stroke 2.
- `TodayCard`: every card in home's today row, wide or square (`SQ`); a card that draws itself uses `useTodaySquare()`.
- `LiftMenu`: every press-and-hold menu, icon first; holds are 200ms everywhere.
- `Whiteboard`, `DropCard`: the daily drop's board and a person's answer card.
- `finds()` and `nameAmong()` in `lib/format.ts`: one search rule and one rule for what to call someone in a list.
- Tab bar: the selected tab is `tanInk`, the rest `muted`.

## 9. Switches, presses and holds (Dec 11)

- **Switches:** `PillSwitch` (ui.tsx) only. It springs and follows your finger. The home feed's for you / my orgs is
  `round flat` (a flat denim pill that fills its half). Tabs with an underline use `Segmented look="tabs"` (it glides).
- **Pressing:** buttons fade to `opacity: 0.8`; things that shrink go to `scale: 0.96`; rows darken to `c.press`. Never
  `c.warm` for pressed (it's the page colour, so nothing shows).
- **Holding:** anything with a menu opens it on press-and-hold (380 ms), and so does everything inside it. Feed cards
  pass `onMenu` down through `CardHold`. On home, a post's menu is `LiftMenu`: the post lifts to the middle over a
  blurred page with a rounded action list under it (iPhone style); the three dots open the same thing.
- **Done screens:** finishing a multi-step thing (posting, scheduling, listing, sending in, making a plan) ends on
  `showDone()`, not a toast. One-tap things keep toasts.
- **Picked:** `picked(c, on)` from frost.ts: light polished off, dark polished on, cream words on.
- **Quiet round buttons** on a header (plan, swap): `softPane(c)`, not the full polish.
- **Taps feel instant:** change the cache first, then save, and roll back on error (`patchCache`, `useSoon`,
  `api.updateMe` does it for you).
- **Map markers:** no outline; a cream ring only when focused.

## 10. Words (Dec 20)
- Helper text is one short line a person can read in two seconds. If it needs a second sentence, the screen is doing
  too much; fix the screen.
- "rally" is always lowercase, including in phone permission pop-ups and the app name.
- Small tags on tiles use the shared `Tag` (cream text on `roseDusk` or `wheat` is too faint to read).

## 11. Matte, not glass (Dec 20)
- Controls are flat: a plain fill, a hairline or no edge, and one small soft shadow. No bright white rims, no inner
  highlights, no see-through panes, no gradients on buttons. The tokens in `src/lib/frost.ts` (`polished`,
  `polishedInk`, `polishedTone`, `softGloss`, `matte`) all mean this now; use them, don't hand-roll shine.
- Sliders look like an iPhone's segmented control: a `c.soft` track and a card-coloured (or toned) thumb with `matte`.
- Buttons on a photo are the one exception (`glassBtn`): they need the blur to stay readable.
- A filled rose button that carries words uses `c.roseFill` (cream on plain `c.rose` is too faint to read). Plain
  `c.rose` is for icon-only buttons like the +.
- Buttons are 44 tall (36 small). Don't hand-build taller ones; the post bar's 48 is the only exception.
- Things that arrive on their own (an invite, a spot opening) come as a `TopBanner` from the top, never a sheet over
  the page. Sheets are for things the person opened. Menus are one list; heavier actions sit under a thicker rule.

## 12. Listing details (Dec 20)
- Anything you opened to read (a sheet, a page): one detail per line, icon on the left edge, so the eye runs straight
  down. Order: when, where, how long / price.
- Feed cards keep one short inline line (two or three items at most); stacking there makes every card taller.
- Side by side only for things that are one thought: a title with its price, a start and end time.

## 13. Voices in the feed (Dec 20)
- A flyer is loud, a person is quiet. Events and org announcements keep the big display type. Anything a person says
  (a task, their own post) uses body type at 17 bold, so it reads like them talking, not a headline.
- Everything in the feed is a card, including a person's text-only post (flat text posts were tried for an hour on
  Dec 20 and dropped: mixed boxed and unboxed looked inconsistent).
- Cards stay inset (not edge to edge). Going full width was considered and left: the inset is part of what makes rally
  look like rally, and the flat text posts already give the feed the quick, plain scroll.
- The daily drop card shows who answered as faces and a count, and the time left as a clock and a number. No sentences.
- An unanswered daily drop asks to be tapped: a `wheatSoft` wash, the question centred, and the answers as big white
  pills right under it (stacked for this-or-that). Once answered it goes back to a plain card. One card at a time may
  dress up like this; everything else in the feed stays plain.

## 14. Shadows, edges, and the hand-made bits (Dec 20, later)
- **One rule for shadows:** nothing that sits in the page casts one. Cards, buttons, chips and sliders are a flat fill
  and, when light, a hairline (`cardFill`, `polished`, `polishedInk` in frost.ts). Only things floating over the page
  keep a shadow: the tab bar, the + button, sheets, the top banner, menus.
- **Panels are solid cream** (`glassCard` no longer blurs or shows through).
- **Hand-made touches, used sparingly:** two bits of tape hold the home panel onto the photo (instead of a neat grab
  capsule); daily drop answers are sticky notes in four soft colours, a hair crooked (`DropNote`, `NoteWall`). When
  something feels too polished, reach for one of these (tape, a note, a tilt), not more gloss.
- **Edges fade:** a row or rail that scrolls off the screen uses `fadeEdge()` so it isn't sliced by the edge.
- **Message rows** are 56 tall with a 40 face. Recent searches are up to five chips, not rows.
- **The week's photo or drawing is its own card** under the daily drop, never inside it. A drawing week takes the slot
  when one is open; otherwise photo of the week.
- **Things from rally sent into a chat are cards** (event, task, post) with details one per line, never bare links.

## 15. Motion and holds (Dec 20, later)
- **Nothing jumps.** Something that appears uses `<Appear>`; a row that can change place uses `<Flip id=…>` (both in
  src/components/Motion.tsx). Under 300ms, a few pixels, no bounce. Done so far: chat rows, "send to friends" rows,
  the posting-as menu. Every new list or menu should use them; older ones get converted as they're touched.
- **Press and hold lifts the thing** (`LiftMenu`): it grows out of where you pressed, sits in the middle with its
  actions in one list under it, can be nudged around, and goes back if you pull it down or tap outside. Done: home
  posts and chats. Still bottom sheets, to convert: a message inside a chat, org channels, comments, map pins.
  Anything that needs typing (a folder name) stays a small sheet opened from the menu.

## Composer (Dec 24)

- Every tab starts with the same row: who it's from (left), who sees it (right, a soft pill).
- One chip: soft beige, no border, when off; espresso fill with cream words when picked. No underlined or outlined choices.
- The pink pill is only for an event's cover photo.

### Composer rows (Dec 24, later)

- Every optional thing in the composer is a `ValueRow`: its name on the left, what it's set to on the right, a hairline under it. Starts, ends, where, repeats, a task's when, a plan's when / where / spot limit all use it.
- The hairline under rows is back (Ethan asked). No titles over inputs ("where", "perks at the door"): the row's own name is the title.
- A row that needs typing opens its field under itself. No helper sentences under rows.
- The details box says "add details" and nothing else.
- Audience pill reads "campus" on every tab; its popup is the plain list with a tick.
