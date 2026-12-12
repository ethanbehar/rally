import { Platform } from "react-native";
/** The new style's frosted card: cream, a touch see-through, blurring what's behind it (a map, a photo, the feed). */
export const frost = (card: string, alpha = "ED") => Platform.OS === "web"
  ? ({ backgroundColor: card + alpha, backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as object)
  : { backgroundColor: card };

/** The feed's card surface, the way Apple does it now: a flat colour (no gradients, which read as dated), lifted by a
 *  soft two-layer shadow, a tight one for the edge and a wide faint one for depth, and an outline so light the shadow
 *  does most of the work. The shadow is a box shadow, which always takes the card's rounded shape. (A drop-shadow
 *  filter drew square corners on iPhones: Safari works it out from the photo's layer, not the card. Dec 11.) Dark mode keeps its card colour. */
export const cardFill = (c: { card: string; bg: string }) => c.bg !== "#faf6ee"
  ? { backgroundColor: c.card, borderWidth: 1, borderColor: "rgba(255,240,220,0.08)" }
  : Platform.OS === "web"
    ? ({ backgroundColor: c.card, borderWidth: 1, borderColor: "rgba(78,68,64,0.06)", boxShadow: "0 1px 2px rgba(78,68,64,0.05), 0 5px 14px rgba(78,68,64,0.07)" } as object)
    : { backgroundColor: c.card, borderWidth: 1, borderColor: "rgba(78,68,64,0.06)", shadowColor: "#4E3A2E", shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } };

/** The polished button (Dec 11), the light-mode twin of the glass buttons on an event card's photo: a pane of frosted
 *  white with a bright rim, a hairline edge and a small soft shadow, instead of a flat beige block. */
export const polished = (c: { bg: string }) => c.bg !== "#faf6ee"
  ? { backgroundColor: "rgba(255,240,220,0.08)", borderWidth: 1, borderColor: "rgba(255,240,220,0.14)" }
  : Platform.OS === "web"
    ? ({ backgroundColor: "rgba(255,255,255,0.62)", borderWidth: 1, borderColor: "rgba(255,255,255,0.95)", boxShadow: "0 0 0 0.5px rgba(78,68,64,0.14), 0 2px 6px rgba(78,68,64,0.08), inset 0 1px 0 rgba(255,255,255,0.9)" } as object)
    : { backgroundColor: "#FFFDF8", borderWidth: 1, borderColor: "rgba(78,68,64,0.12)", shadowColor: "#4E3A2E", shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } };
/** A tappable surface's fill: the polished pane where it used to be flat beige (c.soft), otherwise the colour given
 *  (picked = ink, pressed = press, and so on). The 1px clear border keeps picked and unpicked the same size. (Dec 11) */
/** The polished dark button (Dec 11): the same ink colour with a faint bright rim, a soft highlight along the top
 *  edge and a small shadow, so it looks like a pressed pane rather than a flat brown block. */
export const polishedInk = (c: { bg: string; ink: string }) => c.bg !== "#faf6ee"
  ? (Platform.OS === "web"
    ? ({ backgroundColor: c.ink, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", boxShadow: "0 2px 8px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.6)" } as object)
    : { backgroundColor: c.ink, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)" })
  : Platform.OS === "web"
    ? ({ backgroundColor: c.ink, borderWidth: 1, borderColor: "rgba(255,255,255,0.10)", boxShadow: "0 0 0 0.5px rgba(40,30,25,0.35), 0 2px 6px rgba(40,30,25,0.16), 0 6px 14px rgba(40,30,25,0.10), inset 0 1px 0 rgba(255,255,255,0.16)" } as object)
    : { backgroundColor: c.ink, borderWidth: 1, borderColor: "rgba(255,255,255,0.10)", shadowColor: "#2A1E19", shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } };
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
export const softPane = (c: { bg: string; card: string }) => c.bg !== "#faf6ee"
  ? { backgroundColor: "rgba(255,240,220,0.08)", borderWidth: 1, borderColor: "rgba(255,240,220,0.12)" }
  : Platform.OS === "web"
    ? ({ backgroundColor: c.card, borderWidth: 1, borderColor: "rgba(78,68,64,0.08)", boxShadow: "0 1px 3px rgba(78,68,64,0.08)" } as object)
    : { backgroundColor: c.card, borderWidth: 1, borderColor: "rgba(78,68,64,0.08)", shadowColor: "#4E3A2E", shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } };

/** A light touch of the polish for a coloured shape that keeps its own fill (the swap button's pink, the home switch's
 *  denim pill): a soft bright rim, a faint highlight along the top and a small shadow. Less than polishedTone. */
export const softGloss = (c: { bg: string }) => c.bg !== "#faf6ee"
  ? { borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" }
  : Platform.OS === "web"
    ? ({ borderWidth: 1, borderColor: "rgba(255,255,255,0.55)", boxShadow: "0 1px 3px rgba(78,68,64,0.12), inset 0 1px 0 rgba(255,255,255,0.35)" } as object)
    : { borderWidth: 1, borderColor: "rgba(255,255,255,0.55)", shadowColor: "#4E3A2E", shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } };
