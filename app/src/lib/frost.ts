import { Platform } from "react-native";
/** The new style's frosted card: cream, a touch see-through, blurring what's behind it (a map, a photo, the feed). */
export const frost = (card: string, alpha = "ED") => Platform.OS === "web"
  ? ({ backgroundColor: card + alpha, backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as object)
  : { backgroundColor: card };

/** The feed's card surface, the way Apple does it now: a flat colour (no gradients, which read as dated), lifted by a
 *  soft two-layer shadow, a tight one for the edge and a wide faint one for depth, and an outline so light the shadow
 *  does most of the work. The shadow is a drop-shadow filter, which follows the card's rounded shape exactly (a box
 *  shadow showed square corners on iPhones on cards that clip their photo). Dark mode keeps its card colour. */
export const cardFill = (c: { card: string; bg: string }) => c.bg !== "#faf6ee"
  ? { backgroundColor: c.card, borderColor: "rgba(255,240,220,0.08)" }
  : Platform.OS === "web"
    ? ({ backgroundColor: c.card, borderColor: "rgba(78,68,64,0.06)", filter: "drop-shadow(0 1px 1px rgba(78,68,64,0.05)) drop-shadow(0 5px 12px rgba(78,68,64,0.07))" } as object)
    : { backgroundColor: c.card, borderColor: "rgba(78,68,64,0.06)", shadowColor: "#4E4440", shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } };
