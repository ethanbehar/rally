// A club's own colours, read off its picture, so its page starts out looking like it: black or white behind everything, their
// colour on top, and their other one behind a card here and there. Web only (it's drawn small on a canvas). A black and white picture has none to give, and that's fine.
import { createContext, useEffect, useState } from "react";
import { Platform } from "react-native";
import { contrast, fromColor, type Mood, type PageStyle, type VibeKey } from "@/lib/vibes";

/** what goes behind (black for a dark picture, white for a light one), what stands out on it, and their other colour if there is one */
export type LogoTheme = [string, Mood, string?];
export const BLACK = "#100c0c", WHITE = "#ffffff";
const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
/** from the picture's own pixels, 4 numbers each */
export const themeFrom = (d: ArrayLike<number>): LogoTheme | null => {
  const bins = new Map<number, { w: number; n: number; r: number; g: number; b: number }>(); let all = 0, ink = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue; all++;
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]], hi = Math.max(r, g, b), lo = Math.min(r, g, b), sat = hi ? (hi - lo) / hi : 0; if (hi < 55) ink++; if (sat < 0.3 || hi < 50) continue;
    const span = hi - lo, h = (hi === r ? ((g - b) / span + 6) % 6 : hi === g ? (b - r) / span + 2 : (r - g) / span + 4) * 60, k = Math.round(h / 24) % 15, w = (sat * (hi / 255)) ** 3, x = bins.get(k) ?? { w: 0, n: 0, r: 0, g: 0, b: 0 };
    x.w += w; x.n++; x.r += r * w; x.g += g * w; x.b += b * w; bins.set(k, x);
  }
  const list = [...bins].filter(([, x]) => x.n > all * 0.015).sort((a, b) => b[1].n - a[1].n); if (!list.length) return null;
  const of = (x: { w: number; r: number; g: number; b: number }) => hex(x.r / x.w, x.g / x.w, x.b / x.w), far = (a: number, b: number) => Math.min(Math.abs(a - b), 15 - Math.abs(a - b)) >= 2;
  const main = of(list[0][1]), next = list.find(([k]) => far(k, list[0][0])), two = next ? [main, of(next[1])] : [main], dark = ink > all * 0.2, back = dark ? BLACK : WHITE;
  // the one that reads best on it stands out, and the other goes behind whole cards
  const [hot, other] = [...two].sort((a, b) => contrast(b, back) - contrast(a, back)); return [back, hot as Mood, other];
};
const had = new Map<string, LogoTheme | null>();
export const logoTheme = (url: string): Promise<LogoTheme | null> => new Promise((done) => {
  if (had.has(url)) { done(had.get(url)!); return; } if (Platform.OS !== "web" || typeof document === "undefined") { done(null); return; }
  const img = new window.Image(), end = (x: LogoTheme | null) => { had.set(url, x); done(x); }; img.crossOrigin = "anonymous";
  img.onload = () => { try { const cv = document.createElement("canvas"); cv.width = cv.height = 64; const g = cv.getContext("2d")!; g.drawImage(img, 0, 0, 64, 64); end(themeFrom(g.getImageData(0, 0, 64, 64).data)); } catch { end(null); } };
  img.onerror = () => end(null); img.src = url;
});
export const useLogoTheme = (url?: string | null) => { const [t, setT] = useState<LogoTheme | null>(null); useEffect(() => { let on = true; setT(null); if (url) void logoTheme(url).then((x) => { if (on) setT(x); }); return () => { on = false; }; }, [url]); return t; };
/** whose page is being made: every template is shown in their colours until they pick others */
export const LogoCtx = createContext<LogoTheme | null>(null);
export const logoStyle = (t: LogoTheme, k: VibeKey): PageStyle => ({ ...fromColor(t[0], t[1], k), second: t[2], fromLogo: true });
