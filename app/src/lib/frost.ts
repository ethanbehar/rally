import { Platform } from "react-native";
/** The new style's frosted card: cream, a touch see-through, blurring what's behind it (a map, a photo, the feed). */
export const frost = (card: string, alpha = "ED") => Platform.OS === "web"
  ? ({ backgroundColor: card + alpha, backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as object)
  : { backgroundColor: card };

/** The feed's card colour: plain card white (Dec 11: a grey-cream gradient was tried and taken back as too much). */
export const cardFill = (c: { card: string; bg: string }) => ({ backgroundColor: c.card });
