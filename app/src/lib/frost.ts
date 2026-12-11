import { Platform } from "react-native";
/** The new style's frosted card: cream, a touch see-through, blurring what's behind it (a map, a photo, the feed). */
export const frost = (card: string, alpha = "ED") => Platform.OS === "web"
  ? ({ backgroundColor: card + alpha, backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as object)
  : { backgroundColor: card };

/** The feed's card colour: card white with an ever so slight fade toward the bottom (Dec 11: a stronger grey-cream
 *  gradient was too much). Dark mode keeps its card colour. */
export const cardFill = (c: { card: string; bg: string }) => c.bg !== "#faf6ee" || Platform.OS !== "web"
  ? { backgroundColor: c.card }
  : ({ backgroundColor: c.card, backgroundImage: "linear-gradient(180deg, #FFFEF9 0%, #FAF7F0 100%)" } as object);
