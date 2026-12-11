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
  ? { backgroundColor: c.card, borderColor: "rgba(255,240,220,0.08)" }
  : Platform.OS === "web"
    ? ({ backgroundColor: c.card, borderColor: "rgba(78,68,64,0.06)", boxShadow: "0 1px 2px rgba(78,68,64,0.05), 0 5px 14px rgba(78,68,64,0.07)" } as object)
    : { backgroundColor: c.card, borderColor: "rgba(78,68,64,0.06)", shadowColor: "#4E4440", shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } };

/** The polished button (Dec 11), the light-mode twin of the glass buttons on an event card's photo: a pane of frosted
 *  white with a bright rim, a hairline edge and a small soft shadow, instead of a flat beige block. */
export const polished = (c: { bg: string }) => c.bg !== "#faf6ee"
  ? { backgroundColor: "rgba(255,240,220,0.08)", borderWidth: 1, borderColor: "rgba(255,240,220,0.14)" }
  : Platform.OS === "web"
    ? ({ backgroundColor: "rgba(255,255,255,0.62)", borderWidth: 1, borderColor: "rgba(255,255,255,0.95)", boxShadow: "0 0 0 0.5px rgba(78,68,64,0.14), 0 2px 6px rgba(78,68,64,0.08), inset 0 1px 0 rgba(255,255,255,0.9)" } as object)
    : { backgroundColor: "#FFFDF8", borderWidth: 1, borderColor: "rgba(78,68,64,0.12)", shadowColor: "#4E4440", shadowOpacity: 0.08, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } };
/** A tappable surface's fill: the polished pane where it used to be flat beige (c.soft), otherwise the colour given
 *  (picked = ink, pressed = press, and so on). The 1px clear border keeps picked and unpicked the same size. (Dec 11) */
export const pol = (c: { bg: string; soft: string }, bg: string) => bg === c.soft ? polished(c) : { backgroundColor: bg, borderWidth: 1, borderColor: "transparent" };

/** Safari on iPhone ignores rounded corners when it clips a photo (it skips the clip once the photo gets its own
 *  layer), so the photo's square corners poke out. A mask makes it clip properly. Put this next to overflow: hidden
 *  on anything round that holds a photo. (Dec 11) */
export const clip = (Platform.OS === "web" ? { WebkitMaskImage: "-webkit-radial-gradient(white, black)", isolation: "isolate" } : {}) as object;
