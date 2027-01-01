// A page's whole look in one pick, built like a band's website: one photo filling the screen with the name set big on
// it, a few links, one button, and very little else. A look decides the lettering, where the name sits, the wash over
// the photo and the colours of everything under it. Nobody is asked about fonts, margins or hex codes. Clubs, creators
// and booking pages all use these. "rally" is the app's own look and what a page has until someone picks.
import { isDark } from "./isDark";
import { darkPalette, lightPalette, type Colors, type Lettering } from "./theme";

/** Lettering someone can pick for the title, with how wide a letter runs in it. */
export const TITLE_FONTS: { key: string; name: string; em: number; letters: Lettering }[] = [
  { key: "anton", name: "poster", em: 0.47, letters: { display: "Anton_400Regular", size: 1.35, line: 1.12, track: 0.005, upper: true } },
  { key: "bebas", name: "tall", em: 0.42, letters: { display: "BebasNeue_400Regular", size: 1.5, line: 1, track: 0.005, upper: true } },
  { key: "bowlby", name: "chunky", em: 0.74, letters: { display: "BowlbyOne_400Regular", size: 1.05, line: 1.2, track: 0, upper: true } },
  { key: "archivo", name: "bold", em: 0.64, letters: { display: "ArchivoBlack_400Regular", size: 1.05, line: 1.12, track: -0.01 } },
  { key: "grotesk", name: "modern", em: 0.57, letters: { display: "SpaceGrotesk_700Bold", size: 1.15, line: 1.12, track: -0.02 } },
  { key: "rally", name: "rally", em: 0.56, letters: { display: "Outfit_700Bold", size: 1.15, line: 1.14, track: 0 } },
  { key: "playfair", name: "book", em: 0.56, letters: { display: "PlayfairDisplay_700Bold", size: 1.15, line: 1.22, track: 0 } },
  { key: "abril", name: "magazine", em: 0.55, letters: { display: "AbrilFatface_400Regular", size: 1.15, line: 1.2, track: 0 } },
  { key: "italiana", name: "elegant", em: 0.6, letters: { display: "Italiana_400Regular", size: 1.45, line: 1.14, track: 0.015, upper: true } },
  { key: "poiret", name: "deco", em: 0.68, letters: { display: "PoiretOne_400Regular", size: 1.4, line: 1.12, track: 0.02, upper: true } },
  { key: "josefin", name: "light", em: 0.53, letters: { display: "JosefinSans_300Light", size: 1.2, line: 1.16, track: 0.01 } },
  { key: "yellowtail", name: "script", em: 0.44, letters: { display: "Yellowtail_400Regular", size: 1.45, line: 1.2, track: 0 } },
  { key: "caveat", name: "handwritten", em: 0.42, letters: { display: "Caveat_700Bold", size: 1.5, line: 1.05, track: 0 } },
  { key: "courier", name: "typewriter", em: 0.6, letters: { display: "CourierPrime_700Bold", size: 1.1, line: 1.15, track: -0.02 } },
];
/** and for everything else on the page */
export const BODY_FONTS: { key: string; name: string; body?: string; bold?: string }[] = [
  { key: "figtree", name: "clean" }, { key: "lora", name: "book", body: "Lora_400Regular", bold: "Lora_700Bold" }, { key: "grotesk", name: "modern", body: "SpaceGrotesk_400Regular", bold: "SpaceGrotesk_700Bold" }, { key: "courier", name: "typewriter", body: "CourierPrime_400Regular", bold: "CourierPrime_700Bold" },
];
export type VibeKey = "poster" | "haze" | "roadtrip" | "velvet" | "quiet" | "frame" | "backstage" | "album" | "typed" | "sunrise" | "notebook" | "varsity" | "arcade" | "garden" | "magazine";
/** what the page itself is printed on */
export type Back = "plain" | "dots" | "grid" | "lines" | "check" | "stripes" | "glow" | "stars" | "grain";
export const BACKS: [Back, string][] = [["plain", "plain"], ["grain", "paper"], ["dots", "dots"], ["grid", "grid"], ["lines", "lined"], ["stripes", "stripes"], ["check", "checks"], ["glow", "fade"], ["stars", "stars"]];
export type Tone = { /** the page under the photo */ paper: string; ink: string; /** buttons and small accents */ hot: string; onHot: string; card: string; /** the name on the photo */ name: string; /** laid over the photo, with how much of it */ wash?: [string, number]; /** how the wash mixes: "color" turns the photo into shades of it, "multiply" prints the photo on it */ mix?: "color" | "multiply"; dark?: boolean };
export type Vibe = {
  name: string; font: string; letters: Lettering;
  /** where the name sits on the photo */ spot: "top" | "middle" | "left" | "low" | "corner" | /** down the side on a computer, the page beside it */ "side" | /** a square sleeve with a card tucked over its corner */ "sleeve" | /** the photo in a frame of its own, the name on the page under it */ "card" | /** a round picture with the name under it */ "badge";
  /** the page's own background */ back?: Back; /** corners: 2 is square */ round?: number;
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
  haze: { ...plain, back: "glow", round: 12, name: "haze", font: "PoiretOne_400Regular", letters: { display: "PoiretOne_400Regular", size: 1.4, line: 1.12, track: 0.02, upper: true }, spot: "middle", big: 0.19, em: 0.68, lines: 3, button: "line", tones: [
    { paper: "#F2E1DD", ink: "#4B2529", hot: "#9C4249", onHot: "#FFF6F2", card: "#FAF0ED", name: "#FFF6F2", wash: ["#A3555A", 0.62] },
    { paper: "#DDE6EC", ink: "#21323F", hot: "#35607F", onHot: "#F6FAFD", card: "#EDF3F7", name: "#F6FAFD", wash: ["#4A6F8D", 0.6] },
    { paper: "#E5E6D6", ink: "#33371F", hot: "#656D33", onHot: "#FBFBF0", card: "#F2F3E8", name: "#FBFBF0", wash: ["#7B8148", 0.58] },
    { paper: "#E6DFEC", ink: "#35264A", hot: "#6A4B93", onHot: "#FBF7FF", card: "#F2EDF6", name: "#FBF7FF", wash: ["#7A5E9E", 0.6] }] },
  roadtrip: { ...plain, name: "roadtrip", font: "BebasNeue_400Regular", letters: { display: "BebasNeue_400Regular", size: 1.5, line: 1, track: 0.005, upper: true }, spot: "left", big: 0.26, em: 0.42, lines: 3, button: "solid", tones: [
    { paper: "#F1EBD8", ink: "#2C2A1A", hot: "#A4461E", onHot: "#FFF9EA", card: "#FBF7EA", name: "#FFFDF2", wash: ["#8C7A2C", 0.26] },
    { paper: "#1D1E16", ink: "#F3EFDD", hot: "#E0A83A", onHot: "#1D1E16", card: "#2A2B20", name: "#FFFDF2", wash: ["#5B5A2A", 0.3], dark: true },
    { paper: "#E7EEF0", ink: "#1C3038", hot: "#1F6577", onHot: "#F6FCFD", card: "#F4F8F9", name: "#FFFFFF", wash: ["#2A6070", 0.28] },
    { paper: "#F4E4DC", ink: "#3A1E17", hot: "#B23A2C", onHot: "#FFF6F1", card: "#FBF2ED", name: "#FFF6F1", wash: ["#A8553A", 0.28] }] },
  velvet: { ...plain, back: "stars", name: "velvet", font: "Italiana_400Regular", letters: { display: "Italiana_400Regular", size: 1.45, line: 1.14, track: 0.015, upper: true }, spot: "low", big: 0.17, em: 0.6, lines: 3, button: "line", tones: [
    { paper: "#0A1712", ink: "#EFE6D6", hot: "#D8B36C", onHot: "#0A1712", card: "#13241D", name: "#F7EEDD", wash: ["#06130D", 0.34], dark: true },
    { paper: "#1B0A10", ink: "#F4E4E2", hot: "#E08E8A", onHot: "#1B0A10", card: "#2A131B", name: "#FBECE9", wash: ["#16060B", 0.34], dark: true },
    { paper: "#0A0F1E", ink: "#E4E8F5", hot: "#9FB4EE", onHot: "#0A0F1E", card: "#141B2F", name: "#F1F4FF", wash: ["#070B18", 0.34], dark: true },
    { paper: "#111010", ink: "#EEEAE6", hot: "#E9E3DB", onHot: "#111010", card: "#1E1C1C", name: "#FFFFFF", wash: ["#0A0909", 0.34], dark: true }] },
  quiet: { ...plain, round: 10, name: "quiet", font: "JosefinSans_300Light", letters: { display: "JosefinSans_300Light", size: 1.2, line: 1.16, track: 0.01 }, spot: "corner", big: 0.115, em: 0.53, lines: 3, button: "solid", tones: [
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
  album: { ...plain, back: "grain", name: "album", font: "PlayfairDisplay_700Bold", letters: { display: "PlayfairDisplay_700Bold", size: 1.15, line: 1.22, track: 0 }, spot: "sleeve", big: 0.085, em: 0.95, lines: 3, button: "line", tones: [
    { paper: "#DEDAD2", ink: "#17130F", hot: "#B75F43", onHot: "#FFF8F0", card: "#EBE8E1", name: "#17130F" },
    { paper: "#D5DDD6", ink: "#12201A", hot: "#3C6650", onHot: "#F5FBF6", card: "#E4EAE5", name: "#12201A" },
    { paper: "#E6DCE0", ink: "#24131A", hot: "#8C3A55", onHot: "#FFF5F8", card: "#F1E9EC", name: "#24131A" },
    { paper: "#1E1C1A", ink: "#F2ECE2", hot: "#C79A4B", onHot: "#1E1C1A", card: "#2B2825", name: "#F2ECE2", dark: true }] },
  typed: { ...plain, back: "grain", name: "typed", font: "CourierPrime_700Bold", letters: { display: "CourierPrime_700Bold", size: 1.1, line: 1.15, track: -0.02, upper: true, body: "CourierPrime_400Regular", bold: "CourierPrime_700Bold" }, spot: "left", big: 0.17, em: 0.6, lines: 3, button: "solid", tones: [
    { paper: "#F5820F", ink: "#1A0F05", hot: "#14100C", onHot: "#FFF4E6", card: "#F8963A", name: "#FFF8EE", wash: ["#F5820F", 1], mix: "multiply" },
    { paper: "#E9E4D8", ink: "#1B1915", hot: "#1B1915", onHot: "#F4F0E6", card: "#F4F0E6", name: "#1B1915", wash: ["#E9E4D8", 1], mix: "multiply" },
    { paper: "#7FB3D9", ink: "#0B1C29", hot: "#0B1C29", onHot: "#EAF5FD", card: "#98C4E4", name: "#FFFFFF", wash: ["#7FB3D9", 1], mix: "multiply" },
    { paper: "#E86A86", ink: "#2B0A14", hot: "#2B0A14", onHot: "#FFEFF3", card: "#EE8AA1", name: "#FFF5F7", wash: ["#E86A86", 1], mix: "multiply" }] },
  sunrise: { ...plain, name: "sunrise", font: "SpaceGrotesk_700Bold", letters: { display: "SpaceGrotesk_700Bold", size: 1.15, line: 1.08, track: -0.035, body: "SpaceGrotesk_400Regular", bold: "SpaceGrotesk_700Bold" }, spot: "badge", big: 0.15, em: 0.58, lines: 2, button: "solid", back: "glow", round: 18, tones: [
    { paper: "#FFD9C2", ink: "#2E1524", hot: "#E4572E", onHot: "#FFF8F2", card: "#FFF0E6", name: "#2E1524" },
    { paper: "#CFE4FF", ink: "#14233F", hot: "#3D5AF1", onHot: "#FFFFFF", card: "#EAF3FF", name: "#14233F" },
    { paper: "#E4D4FF", ink: "#26143F", hot: "#7B3FE4", onHot: "#FFFFFF", card: "#F4ECFF", name: "#26143F" },
    { paper: "#1B1530", ink: "#F6EEFF", hot: "#FF7AB6", onHot: "#24102B", card: "#2A2245", name: "#FFD3E6", dark: true }] },
  notebook: { ...plain, name: "notebook", font: "Caveat_700Bold", letters: { display: "Caveat_700Bold", size: 1.5, line: 1.02, track: 0 }, spot: "card", big: 0.24, em: 0.42, lines: 2, button: "solid", back: "lines", round: 4, tones: [
    { paper: "#FBF8EE", ink: "#22304F", hot: "#D5473C", onHot: "#FFF9F2", card: "#FFFFFF", name: "#22304F" },
    { paper: "#FFF6C9", ink: "#33290C", hot: "#2E6BD8", onHot: "#FFFFFF", card: "#FFFCE8", name: "#33290C" },
    { paper: "#E9F3EA", ink: "#17362A", hot: "#1F7A4D", onHot: "#FFFFFF", card: "#F8FCF7", name: "#17362A" }] },
  varsity: { ...plain, name: "varsity", font: "ArchivoBlack_400Regular", letters: { display: "ArchivoBlack_400Regular", size: 1.1, line: 1.02, track: -0.03, upper: true }, spot: "low", big: 0.17, em: 0.72, lines: 3, button: "solid", back: "stripes", round: 2, tones: [
    { paper: "#8F1D24", ink: "#FFF3E3", hot: "#FFD166", onHot: "#3B0A0E", card: "#A22A31", name: "#FFFFFF", wash: ["#5E0E14", 0.34], dark: true },
    { paper: "#14315C", ink: "#F2F6FF", hot: "#FFB52E", onHot: "#14213A", card: "#1F406F", name: "#FFFFFF", wash: ["#0A1D3B", 0.34], dark: true },
    { paper: "#16523A", ink: "#F1FAF2", hot: "#F4E04D", onHot: "#10301F", card: "#21644A", name: "#FFFFFF", wash: ["#08301F", 0.34], dark: true },
    { paper: "#F4EFE4", ink: "#1B1B1B", hot: "#1B1B1B", onHot: "#F4EFE4", card: "#FFFFFF", name: "#FFFFFF", wash: ["#111111", 0.3] }] },
  arcade: { ...plain, name: "arcade", font: "BowlbyOne_400Regular", letters: { display: "BowlbyOne_400Regular", size: 1.05, line: 1.1, track: 0, upper: true }, spot: "card", big: 0.15, em: 0.76, lines: 3, button: "solid", back: "check", round: 14, tones: [
    { paper: "#F7C6DD", ink: "#3A1030", hot: "#E0218A", onHot: "#FFFFFF", card: "#FFE6F1", name: "#E0218A" },
    { paper: "#BFF0DD", ink: "#0E3A33", hot: "#0E8F77", onHot: "#FFFFFF", card: "#E3FBF2", name: "#0A6B59" },
    { paper: "#17141F", ink: "#F3F0FF", hot: "#B6FF3C", onHot: "#1B2408", card: "#262231", name: "#B6FF3C", dark: true },
    { paper: "#FFE27A", ink: "#2A1E00", hot: "#F2542D", onHot: "#FFFFFF", card: "#FFF3C2", name: "#C93A16" }] },
  garden: { ...plain, name: "garden", font: "PlayfairDisplay_700Bold", letters: { display: "PlayfairDisplay_700Bold", size: 1.15, line: 1.14, track: -0.01, body: "Lora_400Regular", bold: "Lora_700Bold" }, spot: "badge", big: 0.15, em: 0.57, lines: 3, button: "line", back: "dots", round: 24, tones: [
    { paper: "#EEF1E1", ink: "#26351F", hot: "#5B7A3A", onHot: "#FBFDF4", card: "#FAFBF3", name: "#26351F" },
    { paper: "#F9E9E4", ink: "#4A2029", hot: "#B5525F", onHot: "#FFF7F5", card: "#FFF7F4", name: "#4A2029" },
    { paper: "#24352C", ink: "#F0F2E2", hot: "#E3C77B", onHot: "#24352C", card: "#30453A", name: "#F3E6BE", dark: true }] },
  magazine: { ...plain, name: "magazine", font: "AbrilFatface_400Regular", letters: { display: "AbrilFatface_400Regular", size: 1.2, line: 1.02, track: -0.01, body: "Lora_400Regular", bold: "Lora_700Bold" }, spot: "card", big: 0.21, em: 0.54, lines: 3, button: "line", back: "plain", round: 0, tones: [
    { paper: "#FFFFFF", ink: "#111111", hot: "#D6232A", onHot: "#FFFFFF", card: "#F4F4F2", name: "#111111" },
    { paper: "#F3E9DA", ink: "#231A12", hot: "#8A3B1E", onHot: "#FFF8EF", card: "#FBF5EA", name: "#231A12" },
    { paper: "#0F0F0F", ink: "#F4F1EA", hot: "#F4F1EA", onHot: "#0F0F0F", card: "#1D1D1D", name: "#FFFFFF", dark: true }] },
};
/** the order they're offered in */
export const VIBE_KEYS: VibeKey[] = ["backstage", "sunrise", "poster", "notebook", "album", "arcade", "roadtrip", "garden", "magazine", "varsity", "typed", "frame", "velvet", "haze", "quiet"];
/** the first five looks (a few hours on Jan 1) land on the nearest of these */
const WAS: Record<string, VibeKey> = { scrapbook: "frame", film: "roadtrip", zine: "poster", darkroom: "velvet", gallery: "quiet" };
export const vibeKey = (p?: { vibe?: string } | null): VibeKey | null => { const k = p?.vibe; return !k ? null : k in VIBES ? (k as VibeKey) : WAS[k] ?? null; };
/** What someone changed from the template they picked. Everything's optional: what isn't here comes from the template. */
export type PageStyle = { paper?: string; ink?: string; hot?: string; name?: string; /** laid over the photo, and how much (0 to 1) */ tint?: string; tintBy?: number; font?: string; body?: string; /** title size against the template's */ size?: number; upper?: boolean; button?: "solid" | "line"; /** the page's background, its corners */ back?: Back; round?: number };
const own = new Map<string, Vibe>();
const hex = (x?: string) => (x && /^#[0-9a-f]{6}$/i.test(x) ? x : undefined);
/** black or white words, whichever reads on a colour */
export const readOn = (h: string) => (isDark(h) ? "#FFFDF6" : "#1E1611");
/** how far apart two colours are, 1 to 21 (4.5 is comfortable to read) */
export const contrast = (a: string, b: string) => { const l = (h: string) => { const f = (i: number) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5); }; const [x, y] = [l(a), l(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** a page's look: its template with their own changes laid over it */
export const vibeOf = (p?: { vibe?: string; style?: PageStyle } | null): Vibe | null => {
  const k = vibeKey(p); if (!k) return null;
  const base = VIBES[k], s = p!.style; if (!s || !Object.keys(s).length) return base;
  const key = k + JSON.stringify(s), had = own.get(key); if (had) return had;
  const f = s.font ? TITLE_FONTS.find((x) => x.key === s.font) : undefined, bd = s.body ? BODY_FONTS.find((x) => x.key === s.body) : undefined, grow = Math.min(1.5, Math.max(0.6, s.size ?? 1));
  const letters: Lettering = { ...(f ? { ...f.letters, body: base.letters.body, bold: base.letters.bold } : base.letters), ...(bd ? { body: bd.body, bold: bd.bold } : null), ...(s.upper !== undefined ? { upper: s.upper } : null) };
  const paper = hex(s.paper), ink = hex(s.ink), hot = hex(s.hot), name = hex(s.name), tint = hex(s.tint);
  const v: Vibe = { ...base, font: f?.letters.display ?? base.font, letters, em: (f?.em ?? base.em) * (s.upper === false && (f?.letters.upper ?? base.letters.upper) ? 0.9 : 1), big: base.big * grow, button: s.button ?? base.button, back: s.back ?? base.back, round: s.round ?? base.round, warp: base.warp && (!f || f.letters.display === base.font),
    tones: base.tones.map((t) => { const pp = paper ?? t.paper, ii = ink ?? t.ink, hh = hot ?? t.hot; return { ...t, paper: pp, ink: ii, hot: hh, onHot: hot ? readOn(hh) : t.onHot, card: paper || ink ? (isDark(pp) ? mix(pp, "#FFFFFF", 0.07) : mix(pp, "#FFFFFF", 0.5)) : t.card, dark: isDark(pp), name: name ?? t.name,
      ...(tint ? { wash: [tint, s.tintBy ?? t.wash?.[1] ?? 0.4] as [string, number] } : s.tintBy !== undefined && t.wash ? { wash: [t.wash[0], s.tintBy] as [string, number] } : null) }; }) };
  if (own.size > 300) own.clear();
  own.set(key, v); return v;
};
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
export function paintOf(p?: { vibe?: string; tone?: number; style?: PageStyle } | null): Colors | null {
  const v = vibeOf(p); if (!v) return null;
  const n = (p!.tone ?? 0) % v.tones.length, key = `${vibeKey(p)}${n}${p!.style ? JSON.stringify(p!.style) : ""}`, had = made.get(key); if (had) return had;
  const { paper: bg, ink, hot, card, dark } = v.tones[n], base = dark ? darkPalette : lightPalette;
  const soft = mix(bg, ink, 0.1), div = mix(bg, ink, 0.18), quiet = mix(ink, bg, 0.24);
  const c: Colors = { ...base, bg, card, paper: card, soft, warm: bg, ink, muted: quiet, muted2: quiet, faint: mix(ink, bg, 0.34), line: div, div, edge: div, grey1: div, grey3: soft, stone: soft, tile: card, ph: mix(ink, card, 0.4),
    roseInk: hot, pinkInk: hot, rose: hot, denim: hot, tanInk: hot, glass: card, glassBar: card, press: dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.07)" };
  made.set(key, c); return c;
}
export const hotOf = (p?: { vibe?: string; tone?: number; style?: PageStyle } | null) => { const v = vibeOf(p); return v ? toneOf(v, p!.tone).hot : null; };
/** the words that go on that colour */
export const onHotOf = (p?: { vibe?: string; tone?: number } | null) => { const v = vibeOf(p); return v ? toneOf(v, p!.tone).onHot : null; };

/** The same "random" number every time for the same thing, so a page looks the same to everyone until it's shuffled. */
export const rnd = (key: string, n = 0) => { let h = 2166136261; const s = `${key}:${n}`; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
export const lean = (key: string, n: number, most: number) => Math.round((rnd(key, n) * 2 - 1) * most * 10) / 10;

export const SHAPES = ["burst", "stamp", "ticket", "label", "flower"] as const;
export type Shape = (typeof SHAPES)[number];
export const shapeOf = (url: string | undefined, n: number): Shape => { const k = url?.startsWith("shape:") ? url.slice(6) : ""; return (SHAPES as readonly string[]).includes(k) ? (k as Shape) : SHAPES[n % SHAPES.length]; };

/** A page's background as the web draws it, made from its own colours so it follows whatever they pick. */
export const backOf = (v: Vibe, t: Tone): object => {
  const line = mix(t.paper, t.ink, 0.13), soft = mix(t.paper, t.ink, 0.055);
  switch (v.back) {
    case "dots": return { backgroundImage: `radial-gradient(${mix(t.paper, t.ink, 0.2)} 1.3px, transparent 1.6px)`, backgroundSize: "20px 20px" };
    case "grid": return { backgroundImage: `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`, backgroundSize: "26px 26px" };
    case "lines": return { backgroundImage: `linear-gradient(transparent 31px, ${mix(t.paper, t.ink, 0.16)} 31px)`, backgroundSize: "100% 32px" };
    case "stripes": return { backgroundImage: `repeating-linear-gradient(90deg, ${soft} 0 46px, transparent 46px 92px)` };
    case "check": return { backgroundImage: `conic-gradient(${mix(t.paper, t.ink, 0.07)} 25%, transparent 0 50%, ${mix(t.paper, t.ink, 0.07)} 0 75%, transparent 0)`, backgroundSize: "56px 56px" };
    case "glow": return { backgroundImage: `radial-gradient(120% 620px at 15% 0%, ${mix(t.paper, t.hot, 0.42)}, transparent 70%), radial-gradient(110% 760px at 100% 320px, ${mix(t.paper, t.wash?.[0] ?? "#FFFFFF", 0.5)}, transparent 72%)` };
    case "stars": return { backgroundImage: [[18, 24, 1.2], [122, 88, 0.9], [64, 150, 1.5], [170, 30, 0.8], [200, 176, 1.1]].map(([x, y, r]) => `radial-gradient(circle at ${x}px ${y}px, ${mix(t.paper, t.ink, 0.6)} ${r}px, transparent ${r + 0.6}px)`).join(","), backgroundSize: "220px 210px" };
    case "grain": return { backgroundImage: grain(0.16) };
    default: return {};
  }
};
export const grain = (o: number) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 ${o} 0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)'/%3E%3C/svg%3E")`;
/** Paper, corners and motion, which only the web can do. Nothing here is needed to read the page. */
export const VIBE_CSS = `
[data-vibe]{position:relative}
[data-vibe] *{overflow-wrap:break-word}
[data-vibe] *:not([data-round]){border-radius:var(--vr,2px)!important}
[data-vibe=typed] [data-in] img{filter:grayscale(1) contrast(1.15);mix-blend-mode:multiply}
[data-vibe] svg:not([data-round]),[data-vibe] svg *:not([data-round]),[data-vibe] [data-flat]:not([data-round]){border-radius:0!important}
[data-vibe] [data-disc] *:not([data-round]){border-radius:50%!important}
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

/** the words sit on the page itself rather than over the photo */
export const offPhoto = (v: Pick<Vibe, "spot">) => v.spot === "sleeve" || v.spot === "card" || v.spot === "badge";
