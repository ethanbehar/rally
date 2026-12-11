import { Platform } from "react-native";
/** The new style's frosted card: cream, a touch see-through, blurring what's behind it (a map, a photo, the feed). */
export const frost = (card: string, alpha = "ED") => Platform.OS === "web"
  ? ({ backgroundColor: card + alpha, backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as object)
  : { backgroundColor: card };

/** The feed's card colour (Dec 11): the soft grey-cream of the card on a task, a gentle top-to-bottom gradient, instead
 *  of plain white. Dark mode keeps its card colour. */
export const cardFill = (c: { card: string; bg: string }) => c.bg !== "#faf6ee"
  ? { backgroundColor: c.card }
  : Platform.OS === "web"
    ? ({ backgroundColor: "#F2F0EB", backgroundImage: "linear-gradient(180deg, #F6F4F0 0%, #EDEAE4 100%)" } as object)
    : { backgroundColor: "#F2F0EB" };
