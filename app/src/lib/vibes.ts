// A page's whole look in one pick, built like a band's website: one photo filling the screen with the name set big on
// it, a few links, one button, and very little else. A look decides the lettering, where the name sits, the wash over
// the photo and the colours of everything under it. Nobody is asked about fonts, margins or hex codes. Clubs, creators
// and booking pages all use these. "rally" is the app's own look and what a page has until someone picks.
import type { TextLook } from "@/lib/api";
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
  { key: "oswald", name: "broadcast", em: 0.5, letters: { display: "Oswald_600SemiBold", size: 1.2, line: 1.18, track: 0 } },
  { key: "poppins", name: "friendly", em: 0.62, letters: { display: "Poppins_700Bold", size: 1.05, line: 1.14, track: -0.025 } },
  { key: "lilita", name: "jolly", em: 0.55, letters: { display: "LilitaOne_400Regular", size: 1.2, line: 1.1, track: 0.02, upper: true } },
  { key: "righteous", name: "retro", em: 0.58, letters: { display: "Righteous_400Regular", size: 1.15, line: 1.12, track: -0.01 } },
  { key: "shrikhand", name: "seventies", em: 0.6, letters: { display: "Shrikhand_400Regular", size: 1.15, line: 1.16, track: 0 } },
  { key: "instrument", name: "gallery", em: 0.52, letters: { display: "InstrumentSerif_400Regular", size: 1.3, line: 1.04, track: -0.03 } },
  { key: "sacramento", name: "signature", em: 0.36, letters: { display: "Sacramento_400Regular", size: 1.7, line: 1.16, track: 0 } },
  { key: "caveat", name: "handwritten", em: 0.42, letters: { display: "Caveat_700Bold", size: 1.5, line: 1.05, track: 0 } },
  { key: "courier", name: "typewriter", em: 0.6, letters: { display: "CourierPrime_700Bold", size: 1.1, line: 1.15, track: -0.02 } },
];
/** and for everything else on the page */
export const BODY_FONTS: { key: string; name: string; body?: string; bold?: string }[] = [
  { key: "figtree", name: "clean" }, { key: "lora", name: "book", body: "Lora_400Regular", bold: "Lora_700Bold" }, { key: "grotesk", name: "modern", body: "SpaceGrotesk_400Regular", bold: "SpaceGrotesk_700Bold" }, { key: "poppins", name: "friendly", body: "Poppins_400Regular", bold: "Poppins_700Bold" }, { key: "courier", name: "typewriter", body: "CourierPrime_400Regular", bold: "CourierPrime_700Bold" },
];
export type VibeKey = "poster" | "haze" | "roadtrip" | "velvet" | "quiet" | "frame" | "backstage" | "album" | "typed" | "sunrise" | "notebook" | "varsity" | "arcade" | "garden" | "magazine" | "flyer" | "postcard" | "ink" | "studio" | "broadcast" | "midnight" | "lodge" | "supper" | "clubhouse" | "afterglow" | "summit" | "desktop" | "kraft" | "hello" | "seventies" | "reel";
/** laid over a photo (components/PhotoFx.tsx) */
export type Fx = "edges" | "fade" | "soft" | "dots" | "grain" | "lines" | "color" | "mono" | "duo" | "film" | "sepia" | "leak" | "dust" | "border" | "xerox";
/** a photo has one of these at a time: it decides the photo's own colours. the ready-made ones bring a few extras with them */
export const FX_LOOKS: [string, Fx[], number?][] = [["none", []], ["disposable", ["film", "leak", "grain"], 0.6], ["35mm", ["film", "border", "grain"], 0.6], ["faded", ["film"]], ["old print", ["sepia", "edges", "dust"], 0.6], ["sepia", ["sepia"]], ["black & white", ["mono"]], ["photocopy", ["xerox"]], ["zine", ["xerox", "duo"], 0.6], ["two colors", ["duo"]], ["dreamy", ["film", "soft", "leak"], 0.6], ["old tv", ["lines", "edges", "color"], 0.5]];
/** and any number of these on top */
export const FX_OVER: [Fx, string][] = [["leak", "light leak"], ["grain", "grain"], ["dust", "dust"], ["border", "film border"], ["edges", "dark edges"], ["color", "color wash"], ["fade", "fade out"], ["soft", "soft edges"], ["dots", "dots"], ["lines", "lines"]];
/** these set the photo's own colours, so only one at a time (photocopy and two colours can share) */
export const FX_ONE: Fx[] = ["film", "sepia", "mono", "xerox", "duo"];
/** how the big photo ends at the bottom. "overlap" slides the page up over it */
export type Edge = "straight" | "wave" | "curve" | "slant" | "torn" | "overlap";
export const EDGES: [Edge, string][] = [["straight", "straight"], ["wave", "wave"], ["curve", "curve"], ["slant", "slant"], ["torn", "torn"], ["overlap", "page on top"]];
/** what the page itself is printed on */
export type Back = "plain" | "dots" | "grid" | "lines" | "check" | "stripes" | "glow" | "deep" | "stars" | "grain" | "graph" | "bigdots" | "kraft" | "clouds";
export const BACKS: [Back, string][] = [["plain", "plain"], ["grain", "paper"], ["kraft", "rough paper"], ["dots", "dots"], ["bigdots", "polka dots"], ["grid", "grid"], ["graph", "graph paper"], ["lines", "lined"], ["stripes", "stripes"], ["check", "checks"], ["glow", "glow"], ["deep", "fade"], ["stars", "stars"], ["clouds", "clouds"]];
export type Tone = { /** the page under the photo */ paper: string; ink: string; /** buttons and small accents */ hot: string; onHot: string; card: string; /** a border round a framed photo */ rim?: string; /** the name on the photo */ name: string; /** laid over the photo, with how much of it */ wash?: [string, number]; /** how the wash mixes: "color" turns the photo into shades of it, "multiply" prints the photo on it */ mix?: "color" | "multiply"; dark?: boolean };
export type Vibe = {
  name: string; font: string; letters: Lettering;
  /** where the name sits on the photo */ spot: /** a wide photo across, the name under it */ "long" | /** the name, and a row of small photos */ "row" | /** photos that go by one at a time, the name over them */ "reel" | /** the name with photos sticking up behind the page */ "peek" | /** just their logo and name */ "logo" | /** just the name */ "plain" | "plainleft" | "top" | "middle" | "left" | "low" | "corner" | /** down the side on a computer, the page beside it */ "side" | /** a square sleeve with a card tucked over its corner */ "sleeve" | /** the photo in a frame of its own, the name on the page under it */ "card" | /** a round picture with the name under it */ "badge" | /** like a flyer: the name across the top, a framed photo, the rest under it */ "flyer" | /** words on the left, the photo on the right (stacked on a phone) */ "split" | /** the name in the middle with photos scattered round it */ "scatter" | /** words across the top, two photos under them */ "pair";
  /** scattered photos: little computer windows, or prints */ scatter?: "window" | "print"; /** the other pages as pills */ pills?: boolean; /** the one line gets a highlighter behind it */ mark?: boolean; /** what blocks of photos start with over them */ blockFx?: Fx[];
  /** what they changed about the one line */ lineLook?: TextLook; /** and about the name */ nameLook?: TextLook; /** the name against the size that fits */ by?: number; /** instead of the layout's own side */ align?: "left" | "center" | "right"; /** over the big photo, and how strong */ fx?: Fx[]; fxBy?: number; edge?: Edge; /** the one line in a script instead of plain */ say?: "script"; /** and stuck on the photo at an angle */ sticker?: boolean;
  /** the page's own background */ back?: Back; /** corners: 2 is square */ round?: number;
  /** the name: as big as this share of the width, and how wide a letter runs in this lettering */ big: number; em: number; lines: number;
  btnRound?: number; button: ButtonLook; /** the photo sits inside a border of the page's colour */ frame?: boolean;
  /** each letter cut a different height, like a hand-drawn band logo */ warp?: boolean;
  tones: Tone[];
  photo: "tape" | "strip" | "ink" | "bare"; words: "paper" | "box" | "line" | "bare" | /** tidy soft cards */ "card"; tilt: number; gap: number;
};
const plain = { photo: "bare", words: "card", tilt: 0, gap: 44 } as const;
export const VIBES: Record<VibeKey, Vibe> = {
  poster: { ...plain, words: "line", name: "poster", font: "Anton_400Regular", letters: { display: "Anton_400Regular", size: 1.35, line: 1.12, track: 0.005, upper: true }, spot: "top", big: 0.25, em: 0.47, lines: 2, button: "solid", tones: [
    { paper: "#10222E", ink: "#FBF4E2", hot: "#FFC61A", onHot: "#10222E", card: "#1A303E", name: "#FFC61A", dark: true },
    { paper: "#F7F1E4", ink: "#211B15", hot: "#C5331D", onHot: "#FFF8EC", card: "#FFFDF6", name: "#FFF8EC" },
    { paper: "#27101A", ink: "#FFEDE6", hot: "#FF7A59", onHot: "#27101A", card: "#381926", name: "#FFB199", dark: true },
    { paper: "#101A12", ink: "#EEF4E4", hot: "#BFE455", onHot: "#101A12", card: "#1B281D", name: "#D3F26A", dark: true }] },
  haze: { ...plain, back: "glow", round: 12, name: "haze", font: "PoiretOne_400Regular", letters: { display: "PoiretOne_400Regular", size: 1.4, line: 1.12, track: 0.02, upper: true }, spot: "middle", big: 0.19, em: 0.68, lines: 3, button: "line", tones: [
    { paper: "#F2E1DD", ink: "#4B2529", hot: "#9C4249", onHot: "#FFF6F2", card: "#FAF0ED", name: "#FFF6F2", wash: ["#A3555A", 0.62] },
    { paper: "#DDE6EC", ink: "#21323F", hot: "#35607F", onHot: "#F6FAFD", card: "#EDF3F7", name: "#F6FAFD", wash: ["#4A6F8D", 0.6] },
    { paper: "#E5E6D6", ink: "#33371F", hot: "#656D33", onHot: "#FBFBF0", card: "#F2F3E8", name: "#FBFBF0", wash: ["#7B8148", 0.58] },
    { paper: "#E6DFEC", ink: "#35264A", hot: "#6A4B93", onHot: "#FBF7FF", card: "#F2EDF6", name: "#FBF7FF", wash: ["#7A5E9E", 0.6] }] },
  roadtrip: { ...plain, words: "line", name: "roadtrip", font: "BebasNeue_400Regular", letters: { display: "BebasNeue_400Regular", size: 1.5, line: 1, track: 0.005, upper: true }, spot: "left", big: 0.26, em: 0.42, lines: 3, button: "solid", tones: [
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
  backstage: { ...plain, words: "line", name: "backstage", font: "BowlbyOne_400Regular", letters: { display: "BowlbyOne_400Regular", size: 1.05, line: 1.2, track: 0, upper: true }, spot: "side", big: 0.24, em: 0.74, lines: 2, button: "solid", warp: true, tones: [
    { paper: "#181818", ink: "#F4F1EA", hot: "#DFB545", onHot: "#181818", card: "#262626", name: "#DFB545", wash: ["#5A1FD6", 0.88], mix: "color", dark: true },
    { paper: "#14191A", ink: "#EEF5F1", hot: "#FF7FA5", onHot: "#14191A", card: "#212A2B", name: "#FF9DBA", wash: ["#087A6C", 0.88], mix: "color", dark: true },
    { paper: "#1B1412", ink: "#FBF0E6", hot: "#7FE0D2", onHot: "#1B1412", card: "#2B201D", name: "#9CF0E3", wash: ["#D4401C", 0.88], mix: "color", dark: true },
    { paper: "#131722", ink: "#F0F2FA", hot: "#F3E35B", onHot: "#131722", card: "#1E2434", name: "#F3E35B", wash: ["#1E4FD8", 0.88], mix: "color", dark: true }] },
  album: { ...plain, words: "line", back: "grain", name: "album", font: "PlayfairDisplay_700Bold", letters: { display: "PlayfairDisplay_700Bold", size: 1.15, line: 1.22, track: 0 }, spot: "sleeve", big: 0.085, em: 0.95, lines: 3, button: "line", tones: [
    { paper: "#DEDAD2", ink: "#17130F", hot: "#B75F43", onHot: "#FFF8F0", card: "#EBE8E1", name: "#17130F" },
    { paper: "#D5DDD6", ink: "#12201A", hot: "#3C6650", onHot: "#F5FBF6", card: "#E4EAE5", name: "#12201A" },
    { paper: "#E6DCE0", ink: "#24131A", hot: "#8C3A55", onHot: "#FFF5F8", card: "#F1E9EC", name: "#24131A" },
    { paper: "#1E1C1A", ink: "#F2ECE2", hot: "#C79A4B", onHot: "#1E1C1A", card: "#2B2825", name: "#F2ECE2", dark: true }] },
  typed: { ...plain, words: "line", back: "grain", name: "typed", font: "CourierPrime_700Bold", letters: { display: "CourierPrime_700Bold", size: 1.1, line: 0.98, track: -0.05, upper: true, body: "CourierPrime_400Regular", bold: "CourierPrime_700Bold" }, spot: "left", big: 0.17, em: 0.6, lines: 3, button: "solid", tones: [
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
  varsity: { ...plain, words: "line", name: "varsity", font: "ArchivoBlack_400Regular", letters: { display: "ArchivoBlack_400Regular", size: 1.1, line: 1.02, track: -0.03, upper: true }, spot: "low", big: 0.17, em: 0.72, lines: 3, button: "solid", back: "stripes", round: 2, tones: [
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
  magazine: { ...plain, words: "line", name: "magazine", font: "AbrilFatface_400Regular", letters: { display: "AbrilFatface_400Regular", size: 1.2, line: 1.02, track: -0.01, body: "Lora_400Regular", bold: "Lora_700Bold" }, spot: "card", big: 0.21, em: 0.54, lines: 3, button: "line", back: "plain", round: 0, tones: [
    { paper: "#FFFFFF", ink: "#111111", hot: "#D6232A", onHot: "#FFFFFF", card: "#F4F4F2", name: "#111111" },
    { paper: "#F3E9DA", ink: "#231A12", hot: "#8A3B1E", onHot: "#FFF8EF", card: "#FBF5EA", name: "#231A12" },
    { paper: "#0F0F0F", ink: "#F4F1EA", hot: "#F4F1EA", onHot: "#0F0F0F", card: "#1D1D1D", name: "#FFFFFF", dark: true }] },
  flyer: { ...plain, words: "line", name: "flyer", font: "Anton_400Regular", letters: { display: "Anton_400Regular", size: 1.35, line: 1.1, track: 0.005, upper: true }, spot: "flyer", big: 0.3, em: 0.48, lines: 2, button: "line", back: "grain", fx: ["mono", "grain"], fxBy: 0.5, tones: [
    { paper: "#3A3A3A", ink: "#F7F6F1", hot: "#F7F6F1", onHot: "#2A2A2A", card: "#484848", name: "#F7F6F1", dark: true },
    { paper: "#E8DDD9", ink: "#121010", hot: "#121010", onHot: "#FBF5F2", card: "#F4ECE9", name: "#121010" },
    { paper: "#1F3A5F", ink: "#F3F6FB", hot: "#FFD25E", onHot: "#14263F", card: "#2B4870", name: "#F3F6FB", dark: true },
    { paper: "#F2C230", ink: "#1A1505", hot: "#1A1505", onHot: "#F9E9B5", card: "#F7D565", name: "#1A1505" }] },
  postcard: { ...plain, name: "postcard", font: "LilitaOne_400Regular", letters: { display: "LilitaOne_400Regular", size: 1.2, line: 1.1, track: 0.02, upper: true }, spot: "flyer", big: 0.15, em: 0.57, lines: 2, button: "solid", round: 3, say: "script", sticker: true, tones: [
    { paper: "#ECEADB", ink: "#245A4C", hot: "#2F6B5B", onHot: "#FBFAF0", card: "#F8F7EC", rim: "#BFC5E0", name: "#2F6B5B" },
    { paper: "#EEECDD", ink: "#8E2F36", hot: "#C2484F", onHot: "#FFF8F0", card: "#F9F8EE", rim: "#B3D3A5", name: "#C2484F" },
    { paper: "#DCEBF3", ink: "#173F5F", hot: "#1F6FA8", onHot: "#F6FBFF", card: "#F0F7FB", rim: "#FFD27A", name: "#1F6FA8" },
    { paper: "#FBE3E8", ink: "#5B1E3A", hot: "#B5396B", onHot: "#FFF5F8", card: "#FFF3F5", rim: "#F6B26B", name: "#B5396B" }] },
  ink: { ...plain, name: "two inks", font: "ArchivoBlack_400Regular", letters: { display: "ArchivoBlack_400Regular", size: 1.1, line: 1, track: -0.045, upper: true }, spot: "card", big: 0.17, em: 0.74, lines: 3, button: "solid", round: 2, fx: ["duo"], fxBy: 0.6, tones: [
    { paper: "#2F6047", ink: "#F6D3E0", hot: "#F6D3E0", onHot: "#234A36", card: "#3B6E53", name: "#F6D3E0", dark: true },
    { paper: "#F5EBD8", ink: "#1F3FA8", hot: "#1F3FA8", onHot: "#FBF5E8", card: "#FCF7EC", name: "#1F3FA8" },
    { paper: "#571B33", ink: "#FFC9A3", hot: "#FFC9A3", onHot: "#43132A", card: "#692641", name: "#FFC9A3", dark: true },
    { paper: "#2E2260", ink: "#D9F26B", hot: "#D9F26B", onHot: "#221849", card: "#3B2D74", name: "#D9F26B", dark: true }] },
  studio: { ...plain, words: "line", name: "studio", font: "InstrumentSerif_400Regular", letters: { display: "InstrumentSerif_400Regular", size: 1.3, line: 1.02, track: -0.035, upper: true }, spot: "split", big: 0.19, em: 0.6, lines: 3, button: "line", round: 24, tones: [
    { paper: "#FEFEFB", ink: "#14130F", hot: "#14130F", onHot: "#FEFEFB", card: "#F3F2EC", name: "#14130F" },
    { paper: "#E9E4D9", ink: "#2A2318", hot: "#7A4A2B", onHot: "#FFF9F0", card: "#F5F1E8", name: "#2A2318" },
    { paper: "#1C211C", ink: "#EEF0E6", hot: "#C9D3A8", onHot: "#1C211C", card: "#293029", name: "#EEF0E6", dark: true }] },
  broadcast: { ...plain, name: "broadcast", font: "Oswald_600SemiBold", letters: { display: "Oswald_600SemiBold", size: 1.2, line: 1.16, track: 0 }, spot: "middle", big: 0.17, em: 0.5, lines: 2, button: "line", back: "deep", round: 4, edge: "wave", tones: [
    { paper: "#22282D", ink: "#F3F4F4", hot: "#F0837D", onHot: "#22191A", card: "#2E353B", name: "#FFFFFF", wash: ["#98302C", 0.82], mix: "color", dark: true },
    { paper: "#1B2433", ink: "#EEF3FA", hot: "#7DB7F0", onHot: "#101A28", card: "#273245", name: "#FFFFFF", wash: ["#1F5FA8", 0.82], mix: "color", dark: true },
    { paper: "#1D2A26", ink: "#EEF6F1", hot: "#7FD6A8", onHot: "#10201A", card: "#293833", name: "#FFFFFF", wash: ["#1D7A55", 0.82], mix: "color", dark: true }] },
  midnight: { ...plain, name: "midnight", font: "Poppins_700Bold", letters: { display: "Poppins_700Bold", size: 1.05, line: 1.1, track: -0.03, body: "Poppins_400Regular", bold: "Poppins_700Bold" }, spot: "low", align: "left", big: 0.13, em: 0.64, lines: 3, button: "solid", back: "deep", round: 14, fx: ["color"], fxBy: 0.55, tones: [
    { paper: "#24139A", ink: "#F3F0FF", hot: "#8B5CFF", onHot: "#FFFFFF", card: "#3424AC", name: "#FFFFFF", wash: ["#3A1FC9", 0.3], dark: true },
    { paper: "#0B3D4A", ink: "#EAFBFF", hot: "#16B8C4", onHot: "#04262E", card: "#164F5E", name: "#FFFFFF", wash: ["#0A5566", 0.3], dark: true },
    { paper: "#6A1139", ink: "#FFEFF5", hot: "#FF5C93", onHot: "#3A0620", card: "#7E2149", name: "#FFFFFF", wash: ["#7C1242", 0.3], dark: true }] },
  lodge: { ...plain, name: "lodge", font: "Righteous_400Regular", letters: { display: "Righteous_400Regular", size: 1.15, line: 1.1, track: -0.02 }, spot: "middle", big: 0.19, em: 0.6, lines: 2, button: "solid", round: 4, say: "script", fx: ["grain", "edges"], fxBy: 0.65, tones: [
    { paper: "#1A130D", ink: "#F7EFD9", hot: "#E9DD78", onHot: "#1F170C", card: "#291F16", name: "#E9DD78", wash: ["#1A0F06", 0.36], dark: true },
    { paper: "#14201B", ink: "#F2EFE0", hot: "#F2A65A", onHot: "#1E1409", card: "#20302A", name: "#F8C58C", wash: ["#0B1611", 0.36], dark: true },
    { paper: "#F1E7D2", ink: "#3A2413", hot: "#B5452C", onHot: "#FFF6EA", card: "#FAF4E6", name: "#FFE08A", wash: ["#1F1208", 0.34] }] },
  supper: { ...plain, name: "supper", font: "AbrilFatface_400Regular", letters: { display: "AbrilFatface_400Regular", size: 1.15, line: 1.14, track: 0.005 }, spot: "middle", big: 0.16, em: 0.56, lines: 3, button: "line", round: 0, say: "script", fx: ["edges"], fxBy: 0.4, tones: [
    { paper: "#D5654A", ink: "#FFF8F1", hot: "#FFE0A0", onHot: "#5A2012", card: "#C55840", name: "#FFFFFF", wash: ["#2A0F06", 0.22], dark: true },
    { paper: "#36513D", ink: "#F6F4E6", hot: "#F2CF7E", onHot: "#22372A", card: "#42604A", name: "#FFFFFF", wash: ["#0E1E12", 0.24], dark: true },
    { paper: "#F6E7D0", ink: "#43201B", hot: "#9C3B2B", onHot: "#FFF6EA", card: "#FDF5E8", name: "#FFFFFF", wash: ["#241009", 0.28] }] },
  clubhouse: { ...plain, words: "line", name: "clubhouse", font: "Sacramento_400Regular", letters: { display: "Sacramento_400Regular", size: 1.7, line: 1.16, track: 0 }, spot: "middle", align: "left", big: 0.26, em: 0.38, lines: 2, button: "line", round: 2, edge: "overlap", tones: [
    { paper: "#FFFFFF", ink: "#26302B", hot: "#A8642A", onHot: "#FFFFFF", card: "#F4F5F3", name: "#FFFFFF", wash: ["#0C1410", 0.3] },
    { paper: "#F5F0E6", ink: "#23314A", hot: "#2F5C8F", onHot: "#FFFFFF", card: "#FFFDF7", name: "#FFFFFF", wash: ["#0A1424", 0.3] },
    { paper: "#1D2420", ink: "#F0F1EA", hot: "#D7B06A", onHot: "#1D2420", card: "#2A332E", name: "#FFFFFF", wash: ["#070B09", 0.34], dark: true }] },
  afterglow: { ...plain, name: "afterglow", font: "Poppins_700Bold", letters: { display: "Poppins_700Bold", size: 1.05, line: 1.1, track: -0.03, upper: true, body: "Poppins_400Regular", bold: "Poppins_700Bold" }, spot: "split", big: 0.15, em: 0.73, lines: 4, button: "solid", back: "glow", round: 12, fx: ["color", "dots"], fxBy: 0.35, tones: [
    { paper: "#170507", ink: "#FBF2F1", hot: "#DB2B2F", onHot: "#FFFFFF", card: "#2A0E11", rim: "#3A1A1F", name: "#FFFFFF", wash: ["#170507", 0], dark: true },
    { paper: "#070B1E", ink: "#EFF3FF", hot: "#2E6BFF", onHot: "#FFFFFF", card: "#121938", rim: "#1E2850", name: "#FFFFFF", wash: ["#070B1E", 0], dark: true },
    { paper: "#07160F", ink: "#EDFBF3", hot: "#19B873", onHot: "#04140C", card: "#10261B", rim: "#1B3A2A", name: "#FFFFFF", wash: ["#07160F", 0], dark: true }] },
  summit: { ...plain, photo: "tape", tilt: 5, name: "summit", font: "Anton_400Regular", letters: { display: "Anton_400Regular", size: 1.35, line: 1.1, track: 0.005, upper: true }, spot: "low", big: 0.23, em: 0.48, lines: 2, button: "solid", back: "deep", round: 20, edge: "curve", tones: [
    { paper: "#2F5FC4", ink: "#F4F8FF", hot: "#FFFFFF", onHot: "#1E3E86", card: "#3F6ED0", name: "#FFFFFF", wash: ["#1A3C86", 0.18], dark: true },
    { paper: "#E2622E", ink: "#FFF7EE", hot: "#FFE27A", onHot: "#5A230C", card: "#E97646", name: "#FFFFFF", wash: ["#7A2A0C", 0.2], dark: true },
    { paper: "#DDEBF2", ink: "#15323F", hot: "#1C7293", onHot: "#FFFFFF", card: "#F2F8FB", name: "#FFFFFF", wash: ["#0F3A4D", 0.26] }] },
  desktop: { ...plain, name: "desktop", font: "Poppins_700Bold", letters: { display: "Poppins_700Bold", size: 1.05, line: 1.06, track: -0.045 }, spot: "scatter", scatter: "window", pills: true, mark: true, big: 0.15, em: 0.6, lines: 3, button: "solid", back: "clouds", round: 8, tones: [
    { paper: "#B4C7EC", ink: "#14161F", hot: "#14161F", onHot: "#F4F7FF", card: "#F1F5FD", rim: "#F7E96B", name: "#14161F" },
    { paper: "#F3C4D3", ink: "#3A1326", hot: "#3A1326", onHot: "#FFF1F5", card: "#FFF0F4", rim: "#D6F07A", name: "#3A1326" },
    { paper: "#BFE3CF", ink: "#12301F", hot: "#12301F", onHot: "#F0FBF4", card: "#EFFAF3", rim: "#FFC68A", name: "#12301F" },
    { paper: "#232A4A", ink: "#F2F4FF", hot: "#F2F4FF", onHot: "#1A2038", card: "#313A61", rim: "#5B49D6", name: "#F2F4FF", dark: true }] },
  kraft: { ...plain, photo: "tape", words: "paper", tilt: 4, name: "scrapbook", font: "InstrumentSerif_400Regular", letters: { display: "InstrumentSerif_400Regular", size: 1.3, line: 1.02, track: -0.03 }, spot: "scatter", scatter: "print", pills: true, big: 0.2, em: 0.46, lines: 3, button: "line", back: "kraft", round: 4, tones: [
    { paper: "#74503F", ink: "#FFF6E4", hot: "#FFE9C7", onHot: "#4A2F23", card: "#86604E", rim: "#E6D3A6", name: "#FFFBE9", dark: true },
    { paper: "#F0EDE6", ink: "#1C1814", hot: "#5A5048", onHot: "#FFFFFF", card: "#FFFFFF", rim: "#E5D6A8", name: "#1C1814" },
    { paper: "#C9B08A", ink: "#2B1D0E", hot: "#7A2E1F", onHot: "#FFF6E8", card: "#E0CDAE", rim: "#8FA58B", name: "#2B1D0E" },
    { paper: "#4A5A4B", ink: "#F6F4E6", hot: "#F0DDA8", onHot: "#2E3B2F", card: "#586A59", rim: "#E3B9A0", name: "#FFFDF0", dark: true }] },
  hello: { ...plain, words: "line", name: "hello", font: "Anton_400Regular", letters: { display: "Anton_400Regular", size: 1.35, line: 1.08, track: 0.01, upper: true }, spot: "pair", align: "left", big: 0.24, em: 0.49, lines: 3, button: "solid", round: 2, tones: [
    { paper: "#F0C8E4", ink: "#3A201A", hot: "#3A201A", onHot: "#FDEBF7", card: "#F9DFF1", name: "#3A201A" },
    { paper: "#FFE08A", ink: "#1B2A5E", hot: "#1B2A5E", onHot: "#FFF5D2", card: "#FFEDB8", name: "#1B2A5E" },
    { paper: "#BFE6DA", ink: "#0F3B34", hot: "#E2532F", onHot: "#FFF6F0", card: "#DDF4EC", name: "#0F3B34" },
    { paper: "#3E1F5C", ink: "#F6E9FF", hot: "#FFB35C", onHot: "#33164F", card: "#50306F", name: "#FFB35C", dark: true }] },
  seventies: { ...plain, photo: "tape", tilt: 3, name: "seventies", font: "Shrikhand_400Regular", letters: { display: "Shrikhand_400Regular", size: 1.15, line: 1.12, track: -0.005 }, spot: "card", big: 0.19, em: 0.6, lines: 2, button: "solid", back: "bigdots", round: 18, say: "script", fx: ["film", "leak", "grain"], fxBy: 0.55, blockFx: ["film", "grain"], tones: [
    { paper: "#F4E4C1", ink: "#4A2511", hot: "#D2601A", onHot: "#FFF6E3", card: "#FBF1DA", rim: "#E9A23B", name: "#B8430F" },
    { paper: "#7A3B1D", ink: "#FBE8C6", hot: "#F0A830", onHot: "#4A220E", card: "#8C4826", rim: "#E0702A", name: "#F8C25C", dark: true },
    { paper: "#DCE3C4", ink: "#2F3A1A", hot: "#7A8B2A", onHot: "#FDFDEB", card: "#EEF2DC", rim: "#E2B04A", name: "#4F5D17" },
    { paper: "#CFE3E2", ink: "#1E3F44", hot: "#D9633B", onHot: "#FFF5EC", card: "#E7F2F1", rim: "#F0C25A", name: "#1F6470" }] },
  reel: { ...plain, words: "line", photo: "strip", name: "35mm", font: "CourierPrime_700Bold", letters: { display: "CourierPrime_700Bold", size: 1.1, line: 1.12, track: -0.03, body: "CourierPrime_400Regular", bold: "CourierPrime_700Bold" }, spot: "low", align: "left", big: 0.13, em: 0.6, lines: 3, button: "line", back: "grain", round: 2, fx: ["film", "border", "grain"], fxBy: 0.6, blockFx: ["film", "grain"], tones: [
    { paper: "#141210", ink: "#F3EBDC", hot: "#F2A43A", onHot: "#1C1408", card: "#211E1A", name: "#F6B04A", dark: true },
    { paper: "#EDE6D6", ink: "#26201A", hot: "#B6432B", onHot: "#FFF6EC", card: "#F8F3E7", name: "#FFF2D8" },
    { paper: "#1D2A2B", ink: "#E9F0EA", hot: "#E9C46A", onHot: "#1C2420", card: "#283839", name: "#F4DB9A", dark: true }] },
};
/** the order they're offered in */
export const VIBE_KEYS: VibeKey[] = ["flyer", "desktop", "seventies", "midnight", "kraft", "hello", "reel", "postcard", "studio", "lodge", "sunrise", "backstage", "broadcast", "ink", "summit", "notebook", "supper", "poster", "afterglow", "album", "clubhouse", "arcade", "roadtrip", "garden", "magazine", "varsity", "typed", "frame", "velvet", "haze", "quiet"];
/** for finding one: a big photo, like a flyer, plain and roomy, or playful */
/** one thing to sort by: how it feels (a theme's name and picture already say how it's laid out) */
export const VIBE_GROUPS: [string, VibeKey[]][] = [["clean", ["studio", "quiet", "hello", "garden", "magazine", "album", "clubhouse", "frame", "sunrise"]], ["vintage", ["seventies", "reel", "kraft", "typed", "lodge", "postcard", "roadtrip", "supper"]], ["bold", ["poster", "flyer", "varsity", "ink", "broadcast", "summit"]],
  ["playful", ["desktop", "arcade", "notebook", "afterglow", "hello", "kraft", "sunrise"]], ["dark", ["midnight", "velvet", "backstage", "haze", "poster"]]];
/** what's first depends on whose page it is, and the first four are never alike */
const FIRST: Record<"club" | "creator" | "services", VibeKey[]> = { club: ["clubhouse", "varsity", "desktop", "summit", "kraft", "lodge", "poster", "garden"], creator: ["poster", "midnight", "desktop", "studio", "velvet", "reel", "seventies", "backstage"], services: ["studio", "hello", "flyer", "seventies", "quiet", "magazine", "sunrise", "postcard"] };
export const vibesFor = (who: keyof typeof FIRST, group?: string): VibeKey[] => { const in_ = VIBE_GROUPS.find((g) => g[0] === group)?.[1], all = [...FIRST[who], ...VIBE_KEYS.filter((k) => !FIRST[who].includes(k))]; return in_ ? all.filter((k) => in_.includes(k)) : all; };
/** the first five looks (a few hours on Jan 1) land on the nearest of these */
const WAS: Record<string, VibeKey> = { scrapbook: "frame", film: "roadtrip", zine: "poster", darkroom: "velvet", gallery: "quiet" };
export const vibeKey = (p?: { vibe?: string } | null): VibeKey | null => { const k = p?.vibe; return !k ? null : k in VIBES ? (k as VibeKey) : WAS[k] ?? null; };
/** One colour someone picks for their page, before any template: every template is then shown in it. */
/** how the one colour was used (pages from before Jan 2), or the accent that goes with it, in which case it's the background */
export type Mood = "light" | "dark" | "bold" | `#${string}`;
export const GROUNDS = ["#FFFFFF", "#FAF4EA", "#15110F"];
export const PICKS = ["#C8102E", "#E4572E", "#E9A21F", "#5B7A3A", "#1F7A4D", "#1C7C8C", "#2F6BD8", "#1B2A5E", "#6B3FD4", "#D63384", "#7A4A2B", "#1A1A1A"];
/** a whole set of colours out of that one, for a given template. words always read on their background */
/** The same colour, darker, without going muddy the way mixing in black does. */
const deeper = (h: string, by: number) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
  const s0 = d ? d / (1 - Math.abs(2 * l - 1)) : 0, hue = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const L = Math.max(0, l - by), s = s0 < 0.08 ? s0 : Math.min(0.92, s0 + by * 0.4), C = (1 - Math.abs(2 * L - 1)) * s, X = C * (1 - Math.abs((hue % 2) - 1)), m = L - C / 2, q = [[C, X, 0], [X, C, 0], [0, C, X], [0, X, C], [X, 0, C], [C, 0, X]][Math.floor(hue) % 6];
  return "#" + q.map((n) => Math.round((n + m) * 255).toString(16).padStart(2, "0")).join("");
};
const WHITE_PAGE = "#ffffff";
/** white behind everything: a breath of their own colour in it, so white cards sit on it, and words that are nearly black. plain white with
 *  white cards and grey-brown words looked washed out (Jan 2) */
const onWhite = (hit: string) => ({ paper: mix("#FFFFFF", hit, 0.042), ink: mix("#120D0B", hit, 0.1) });
export const fromColor = (x: string, mood: Mood, k: VibeKey): PageStyle => {
  const push = (h: string, to: string, on: string, want: number) => { let y = h; for (let i = 0; i < 14 && contrast(y, on) < want; i++) y = to === "#000000" ? deeper(y, 0.045) : mix(y, to, 0.12); return y; };
  const two = mood.startsWith("#"), hit = two ? mood : x, white = two && x.toLowerCase() === WHITE_PAGE ? onWhite(hit) : null;
  const paper = white ? white.paper : two ? x : mood === "bold" ? push(x, isDark(x) ? "#000000" : "#FFFFFF", isDark(x) ? "#FFFDF6" : "#1E1611", 5) : mood === "dark" ? mix("#0E0B0B", x, 0.2) : mix("#FFFFFF", x, 0.085);
  const dark = isDark(paper), ink = dark ? mix("#FFFFFF", x, 0.07) : white ? white.ink : push(mix("#140E0B", two ? hit : x, 0.16), "#000000", paper, 7);
  const hot = mood === "bold" ? ink : push(hit, dark ? "#FFFFFF" : "#000000", paper, 3.2), v = VIBES[k];
  return { theme: `${x}:${mood}`, paper, ink, hot, name: offPhoto(v) ? (mood === "light" || two ? push(hot, dark ? "#FFFFFF" : "#000000", paper, 4.5) : ink) : v.tones[0].mix === "multiply" ? ink : dark && mood !== "bold" && v.tones[0].name !== "#FFFFFF" ? hot : "#FFFDF6", ...(v.tones[0].wash?.[1] ? { tint: v.tones[0].mix === "multiply" ? paper : mix(x, "#0E0B0B", v.tones[0].mix ? 0.15 : 0.55) } : null) };
};
export const themeOf = (s?: PageStyle): [string, Mood] | null => { const m = s?.theme?.match(/^(#[0-9a-f]{6}):(light|dark|bold|#[0-9a-f]{6})$/i); return m ? [m[1], m[2] as Mood] : null; };
/** What someone changed from the template they picked. Everything's optional: what isn't here comes from the template. */
export type ButtonLook = "solid" | "line" | "soft" | "hard";
export type PageStyle = { /** these colours came off their picture, so a new picture changes them */ fromLogo?: boolean; /** how the top is laid out, instead of the template's own */ spot?: Vibe["spot"]; /** the one colour (and how dark) the rest came from */ theme?: string; paper?: string; ink?: string; hot?: string; /** their other colour: behind a card that's filled in */ second?: string; name?: string; /** laid over the photo, and how much (0 to 1) */ tint?: string; tintBy?: number; font?: string; body?: string; /** title size against the template's */ size?: number; /** which side the top's words sit on */ align?: "left" | "center" | "right"; /** the one line under the name */ line?: TextLook; /** and the rest about the name: its own lettering, effects, pieces of it */ title?: TextLook; upper?: boolean; button?: ButtonLook; /** its buttons' corners, when they aren't the same as the cards' */ btnRound?: number; fx?: Fx[]; fxBy?: number; edge?: Edge; say?: "script" | "plain"; /** the page's background, its corners */ back?: Back; round?: number };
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
  const f = s.font ? TITLE_FONTS.find((x) => x.key === s.font) : undefined, bd = s.body ? BODY_FONTS.find((x) => x.key === s.body) : undefined, grow = Math.min(3, Math.max(0.3, s.size ?? 1));
  const letters: Lettering = { ...(f ? { ...f.letters, body: base.letters.body, bold: base.letters.bold } : base.letters), ...(bd ? { body: bd.body, bold: bd.bold } : null), ...(s.upper !== undefined ? { upper: s.upper } : null) };
  // pages turned white before that was fixed get it too
  const OLD_INK = mix("#140E0B", "#FFFFFF", 0.3), th = themeOf(s), fix = th && th[0].toLowerCase() === WHITE_PAGE && th[1].startsWith("#") && s.paper?.toLowerCase() === WHITE_PAGE ? onWhite(th[1]) : null;
  const paper = fix?.paper ?? hex(s.paper), ink = (fix && s.ink?.toLowerCase() === OLD_INK ? fix.ink : undefined) ?? hex(s.ink), hot = hex(s.hot), name = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(s.name ?? "") ? s.name : undefined, tint = hex(s.tint);
  // the top laid out another way: words that were on the page may now be on the photo, or the other way round
  const spot = s.spot && s.spot !== base.spot ? s.spot : undefined, toPhoto = !!spot && offPhoto(base) && !offPhoto({ spot }), toPage = !!spot && !offPhoto(base) && offPhoto({ spot });
  const v: Vibe = { ...base, ...(spot ? { spot, align: undefined, frame: undefined, warp: undefined, scatter: base.scatter ?? "print" } : null), ...(s.align ? { align: s.align } : null), ...(s.line ? { lineLook: s.line } : null), font: f?.letters.display ?? base.font, letters, em: (f?.em ?? base.em) * (s.upper === false && (f?.letters.upper ?? base.letters.upper) ? 0.9 : 1), by: grow, nameLook: s.title, button: s.button ?? base.button, btnRound: s.btnRound, fx: s.fx ?? base.fx, fxBy: s.fxBy ?? base.fxBy, edge: s.edge ?? base.edge, say: s.say ? (s.say === "script" ? "script" : undefined) : base.say, back: s.back ?? base.back, round: s.round ?? base.round, warp: !spot && base.warp && (!f || f.letters.display === base.font),
    tones: base.tones.map((t) => { const pp = paper ?? t.paper, ii = ink ?? t.ink, hh = hot ?? t.hot; return { ...t, paper: pp, ink: ii, hot: hh, onHot: hot ? readOn(hh) : t.onHot, card: paper || ink ? (isDark(pp) ? mix(pp, "#FFFFFF", 0.07) : mix(pp, "#FFFFFF", 0.88)) : t.card, dark: isDark(pp), name: name ?? (toPhoto ? "#FFFDF6" : toPage && contrast(pp, t.name) < 3 ? (contrast(pp, hh) >= 3 ? hh : ii) : t.name),
      ...(tint ? { wash: [tint, s.tintBy ?? t.wash?.[1] ?? 0.4] as [string, number] } : s.tintBy !== undefined && t.wash ? { wash: [t.wash[0], s.tintBy] as [string, number] } : null) }; }) };
  if (own.size > 300) own.clear();
  own.set(key, v); return v;
};
export const toneOf = (v: Vibe, n?: number): Tone => v.tones[(n ?? 0) % v.tones.length];

/** How wide a word really is in a look's lettering, as a share of its size. Measured when the browser has the font, and a
 *  careful guess until then. */
let pen: CanvasRenderingContext2D | null | undefined;
const sized = new Map<string, number>();
export const wordWidth = (word: string, v: Vibe) => {
  const t = v.letters.upper || v.spot === "sleeve" || v.warp ? word.toUpperCase() : word, track = v.spot === "sleeve" ? 0.42 : v.letters.track, key = `${v.font}|${t}`;
  let w = sized.get(key);
  if (w === undefined && typeof document !== "undefined") try {
    if (document.fonts?.check(`40px "${v.font}"`) && Array.from(document.fonts as unknown as Iterable<FontFace>).some((f) => f.family.replace(/"/g, "") === v.font && f.status === "loaded")) { pen ??= document.createElement("canvas").getContext("2d"); if (pen) { pen.font = `100px "${v.font}"`; w = pen.measureText(t).width / 100; if (sized.size > 2000) sized.clear(); sized.set(key, w); } }
  } catch { /* guess */ }
  return (w ?? t.length * v.em) * (v.warp ? 1.08 : 1) + t.length * track;
};
/** The biggest the name can be set and still fit whole: every word inside the width on one line, no more lines than the
 *  look allows, and no taller than `tall` all together. */
export function fitName(name: string, v: Vibe, width: number, most = 1e3, tall = 1e4) {
  const words = name.trim().split(/\s+/).map((w) => wordWidth(w, v)), gap = wordWidth("n", v) * 0.55, least = most < 60 ? 6 : 15, line = v.letters.line;
  for (let px = Math.min(most, Math.round(width * v.big)); px > least; px -= 1) {
    const room = (width * 0.985) / px; if (words.some((w) => w > room)) continue;
    let lines = 1, at = 0; for (const w of words) { const need = (at ? gap : 0) + w; if (at + need > room) { lines++; at = w; } else at += need; }
    if (lines <= Math.max(v.lines, Math.min(words.length, 3)) && lines * px * line <= tall) return px;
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
  const pale = !t.dark && contrast(t.paper, "#FFFFFF") < 1.2, line = mix(t.paper, t.ink, pale ? 0.08 : 0.13), soft = mix(t.paper, pale ? t.hot : t.ink, pale ? 0.07 : 0.055);
  switch (v.back) {
    case "dots": return { backgroundImage: `radial-gradient(${mix(t.paper, t.ink, 0.2)} 1.3px, transparent 1.6px)`, backgroundSize: "20px 20px" };
    case "grid": return { backgroundImage: `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`, backgroundSize: "26px 26px" };
    case "lines": return { backgroundImage: `linear-gradient(transparent 31px, ${mix(t.paper, t.ink, 0.16)} 31px)`, backgroundSize: "100% 32px" };
    case "stripes": return { backgroundImage: `repeating-linear-gradient(90deg, ${soft} 0 46px, transparent 46px 92px)` };
    case "check": return { backgroundImage: `conic-gradient(${soft} 25%, transparent 0 50%, ${soft} 0 75%, transparent 0)`, backgroundSize: "56px 56px" };
    case "glow": return { backgroundImage: `radial-gradient(120% 620px at 15% 0%, ${mix(t.paper, t.hot, pale ? 0.24 : 0.42)}, transparent 70%), radial-gradient(110% 760px at 100% 320px, ${mix(t.paper, t.wash?.[0] ?? "#FFFFFF", 0.5)}, transparent 72%)` };
    case "deep": return { backgroundImage: `linear-gradient(180deg, ${t.paper}, ${mix(t.paper, t.dark ? "#000000" : t.hot, t.dark ? 0.48 : pale ? 0.1 : 0.22)} 1500px)` };
    case "graph": return { backgroundImage: `linear-gradient(${mix(t.paper, t.dark ? "#9CC4E4" : "#6FB3D6", 0.42)} 1px, transparent 1px), linear-gradient(90deg, ${mix(t.paper, t.dark ? "#9CC4E4" : "#6FB3D6", 0.42)} 1px, transparent 1px)`, backgroundSize: "34px 34px" };
    case "bigdots": return { backgroundImage: `radial-gradient(${mix(t.paper, t.rim ?? t.hot, 0.24)} 9px, transparent 9.6px), radial-gradient(${mix(t.paper, t.rim ?? t.hot, 0.24)} 9px, transparent 9.6px)`, backgroundSize: "64px 64px", backgroundPosition: "0 0, 32px 32px" };
    case "kraft": return { backgroundImage: pale ? grain(0.1) : `${FIBRE}, ${grain(0.2)}` };
    case "clouds": { const w = mix(t.paper, "#FFFFFF", t.dark ? 0.16 : 0.82); return { backgroundImage: [[16, 8, 34, 9], [34, 13, 26, 7], [86, 22, 30, 10], [70, 27, 22, 6], [8, 48, 26, 8], [52, 55, 40, 9], [30, 60, 22, 6], [92, 74, 26, 9], [22, 86, 36, 8]].map(([x, y, a, b]) => `radial-gradient(${a}% ${b}% at ${x}% ${y}%, ${w}, ${w}88 42%, transparent 74%)`).join(","), backgroundSize: "100% 980px" }; }
    case "stars": return { backgroundImage: [[18, 24, 1.2], [122, 88, 0.9], [64, 150, 1.5], [170, 30, 0.8], [200, 176, 1.1]].map(([x, y, r]) => `radial-gradient(circle at ${x}px ${y}px, ${mix(t.paper, t.ink, 0.6)} ${r}px, transparent ${r + 0.6}px)`).join(","), backgroundSize: "220px 210px" };
    case "grain": return { backgroundImage: grain(0.16) };
    default: return {};
  }
};
/** the flecks in rough paper */
const FIBRE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='320'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.09 .13' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.1 0 0 0 0 0.06 0 0 0 0 0.03 0 1.5 0 0 -0.66'/%3E%3C/filter%3E%3Crect width='320' height='320' filter='url(%23n)' opacity='.5'/%3E%3C/svg%3E")`;
export const grain = (o: number) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 ${o} 0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)'/%3E%3C/svg%3E")`;
/** Paper, corners and motion, which only the web can do. Nothing here is needed to read the page. */
export const VIBE_CSS = `
[data-vibe]{position:relative}
[data-vibe] *{overflow-wrap:break-word}
[data-vibe] *:not([data-round]):not([dir=auto]):not([data-toolpill] *){border-radius:var(--vr,2px)!important}
[data-vibe=typed] [data-in] img{filter:grayscale(1) contrast(1.15);mix-blend-mode:multiply}
[data-vibe] svg:not([data-round]):not([data-toolpill] *),[data-vibe] svg *:not([data-round]):not([data-toolpill] *),[data-vibe] [data-flat]:not([data-round]):not([data-toolpill] *){border-radius:0!important}
[data-vibe] [data-btn][data-btn][data-btn][data-btn]{border-radius:var(--vb,var(--vr,2px))!important}
[data-vibe] [data-disc] *:not([data-round]){border-radius:50%!important}
[data-vibe] [data-sq][data-sq][data-sq] *{border-radius:0!important}
[data-snap]{transition:transform 190ms cubic-bezier(.2,1.5,.4,1)}
[data-blk] [data-in]{animation:none!important}
@media (hover:hover){[data-snap]:not([data-blk] *):hover{transform:rotate(0deg) scale(1.035)!important;z-index:5}}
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
export const offPhoto = (v: Pick<Vibe, "spot">) => ["sleeve", "card", "badge", "flyer", "split", "scatter", "pair", "long", "row", "peek", "logo", "plain", "plainleft"].includes(v.spot);
/** headers that take a few photos, and how many. and the ones with none at all */
export const MANY: Partial<Record<Vibe["spot"], number>> = { scatter: 6, pair: 2, row: 4, peek: 3, reel: 8 };
export const bareTop = (v: Pick<Vibe, "spot">) => ["logo", "plain", "plainleft"].includes(v.spot);
