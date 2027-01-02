// The strip behind the clock in the home-screen app on an iPhone.
//
// iOS 26 blurs the top of any home-screen web app whose page runs up behind the clock (the "black-translucent" setting),
// and nothing the page draws can switch that off. So the page now starts below the clock, and iOS paints the strip one
// flat colour: the background-color of a fixed, full-width thing more than 10px tall at the very top. That thing is an
// invisible 11px line (its colour is clipped to text, and it has none). Without it the blur comes back.
// The colour is whatever's at the top of the screen right now: the page, a popup's shade over it, or the photo's own.
// A photo also melts into that colour at its top edge (`data-stripfade`), so the strip reads as more of the photo and not as
// a bar on top of it.
type RGB = [number, number, number];
const ID = "rl-strip";
const photos = new Map<string, RGB | null>();
let melted: HTMLElement | null = null, melts = true, inset = 0;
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
      photos.set(src, sum.map((v) => Math.round(v / (d.length / 4))) as RGB); paint();
    } catch {}
  };
  copy.src = /^(data|blob):/.test(src) ? src : src + (src.includes("?") ? "&" : "?") + "strip=1";
  return null;
}
/** how solid something looks, counting everything it sits inside */
const solid = (el: Element) => { let o = 1; for (let p: Element | null = el; p && o > 0.02; p = p.parentElement) o *= Number(getComputedStyle(p).opacity || 1); return o; };
const known = new WeakMap<Element, { at: number; out: [number, number, number, number][]; sure: boolean }>();
/** the shades lying over a photo (dark at the top, so a white logo can be read), as they are at its very top */
function shades(pic: Element): [number, number, number, number][] {
  // letting every element on the page answer is slow, and shades don't change by themselves: look again only now and then
  const had = known.get(pic); if (had?.sure && Date.now() - had.at < 20_000) return had.out;
  const root = document.documentElement, out: [number, number, number, number][] = [];
  root.setAttribute("data-probe-all", "");
  const hits = document.elementsFromPoint(window.innerWidth / 2, 3);
  root.removeAttribute("data-probe-all");
  for (const el of hits) {
    if (el === pic) break;
    if ((el as HTMLElement).offsetWidth < window.innerWidth * 0.95) continue;
    const st = getComputedStyle(el), g = st.backgroundImage, o = solid(el);
    if (o < 0.03) continue;
    // shades run straight down; a slanted or round one barely touches the top edge
    const down = g.startsWith("linear-gradient") && (!/^linear-gradient\((to|-?[\d.]+deg)/.test(g) || /^linear-gradient\((180deg|to bottom)/.test(g));
    for (const c of [down ? parse(g) : null, parse(st.backgroundColor)]) if (c && c[3] * o > 0.01 && c[3] * o < 0.98) out.push([c[0], c[1], c[2], c[3] * o]);
  }
  // kept only once two looks in a row agree: the first ones catch the opening screen and photos still fading in
  known.set(pic, { at: Date.now(), out, sure: !!had && String(had.out) === String(out) });
  return out;
}
const mixed = (base: RGB, over: [number, number, number, number][]) => [...over].reverse().reduce<RGB>((b, [r, g, l, a]) => [r, g, l].map((v, i) => Math.round(v * a + b[i] * (1 - a))) as RGB, base);

/** `raw` is the photo's own colour before its shades: what it melts into, since the shades lie over that too */
function look(): { col: RGB; raw?: RGB; melt?: HTMLElement } | null {
  const root = document.documentElement, wide = window.innerWidth * 0.95, over: [number, number, number, number][] = [];
  // photos behind a page let touches through, which also hides them from this lookup
  root.setAttribute("data-probe", "");
  try {
    for (const el of document.elementsFromPoint(window.innerWidth / 2, 3) as HTMLElement[]) {
      if (el.offsetWidth < wide) continue;
      const o = solid(el); if (o < 0.03) continue;
      if (el.tagName === "VIDEO") return { col: mixed([27, 21, 18], over) };
      if (el.tagName === "IMG") {
        if (o < 0.5) continue;
        const raw = photoTop(el as HTMLImageElement); if (!raw) continue;
        return { raw, melt: (el.offsetParent as HTMLElement | null) ?? undefined, col: mixed(mixed(raw, shades(el)), over) };
      }
      // drawn banners say what colour their top is
      const own = el.dataset?.strip;
      if (own) { const h = parseInt(own.slice(1), 16), raw: RGB = [h >> 16, (h >> 8) & 255, h & 255]; return { raw, melt: el, col: mixed(mixed(raw, shades(el)), over) }; }
      const c = parse(getComputedStyle(el).backgroundColor);
      if (!c || !c[3]) continue;
      if (c[3] * o >= 0.98) return { col: mixed([c[0], c[1], c[2]], over) };
      over.push([c[0], c[1], c[2], c[3] * o]);
    }
    return null;
  } finally { root.removeAttribute("data-probe"); }
}
function melt(el: HTMLElement | undefined, raw: RGB | undefined) {
  if (melted && melted !== el) { melted.removeAttribute("data-stripfade"); melted = null; }
  if (!el || !raw || !melts) return;
  // (drawn on the box the photo is laid out in, never the plain wrapper between them: that has no height of its own, and
  // giving it a position makes the photo vanish)
  const y = Math.max(0, Math.round(-el.getBoundingClientRect().top));
  if (melted !== el) el.style.setProperty("--melt-y", `${y}px`);
  el.style.setProperty("--melt", raw.join(",")); el.setAttribute("data-stripfade", ""); melted = el;
}
/** Something has scrolled up to the top: it fades out into it instead of being cut off. Under the clock, or under a page's own title bar
 *  when that's solid. It's laid out the same whether or not the page runs up behind the clock. */
let fade: HTMLElement | null = null;
function under(photo: boolean, col: string) {
  let at = -1, ink = col, by: Element | null = null;
  const mid = window.innerWidth / 2, wide = window.innerWidth * 0.9, scrolls = (p: Element) => p.scrollTop > 6 && p.scrollHeight > p.clientHeight + 6 && /auto|scroll/.test(getComputedStyle(p).overflowY);
  const paper = (x: Element) => { const c = parse(getComputedStyle(x).backgroundColor); return c && c[3] > 0.9 ? c : null; };
  if (!photo) for (const y of [14, 100]) {
    const pile = (document.elementsFromPoint(mid, y + inset) as HTMLElement[]).filter((x) => x.id !== ID && x !== fade && solid(x) > 0.1);
    let p: Element | null = null; for (const x of pile) { for (p = x; p && p !== document.body && !scrolls(p); ) p = p.parentElement; if (p && p !== document.body) break; p = null; if (y > 50 && paper(x)) break; }
    if (!p) continue;
    const box = p.getBoundingClientRect(); if (box.width < wide || box.left > 3 || box.top > inset + 130) break;   // (not a popup: its top is its own)
    at = Math.max(0, box.top); by = p;
    // a solid title bar lying over the scroller: the fade starts at its bottom edge. one you can see through keeps its logo and buttons
    // in front of the fade, which is drawn right on top of the scroller and under everything that floats over it
    if (box.top < inset + 14) for (const x of (document.elementsFromPoint(mid, 14 + inset) as HTMLElement[])) {
      if (p.contains(x)) break; if (x.id === ID || x === fade || solid(x) < 0.1) continue;
      if (x.offsetWidth >= wide && paper(x)) { const r = x.getBoundingClientRect(); at = r.height > 160 ? -1 : r.bottom; break; }
      if (x.children.length === 0 && x.textContent?.trim()) {
        let bar: Element = x; while (bar.parentElement && !bar.parentElement.contains(p)) bar = bar.parentElement;
        const full = [bar, ...Array.from(bar.querySelectorAll("*"))].some((e) => (e as HTMLElement).offsetWidth >= wide && paper(e) && solid(e) > 0.6), r = bar.getBoundingClientRect(); if (full && r.height < 160) at = r.bottom; break;
      }
    }
    if (at > inset + 2) for (let b: Element | null = p; b; b = b.parentElement) { const c = paper(b); if (c) { ink = `${c[0]},${c[1]},${c[2]}`; break; } }
    break;
  }
  if (!fade) { if (at < 0) return; fade = document.createElement("div"); fade.id = "rl-stripfade"; fade.setAttribute("aria-hidden", "true"); }
  if (at < 0 || !by?.parentElement) { fade.style.opacity = "0"; return; }
  if (fade.previousElementSibling !== by) { fade.style.opacity = "0"; by.after(fade); void fade.offsetHeight; }
  const low = at > inset + 2, from = (fade.offsetParent ?? document.body).getBoundingClientRect().top;
  fade.style.setProperty("--melt", ink); fade.style.top = `${(low ? at : 0) - from}px`; fade.style.setProperty("--clock", low ? "0px" : `${inset}px`); fade.style.opacity = "1";
}
function paint() {
  if (document.hidden) return;
  const c = look(); if (!c) return;
  under(!!c.melt, c.col.join(","));
  melt(c.melt, c.raw);
  const col = `rgb(${c.col.join(", ")})`; if (col === now) return;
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
  // an icon added before this (see above) still has the page running up behind the clock: nothing to melt into there
  const gauge = document.createElement("div"); gauge.style.cssText = "position:fixed;top:0;width:0;height:env(safe-area-inset-top);visibility:hidden";
  document.body.appendChild(gauge); inset = gauge.offsetHeight; melts = inset === 0; gauge.remove();
  setInterval(paint, 1500); paint();
}
