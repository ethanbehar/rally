// Design tokens carried over from the prototype. Light and dark palettes share keys.
import { useColorScheme } from "react-native";

const light = {
  bg: "#faf6ee", card: "#fffdf6", paper: "#fffdf6", soft: "#F1E8DA", warm: "#F7F1E7",
  ink: "#4E4440", muted: "#8A6450", muted2: "#6E5A50", faint: "#A08A7E",
  line: "#E5C9C2", div: "#F3E8E2", grey1: "#d8cbc2", grey3: "#EEE3D3",
  pink: "#ffd5d8", pinkInk: "#9C3D52", roseInk: "#9A565C", rose: "#c8878b",
  blue: "#b9f0f9", blueInk: "#46717B", butter: "#FFF0C4", butterInk: "#8A5A12",
  tan: "#EBD7C3", tanInk: "#94603B", sage: "#DCE5D2", lav: "#e3d9f3",
  money: "#6699a4", danger: "#b0565c", map: "#3f4a5c",
};
const dark: typeof light = {
  bg: "#211a16", card: "#30271f", paper: "#2d251e", soft: "#3a3029", warm: "#352c25",
  ink: "#F3EBE3", muted: "#B89F8E", muted2: "#A8968A", faint: "#7D6E65",
  line: "#5a4b40", div: "#3e342c", grey1: "#4A413A", grey3: "#3c332c",
  pink: "#4D2D32", pinkInk: "#F4A9B6", roseInk: "#EDA3AA", rose: "#c8878b",
  blue: "#22434A", blueInk: "#9ADCE8", butter: "#3D3220", butterInk: "#F2CF85",
  tan: "#45382e", tanInk: "#D9A67D", sage: "#2C3A28", lav: "#3b3346",
  money: "#8FCAD6", danger: "#EDA3AA", map: "#2b2f38",
};
export type Colors = typeof light;

export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}

export const fonts = {
  display: "Outfit_800ExtraBold",
  displayBold: "Outfit_700Bold",
  body: "Figtree_500Medium",
  bodyBold: "Figtree_700Bold",
  bodyBlack: "Figtree_800ExtraBold",
};

/** Pastel used for a tile when there's no photo, stable per name. */
export function pastelFor(seed: string, c: Colors): string {
  const opts = [c.pink, c.blue, c.butter, c.tan, c.sage, c.lav];
  let h = 7;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return opts[h % opts.length];
}

/** The soft sage-to-rose wash behind every tab's header (same in light and dark). */
export const heroGradient = ["#93BFB0", "#AFAFA3", "#D2A2A6"] as const;

export const radius = { sm: 9, md: 12, lg: 16, xl: 22 };
