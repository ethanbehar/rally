// A page's whole look in one pick, built like a band's website: one photo filling the screen with the name set big on
// it, a few links, one button, and very little else. A look decides the lettering, where the name sits, the wash over
// the photo and the colours of everything under it. Nobody is asked about fonts, margins or hex codes. Clubs, creators
// and booking pages all use these. "rally" is the app's own look and what a page has until someone picks.
import { darkPalette, lightPalette, type Colors, type Lettering } from "./theme";

export type VibeKey = "poster" | "haze" | "roadtrip" | "velvet" | "quiet" | "frame" | "backstage" | "album" | "typed";
export type Tone = { /** the page under the photo */ paper: string; ink: string; /** buttons and small accents */ hot: string; onHot: string; card: string; /** the name on the photo */ name: string; /** laid over the photo, with how much of it */ wash?: [string, number]; /** how the wash mixes: "color" turns the photo into shades of it, "multiply" prints the photo on it */ mix?: "color" | "multiply"; dark?: boolean };
export type Vibe = {
  name: string; font: string; letters: Lettering;
  /** where the name sits on the photo */ spot: "top" | "middle" | "left" | "low" | "corner" | /** down the side on a computer, the page beside it */ "side" | /** a square sleeve with a card tucked over its corner */ "sleeve";
  /** the name: as big as this share of the width, and how wide a letter runs in this lettering */ big: number; em: number; lines: number;
  button: "solid" | "line"; /** the photo sits inside a border of the page's colour */ frame?: boolean;
  /** each letter cut a different height, like a hand-drawn band logo */ warp?: boolean;
  tones: Tone[];
  photo: "tape" | "strip" | "ink" | "bare"; words: "paper" | "box" | "line" | "bare"; tilt: number; gap: number;
};
const plain = { photo: "bare", words: "bare", tilt: 0, gap: 44 } as const;
export const VIBES: Record<VibeKey, Vibe> = {
  poster: { ...plain, name: "poster", font: "Anton_400Regular", letters: { display: "Anton_400Regular", size: 1.35, line: 1.12, track: 0.005, upper: true }, spot: "top", big: 0.25, em: 0.47, lines: 2, button: "solid", tones: [
    { paper: "#10222E", ink: "#FBF4E2", hot: "#FFC61A", onHot: "#10222E", card: "#1A303E", name: "#FFC61A", dark: true },
    { paper: "#F7F1E4", ink: "#211B15", hot: "#C5331D", onHot: "#FFF8EC", card: "#FFFDF6", name: "#FFF8EC" },
    { paper: "#27101A", ink: "#FFEDE6", hot: "#FF7A59", onHot: "#27101A", card: "#381926", name: "#FFB199", dark: true },
    { paper: "#101A12", ink: "#EEF4E4", hot: "#BFE455", onHot: "#101A12", card: "#1B281D", name: "#D3F26A", dark: true }] },
  haze: { ...plain, name: "haze", font: "PoiretOne_400Regular", letters: { display: "PoiretOne_400Regular", size: 1.4, line: 1.12, track: 0.02, upper: true }, spot: "middle", big: 0.19, em: 0.68, lines: 3, button: "line", tones: [
    { paper: "#F2E1DD", ink: "#4B2529", hot: "#9C4249", onHot: "#FFF6F2", card: "#FAF0ED", name: "#FFF6F2", wash: ["#A3555A", 0.62] },
    { paper: "#DDE6EC", ink: "#21323F", hot: "#35607F", onHot: "#F6FAFD", card: "#EDF3F7", name: "#F6FAFD", wash: ["#4A6F8D", 0.6] },
    { paper: "#E5E6D6", ink: "#33371F", hot: "#656D33", onHot: "#FBFBF0", card: "#F2F3E8", name: "#FBFBF0", wash: ["#7B8148", 0.58] },
    { paper: "#E6DFEC", ink: "#35264A", hot: "#6A4B93", onHot: "#FBF7FF", card: "#F2EDF6", name: "#FBF7FF", wash: ["#7A5E9E", 0.6] }] },
  roadtrip: { ...plain, name: "roadtrip", font: "BebasNeue_400Regular", letters: { display: "BebasNeue_400Regular", size: 1.5, line: 1, track: 0.005, upper: true }, spot: "left", big: 0.26, em: 0.42, lines: 3, button: "solid", tones: [
    { paper: "#F1EBD8", ink: "#2C2A1A", hot: "#A4461E", onHot: "#FFF9EA", card: "#FBF7EA", name: "#FFFDF2", wash: ["#8C7A2C", 0.26] },
    { paper: "#1D1E16", ink: "#F3EFDD", hot: "#E0A83A", onHot: "#1D1E16", card: "#2A2B20", name: "#FFFDF2", wash: ["#5B5A2A", 0.3], dark: true },
    { paper: "#E7EEF0", ink: "#1C3038", hot: "#1F6577", onHot: "#F6FCFD", card: "#F4F8F9", name: "#FFFFFF", wash: ["#2A6070", 0.28] },
    { paper: "#F4E4DC", ink: "#3A1E17", hot: "#B23A2C", onHot: "#FFF6F1", card: "#FBF2ED", name: "#FFF6F1", wash: ["#A8553A", 0.28] }] },
  velvet: { ...plain, name: "velvet", font: "Italiana_400Regular", letters: { display: "Italiana_400Regular", size: 1.45, line: 1.14, track: 0.015, upper: true }, spot: "low", big: 0.17, em: 0.6, lines: 3, button: "line", tones: [
    { paper: "#0A1712", ink: "#EFE6D6", hot: "#D8B36C", onHot: "#0A1712", card: "#13241D", name: "#F7EEDD", wash: ["#06130D", 0.34], dark: true },
    { paper: "#1B0A10", ink: "#F4E4E2", hot: "#E08E8A", onHot: "#1B0A10", card: "#2A131B", name: "#FBECE9", wash: ["#16060B", 0.34], dark: true },
    { paper: "#0A0F1E", ink: "#E4E8F5", hot: "#9FB4EE", onHot: "#0A0F1E", card: "#141B2F", name: "#F1F4FF", wash: ["#070B18", 0.34], dark: true },
    { paper: "#111010", ink: "#EEEAE6", hot: "#E9E3DB", onHot: "#111010", card: "#1E1C1C", name: "#FFFFFF", wash: ["#0A0909", 0.34], dark: true }] },
  quiet: { ...plain, name: "quiet", font: "JosefinSans_300Light", letters: { display: "JosefinSans_300Light", size: 1.2, line: 1.16, track: 0.01 }, spot: "corner", big: 0.115, em: 0.53, lines: 3, button: "solid", tones: [
    { paper: "#F3F1EC", ink: "#2A2F36", hot: "#A4664A", onHot: "#FFF9F4", card: "#FCFBF8", name: "#FFFAF0" },
    { paper: "#E9EEF2", ink: "#26323D", hot: "#3E6079", onHot: "#F7FBFE", card: "#F6F9FB", name: "#FFFFFF" },
    { paper: "#EFE9E4", ink: "#33282A", hot: "#7C4453", onHot: "#FFF7F8", card: "#F9F5F2", name: "#FFF7F3" },
    { paper: "#17191C", ink: "#E8E9EA", hot: "#D9C7A8", onHot: "#17191C", card: "#23262A", name: "#FFFFFF", dark: true }] },
  frame: { ...plain, name: "frame", font: "Yellowtail_400Regular", letters: { display: "Yellowtail_400Regular", size: 1.45, line: 1.2, track: 0 }, spot: "middle", big: 0.24, em: 0.44, lines: 3, button: "solid", frame: true, tones: [
    { paper: "#D2532E", ink: "#FFF5E8", hot: "#FFF5E8", onHot: "#A93B1B", card: "#BF4522", name: "#FFFFFF", wash: ["#1A100C", 0.3], dark: true },
    { paper: "#F3C23C", ink: "#2C2008", hot: "#2C2008", onHot: "#F3C23C", card: "#F9D566", name: "#FFFFFF", wash: ["#1A1408", 0.3] },
    { paper: "#2C5B9E", ink: "#F2F7FF", hot: "#F2F7FF", onHot: "#244C86", card: "#244D88", name: "#FFFFFF", wash: ["#0A1220", 0.3], dark: true },
    { paper: "#E7A3B4", ink: "#3C1622", hot: "#3C1622", onHot: "#F7D9E0", card: "#F0BAC7", name: "#FFFFFF", wash: ["#1C0A10", 0.3] },
    { paper: "#2F5A41", ink: "#F1F7EC", hot: "#F1F7EC", onHot: "#274B36", card: "#274C37", name: "#FFFFFF", wash: ["#0A140D", 0.3], dark: true }] },
  backstage: { ...plain, name: "backstage", font: "BowlbyOne_400Regular", letters: { display: "BowlbyOne_400Regular", size: 1.05, line: 1.2, track: 0, upper: true }, spot: "side", big: 0.24, em: 0.74, lines: 2, button: "solid", warp: true, tones: [
    { paper: "#181818", ink: "#F4F1EA", hot: "#DFB545", onHot: "#181818", card: "#262626", name: "#DFB545", wash: ["#5A1FD6", 0.88], mix: "color", dark: true },
    { paper: "#14191A", ink: "#EEF5F1", hot: "#FF7FA5", onHot: "#14191A", card: "#212A2B", name: "#FF9DBA", wash: ["#087A6C", 0.88], mix: "color", dark: true },
    { paper: "#1B1412", ink: "#FBF0E6", hot: "#7FE0D2", onHot: "#1B1412", card: "#2B201D", name: "#9CF0E3", wash: ["#D4401C", 0.88], mix: "color", dark: true },
    { paper: "#131722", ink: "#F0F2FA", hot: "#F3E35B", onHot: "#131722", card: "#1E2434", name: "#F3E35B", wash: ["#1E4FD8", 0.88], mix: "color", dark: true }] },
  album: { ...plain, name: "album", font: "PlayfairDisplay_700Bold", letters: { display: "PlayfairDisplay_700Bold", size: 1.15, line: 1.22, track: 0 }, spot: "sleeve", big: 0.085, em: 0.95, lines: 3, button: "line", tones: [
    { paper: "#DEDAD2", ink: "#17130F", hot: "#B75F43", onHot: "#FFF8F0", card: "#EBE8E1", name: "#17130F" },
    { paper: "#D5DDD6", ink: "#12201A", hot: "#3C6650", onHot: "#F5FBF6", card: "#E4EAE5", name: "#12201A" },
    { paper: "#E6DCE0", ink: "#24131A", hot: "#8C3A55", onHot: "#FFF5F8", card: "#F1E9EC", name: "#24131A" },
    { paper: "#1E1C1A", ink: "#F2ECE2", hot: "#C79A4B", onHot: "#1E1C1A", card: "#2B2825", name: "#F2ECE2", dark: true }] },
  typed: { ...plain, name: "typed", font: "CourierPrime_700Bold", letters: { display: "CourierPrime_700Bold", size: 1.1, line: 1.15, track: -0.02, upper: true, body: "CourierPrime_400Regular", bold: "CourierPrime_700Bold" }, spot: "left", big: 0.17, em: 0.6, lines: 3, button: "solid", tones: [
    { paper: "#F5820F", ink: "#1A0F05", hot: "#14100C", onHot: "#FFF4E6", card: "#F8963A", name: "#FFF8EE", wash: ["#F5820F", 1], mix: "multiply" },
    { paper: "#E9E4D8", ink: "#1B1915", hot: "#1B1915", onHot: "#F4F0E6", card: "#F4F0E6", name: "#1B1915", wash: ["#E9E4D8", 1], mix: "multiply" },
    { paper: "#7FB3D9", ink: "#0B1C29", hot: "#0B1C29", onHot: "#EAF5FD", card: "#98C4E4", name: "#FFFFFF", wash: ["#7FB3D9", 1], mix: "multiply" },
    { paper: "#E86A86", ink: "#2B0A14", hot: "#2B0A14", onHot: "#FFEFF3", card: "#EE8AA1", name: "#FFF5F7", wash: ["#E86A86", 1], mix: "multiply" }] },
};
/** the order they're offered in */
export const VIBE_KEYS: VibeKey[] = ["backstage", "poster", "roadtrip", "album", "velvet", "haze", "frame", "typed", "quiet"];
/** the first five looks (a few hours on Jan 1) land on the nearest of these */
const WAS: Record<string, VibeKey> = { scrapbook: "frame", film: "roadtrip", zine: "poster", darkroom: "velvet", gallery: "quiet" };
export const vibeKey = (p?: { vibe?: string } | null): VibeKey | null => { const k = p?.vibe; return !k ? null : k in VIBES ? (k as VibeKey) : WAS[k] ?? null; };
export const vibeOf = (p?: { vibe?: string } | null): Vibe | null => { const k = vibeKey(p); return k ? VIBES[k] : null; };
export const toneOf = (v: Vibe, n?: number): Tone => v.tones[(n ?? 0) % v.tones.length];

