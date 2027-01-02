// How words on a page look: a whole box of them, or just the part that was picked out. The words themselves stay plain text;
// the parts with a look of their own are kept beside them as [from, to, look], and move along as the words change.
import type { TextLook, TextPart } from "@/lib/api";
import { BODY_FONTS, TITLE_FONTS, type PageStyle, type Vibe } from "@/lib/vibes";

type Look = Omit<TextLook, "parts" | "align">;
const same = (a: Look, b: Look) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
const clean = <X extends object>(x: X) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== false && v !== null)) as X;
export const isPlain = (l?: TextLook) => !l || !Object.keys(clean(l)).some((k) => k !== "parts" || l.parts?.length);

/** the words cut into runs that look the same all the way along */
export function runsOf(text: string, parts: TextPart[] = []): { from: number; text: string; look: Look }[] {
  if (!text) return [];
  const cuts = [...new Set([0, text.length, ...parts.flatMap((p) => [p[0], p[1]])])].filter((n) => n >= 0 && n <= text.length).sort((a, b) => a - b), out: { from: number; text: string; look: Look }[] = [];
  for (let i = 0; i < cuts.length - 1; i++) { const [a, b] = [cuts[i], cuts[i + 1]], look = clean(Object.assign({}, ...parts.filter((p) => p[0] <= a && p[1] >= b).map((p) => p[2]))) as Look, last = out[out.length - 1];
    if (last && same(last.look, look)) last.text += text.slice(a, b); else out.push({ from: a, text: text.slice(a, b), look }); }
  return out;
}
/** one part changed: `x` goes on top of whatever's there. something that's undefined comes off */
export function paintPart(text: string, parts: TextPart[] = [], from: number, to: number, x: Look): TextPart[] {
  const edges = runsOf(text, [...parts, [from, to, {}]]), all: TextPart[] = [];
  for (const r of edges) for (const [a, b] of [[r.from, Math.min(r.from + r.text.length, from)], [Math.max(r.from, from), Math.min(r.from + r.text.length, to)], [Math.max(r.from, to), r.from + r.text.length]] as const) {
    if (b <= a) continue; const look = clean(a >= from && b <= to ? { ...r.look, ...x } : r.look) as Look; if (!Object.keys(look).length) continue;
    const last = all[all.length - 1]; if (last && last[1] === a && same(last[2], look)) last[1] = b; else all.push([a, b, look]); }
  return all;
}
/** the words changed from `was` to `now`: the parts move with them. typing at the end of one carries it on */
export function moveParts(was: string, now: string, parts: TextPart[] = []): TextPart[] {
  if (was === now || !parts.length) return parts;
  let a = 0; while (a < was.length && a < now.length && was[a] === now[a]) a++;
  let z = 0; while (z < was.length - a && z < now.length - a && was[was.length - 1 - z] === now[now.length - 1 - z]) z++;
  const end = was.length - z, by = now.length - was.length;
  const at = (n: number, tail: boolean) => (n < a || (n === a && !tail) ? n : n >= end ? n + by : tail ? Math.min(Math.max(a, n + Math.min(0, by)), now.length) : Math.min(end + by, now.length));
  return parts.map(([f, t, l]) => [at(f, false), at(t, true), l] as TextPart).filter((p) => p[1] > p[0]);
}
/** a change to the whole box: it goes on everything, over anything a part had of the same */
export const paintAll = (look: TextLook, x: TextLook): TextLook => clean({ ...look, ...x, parts: look.parts?.map(([a, b, l]) => [a, b, Object.fromEntries(Object.entries(l).filter(([k]) => !(k in x)))] as TextPart).filter((p) => Object.keys(p[2]).length) });

