// Design tokens carried over from the prototype. Light and dark palettes share keys.
import { useSyncExternalStore } from "react";
import { Appearance } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const light = {
  bg: "#faf6ee", card: "#fffdf6", paper: "#fffdf6", soft: "#F1E8DA", warm: "#F7F1E7",
  ink: "#4E4440", muted: "#8A6450", muted2: "#6E5A50", faint: "#806A5E",
  line: "#E2D6C4", div: "#F3E8E2", grey1: "#d8cbc2", grey3: "#EEE3D3",
  // pink is now the notification badge's rose, with cream on it. the old light pink is kept as pinkLight (and its
  // text colour as pinkLightInk) in case we want it back somewhere
  // pinkLight / pinkLightInk mirror pink for places that must stay the soft pink; roseDeep is the darker rose
  // (the colour dates are written in) we tried as the accent, kept in case
  pink: "#ffd5d8", pinkInk: "#9C3D52", roseInk: "#9A565C", rose: "#c8878b", roseSoft: "#c8878b", roseDeep: "#9A565C", pinkLight: "#ffd5d8", pinkLightInk: "#9C3D52",
  blue: "#C9E2E8", blueInk: "#46717B", butter: "#FFF0C4", butterInk: "#8A5A12",
  tan: "#EBD7C3", tanInk: "#94603B", sage: "#DCE5D2", lav: "#e3d9f3",
  // coral: the soft one is a default tile colour; alert is the faded terracotta every unread count and dot uses
  coral: "#F3B9A6", alert: "#C4614F",
  money: "#3d7480", danger: "#b0565c", map: "#3f4a5c",
  // the prototype's finer tokens
  tile: "#ffffff", stone: "#EEE1CF", sageInk: "#4F6B45", btnGray: "#5E5651", btnGrayFg: "#fffdf6", btnTan: "#B8875F",
  dimPink: "#f2dfdd", grey2: "#b8a99f", pinkTint: "#FFF1F2", tanTint: "#F7EEE4", blueTint: "#EBF3F5",
  glassLine: "rgba(255,255,255,0.75)", glass: "rgba(255,253,246,0.72)", ph: "#756E6A", press: "rgba(78,68,64,0.09)",
  scrim: "rgba(40,20,10,0.4)", scrimSoft: "rgba(40,20,10,0.25)",
  // edge: the beige outline on chips and choices you tap (the pinker `line` is for cards and dividers)
  // see-through bars and round buttons that sit on a photo: they turn with the theme so the text on them still reads
  edge: "#E2D6C4", glassBar: "rgba(255,250,240,0.82)", glassBarPress: "rgba(255,250,240,0.95)", glassBtn: "rgba(255,253,246,0.78)",
};
const dark: typeof light = {
  bg: "#211a16", card: "#30271f", paper: "#2d251e", soft: "#3a3029", warm: "#352c25",
  ink: "#F3EBE3", muted: "#B89F8E", muted2: "#A8968A", faint: "#9A8A80",
  line: "#4d4138", div: "#3e342c", grey1: "#4A413A", grey3: "#3c332c",
  pink: "#4D2D32", pinkInk: "#F4A9B6", roseInk: "#EDA3AA", rose: "#c8878b", roseSoft: "#c8878b", roseDeep: "#9A565C", pinkLight: "#4D2D32", pinkLightInk: "#F4A9B6",
  blue: "#22434A", blueInk: "#9ADCE8", butter: "#3D3220", butterInk: "#F2CF85",
  tan: "#45382e", tanInk: "#D9A67D", sage: "#2C3A28", lav: "#3b3346",
  coral: "#4E332B", alert: "#D0715F",
  money: "#8FCAD6", danger: "#EDA3AA", map: "#2b2f38",
  tile: "#3a3029", stone: "#3a3330", sageInk: "#B5D1A8", btnGray: "#D9D1C7", btnGrayFg: "#241F1B", btnTan: "#D9A67D",
  dimPink: "#4a3537", grey2: "#6b5f57", pinkTint: "#3a2a2c", tanTint: "#372d25", blueTint: "#23363a",
  glassLine: "rgba(255,255,255,0.07)", glass: "rgba(48,39,31,0.72)", ph: "#9a938f", press: "rgba(255,240,220,0.08)",
  scrim: "rgba(0,0,0,0.5)", scrimSoft: "rgba(0,0,0,0.35)",
  edge: "#4d4138", glassBar: "rgba(44,36,29,0.84)", glassBarPress: "rgba(44,36,29,0.96)", glassBtn: "rgba(44,36,29,0.8)",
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

/** What a name boils down to for picking its colour: "Maya Rivera" and "Maya R." are the same person, so they get
 *  the same key. The colour comes from the name alone (never an id), because some screens only know the name and
 *  the same person or org must look the same on every one of them. */
export function colorKey(name?: string | null): string {
  const w = (name ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").trim().split(/\s+/).filter(Boolean);
  if (!w.length) return "?";
  return w.length > 1 ? `${w[0]} ${w[w.length - 1][0]}` : w[0];
}
/** Pastel used for a tile when there's no photo, stable per name. */
export function pastelFor(seed: string, c: Colors): string {
  // two cool, three warm, none of them the page's own beige (a beige tile on a beige page reads as empty). pink is
  // back now that unread counts have their own colour
  const opts = [c.blue, c.sage, c.butter, c.pinkLight, c.coral];
  let h = 7;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return opts[(h >>> 3) % opts.length];
}

/** The soft sage-to-rose wash behind every tab's header (same in light and dark). */
export const heroGradient = ["#93BFB0", "#AFAFA3", "#D2A2A6"] as const;

/** Corner sizes. Everything with corners uses one of these four; circles and the round sliding switches are the
 *  only exceptions. sm: buttons, chips, inputs · md: rows and small cards · lg: cards · xl: sheets and big panels. */
export const rad = { sm: 8, md: 12, lg: 16, xl: 20 } as const;
export const radius = rad;

/** Text sizes. T snaps whatever it's given to the nearest of these, so the whole app stays on one scale. */
export const type = { micro: 9.5, tiny: 11, small: 12.5, body: 14, lead: 15.5, title: 18, head: 22, big: 28, hero: 36 } as const;
const SCALE = Object.values(type);
export function snap(size: number): number {
  if (size > 40) return size;   // the rare poster-size numeral
  let best = SCALE[0] as number;
  for (const s of SCALE) if (Math.abs(s - size) < Math.abs(best - size) - 0.001) best = s;
  return best;
}

/** Colours that are the same in light and dark: things drawn on photos, on the brand washes, or on a surface that
 *  is itself fixed (cream text on a dark button, the ink of a sticky note). Anything that should turn with the
 *  theme comes from useColors() instead. */
export const fx = {
  cream: "#fffdf6", creamWarm: "#fffbf2", paper: "#faf6ee", white: "#fff", black: "#000",
  ink: "#4E4440", inkDeep: "#3a302c", inkDark: "#3c3230", inkMid: "#5b4f4a", inkSoft: "#6b5d55", inkFaint: "#7a6d66", night: "#1c1410",
  shadow: "#28140a", shadowDeep: "#140e0a",
  rose: "#c8878b", roseDusk: "#c98e8e", pink: "#ffd5d8", pinkInk: "#9C3D52", blush: "#f3c9c6", red: "#9a3b33",
  blue: "#C9E2E8", sky: "#9CCBD4", slate: "#3f4a5c", green: "#4E9A6B",
  butter: "#FFF0C4", butterInk: "#8A5A12", gold: "#d9a441", tanInk: "#94603B",
  // the soft washes behind covers and headers
  washSlate: "#8E9AB8", washSage: "#8FA89A", washTan: "#B9A083", washRose: "#D2A2A6", washClay: "#c79a8f", washOlive: "#b9b38a", washStone: "#a9a58f",
  washLav: "#a7a0c0", washMint: "#9cb7a6", washSea: "#93BFB0", washMist: "#93afb5", washSkyBlue: "#8fc1e3", washTeal: "#8fb0b5",
} as const;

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