/** The biggest the name can be set and still fit whole: every word inside the width, no more lines than the look allows. */
export function fitName(name: string, v: Vibe, width: number, most = 1e3) {
  const words = name.trim().split(/\s+/), em = v.em + (v.spot === "sleeve" ? 0.3 : v.letters.track), least = most < 60 ? 6 : 15;
  for (let px = Math.min(most, Math.round(width * v.big)); px > least; px -= 1) {
    const room = width / (px * em); if (words.some((w) => w.length > room)) continue;
    let lines = 1, at = 0; for (const w of words) { const need = (at ? 1 : 0) + w.length; if (at + need > room) { lines++; at = w.length; } else at += need; }
    if (lines <= v.lines) return px;
  }
  return least;
}

export const mix = (a: string, b: string, t: number) => {
  const x = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(x(a, i) + (x(b, i) - x(a, i)) * t).toString(16).padStart(2, "0")).join("");
};
const made = new Map<string, Colors>();
/** the app's colours, repainted for a page */
export function paintOf(p?: { vibe?: string; tone?: number } | null): Colors | null {
  const v = vibeOf(p); if (!v) return null;
  const n = (p!.tone ?? 0) % v.tones.length, key = `${vibeKey(p)}${n}`, had = made.get(key); if (had) return had;
  const { paper: bg, ink, hot, card, dark } = v.tones[n], base = dark ? darkPalette : lightPalette;
  const soft = mix(bg, ink, 0.1), div = mix(bg, ink, 0.18), quiet = mix(ink, bg, 0.24);
  const c: Colors = { ...base, bg, card, paper: card, soft, warm: bg, ink, muted: quiet, muted2: quiet, faint: mix(ink, bg, 0.34), line: div, div, edge: div, grey1: div, grey3: soft, stone: soft, tile: card, ph: mix(ink, card, 0.4),
    roseInk: hot, pinkInk: hot, rose: hot, denim: hot, tanInk: hot, glass: card, glassBar: card, press: dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.07)" };
  made.set(key, c); return c;
}
export const hotOf = (p?: { vibe?: string; tone?: number } | null) => { const v = vibeOf(p); return v ? toneOf(v, p!.tone).hot : null; };
/** the words that go on that colour */
export const onHotOf = (p?: { vibe?: string; tone?: number } | null) => { const v = vibeOf(p); return v ? toneOf(v, p!.tone).onHot : null; };