export const FX = [["shadow", "shadow"], ["lift", "lifted"], ["block", "block"], ["outline", "outline"], ["hollow", "hollow"], ["glow", "glow"], ["echo", "echo"]] as const;
export const TEX = [["fade", "fade"], ["foil", "foil"], ["grain", "grain"], ["worn", "worn"], ["dots", "dots"], ["stripes", "stripes"], ["check", "check"]] as const;
const noise = (freq: string, row: string) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='${row}'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E")`;
const FILL: Record<string, [string, string?]> = {
  fade: ["linear-gradient(180deg, rgba(255,255,255,0.62), rgba(255,255,255,0) 52%, rgba(0,0,0,0.42))"],
  foil: ["linear-gradient(112deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.75) 18%, rgba(0,0,0,0.22) 36%, rgba(255,255,255,0.55) 52%, rgba(0,0,0,0.3) 70%, rgba(255,255,255,0.6) 86%, rgba(0,0,0,0.12) 100%)"],
  grain: [noise(".8", "0 0 0 0 0.06 0 0 0 0 0.04 0 0 0 0 0.03 0 0 0 2.6 -1.15"), "150px 150px"],
  dots: ["radial-gradient(rgba(0,0,0,0.34) 26%, transparent 30%)", "0.13em 0.13em"],
  stripes: ["repeating-linear-gradient(135deg, rgba(255,255,255,0.42) 0 0.045em, rgba(255,255,255,0) 0.045em 0.11em)"],
  check: ["conic-gradient(rgba(0,0,0,0.26) 25%, transparent 0 50%, rgba(0,0,0,0.26) 0 75%, transparent 0)", "0.22em 0.22em"],
};
const see = (h: string, by: number) => { const base = h.slice(0, 7), own = h.length === 9 ? parseInt(h.slice(7), 16) / 255 : 1; return base + Math.round(own * by * 255).toString(16).padStart(2, "0"); };
export const fontOf = (key?: string) => { if (!key) return undefined; const b = key.startsWith("b:") ? BODY_FONTS.find((f) => f.key === key.slice(2)) : undefined; return b ? { family: b.body ?? "Figtree_500Medium", letters: undefined, em: 0.55 } : (() => { const t = TITLE_FONTS.find((f) => f.key === key); return t ? { family: t.letters.display, letters: t.letters, em: t.em } : undefined; })(); };
/** what goes on the words themselves. `part`: it's a piece of a box, so its size and lettering are its own too */
export function wordCss(l: Look, part?: boolean): Record<string, string | number> {
  const s: Record<string, string | number> = {}, by = l.fxBy ?? 0.5, fx = l.fxColor ?? "#1A120C";
  if (part) { if (l.color) s.color = l.color; if (l.size) s.fontSize = `${l.size}em`; const f = fontOf(l.font); if (f) s.fontFamily = f.family; if (l.upper) s.textTransform = "uppercase"; }
  if (l.bold) s.fontWeight = 800; if (l.italic) s.fontStyle = "italic";
  const deco = [l.under ? "underline" : "", l.strike ? "line-through" : ""].filter(Boolean).join(" "); if (deco) { s.textDecorationLine = deco; s.textDecorationThickness = "0.07em"; s.textUnderlineOffset = "0.14em"; }
  if (l.back) { s.backgroundColor = l.back; s.padding = "0.02em 0.16em"; s.borderRadius = "0.12em"; s.boxDecorationBreak = "clone"; s.WebkitBoxDecorationBreak = "clone"; }
  const em = (n: number) => `${n.toFixed(3)}em`;
  if (l.fx === "shadow") s.textShadow = `${em(0.02 + 0.06 * by)} ${em(0.03 + 0.07 * by)} ${em(0.03 + 0.1 * by)} ${see(fx, 0.75)}`;
  if (l.fx === "lift") s.textShadow = `0 ${em(0.04 + 0.12 * by)} ${em(0.16 + 0.5 * by)} ${see(fx, 0.9)}`;
  if (l.fx === "block") s.textShadow = `${em(0.02 + 0.08 * by)} ${em(0.02 + 0.08 * by)} 0 ${fx}`;
  if (l.fx === "outline") { s.WebkitTextStroke = `${em(0.03 + 0.14 * by)} ${fx}`; s.paintOrder = "stroke fill"; s.textShadow = "none"; }
  if (l.fx === "hollow") { s.WebkitTextStroke = `${em(0.01 + 0.05 * by)} currentcolor`; s.WebkitTextFillColor = "transparent"; s.textShadow = "none"; }
  if (l.fx === "glow") { const g = l.fxColor ?? "#FF6FB1"; s.textShadow = [0.06, 0.16, 0.36].map((r) => `0 0 ${em(r * (0.5 + by * 1.4))} ${g}`).join(","); }
  if (l.fx === "echo") s.textShadow = [1, 2, 3].map((n) => `${em(n * (0.02 + 0.06 * by))} ${em(n * (0.02 + 0.06 * by))} 0 ${see(l.fxColor ?? "#C8102E", 0.75 - n * 0.2)}`).join(",");
  if (l.tex === "worn") { const m = noise(".09 .13", "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -9 0 0 6"); s.maskImage = m; s.WebkitMaskImage = m; }
  else if (l.tex && FILL[l.tex]) {
    // the letters are a window onto the texture. a shadow has to go behind that, so it's cast by the letters as a whole
    const [img, size] = FILL[l.tex]; s.backgroundColor = "currentcolor"; s.backgroundImage = img; if (size) s.backgroundSize = size; s.backgroundClip = "text"; s.WebkitBackgroundClip = "text"; s.WebkitTextFillColor = "transparent"; delete s.borderRadius;
    const cast = s.textShadow && s.textShadow !== "none" ? String(s.textShadow).split(/,(?![^(]*\))/).map((x) => x.trim().split(" ")).map((x) => (x[2] === "0" || /em$/.test(x[2]) ? `drop-shadow(${x[0]} ${x[1]} ${x[2] === "0" ? "0" : `calc(${x[2]} * 0.5)`} ${x[3]})` : "")).filter(Boolean).slice(0, 2).join(" ") : ""; s.textShadow = "none"; if (cast) { s.filter = cast; }
  }
  return s;
}
/** the looks that sit on the words rather than on their box */
const INK = ["bold", "italic", "under", "strike", "back", "fx", "fxBy", "fxColor", "tex"] as const;
export const onWords = (l?: TextLook): Look => (l ? (clean(Object.fromEntries(INK.map((k) => [k, l[k]]))) as Look) : {});

