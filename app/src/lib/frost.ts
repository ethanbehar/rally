import { isDark } from "@/lib/isDark";
import { Platform } from "react-native";
/** The new style's frosted card: cream, a touch see-through, blurring what's behind it (a map, a photo, the feed). */
export const frost = (card: string, alpha = "ED") => Platform.OS === "web"
  ? ({ backgroundColor: card + alpha, backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as object)
  : { backgroundColor: card };

/** NO SHADOW SINCE DEC 20: one rule for the whole feed, nothing casts a shadow; a card is a flat fill with a hairline.
 *  (Before: a soft two-layer shadow. Ethan wanted it consistent with the flat text posts, and flatter overall.)
 *  The older note: the feed's card surface, the way Apple does it now: a flat colour (no gradients, which read as dated), lifted by a
 *  soft two-layer shadow, a tight one for the edge and a wide faint one for depth, and an outline so light the shadow
 *  does most of the work. The shadow is a box shadow, which always takes the card's rounded shape. (A drop-shadow
 *  filter drew square corners on iPhones: Safari works it out from the photo's layer, not the card. Dec 11.) Dark mode keeps its card colour. */
export const cardFill = (c: { card: string; bg: string }) => (isDark(c.bg)
  ? { backgroundColor: c.card, borderWidth: 1, borderColor: "rgba(255,240,220,0.08)" }
  : { backgroundColor: c.card, borderWidth: 1, borderColor: "rgba(78,68,64,0.09)" }) as object;

/** NO SHADOWS EITHER (Dec 20, later the same day): one rule. Nothing that sits IN the page casts a shadow: cards,
 *  buttons, chips, sliders are a flat fill and, when they're light, a hairline. Only things that float OVER the page
 *  keep one, because they need to separate from what scrolls under them: the tab bar, the + button, sheets, the top
 *  banner, menus.
 *
 *  MATTE SINCE DEC 20. Ethan found the glass look (bright white rims, top highlights, see-through panes) too glossy
 *  everywhere it showed: the home switch, the post menu's tabs, the post button. The names below are kept so every
 *  screen picked up the change at once, but they now mean: a flat fill, a hairline or no edge, and one small soft
 *  shadow. No rims, no inner highlights, no see-through. Don't add shine back; see docs/DESIGN.md §11.
 *  (Buttons that sit on a photo still use glassBtn: they need the blur to stay readable.)
 *
 *  The light button (was "polished", Dec 11), the light-mode twin of the glass buttons on an event card's photo: a pane of frosted
 *  white with a bright rim, a hairline edge and a small soft shadow, instead of a flat beige block. */
export const polished = (c: { bg: string }) => (isDark(c.bg)
  ? { backgroundColor: "rgba(255,240,220,0.08)", borderWidth: 1, borderColor: "rgba(255,240,220,0.12)" }
  : { backgroundColor: "#FFFDF6", borderWidth: 1, borderColor: "rgba(78,68,64,0.13)" }) as object;
/** A tappable surface's fill: the polished pane where it used to be flat beige (c.soft), otherwise the colour given
 *  (picked = ink, pressed = press, and so on). The 1px clear border keeps picked and unpicked the same size. (Dec 11) */
/** The polished dark button (Dec 11): the same ink colour with a faint bright rim, a soft highlight along the top
 *  edge and a small shadow, so it looks like a pressed pane rather than a flat brown block. */
export const polishedInk = (c: { bg: string; ink: string }) => (isDark(c.bg)
  ? { backgroundColor: c.ink, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }
  : { backgroundColor: c.ink, borderWidth: 1, borderColor: "transparent" }) as object;
export const pol = (c: { bg: string; soft: string; ink?: string }, bg: string) => bg === c.soft ? polished(c) : c.ink && bg === c.ink ? polishedInk(c as { bg: string; ink: string }) : { backgroundColor: bg, borderWidth: 1, borderColor: "transparent" };

/** Safari on iPhone ignores rounded corners when it clips a photo (it skips the clip once the photo gets its own
 *  layer), so the photo's square corners poke out. A mask makes it clip properly. Put this next to overflow: hidden
 *  on anything round that holds a photo. (Dec 11) */
export const clip = (Platform.OS === "web" ? { WebkitMaskImage: "-webkit-radial-gradient(white, black)", isolation: "isolate" } : {}) as object;

/** A button sitting on a photo: the frosted glass from the event image cards (see-through cream, light rim, blur).
 *  Every button on a picture uses this, so they all match (Dec 11). */
export const glassBtn = { backgroundColor: "rgba(255,253,246,0.18)", borderWidth: 1, borderColor: "rgba(255,253,246,0.34)", ...(Platform.OS === "web" ? ({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } as object) : {}) } as object;

/** The polished dark button in another colour (denim for plans and people, Dec 11): the same rim, highlight and shadow. */
export const polishedTone = (c: { bg: string; ink: string }, color: string) => ({ ...(polishedInk(c) as object), backgroundColor: color }) as object;

/** The one rule for anything you pick or press (chips, choices, tiles, rows): light polished when off, dark polished
 *  when on (or the screen's tone, e.g. denim on the plan tab). Words on the "on" state are cream (`c.bg`). */
export const picked = (c: { bg: string; ink: string }, on: boolean, tone?: string) => (on ? (tone ? polishedTone(c, tone) : polishedInk(c)) : polished(c)) as object;

/** The quiet version of the polished pane, for the small round buttons on the home header (plan, swap): solid cream,
 *  a hairline and a soft shadow, no bright rim or top highlight. (Dec 11: the full polish read too glossy there.) */
export const softPane = (c: { bg: string; card: string }) => (isDark(c.bg)
  ? { backgroundColor: "rgba(255,240,220,0.08)", borderWidth: 1, borderColor: "rgba(255,240,220,0.12)" }
  : { backgroundColor: c.card, borderWidth: 1, borderColor: "rgba(78,68,64,0.13)" }) as object;

/** A light touch of the polish for a coloured shape that keeps its own fill (the swap button's pink, the home switch's
 *  denim pill): a soft bright rim, a faint highlight along the top and a small shadow. Less than polishedTone. */
export const softGloss = (c: { bg: string }) => (isDark(c.bg)
  ? { borderWidth: 1, borderColor: "rgba(255,255,255,0.10)" }
  : { borderWidth: 1, borderColor: "transparent" }) as object;

/** No shine at all: a flat fill with the faintest drop shadow so it still reads as the thing that slides. For the
 *  picked side of the home feed's for you / my orgs switch, which read too glossy with any rim or highlight. (Dec 20) */
export const matte = {} as object;

/** A row or column that scrolls off the edge fades out there instead of being sliced by the screen, so it's clear
 *  there's more (the interest chips on social, the orgs rail). Put it on the scroller itself. Web only: it's a mask.
 *  `edges`: which sides fade. (Dec 20) */
export const fadeEdge = (edges: "right" | "x" | "y" | "top" | "bottom", px = 26) => {
  if (Platform.OS !== "web") return {} as object;
  const g = edges === "right" ? `linear-gradient(to right, #000 calc(100% - ${px}px), transparent)`
    : edges === "x" ? `linear-gradient(to right, transparent, #000 ${px}px, #000 calc(100% - ${px}px), transparent)`
    : edges === "top" ? `linear-gradient(to bottom, transparent, #000 ${px}px)`
    : edges === "bottom" ? `linear-gradient(to bottom, #000 calc(100% - ${px}px), transparent)`
    : `linear-gradient(to bottom, transparent, #000 ${px}px, #000 calc(100% - ${px}px), transparent)`;
  return { maskImage: g, WebkitMaskImage: g } as object;
};
