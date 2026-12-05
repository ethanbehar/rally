// Design tokens carried over from the prototype. Light and dark palettes share keys.
import { useSyncExternalStore } from "react";
import { Appearance } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const light = {
  bg: "#faf6ee", card: "#fffdf6", paper: "#fffdf6", soft: "#F1E8DA", warm: "#F7F1E7",
  ink: "#4E4440", muted: "#8A6450", muted2: "#6E5A50", faint: "#A08A7E",
  line: "#E5C9C2", div: "#F3E8E2", grey1: "#d8cbc2", grey3: "#EEE3D3",
  // pink is now the notification badge's rose, with cream on it. the old light pink is kept as pinkLight (and its
  // text colour as pinkLightInk) in case we want it back somewhere
  // pinkLight / pinkLightInk mirror pink for places that must stay the soft pink; roseDeep is the darker rose
  // (the colour dates are written in) we tried as the accent, kept in case
  pink: "#ffd5d8", pinkInk: "#9C3D52", roseInk: "#9A565C", rose: "#c8878b", roseSoft: "#c8878b", roseDeep: "#9A565C", pinkLight: "#ffd5d8", pinkLightInk: "#9C3D52",
  blue: "#b9f0f9", blueInk: "#46717B", butter: "#FFF0C4", butterInk: "#8A5A12",
  tan: "#EBD7C3", tanInk: "#94603B", sage: "#DCE5D2", lav: "#e3d9f3",
  money: "#6699a4", danger: "#b0565c", map: "#3f4a5c",
  // the prototype's finer tokens
  tile: "#ffffff", stone: "#EEE1CF", sageInk: "#4F6B45", btnGray: "#5E5651", btnGrayFg: "#fffdf6", btnTan: "#B8875F",
  dimPink: "#f2dfdd", grey2: "#b8a99f", pinkTint: "#FFF1F2", tanTint: "#F7EEE4", blueTint: "#EAF6F8",
  glassLine: "rgba(255,255,255,0.75)", glass: "rgba(255,253,246,0.72)", ph: "#8f8986", press: "rgba(78,68,64,0.09)",
  scrim: "rgba(40,20,10,0.4)", scrimSoft: "rgba(40,20,10,0.25)",
};
const dark: typeof light = {
  bg: "#211a16", card: "#30271f", paper: "#2d251e", soft: "#3a3029", warm: "#352c25",
  ink: "#F3EBE3", muted: "#B89F8E", muted2: "#A8968A", faint: "#7D6E65",
  line: "#5a4b40", div: "#3e342c", grey1: "#4A413A", grey3: "#3c332c",
  pink: "#4D2D32", pinkInk: "#F4A9B6", roseInk: "#EDA3AA", rose: "#c8878b", roseSoft: "#c8878b", roseDeep: "#9A565C", pinkLight: "#4D2D32", pinkLightInk: "#F4A9B6",
  blue: "#22434A", blueInk: "#9ADCE8", butter: "#3D3220", butterInk: "#F2CF85",
  tan: "#45382e", tanInk: "#D9A67D", sage: "#2C3A28", lav: "#3b3346",
  money: "#8FCAD6", danger: "#EDA3AA", map: "#2b2f38",
  tile: "#3a3029", stone: "#3a3330", sageInk: "#B5D1A8", btnGray: "#D9D1C7", btnGrayFg: "#241F1B", btnTan: "#D9A67D",
  dimPink: "#4a3537", grey2: "#6b5f57", pinkTint: "#3a2a2c", tanTint: "#372d25", blueTint: "#23363a",
  glassLine: "rgba(255,255,255,0.07)", glass: "rgba(48,39,31,0.72)", ph: "#7f7976", press: "rgba(255,240,220,0.08)",
  scrim: "rgba(0,0,0,0.5)", scrimSoft: "rgba(0,0,0,0.35)",
};
export type Colors = typeof light;

// Light by default, like the prototype. Dark or "match phone" only if the person picks it in settings.
// The page is first drawn in light (that is what the saved HTML contains), then switches once it wakes up,
// so a phone in dark mode never shows a half-light, half-dark screen.
export type ThemePref = "system" | "light" | "dark";
let pref: ThemePref = "light";
let awake = false;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
AsyncStorage.getItem("rally.theme").then((v) => { if (v === "system" || v === "dark" || v === "light") pref = v; }).catch(() => {}).finally(() => { awake = true; tell(); });
Appearance.addChangeListener(tell);
export function setThemePref(p: ThemePref) { pref = p; tell(); AsyncStorage.setItem("rally.theme", p).catch(() => {}); }
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function useThemePref(): ThemePref {
  return useSyncExternalStore(sub, () => pref, () => "light");
}
const resolved = (): "light" | "dark" => (!awake ? "light" : pref === "system" ? (Appearance.getColorScheme() === "dark" ? "dark" : "light") : pref);
export const isDark = () => resolved() === "dark";
export function useIsDark(): boolean { return useSyncExternalStore(sub, resolved, () => "light") === "dark"; }
export function useColors(): Colors {
  return useSyncExternalStore(sub, resolved, () => "light") === "dark" ? dark : light;
}

export const fonts = {
  // the prototype asks for 800 but only loads up to 700, so 700 is what it actually shows
  display: "Outfit_700Bold",
  displayBold: "Outfit_700Bold",
  body: "Figtree_500Medium",
  bodyRegular: "Figtree_400Regular",
  bodySemi: "Figtree_600SemiBold",
  bodyBold: "Figtree_700Bold",
  bodyBlack: "Figtree_700Bold",
};

/** Pastel used for a tile when there's no photo, stable per name. */
export function pastelFor(seed: string, c: Colors): string {
  const opts = [c.pinkLight, c.blue, c.butter, c.tan, c.sage, c.lav];   // the soft colours (pink here is the old light one)
  let h = 7;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return opts[h % opts.length];
}

/** The soft sage-to-rose wash behind every tab's header (same in light and dark). */
export const heroGradient = ["#93BFB0", "#AFAFA3", "#D2A2A6"] as const;

export const radius = { sm: 9, md: 12, lg: 16, xl: 22 };

/** Shadows, named for where the prototype uses them. */
export const shadow = {
  card: { shadowColor: "#4E4440", shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  lift: { shadowColor: "#28140a", shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  bar: { shadowColor: "#4E4440", shadowOpacity: 0.14, shadowRadius: 28, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  pill: { shadowColor: "#4E4440", shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  fab: { shadowColor: "#9C3D52", shadowOpacity: 0.32, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  toast: { shadowColor: "#28140a", shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
} as const;

/** The prototype's easing curves, as bezier points for Easing.bezier(...). */
export const ease = {
  slide: [0.2, 0.8, 0.3, 1] as const,      // tab indicator
  sheet: [0.16, 1, 0.3, 1] as const,       // sheets and pushed screens
  settle: [0.32, 0.72, 0, 1] as const,     // the + button
  pop: [0.3, 1.5, 0.5, 1] as const,        // small things popping in
};
