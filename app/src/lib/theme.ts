// Design tokens carried over from the prototype. Light and dark palettes share keys.
import { createContext, useContext, useSyncExternalStore } from "react";
import { Appearance } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const lightPalette = {
  bg: "#faf6ee", card: "#fffdf6", paper: "#fffdf6", soft: "#F1E8DA", warm: "#FAF6EE",
  ink: "#4E3A2E", muted: "#845F4B", muted2: "#6E5A50", faint: "#806A5E",
  line: "#E5C9C2", div: "#F1E8DA", grey1: "#d8cbc2", grey3: "#F1E8DA",
  // pink is now the notification badge's rose, with cream on it. the old light pink is kept as pinkLight (and its
  // text colour as pinkLightInk) in case we want it back somewhere
  // pinkLight / pinkLightInk mirror pink for places that must stay the soft pink; roseDeep is the darker rose
  // (the colour dates are written in) we tried as the accent, kept in case
  pink: "#F3E3EA", pinkInk: "#722C47", roseInk: "#722C47", rose: "#C2737B", roseFill: "#A85A64", roseSoft: "#C2737B", roseDeep: "#722C47", pinkLight: "#F3E3EA", pinkLightInk: "#722C47",
  blue: "#E3E9EF", blueInk: "#566A7C", butter: "#F6E7CC", butterInk: "#7E5210",
  tan: "#F3E9DD", tanInk: "#80522F", sage: "#E9EFE4", lav: "#E3E9EF",
  // honey is the beak's colour, for small moments only. alert is every unread count and dot: the pink ink, dark enough for
  // cream numbers on it. coral and lav now point at pink and dusty blue (peach and lavender left the palette)
  honey: "#E5B472",
  // the colour roles (Dec 11, "denim and wheat"): wheat = what's happening now (a fill, with wheatInk words on it),
  // denim = campus, people and money, oxblood = what matters (badges, official, create)
  wheat: "#D89D3F", wheatInk: "#3A2A1C", wheatSoft: "#F6E7CC", denim: "#566A7C", denimSoft: "#E3E9EF", oxblood: "#722C47", oxbloodSoft: "#F3E3EA",
  // the stronger pastels, kept for avatar tiles and the active tab; pills and tags use the soft tints above (Ethan, Dec 8)
  blueTile: "#E3E9EF", butterTile: "#F6E7CC", tanTile: "#EBD7C3",
  coral: "#F3E3EA", alert: "#722C47",
  money: "#566A7C", danger: "#722C47", map: "#3f4a5c",
  // the prototype's finer tokens
  tile: "#ffffff", stone: "#F1E8DA", sageInk: "#4F6B45", btnGray: "#4E3A2E", btnGrayFg: "#fffdf6", btnTan: "#94603B",
  dimPink: "#E5C9C2", grey2: "#b8a99f", pinkTint: "#F3E3EA", tanTint: "#FAF6EE", blueTint: "#E3E9EF",
  glassLine: "rgba(255,255,255,0.75)", glass: "rgba(255,253,246,0.72)", ph: "#756E6A", press: "rgba(78,68,64,0.09)",
  scrim: "rgba(40,20,10,0.4)", scrimSoft: "rgba(40,20,10,0.25)",
  // edge: the beige outline on chips and choices you tap (the pinker `line` is for cards and dividers)
  // see-through bars and round buttons that sit on a photo: they turn with the theme so the text on them still reads
  edge: "#E2D6C4", glassBar: "rgba(255,250,240,0.82)", glassBarPress: "rgba(255,250,240,0.95)", glassBtn: "rgba(255,253,246,0.78)",
};
const dark: typeof light = {
  bg: "#211a16", card: "#30271f", paper: "#2d251e", soft: "#3a3029", warm: "#211A16",
  ink: "#F3EBE3", muted: "#B89F8E", muted2: "#A8968A", faint: "#9A8A80",
  line: "#5A4B40", div: "#3A3029", grey1: "#4A413A", grey3: "#3A3029",
  pink: "#4D2D32", pinkInk: "#F4A9B6", roseInk: "#EDA3AA", rose: "#D98C93", roseFill: "#A85A64", roseSoft: "#D98C93", roseDeep: "#722C47", pinkLight: "#4D2D32", pinkLightInk: "#F4A9B6",
  blue: "#263A40", blueInk: "#A9C8D2", butter: "#3F3220", butterInk: "#F2CF85",
  tan: "#45382e", tanInk: "#D9A67D", sage: "#2C3A28", lav: "#263A40",
  honey: "#E5B472",
  wheat: "#D89D3F", wheatInk: "#2A1E14", wheatSoft: "#3F3220", denim: "#A9C8D2", denimSoft: "#263A40", oxblood: "#EDA3AA", oxbloodSoft: "#4D2D32",
  blueTile: "#263A40", butterTile: "#3F3220", tanTile: "#45382e",
  coral: "#4D2D32", alert: "#A8505C",
  money: "#A9C8D2", danger: "#EDA3AA", map: "#2b2f38",
  tile: "#3a3029", stone: "#3A3029", sageInk: "#B5D1A8", btnGray: "#D9D1C7", btnGrayFg: "#241F1B", btnTan: "#D9A67D",
  dimPink: "#5A4B40", grey2: "#6b5f57", pinkTint: "#3a2a2c", tanTint: "#211A16", blueTint: "#22333A",
  glassLine: "rgba(255,255,255,0.07)", glass: "rgba(48,39,31,0.72)", ph: "#9a938f", press: "rgba(255,240,220,0.08)",
  scrim: "rgba(0,0,0,0.5)", scrimSoft: "rgba(0,0,0,0.35)",
  edge: "#4d4138", glassBar: "rgba(44,36,29,0.84)", glassBarPress: "rgba(44,36,29,0.96)", glassBtn: "rgba(44,36,29,0.8)",
};
const light = lightPalette;
export const darkPalette = dark;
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
/** A club's or creator's page can have its own look (lib/vibes.ts): inside it, these are the colours and the lettering. */
export const PaintCtx = createContext<Colors | null>(null);
export type Lettering = { display: string; size: number; line: number; track: number; upper?: boolean; body?: string; bold?: string };
export const LetterCtx = createContext<Lettering | null>(null);
/** The app's own colours even inside a page with its own look: for the editor's controls. */
export function useAppColors(): Colors { return useSyncExternalStore(sub, resolved, () => "light") === "dark" ? dark : light; }
export function useColors(): Colors {
  const own = useContext(PaintCtx);
  const app = useSyncExternalStore(sub, resolved, () => "light") === "dark" ? dark : light;
  return own ?? app;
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
/** The text colour that goes on a tile of `pastelFor`'s colour. */
export function inkOn(bg: string, c: Colors): string {
  return bg === c.blue || bg === c.blueTile ? c.blueInk : bg === c.tan || bg === c.tanTile ? c.tanInk : bg === c.butter || bg === c.butterTile ? c.butterInk : bg === c.pinkLight || bg === c.pink ? c.pinkInk : c.ink;
}
export function pastelFor(seed: string, c: Colors): string {
  // two cool, three warm, none of them the page's own beige (a beige tile on a beige page reads as empty). pink is
  // back now that unread counts have their own colour
  const opts = [c.blueTile, c.tanTile, c.butterTile, c.pinkLight];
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
  ink: "#4E3A2E", inkDeep: "#4E3A2E", inkDark: "#4E3A2E", inkMid: "#4E3A2E", inkSoft: "#6b5d55", inkFaint: "#7a6d66", night: "#1c1410",
  shadow: "#28140a", shadowDeep: "#140e0a",
  rose: "#C2737B", roseDusk: "#c98e8e", pink: "#F3E3EA", pinkInk: "#722C47", blush: "#F3E3EA", red: "#722C47",
  blue: "#E3E9EF", sky: "#E3E9EF", slate: "#3f4a5c", green: "#4E9A6B",
  butter: "#F6E7CC", butterInk: "#8A5A12", gold: "#D89D3F",
  denim: "#566A7C", denimSoft: "#E3E9EF", wheat: "#D89D3F", wheatInk: "#3A2A1C", oxblood: "#722C47", honey: "#E5B472", tanInk: "#94603B",
  // the soft washes behind covers and headers
  washSlate: "#8E9AB8", washSage: "#8FA89A", washTan: "#B9A083", washRose: "#D2A2A6", washClay: "#c79a8f", washOlive: "#b9b38a", washStone: "#a9a58f",
  washLav: "#a7a0c0", washMint: "#9cb7a6", washSea: "#93BFB0", washMist: "#93afb5", washSkyBlue: "#A9C8D2", washTeal: "#8fb0b5",
} as const;

/** Shadows, named for where the prototype uses them. */
export const shadow = {
  card: { shadowColor: "#4E3A2E", shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  lift: { shadowColor: "#28140a", shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  bar: { shadowColor: "#4E3A2E", shadowOpacity: 0.14, shadowRadius: 28, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  pill: { shadowColor: "#4E3A2E", shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  fab: { shadowColor: "#722C47", shadowOpacity: 0.32, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  toast: { shadowColor: "#28140a", shadowOpacity: 0.25, shadowRadius: 20, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
} as const;

/** The prototype's easing curves, as bezier points for Easing.bezier(...). */
export const ease = {
  slide: [0.2, 0.8, 0.3, 1] as const,      // tab indicator
  sheet: [0.16, 1, 0.3, 1] as const,       // sheets and pushed screens
  settle: [0.32, 0.72, 0, 1] as const,     // the + button
  pop: [0.3, 1.5, 0.5, 1] as const,        // small things popping in
};

/** One choice out of a few, or one you can switch on, drawn quietly everywhere: a hairline when off, a soft fill when on.
 *  The words go from muted to ink with it. Solid ink is for the button that does the thing, not for what's picked. */
export const pickBox = (c: { edge: string; div: string }, on?: boolean) => ({ backgroundColor: on ? c.edge : "transparent", borderWidth: 1, borderColor: on ? c.edge : c.div });