/** the name and the one line on the header keep theirs in the page's style, where the older settings already were */
export const headLook = (s: PageStyle | undefined, on: string): TextLook => (on === "name" ? clean({ ...s?.title, color: s?.name, align: s?.align, size: s?.size, upper: s?.upper }) : clean({ ...s?.line, align: s?.align }));
export const withHead = (s: PageStyle | undefined, on: string, l: TextLook): PageStyle => { const { color, align, size, upper, ...rest } = l; const some = (x: object) => (Object.keys(clean(x)).length ? clean(x) : undefined);
  return on === "name" ? { ...s, name: color, align, size, upper, title: some(rest) } : { ...s, align, line: some({ ...rest, color, size, upper }) }; };
/** the lettering of the name, when it was given one of its own */
export const nameVibe = (v: Vibe): Vibe => { const f = fontOf(v.nameLook?.font); if (!f) return v; const up = v.nameLook?.upper ?? f.letters?.upper; return { ...v, font: f.family, em: f.em, warp: false, letters: { ...v.letters, ...(f.letters ?? { display: f.family, size: 1, line: 1.2, track: 0 }), upper: up } }; };
/** anything typed and not sent on yet goes first, so a look lands on the words as they are. true if something did */
export const pending = new Set<() => boolean>();
export const flushWords = () => [...pending].map((f) => f()).some(Boolean);
/** what the next change is, so steps back come one at a time: a color, then a size, and never both at once */
export const step = { k: "" };
