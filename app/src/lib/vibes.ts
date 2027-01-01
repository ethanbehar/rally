// A page's whole look in one pick. Nobody is asked about fonts, margins or hex codes: a vibe sets the paper, the
// lettering, how photos are framed and how things move, and "shuffle" rolls every tilt and overlap again, so two
// clubs with the same blocks don't end up with the same page. Clubs, creators and booking pages all use these.
// "rally" is the app's own look and what a page has until someone picks.
import { darkPalette, lightPalette, type Colors, type Lettering } from "./theme";

export type VibeKey = "scrapbook" | "film" | "zine" | "darkroom" | "gallery";
/** [paper, ink, what stands out, cards, words on what stands out] */
type Tone = [string, string, string, string, string];
export type Vibe = {
  name: string; font: string; letters: Lettering; tones: Tone[]; dark?: number[];
  /** how a photo sits when the block doesn't say */ photo: "tape" | "strip" | "ink" | "bare";
  /** how a block of words sits */ words: "paper" | "box" | "line" | "bare";
  tilt: number; gap: number;
};
export const VIBES: Record<VibeKey, Vibe> = {
  scrapbook: { name: "scrapbook", font: "Caveat_700Bold", letters: { display: "Caveat_700Bold", size: 1.5, line: 1.02, track: 0 }, photo: "tape", words: "paper", tilt: 2.6, gap: 26,
    tones: [["#EDE3D0", "#3B2C23", "#B8453A", "#FFFDF7", "#FFFDF7"], ["#F4DDE1", "#4A2630", "#B03A5B", "#FFFBFB", "#FFFBFB"], ["#DCE6EE", "#26384A", "#2F5F8F", "#FBFDFF", "#FBFDFF"], ["#E0E7D3", "#2F3B25", "#57752F", "#FDFEF8", "#FDFEF8"], ["#CDB594", "#33241A", "#7A2E22", "#FFF9EC", "#FFF9EC"]] },
  film: { name: "film", font: "SpaceMono_700Bold", letters: { display: "SpaceMono_700Bold", size: 0.92, line: 1.25, track: -0.04, body: "SpaceMono_400Regular", bold: "SpaceMono_700Bold" }, photo: "strip", words: "line", tilt: 0, gap: 30,
    tones: [["#EFEBE1", "#26221C", "#D4581C", "#FBF8F0", "#FFF8EE"], ["#E3E6DD", "#20281F", "#3E7A3B", "#F6F8F1", "#F6F8F1"], ["#F1DFC2", "#3A2712", "#B5301F", "#FCF3E1", "#FCF3E1"], ["#1B1916", "#EFE7D8", "#F08A2C", "#292621", "#1B1916"]], dark: [3] },
  zine: { name: "zine", font: "Anton_400Regular", letters: { display: "Anton_400Regular", size: 1.9, line: 1.08, track: -0.005, upper: true }, photo: "ink", words: "box", tilt: 1.2, gap: 30,
    tones: [["#F2DE4B", "#141210", "#141210", "#FFFEF6", "#F2DE4B"], ["#F59AC0", "#1A0E14", "#1A0E14", "#FFF5FA", "#F59AC0"], ["#ECE8DF", "#141210", "#D9301F", "#FFFFFF", "#FFFFFF"], ["#A9D65B", "#12180A", "#12180A", "#FBFFF2", "#A9D65B"], ["#2F49D1", "#FFFDF2", "#FFFDF2", "#2238B0", "#2F49D1"]], dark: [4] },
  darkroom: { name: "darkroom", font: "InstrumentSerif_400Regular_Italic", letters: { display: "InstrumentSerif_400Regular_Italic", size: 1.75, line: 1.02, track: -0.02 }, photo: "bare", words: "bare", tilt: 0, gap: 40,
    tones: [["#120C0C", "#F3E6DF", "#E5483A", "#211616", "#FFF3EE"], ["#0C111B", "#E4EAF4", "#7FA6EE", "#171F2D", "#0C111B"], ["#0E130E", "#E8EEDF", "#B3D65F", "#1A221A", "#0E130E"], ["#150F1A", "#F0E6F5", "#D58AE0", "#231A2B", "#150F1A"]], dark: [0, 1, 2, 3] },
  gallery: { name: "gallery", font: "InstrumentSerif_400Regular", letters: { display: "InstrumentSerif_400Regular", size: 1.8, line: 1.02, track: -0.025 }, photo: "bare", words: "line", tilt: 0, gap: 46,
    tones: [["#FCFBF8", "#1C1916", "#1C1916", "#F2EFE8", "#FCFBF8"], ["#E4DFD5", "#24201B", "#7A2F22", "#EFEBE3", "#FCFBF8"], ["#DDE3E6", "#1B2429", "#234C66", "#EBEFF1", "#FCFBF8"], ["#EBDCD6", "#2E1C18", "#8A3324", "#F5EBE7", "#FCFBF8"]] },
};
export const VIBE_KEYS = Object.keys(VIBES) as VibeKey[];
export const vibeOf = (p?: { vibe?: string } | null): Vibe | null => (p?.vibe && p.vibe in VIBES ? VIBES[p.vibe as VibeKey] : null);
export const toneOf = (v: Vibe, n?: number): Tone => v.tones[(n ?? 0) % v.tones.length];