/** The same "random" number every time for the same thing, so a page looks the same to everyone until it's shuffled. */
export const rnd = (key: string, n = 0) => { let h = 2166136261; const s = `${key}:${n}`; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
export const lean = (key: string, n: number, most: number) => Math.round((rnd(key, n) * 2 - 1) * most * 10) / 10;

export const SHAPES = ["burst", "stamp", "ticket", "label", "flower"] as const;
export type Shape = (typeof SHAPES)[number];
export const shapeOf = (url: string | undefined, n: number): Shape => { const k = url?.startsWith("shape:") ? url.slice(6) : ""; return (SHAPES as readonly string[]).includes(k) ? (k as Shape) : SHAPES[n % SHAPES.length]; };

export const grain = (o: number) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 ${o} 0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)'/%3E%3C/svg%3E")`;
/** Paper, corners and motion, which only the web can do. Nothing here is needed to read the page. */
export const VIBE_CSS = `
[data-vibe]{position:relative}
[data-vibe] *{overflow-wrap:break-word}
[data-vibe] [data-blkimg]{border-radius:0}
[data-vibe] *:not([data-round]){border-radius:2px!important}
[data-vibe=typed] [data-in] img{filter:grayscale(1) contrast(1.15);mix-blend-mode:multiply}
[data-snap]{transition:transform 190ms cubic-bezier(.2,1.5,.4,1)}
@media (hover:hover){[data-snap]:hover{transform:rotate(0deg) scale(1.035)!important;z-index:5}}
@keyframes rallyRun{to{transform:translateX(-50%)}}
[data-run]{animation:rallyRun var(--run,22s) linear infinite}
@keyframes rallyBlip{50%{opacity:.25}}
[data-blip]{animation:rallyBlip 1.6s steps(2,jump-none) infinite}
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference){
@keyframes rallyIn{from{opacity:0;translate:0 26px}}
[data-vibe] [data-in]{animation:rallyIn linear both;animation-timeline:view();animation-range:entry 0% entry 42%}}}
@media (prefers-reduced-motion:reduce){[data-run],[data-blip]{animation:none}[data-snap]{transition:none}}
`;
