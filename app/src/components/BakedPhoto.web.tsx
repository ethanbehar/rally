// A photo with its look painted into it once, on a canvas, instead of by filters and blends the phone has to redo as it scrolls. With those,
// a strip of film photos on an iPhone showed purple squares until each photo caught up, and again on the way back (Jan 2).
// What's painted is the same sum the browser does for the filters in PhotoFx, in the same order.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { atOf } from "./Pix";
import { mix, type Fx } from "@/lib/vibes";

type Look = { fx: Fx[]; by: number; light: string; dark: string; hot: string; paper: string; grain: string; dust: string };
/** what can be painted in. the rest (dots, lines, a border) is plain shapes laid over it */
export const BAKES: Fx[] = ["film", "sepia", "xerox", "duo", "mono", "leak", "color", "edges", "dust", "grain"];

const pics = new Map<string, Promise<HTMLImageElement>>();
const load = (src: string) => {
  let p = pics.get(src);
  if (!p) { p = new Promise((ok, no) => { const i = new window.Image(); i.crossOrigin = "anonymous"; i.decoding = "async"; i.onload = () => ok(i); i.onerror = no; i.src = src; }); pics.set(src, p); p.catch(() => pics.delete(src)); if (pics.size > 60) pics.delete(pics.keys().next().value!); }
  return p;
};
const rgba = (h: string, o: number) => `rgba(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(",")},${Math.max(0, Math.min(1, o)).toFixed(3)})`;

/** sepia, grey, contrast and the rest, one after another like the browser does them */
function tone(d: Uint8ClampedArray, { fx, by }: Look) {
  const on = (k: Fx) => fx.includes(k), steps: ((p: Float32Array) => void)[] = [];
  const grid = (m: number[]) => steps.push((p) => { const r = p[0], g = p[1], b = p[2]; p[0] = m[0] * r + m[1] * g + m[2] * b; p[1] = m[3] * r + m[4] * g + m[5] * b; p[2] = m[6] * r + m[7] * g + m[8] * b; });
  const sepia = (a: number) => { const s = 1 - a; grid([0.393 + 0.607 * s, 0.769 - 0.769 * s, 0.189 - 0.189 * s, 0.349 - 0.349 * s, 0.686 + 0.314 * s, 0.168 - 0.168 * s, 0.272 - 0.272 * s, 0.534 - 0.534 * s, 0.131 + 0.869 * s]); };
  const sat = (s: number) => grid([0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s]);
  const line = (k: number, plus: number) => steps.push((p) => { p[0] = p[0] * k + plus; p[1] = p[1] * k + plus; p[2] = p[2] * k + plus; });
  const contrast = (k: number) => line(k, 127.5 * (1 - k)), bright = (k: number) => line(k, 0);
  if (on("film")) { sepia(0.12 + by * 0.2); sat(1 + by * 0.3); contrast(1 - by * 0.1); bright(1 + by * 0.08); }
  if (on("sepia")) { sepia(0.45 + by * 0.5); contrast(0.94); bright(1.06); }
  if (on("xerox")) { sat(0); bright(1.3); contrast(1.5 + by * 1.1); } else if (on("duo")) { sat(0); bright(1.25 + by * 0.35); contrast(1.15); } else if (on("mono")) { sat(0); contrast(1 + by * 0.25); }
  if (!steps.length) return false;
  const p = new Float32Array(3), cut = (x: number) => (x < 0 ? 0 : x > 255 ? 255 : x);
  for (let i = 0; i < d.length; i += 4) { p[0] = d[i]; p[1] = d[i + 1]; p[2] = d[i + 2]; for (const s of steps) { s(p); p[0] = cut(p[0]); p[1] = cut(p[1]); p[2] = cut(p[2]); } d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; }
  return true;
}

async function paint(el: HTMLCanvasElement, path: string, src: string, look: Look, w: number, h: number) {
  const on = (k: Fx) => look.fx.includes(k), { by } = look;
  const [img, grain, dust] = await Promise.all([load(src), on("grain") ? load(look.grain) : null, on("dust") ? load(look.dust) : null]);
  const px = Math.min(2, window.devicePixelRatio || 1, 1400 / Math.max(w, h)), W = Math.max(1, Math.round(w * px)), H = Math.max(1, Math.round(h * px));
  const off = document.createElement("canvas"); off.width = W; off.height = H; const g = off.getContext("2d", { willReadFrequently: true })!;
  // filling the box, showing the part somebody chose, as close as they chose
  const at = atOf(path), [ax, ay, zoom] = at ?? [50, 50, 1], k = Math.max(W / img.naturalWidth, H / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
  g.save(); g.translate((W * ax) / 100, (H * ay) / 100); g.scale(Math.max(1, zoom), Math.max(1, zoom)); g.translate((-W * ax) / 100, (-H * ay) / 100);
  g.imageSmoothingQuality = "high"; g.drawImage(img, ((W - iw) * ax) / 100, ((H - ih) * ay) / 100, iw, ih); g.restore();
  const d = g.getImageData(0, 0, W, H); if (tone(d.data, look)) g.putImageData(d, 0, 0);
  const lay = (fill: string | CanvasGradient | CanvasPattern, how: GlobalCompositeOperation = "source-over", o = 1) => { g.globalCompositeOperation = how; g.globalAlpha = o; g.fillStyle = fill; g.fillRect(0, 0, W, H); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; };
  /** an oval glow, its size a share of the box */
  const oval = (x: number, y: number, rx: number, ry: number, stops: [number, string][], how?: GlobalCompositeOperation) => {
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); stops.forEach(([n, c]) => r.addColorStop(Math.min(1, n), c));
    g.save(); g.globalCompositeOperation = how ?? "source-over"; g.translate(x * W, y * H); g.scale(rx * W, ry * H); g.fillStyle = r; g.fillRect(-x / rx - 1, -y / ry - 1, 1 / rx + 2, 1 / ry + 2); g.restore();
  };
  if (on("duo")) { lay(look.light, "multiply"); lay(look.dark, "lighten"); }
  if (on("film")) { lay(`rgb(${[46, 32, 52].map((x) => Math.round(x * (0.5 + by * 0.8))).join(",")})`, "lighten"); lay(mix("#FFFFFF", "#FFE2AE", 0.35 + by * 0.55), "multiply"); }
  if (on("leak")) { oval(-0.06, 0.96, 0.46, 0.7, [[0, `rgba(255,190,60,${0.25 + by * 0.5})`], [0.7, "rgba(255,190,60,0)"]], "screen"); oval(1.04, 0.12, 0.7, 0.9, [[0, `rgba(255,120,20,${0.45 + by * 0.5})`], [0.42, `rgba(255,70,40,${by * 0.4})`], [0.72, "rgba(255,70,40,0)"]], "screen"); }
  if (on("color")) { const t = (125 * Math.PI) / 180, L = (Math.abs(W * Math.sin(t)) + Math.abs(H * Math.cos(t))) / 2, x = Math.sin(t) * L, y = -Math.cos(t) * L, n = g.createLinearGradient(W / 2 - x, H / 2 - y, W / 2 + x, H / 2 + y); n.addColorStop(0, rgba(look.hot, 0.45 + by * 0.5)); n.addColorStop(0.52, rgba(look.hot, by * 0.22)); n.addColorStop(1, rgba(look.paper, 0.3 + by * 0.5)); lay(n); }
  if (on("edges")) { const far = Math.SQRT1_2 * 1.08; oval(0.5, 0.5, far, far, [[0, "rgba(8,5,4,0)"], [(58 - by * 28) / 108, "rgba(8,5,4,0)"], [1, `rgba(8,5,4,${0.4 + by * 0.52})`]]); }
  if (dust) { g.globalCompositeOperation = "screen"; g.globalAlpha = 0.35 + by * 0.6; const s = Math.max(W, H); g.drawImage(dust, (W - s) / 2, (H - s) / 2, s, s); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
  if (grain) { g.globalCompositeOperation = "overlay"; g.globalAlpha = 0.2 + by * 0.4; const s = 200 * px; for (let y = 0; y < H; y += s) for (let x = 0; x < W; x += s) g.drawImage(grain, x, y, s, s); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
  el.width = W; el.height = H; el.getContext("2d")!.drawImage(off, 0, 0);
}

export function BakedPhoto({ path, src, look, children, raw }: { path: string; src: string; look: Look; /** in its own shape, never cropped */ raw?: boolean; /** how it's drawn when it can't be painted */ children: ReactNode }) {
  const el = useRef<HTMLCanvasElement | null>(null), [bad, setBad] = useState(false), [up, setUp] = useState(false), [shape, setShape] = useState(0.8), key = JSON.stringify([path, src, look]);
  useEffect(() => {
    const x = el.current; if (!x || bad) return;
    let live = true, done = "", near = false;
    const draw = () => { const w = x.clientWidth, h = x.clientHeight; if (!near || !w || !h || done === `${w}x${h}`) return; done = `${w}x${h}`; paint(x, path, src, look, w, h).then(() => { if (live) setUp(true); }, () => { if (live) setBad(true); }); };
    // not until it's nearly on screen: sideways too, so the next few in a strip are ready before you get to them
    if (raw) load(src).then((i) => { if (live && i.naturalWidth) setShape(Math.max(0.45, Math.min(2.4, i.naturalWidth / i.naturalHeight))); }, () => {});
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near = true; draw(); } }, { rootMargin: "900px 1400px" }), ro = new ResizeObserver(draw);
    io.observe(x); ro.observe(x); return () => { live = false; io.disconnect(); ro.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, bad]);
  if (bad) return <>{children}</>;
  return <canvas ref={el} aria-hidden style={{ display: "block", width: "100%", ...(raw ? { aspectRatio: String(shape) } : { height: "100%" }), opacity: up ? 1 : 0, transition: "opacity 160ms" }} />;
}