const mix = (a: string, b: string, t: number) => {
  const x = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(x(a, i) + (x(b, i) - x(a, i)) * t).toString(16).padStart(2, "0")).join("");
};
const made = new Map<string, Colors>();
/** the app's colours, repainted for a page */
export function paintOf(p?: { vibe?: string; tone?: number } | null): Colors | null {
  const v = vibeOf(p); if (!v) return null;
  const n = (p!.tone ?? 0) % v.tones.length, key = `${p!.vibe}${n}`, had = made.get(key); if (had) return had;
  const [bg, ink, hot, card] = v.tones[n], base = v.dark?.includes(n) ? darkPalette : lightPalette;
  const soft = mix(bg, ink, 0.1), div = mix(bg, ink, 0.18), quiet = mix(ink, bg, 0.24);
  const c: Colors = { ...base, bg, card, paper: card, soft, warm: bg, ink, muted: quiet, muted2: quiet, faint: mix(ink, bg, 0.34), line: div, div, edge: div, grey1: div, grey3: soft, stone: soft, tile: card, ph: mix(ink, card, 0.4),
    roseInk: hot, pinkInk: hot, rose: hot, denim: hot, tanInk: hot, glass: card, glassBar: card, press: v.dark?.includes(n) ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.07)" };
  made.set(key, c); return c;
}
export const hotOf = (p?: { vibe?: string; tone?: number } | null) => { const v = vibeOf(p); return v ? toneOf(v, p!.tone)[2] : null; };
/** the words that go on that colour */
export const onHotOf = (p?: { vibe?: string; tone?: number } | null) => { const v = vibeOf(p); return v ? toneOf(v, p!.tone)[4] : null; };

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
[data-vibe=scrapbook]{background-image:${grain(0.17)}}
[data-vibe=film]{background-image:${grain(0.34)}}
[data-vibe=darkroom]{background-image:${grain(0.16)}}
[data-vibe=zine]{background-image:radial-gradient(rgba(0,0,0,.13) 1px,transparent 1.2px);background-size:7px 7px}
[data-vibe=zine] *,[data-vibe=film] [data-sq] *{border-radius:0!important}
[data-vibe=gallery] *{border-radius:1px!important}
[data-vibe=darkroom] *{border-radius:3px!important}
[data-vibe=film] img,[data-vibe=film] video{filter:contrast(1.06) saturate(1.12) sepia(.14)}
[data-vibe=zine] [data-ink] img,[data-vibe=zine] [data-ink] video{filter:grayscale(1) contrast(1.28);transition:filter 160ms}
[data-vibe=zine] [data-ink]:hover img,[data-vibe=zine] [data-ink]:hover video{filter:none}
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
