import { Platform } from "react-native";
/** The new style's frosted card: cream, a touch see-through, blurring what's behind it (a map, a photo, the feed). */
export const frost = (card: string, alpha = "ED") => Platform.OS === "web"
  ? ({ backgroundColor: card + alpha, backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as object)
  : { backgroundColor: card };

/** The feed's card surface, the way Apple does it now: a flat colour (no gradients, which read as dated), lifted by a
 *  soft two-layer shadow, a tight one for the edge and a wide faint one for depth. Dark mode keeps its card colour. */
export const cardFill = (c: { card: string; bg: string }) => c.bg !== "#faf6ee"
  ? { backgroundColor: c.card }
  : Platform.OS === "web"
    ? ({ backgroundColor: c.card, boxShadow: "0 1px 2px rgba(78,68,64,0.05), 0 6px 20px rgba(78,68,64,0.06)" } as object)
    : { backgroundColor: c.card, shadowColor: "#4E4440", shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } };
