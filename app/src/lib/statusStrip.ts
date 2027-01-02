// The strip behind the clock in the home-screen app on an iPhone.
//
// iOS 26 blurs the top of any home-screen web app whose page runs up behind the clock (the "black-translucent" setting),
// and nothing the page draws can switch that off. So the page now starts below the clock, and iOS paints the strip one
// flat colour: the background-color of a fixed, full-width thing more than 10px tall at the very top. That thing is an
// invisible 11px line (its colour is clipped to text, and it has none). Without it the blur comes back.
// The colour is whatever's at the top of the screen right now: the page, a popup's shade over it, or the photo's own.
type RGB = [number, number, number];
const ID = "rl-strip", SHADE = 0.62;   // photos at the top of a page have a dark shade over them, so the strip does too
const photos = new Map<string, RGB | null>();
let now = "", due: ReturnType<typeof setTimeout> | null = null;

const parse = (s: string): [number, number, number, number] | null => {
  const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null;
  const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return [r, g, b, a];
};
/** the average colour along the top of a photo as it's cropped on screen */
function photoTop(img: HTMLImageElement): RGB | null | undefined {
  const src = img.currentSrc || img.src; if (!src || !img.naturalWidth) return undefined;
  if (photos.has(src)) return photos.get(src);
  photos.set(src, null);
  const box = img.getBoundingClientRect(), copy = new Image();
  // its own copy of the photo: one loaded without asking first can be shown but not read
  copy.crossOrigin = "anonymous";
  copy.onload = () => {
    try {
      const nw = copy.naturalWidth, nh = copy.naturalHeight, k = Math.max(box.width / nw, box.height / nh) || 1;
      const sw = box.width / k, sh = box.height / k, cv = document.createElement("canvas"); cv.width = 16; cv.height = 2;
      const g = cv.getContext("2d")!; g.drawImage(copy, (nw - sw) / 2, (nh - sh) / 2, sw, sh * 0.1, 0, 0, 16, 2);
      const d = g.getImageData(0, 0, 16, 2).data, sum = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) sum[j] += d[i + j];
      photos.set(src, sum.map((v) => Math.round((v / (d.length / 4)) * SHADE)) as RGB); paint();
    } catch {}
  };
  copy.src = /^(data|blob):/.test(src) ? src : src + (src.includes("?") ? "&" : "?") + "strip=1";
  return null;
}
function look(): RGB | null {
  const root = document.documentElement, wide = window.innerWidth * 0.95, over: [number, number, number, number][] = [];
  // photos behind a page let touches through, which also hides them from this lookup
  root.setAttribute("data-probe", "");
  const hits = document.elementsFromPoint(window.innerWidth / 2, 3);
  root.removeAttribute("data-probe");
  let base: RGB | null = null;
  for (const el of hits) {
    if ((el as HTMLElement).offsetWidth < wide) continue;
    if (el.tagName === "VIDEO") { base = [27, 21, 18]; break; }
    if (el.tagName === "IMG") { const p = photoTop(el as HTMLImageElement); if (p) { base = p; break; } continue; }
    // drawn banners say what colour their top is
    const own = (el as HTMLElement).dataset?.strip;
    if (own) { const h = parseInt(own.slice(1), 16); base = [h >> 16, (h >> 8) & 255, h & 255].map((v) => Math.round(v * SHADE)) as RGB; break; }
    const c = parse(getComputedStyle(el).backgroundColor);
    if (!c || !c[3]) continue;
    if (c[3] >= 0.98) { base = [c[0], c[1], c[2]]; break; }
    over.push(c);
  }
  if (!base) return null;
  for (const [r, g, b, a] of over.reverse()) base = [r, g, b].map((v, i) => Math.round(v * a + base![i] * (1 - a))) as RGB;
  return base;
}
function paint() {
  if (document.hidden) return;
  const c = look(); if (!c) return;
  const col = `rgb(${c.join(", ")})`; if (col === now) return;
  now = col;
  // a new line each time rather than a new colour on the old one: iOS holds on to the colour it first read
  const old = document.getElementById(ID), line = document.createElement("div");
  line.id = ID; line.setAttribute("aria-hidden", "true"); line.style.backgroundColor = col;
  document.body.appendChild(line); old?.remove();
}
export function installStatusStrip() {
  if (typeof window === "undefined" || (navigator as unknown as { standalone?: boolean }).standalone !== true) return;
  const soon = (ms: number) => { if (!due) due = setTimeout(() => { due = null; paint(); }, ms); };
  document.addEventListener("scroll", () => soon(90), { capture: true, passive: true });
  document.addEventListener("click", () => { for (const ms of [60, 350, 800]) setTimeout(paint, ms); }, true);
  window.addEventListener("popstate", () => { for (const ms of [60, 400]) setTimeout(paint, ms); });
  document.addEventListener("visibilitychange", () => soon(50));
  setInterval(paint, 1500); paint();
}
