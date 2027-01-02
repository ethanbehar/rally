// The flyer maker, as in the prototype: pick a look, tap any text on the flyer to change it, add your own text and
// pictures and drag them around, recolor anything. The flyer itself is drawn on a canvas by /fly.js.
import qrcode from "qrcode-generator";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Modal } from "react-native";
import { isDark } from "@/lib/isDark";
import { useWide } from "@/lib/wide";
import { ALL_LOOKS, GR, PAL, PHS, PRESETS, SEARCH_WORDS, THEMES, themeFor, type FlyBg, type FlyPreset } from "@/lib/flyerData";
import { useColors, fx, rad } from "@/lib/theme";

export type FlyerCtx = { title: string; when: string; place: string; free: string; host: string; details?: string; dates?: { d: string; t: string }[]; link?: string };
type Box = { id: string; kind: "text" | "img"; text?: string; src?: string; x: number; y: number; size?: number; w?: number; align?: "left" | "center" | "right"; color?: string; color2?: string; font?: "clean" | "hand" | "serif"; rad?: string; logo?: boolean };
type Look = {
  preset: string; tpl: string; bg: string; fx: Record<string, boolean>; font: string; inkO: string; accO: string; bgWord: string | null;
  fcol: Record<string, string>; fcol2: Record<string, string>; remap: Record<string, string>; fsz: Record<string, number>;
  sub: string; hostO: string | null; c1: string; c2: string; ctype: "smooth" | "glow" | "blend";
  name: string; when: string; place: string; free: string;
};
type Hit = { k: string; l: number; t: number; w: number; h: number };
type CP = { t: "pal" | "box" | "field" | "ink" | "acc"; n: 1 | 2; k?: string };

const FAMS = { clean: "Outfit, Figtree, sans-serif", hand: "Caveat, cursive", serif: "Georgia, 'Times New Roman', serif" } as const;
const WEIGHT = { clean: 800, hand: 700, serif: 700 } as const;
const SWS = [fx.ink, "#1d1a16", fx.cream, fx.rose, "#e2354f", "#e8602c", "#E5B472", "#9cbf8f", "#0d6b58", "#3fb6c6", fx.denim, "#7a2a91", "#f06ca5", fx.denimSoft];
const FREE = ["nothing", "snacks", "free food", "food trucks", "free drinks", "free swag", "free entry"];
const FX: [string, string][] = [["doodles", "doodles"], ["grain", "paper grain"], ["scribble", "scribble"], ["wave", "rally wave"], ["sparkles", "sparkles"], ["dots", "dots"], ["tape", "tape"], ["duck", "duck"], ["snow", "snow"]];
const isHex = (c?: string | null) => /^#[0-9a-f]{6}$/i.test(c || "");
const lum = (hx: string) => { const r = parseInt(hx.slice(1, 3), 16), g = parseInt(hx.slice(3, 5), 16), b = parseInt(hx.slice(5, 7), 16); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const h2l = (hx: string): [number, number, number] => { const r = parseInt(hx.slice(1, 3), 16) / 255, g = parseInt(hx.slice(3, 5), 16) / 255, b = parseInt(hx.slice(5, 7), 16) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, sa = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; sa = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [Math.round(h), Math.round(sa * 100), Math.round(l * 100)]; };
const l2h = (h: number, sa: number, l: number) => { sa /= 100; l /= 100; const k = (n: number) => (n + h / 30) % 12; const a = sa * Math.min(l, 1 - l); const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return "#" + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join(""); };
const swatch = (b: FlyBg) => b.photo ? `url(${b.photo}) center / cover no-repeat` : b.grad ? `linear-gradient(160deg, ${b.grad.join(", ")})` : b.mesh ? b.mesh[1].map(([x, y, c]) => `radial-gradient(circle at ${x * 100}% ${y * 100}%, ${c} 0, transparent 60%)`).join(", ") + ", " + b.mesh[0] : (b.fill ?? fx.pink);

// ---------- the renderer ----------
let loading: Promise<void> | null = null;
function loadRenderer(): Promise<void> {
  if (loading) return loading;
  loading = new Promise<void>((res) => {
    // the flyer's own fonts, from this site (the canvas can't use them until they've loaded)
    const faces: [string, string, string][] = [["Outfit", "500", "Outfit_500Medium"], ["Outfit", "600", "Outfit_600SemiBold"], ["Outfit", "700", "Outfit_700Bold"], ["Outfit", "800", "Outfit_800ExtraBold"], ["Outfit", "900", "Outfit_900Black"], ["Caveat", "700", "Caveat_700Bold"]];
    const fontsIn = Promise.all(faces.map(([fam, weight, file]) => { try { const f = new FontFace(fam, `url(/fonts/${file}.ttf)`, { weight }); return f.load().then((x) => { (document as any).fonts.add(x); }).catch(() => {}); } catch { return Promise.resolve(); } }));
    const s = document.createElement("script"); s.src = "/fly.js";
    s.onload = () => { Promise.race([fontsIn, new Promise((r) => setTimeout(r, 4000))]).then(() => res()); };
    s.onerror = () => res();
    document.head.appendChild(s);
  });
  return loading;
}
const imgs: Record<string, HTMLImageElement> = {};
function bgsFor(l: Look): FlyBg[] {
  const avg = (lum(isHex(l.c1) ? l.c1 : "#ffb199") + lum(isHex(l.c2) ? l.c2 : "#9b6ad1")) / 2;
  const custom: FlyBg = { k: "custom", name: "your own", ink: avg > 0.6 ? fx.ink : fx.cream, accent: avg > 0.6 ? fx.rose : fx.butter, ...(l.ctype === "glow" ? { mesh: [l.c1, [[0.5, 0.45, l.c2]]] } : l.ctype === "blend" ? { mesh: [l.c1, [[0.15, 0.2, l.c2], [0.85, 0.85, l.c2]]] } : { grad: [l.c1, l.c2] }) } as FlyBg;
  return [...GR, ...PHS, custom];
}
function paramsFor(l: Look, ctx: FlyerCtx, boxes: Box[]) {
  const dates = (ctx.dates ?? []).filter((r) => r.d.trim()).map((r) => ({ d: r.d.trim(), t: r.t.trim(), s: "" }));
  return {
    tpl: l.tpl || (dates.length ? "schedule" : "bold"), bg: l.bg || "g:cotton", font: l.font, fx: l.fx, inkO: l.inkO, accO: l.accO, bgWord: l.bgWord ?? "", fcol: l.fcol, fcol2: l.fcol2, remap: l.remap, fsz: l.fsz,
    head: l.name.trim() || "your event", sub: l.sub, when: l.when || "today", place: l.place.toLowerCase(), free: l.free === "nothing" ? "" : l.free, host: l.hostO ?? ctx.host ?? "rally", dates, photo: "", boxes,
    bul: String(ctx.details ?? "").split(/\n|•|;/).map((x) => x.replace(/^[-*\s]+/, "").trim()).filter((x) => x.length > 2).slice(0, 4),
  };
}
/** Draw one flyer. `main` also reports where its texts sit and which colors it uses. */
function draw(l: Look, ctx: FlyerCtx, boxes: Box[], opts: { thumb?: boolean; bake?: boolean; print?: boolean; main?: boolean }): Promise<{ url: string; hits?: Hit[]; colors?: string[] }> {
  return new Promise((res) => {
    const R = (window as any).RallyFly;
    if (!R) { res({ url: "" }); return; }
    const host: any = {
      _flyBgs: bgsFor(l), _flyImgs: imgs,
      _flyParams: () => paramsFor(l, ctx, boxes),
      _flyRender(cb: any, o: any) { return R.render.call(host, cb, o); },
      setState: (p: any) => res({ url: p.flyImg, hits: p.flyHits, colors: p.flyColors }),
    };
    try {
      if (opts.main) R.render.call(host, null, { print: false });
      else R.render.call(host, (url: string) => res({ url }), { thumb: opts.thumb, bake: opts.bake, print: opts.print });
    } catch { res({ url: "" }); }
  });
}
/** The finished flyer as a jpeg, which uploads far smaller than a png. */
function asJpeg(url: string): Promise<string> {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => { const cv = document.createElement("canvas"); cv.width = im.width; cv.height = im.height; cv.getContext("2d")!.drawImage(im, 0, 0); try { res(cv.toDataURL("image/jpeg", 0.92)); } catch { res(url); } };
    im.onerror = () => res(url); im.src = url;
  });
}
/** A real scannable code in the corner of the printed copy. */
function withQR(url: string, link: string): Promise<string> {
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      const cv = document.createElement("canvas"); cv.width = im.width; cv.height = im.height; const g = cv.getContext("2d")!;
      g.drawImage(im, 0, 0);
      const q = qrcode(0, "M"); q.addData(link); q.make();
      const n = q.getModuleCount(), size = 190, u = size / (n + 4), x0 = cv.width - size - 48, y0 = cv.height - size - 48;
      g.fillStyle = fx.cream; g.beginPath(); g.roundRect ? g.roundRect(x0 - 10, y0 - 10, size + 20, size + 20, 18) : g.rect(x0 - 10, y0 - 10, size + 20, size + 20); g.fill();
      g.fillStyle = fx.ink;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect(x0 + (x + 2) * u, y0 + (y + 2) * u, u + 0.5, u + 0.5);
      res(cv.toDataURL("image/png"));
    };
    im.onerror = () => res(url);
    im.src = url;
  });
}

const startLook = (ctx: FlyerCtx, theme: string | null): Look => {
  const first = theme ? THEMES[theme]?.looks[0] : PRESETS.find((p) => p.id === "duck");
  const p = first ?? PRESETS[0];
  return { preset: p.id, tpl: p.tpl, bg: p.bg, fx: p.fx, font: p.font, inkO: "", accO: "", bgWord: null, fcol: {}, fcol2: {}, remap: {}, fsz: {}, sub: "everyone welcome", hostO: null, c1: "#ffb199", c2: "#9b6ad1", ctype: "smooth", name: ctx.title, when: ctx.when, place: ctx.place, free: ctx.free || "nothing" };
};

export function FlyerMaker({ open, onClose, ctx, org, onUse, onTitle }: {
  open: boolean; onClose: () => void; ctx: FlyerCtx; org?: { name?: string | null; category?: string | null; description?: string | null; logo?: string | null } | null;
  onUse: (dataUrl: string) => void; onTitle?: (t: string) => void;
}) {
  const c = useColors(), wide = useWide();
  const auto = useMemo(() => themeFor(org), [org?.name, org?.category]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [ready, setReady] = useState(false);
  const [look, setLook] = useState<Look>(() => startLook(ctx, auto));
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [img, setImg] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [colors, setColors] = useState<string[]>([]);
  const [tab, setTab] = useState<"looks" | "text" | "style">("looks");
  const [field, setField] = useState<string | null>(null);
  const [browse, setBrowse] = useState(false);
  const [theme, setTheme] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [bgTab, setBgTab] = useState<"photos" | "grads" | "custom">("grads");
  const [cp, setCp] = useState<CP | null>(null);
  const [note, setNote] = useState("");
  const stage = useRef<HTMLDivElement>(null);
  const txt = useRef<{ id: string; t: string } | null>(null);
  const pinch = useRef<{ d: number; box?: string; img?: boolean; fld?: string; base: number } | null>(null);
  const live = useRef({ look, boxes, sel, field }); live.current = { look, boxes, sel, field };
  const [stageW, setStageW] = useState(320);

  const flyCtx: FlyerCtx = { ...ctx, host: (org?.name ?? ctx.host ?? "").toLowerCase() };
  // undo and redo, the same keys as the page editor. a drag or a run of typing is one step
  const past = useRef<[Look, Box[]][]>([]), later = useRef<[Look, Box[]][]>([]), was = useRef<[Look, Box[]]>([look, boxes]), at = useRef(0), jumping = useRef(false), touched = useRef(false), [, redrawBar] = useState(0);
  useEffect(() => {
    if (!open || !touched.current) { if (!open) touched.current = false; past.current = []; later.current = []; was.current = [look, boxes]; return; }
    if (was.current[0] === look && was.current[1] === boxes) return;
    if (!jumping.current) { if (Date.now() - at.current > 700) past.current = [...past.current.slice(-59), was.current]; later.current = []; at.current = Date.now(); }
    jumping.current = false; was.current = [look, boxes]; redrawBar((n) => n + 1);
  }, [look, boxes, open]);
  const jump = (from: typeof past, to: typeof past) => { const d = from.current.pop(); if (!d) return; to.current.push(was.current); jumping.current = true; at.current = 0; setSel(null); setField(null); setLook(d[0]); setBoxes(d[1]); };
  const themeId = theme ?? auto ?? "winter";
  const set = (p: Partial<Look>) => setLook((l) => ({ ...l, ...p }));
  const flash = (m: string) => { setNote(m); setTimeout(() => setNote(""), 2400); };

  // opening: load the renderer, and start from the event's own words
  useEffect(() => {
    if (!open) return;
    setLook((l) => ({ ...l, name: l.name || ctx.title, when: ctx.when || l.when, place: l.place || ctx.place, free: l.free === "nothing" && ctx.free ? ctx.free : l.free }));
    loadRenderer().then(() => setReady(true));
  }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps

  // the flyer redraws whenever anything on it changes
  useEffect(() => {
    if (!open || !ready) return;
    let dead = false;
    const t = setTimeout(() => { draw(look, flyCtx, boxes, { main: true }).then((r) => { if (dead || !r.url) return; setImg(r.url); setHits(r.hits ?? []); setColors(r.colors ?? []); }); }, 16);
    return () => { dead = true; clearTimeout(t); };
  }, [open, ready, look, ctx.details, JSON.stringify(ctx.dates ?? []), org?.name]);   // eslint-disable-line react-hooks/exhaustive-deps

  // little pictures of every look, made with this event's own words
  const thumbKey = [look.name, look.when, look.place, look.free, look.sub, themeId, q.trim().toLowerCase()].join("|");
  const fq = q.trim().toLowerCase();
  const results = useMemo(() => {
    if (!fq) return [] as FlyPreset[];
    const words = (p: FlyPreset) => `${p.name} ${p.theme} ${p.tpl} ${p.bg} ${p.font} ${Object.keys(p.fx).join(" ")}`.toLowerCase();
    return ALL_LOOKS.filter((p) => words(p).split(/\s+/).some((w) => w.includes(fq)) || Object.keys(SEARCH_WORDS).some((k) => k.startsWith(fq) && SEARCH_WORDS[k].split(" ").some((w) => words(p).includes(w)))).slice(0, 12);
  }, [fq]);
  useEffect(() => {
    if (!open || !ready || !(browse || wide)) return;
    let dead = false;
    const list = fq ? results : [...THEMES[themeId].looks, ...PRESETS];
    const out: Record<string, string> = {};
    const t = setTimeout(async () => {
      for (let i = 0; i < list.length && !dead; i++) {
        const p = list[i];
        const r = await draw({ ...look, preset: p.id, tpl: p.tpl, bg: p.bg, fx: p.fx, font: p.font, inkO: "", accO: "", remap: {}, fcol: {}, fcol2: {}, fsz: {} }, flyCtx, [], { thumb: true });
        out[p.id] = r.url;
        if (i % 4 === 3 || i === list.length - 1) setThumbs((x) => ({ ...x, ...out }));
        await new Promise((r2) => setTimeout(r2, 0));
      }
    }, 350);
    return () => { dead = true; clearTimeout(t); };
  }, [open, ready, browse, wide, thumbKey]);   // eslint-disable-line react-hooks/exhaustive-deps

  // the stage's width (text boxes are sized from it) and two-finger pinch to resize what's selected
  useEffect(() => {
    const el = stage.current; if (!el || !open) return;
    const measure = () => setStageW(el.getBoundingClientRect().width || 320);
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null; ro?.observe(el);
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      const { boxes: B, sel: s, field: f, look: l } = live.current; const b = B.find((x) => x.id === s);
      if (b) pinch.current = { d: dist(e.touches), box: b.id, img: b.kind === "img", base: b.kind === "img" ? (b.w ?? 0.4) : (b.size ?? 0.08) };
      else if (f) pinch.current = { d: dist(e.touches), fld: f, base: l.fsz[f] ?? 1 };
    };
    const move = (e: TouchEvent) => {
      const z = pinch.current; if (!z || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      const r = dist(e.touches) / z.d;
      if (z.box) { const v = Math.max(z.img ? 0.08 : 0.03, Math.min(z.img ? 0.95 : 0.24, z.base * r)); setBoxes((B) => B.map((b) => b.id === z.box ? { ...b, ...(z.img ? { w: v } : { size: v }) } : b)); }
      else if (z.fld) { const v = Math.max(0.5, Math.min(2, z.base * r)); setLook((l) => ({ ...l, fsz: { ...l.fsz, [z.fld!]: v } })); }
    };
    const end = (e: TouchEvent) => { if (e.touches.length < 2) pinch.current = null; };
    el.addEventListener("touchstart", start, { passive: true }); el.addEventListener("touchmove", move, { passive: false }); el.addEventListener("touchend", end); el.addEventListener("touchcancel", end);
    return () => { ro?.disconnect(); el.removeEventListener("touchstart", start); el.removeEventListener("touchmove", move); el.removeEventListener("touchend", end); el.removeEventListener("touchcancel", end); };
  }, [open, ready]);

  // ---------- your own text and pictures ----------
  const selB = boxes.find((b) => b.id === sel) ?? null;
  const upd = (id: string, p: Partial<Box>) => setBoxes((B) => B.map((b) => (b.id === id ? { ...b, ...p } : b)));
  const focusText = (id: string, all: boolean) => setTimeout(() => {
    const el = document.querySelector(`[data-flytext="${id}"]`) as HTMLElement | null; if (!el) return;
    try { el.focus(); const r = document.createRange(); r.selectNodeContents(el); if (!all) r.collapse(false); const sl = window.getSelection()!; sl.removeAllRanges(); sl.addRange(r); } catch { /* fine */ }
  }, 40);
  const addBox = (b: Box) => { setBoxes((B) => [...B, b]); setSel(b.id); setField(null); if (b.kind !== "img") focusText(b.id, true); };
  const nid = () => "b" + Date.now().toString(36);
  const bgNow = bgsFor(look).find((b) => b.k === look.bg);
  const inkNow = look.inkO || bgNow?.ink || fx.ink;
  const boxDown = (b: Box) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const el = e.currentTarget; const on = b.id === sel; const isImg = b.kind === "img"; const al = b.align ?? "center";
    const t = el.querySelector("[data-flytext]"); if (on && t && document.activeElement === t) return;
    e.stopPropagation();
    const st = stage.current; if (!st) return;
    const R0 = st.getBoundingClientRect(); const x0 = e.clientX, y0 = e.clientY, bx0 = b.x, by0 = b.y;
    let moved = false, nx = bx0, ny = by0, snapV = false, snapH = false;
    const gv = st.querySelector('[data-flyguide="v"]') as HTMLElement | null, gh = st.querySelector('[data-flyguide="h"]') as HTMLElement | null;
    const mv = (ev: PointerEvent) => {
      if (pinch.current) return;
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      nx = Math.max(0.02, Math.min(0.98, bx0 + dx / R0.width)); ny = Math.max(0.03, Math.min(0.97, by0 + dy / R0.height));
      const off = isImg || al === "center" ? 0 : al === "left" ? el.offsetWidth / 2 / R0.width : -el.offsetWidth / 2 / R0.width;
      const sv = Math.abs(nx + off - 0.5) < 0.03, sh = Math.abs(ny - 0.5) < 0.025;
      if (sv) nx = 0.5 - off; if (sh) ny = 0.5;
      if (sv !== snapV || sh !== snapH) { if ((sv && !snapV) || (sh && !snapH)) { try { navigator.vibrate?.(6); } catch { /* fine */ } } snapV = sv; snapH = sh; if (gv) gv.style.opacity = sv ? "0.9" : "0"; if (gh) gh.style.opacity = sh ? "0.9" : "0"; }
      el.style.left = nx * 100 + "%"; el.style.top = ny * 100 + "%";
    };
    const up = () => {
      window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      if (gv) gv.style.opacity = "0"; if (gh) gh.style.opacity = "0";
      setField(null); setSel(b.id);
      if (moved) upd(b.id, { x: nx, y: ny }); else if (!isImg) focusText(b.id, false);
    };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  // copy, paste, duplicate, delete, and a picture pasted straight on
  const keys = useRef<(e: KeyboardEvent) => void>(() => {}), clip = useRef<Box | null>(null), pasted = useRef<(src: string) => void>(() => {});
  pasted.current = (src) => addBox({ id: nid(), kind: "img", src, x: 0.5, y: 0.42, w: 0.5, rad: "0" });
  keys.current = (e) => {
    const t = document.activeElement as HTMLElement | null, typing = !!t && (/^(INPUT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable), k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (e.key === "Escape") { e.stopImmediatePropagation(); if (cp) setCp(null); else if (sel || field) { t?.blur(); setTimeout(() => { setSel(null); setField(null); }, 0); } return; }
    if (typing) return;
    const twin = (b: Box) => addBox({ ...b, id: nid(), x: Math.min(0.94, b.x + 0.04), y: Math.min(0.94, b.y + 0.04) });
    if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) jump(later, past); else jump(past, later); } else if (mod && k === "y") { e.preventDefault(); jump(later, past); }
    else if (mod && k === "c" && selB) { clip.current = selB; flash("copied"); } else if (mod && k === "v" && clip.current) twin(clip.current); else if (mod && k === "d" && selB) { e.preventDefault(); twin(selB); }
    else if ((e.key === "Delete" || e.key === "Backspace") && selB) { e.preventDefault(); setBoxes((B) => B.filter((x) => x.id !== selB.id)); setSel(null); }
    else if (selB && /^arrow/.test(k)) { e.preventDefault(); const d = e.shiftKey ? 0.03 : 0.006; upd(selB.id, { x: selB.x + (k === "arrowright" ? d : k === "arrowleft" ? -d : 0), y: selB.y + (k === "arrowdown" ? d : k === "arrowup" ? -d : 0) }); }
  };
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => keys.current(e), paste = (e: ClipboardEvent) => { const f = Array.from(e.clipboardData?.files ?? []).find((x) => x.type.startsWith("image/")); if (!f) return; e.preventDefault(); const r = new FileReader(); r.onload = () => pasted.current(String(r.result)); r.readAsDataURL(f); };
    // the window this sits in closes on escape coming back up, which would throw the flyer away
    const up = (e: KeyboardEvent) => { if (e.key === "Escape") e.stopImmediatePropagation(); }, hand = () => { touched.current = true; };
    window.addEventListener("keyup", up, true); window.addEventListener("pointerdown", hand, true);
    window.addEventListener("keydown", key, true); window.addEventListener("paste", paste); return () => { window.removeEventListener("keyup", up, true); window.removeEventListener("pointerdown", hand, true); window.removeEventListener("keydown", key, true); window.removeEventListener("paste", paste); };
  }, [open]);
  const stageDown = (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest?.("[data-flybox]")) return; if (sel) { try { (document.activeElement as HTMLElement | null)?.blur?.(); } catch { /* fine */ } setTimeout(() => setSel(null), 0); } };
  const pickFile = (cb: (src: string) => void) => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => { const f = i.files?.[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => cb(String(rd.result)); rd.readAsDataURL(f); }; i.click(); };

  // ---------- tap a text on the flyer ----------
  const FL: Record<string, [string, string, number, (v: string) => Partial<Look>]> = {
    head: ["title", look.name, 60, (v) => ({ name: v })], when: ["when", look.when, 30, (v) => ({ when: v })], place: ["where", look.place, 40, (v) => ({ place: v })],
    sub: ["small line", look.sub, 50, (v) => ({ sub: v })], host: ["who's hosting", look.hostO ?? flyCtx.host, 30, (v) => ({ hostO: v })],
    bgword: ["background word", look.bgWord ?? (look.name || "go").split(/\s+/)[0], 10, (v) => ({ bgWord: v })], free: ["free stuff", look.free === "nothing" ? "" : look.free, 30, (v) => ({ free: v || "nothing" })],
  };
  const cur = field ? FL[field] : null;

  // ---------- colors ----------
  const getC = (t: CP["t"], n: 1 | 2, k?: string): string => t === "pal" ? (look.remap[k ?? ""] || k || "") : t === "box" ? ((n === 2 ? selB?.color2 : selB?.color) ?? "") : t === "field" ? ((n === 2 ? look.fcol2 : look.fcol)[field ?? ""] ?? "") : t === "ink" ? look.inkO : look.accO;
  const putC = (t: CP["t"], n: 1 | 2, v: string, k?: string) => {
    if (t === "pal") { if (k) set({ remap: { ...look.remap, [k]: v } }); return; }
    if (t === "box") { if (selB) upd(selB.id, n === 2 ? { color2: v || undefined } : { color: v }); return; }
    if (t === "field") { if (!field) return; const key = n === 2 ? "fcol2" : "fcol"; const next = { ...look[key] }; if (v) next[field] = v; else delete next[field]; set({ [key]: next } as Partial<Look>); return; }
    set(t === "ink" ? { inkO: v } : { accO: v });
  };
  const cpCur = cp ? (isHex(getC(cp.t, cp.n, cp.k)) ? getC(cp.t, cp.n, cp.k).toLowerCase() : cp.t === "acc" ? fx.rose : fx.ink) : fx.ink;
  const [hh, ss, ll] = h2l(cpCur);
  const cpG2 = cp && (cp.t === "box" || cp.t === "field") ? getC(cp.t, 2) : "";
  const second = (c1: string) => { const [a, b, d] = h2l(isHex(c1) ? c1 : fx.ink); return l2h((a + 60) % 360, Math.max(50, b), Math.min(70, Math.max(40, d))); };

  // ---------- finishing ----------
  const pick = (p: FlyPreset) => { set({ preset: p.id, tpl: p.tpl, bg: p.bg, fx: p.fx, font: p.font }); setBrowse(false); if (!wide) setQ(""); };
  const finish = async () => { const r = await draw(look, flyCtx, boxes, { bake: true }); if (!r.url) { flash("couldn't make the flyer. try again"); return; } if (look.name.trim() && look.name !== ctx.title) onTitle?.(look.name.trim()); onUse(await asJpeg(r.url)); onClose(); };
  const download = async () => {
    const r = await draw(look, flyCtx, boxes, { bake: true }); if (!r.url) { flash("couldn't save"); return; }
    const url = await withQR(r.url, ctx.link || "https://rallyu.app");
    try { const a = document.createElement("a"); a.href = url; a.download = "rally-flyer.png"; document.body.appendChild(a); a.click(); setTimeout(() => a.remove(), 300); } catch { /* fine */ }
    flash("saved with a qr code · post it or print it");
  };

  // ---------- pieces ----------
  const font = "Figtree_500Medium, Figtree, system-ui, sans-serif", bold = "Figtree_700Bold, Figtree, system-ui, sans-serif", display = "Outfit_700Bold, Outfit, sans-serif";
  const chip = (on: boolean): CSSProperties => ({ height: 36, padding: "0 14px", borderRadius: 18, border: `1px solid ${on ? c.ink : c.line}`, background: on ? c.ink : c.card, color: on ? c.bg : c.ink, fontFamily: bold, fontSize: 14, flex: "none", cursor: "pointer" });
  const lbl: CSSProperties = { fontFamily: bold, fontSize: 13, color: c.roseInk };
  const input: CSSProperties = { width: "100%", boxSizing: "border-box", height: 46, border: 0, borderBottom: `1px solid ${c.line}`, background: "transparent", fontFamily: font, fontSize: 16, color: c.ink, outline: "none", padding: "0 2px" };
  const small: CSSProperties = { height: 38, minWidth: 38, padding: "0 12px", borderRadius: rad.md, border: `1px solid ${c.line}`, background: c.card, color: c.ink, fontFamily: bold, fontSize: 14, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 };
  const dot = (bg: string, ring: boolean, size = 38): CSSProperties => ({ width: size, height: size, borderRadius: size / 2, background: bg, border: `2px solid ${c.bg}`, boxShadow: `0 0 0 1.5px ${ring ? c.ink : c.line}`, cursor: "pointer", flex: "none", padding: 0 });
  const ico = (d: string, s = 18) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
  const grid = (list: FlyPreset[], withTheme?: boolean): ReactNode => (
    <div style={{ display: "grid", gridTemplateColumns: wide ? "repeat(2, 1fr)" : "repeat(3, 1fr)", gap: 10 }}>
      {list.map((p) => {
        const on = look.preset === p.id;
        return (
          <button key={p.id} onClick={() => pick(p)} style={{ border: 0, background: "transparent", padding: 0, textAlign: "left", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ display: "block", aspectRatio: "4 / 5", borderRadius: rad.md, overflow: "hidden", background: c.soft, boxShadow: `0 0 0 2px ${on ? c.ink : "transparent"}` }}>{thumbs[p.id] ? <img src={thumbs[p.id]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null}</span>
            <span style={{ fontFamily: bold, fontSize: 12.5, color: c.ink }}>{p.name}</span>
            {withTheme ? <span style={{ fontFamily: font, fontSize: 11.5, color: c.muted2, marginTop: -3 }}>{p.theme}</span> : null}
          </button>
        );
      })}
    </div>
  );
  const circ = (t: "ink" | "acc", label: string) => (
    <button onClick={() => setCp({ t, n: 1 })} style={{ border: 0, background: "transparent", display: "flex", alignItems: "center", gap: 8, padding: 0, cursor: "pointer" }}>
      <span style={dot(isHex(getC(t, 1)) ? getC(t, 1) : t === "ink" ? (bgNow?.ink ?? fx.ink) : (bgNow?.accent ?? fx.rose), false)} /><span style={{ fontFamily: bold, fontSize: 14.5, color: c.ink }}>{label}</span>
    </button>
  );
  const curLook = ALL_LOOKS.find((p) => p.id === look.preset);
  const showBrowse = browse || wide;

  const stageEl = (
    <div ref={stage} data-flystage="1" onPointerDown={stageDown} style={{ flex: "none", alignSelf: "center", width: "100%", maxWidth: wide ? "min(560px, calc((100vh - 190px) * 0.8))" : 380, aspectRatio: "4 / 5", position: "relative", borderRadius: rad.lg, overflow: "hidden", background: c.soft, boxShadow: "0 10px 30px rgba(40,20,10,0.16)" }}>
            {img ? <img src={img} alt="Flyer preview" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", pointerEvents: "none" }} /> : null}
            <span data-flyguide="v" aria-hidden style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: 1, background: fx.rose, opacity: 0, pointerEvents: "none" }} />
            <span data-flyguide="h" aria-hidden style={{ position: "absolute", top: "50%", left: 0, right: 0, height: 1, background: fx.rose, opacity: 0, pointerEvents: "none" }} />
            {hits.map((h) => (
              <button key={h.k} aria-label={`Edit ${(FL[h.k] ?? ["text"])[0]}`} onClick={() => { setSel(null); setField(h.k); setTimeout(() => { const el = document.getElementById("fly-field") as HTMLInputElement | null; el?.focus(); el?.select(); }, 60); }}
                style={{ position: "absolute", left: h.l + "%", top: h.t + "%", width: h.w + "%", height: h.h + "%", border: 0, outline: field === h.k ? "2px dashed #C2737B" : "0", outlineOffset: 1, borderRadius: 6, background: "transparent", cursor: "pointer", padding: 0 }} />
            ))}
            {boxes.map((b) => {
              const on = b.id === sel, isImg = b.kind === "img", al = b.align ?? "center";
              return (
                <div key={b.id} data-flybox={b.id} onPointerDown={boxDown(b)} style={{ position: "absolute", left: (b.x * 100).toFixed(2) + "%", top: (b.y * 100).toFixed(2) + "%", transform: `translate(${isImg ? "-50%" : al === "left" ? "0" : al === "right" ? "-100%" : "-50%"}, -50%)`, touchAction: "none", cursor: "grab", borderRadius: 6, boxShadow: on ? "0 0 0 1.5px #C2737B, 0 0 0 4px rgba(200,135,139,0.22)" : "none", width: isImg ? (b.w ?? 0.4) * 100 + "%" : "max-content", maxWidth: isImg ? undefined : stageW * 0.86 }}>
                  {isImg ? <img src={b.src} alt="" draggable={false} style={{ width: "100%", display: "block", borderRadius: b.rad === "50%" ? "50%" : b.rad ? 9 : 0, pointerEvents: "none" }} /> : (
                    <span data-flytext={b.id} contentEditable={on} suppressContentEditableWarning spellCheck={false}
                      onInput={(e) => { txt.current = { id: b.id, t: (e.currentTarget as HTMLElement).innerText.replace(/\n$/, "") }; }}
                      onBlur={() => { const d = txt.current; txt.current = null; if (d && d.id === b.id) { if (!d.t.trim()) { setBoxes((B) => B.filter((x) => x.id !== b.id)); setSel(null); } else upd(b.id, { text: d.t }); } }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); try { document.execCommand("insertText", false, "\n"); } catch { /* fine */ } } }}
                      style={{ display: "block", whiteSpace: "pre-wrap", outline: "none", padding: "0 3px", fontFamily: FAMS[b.font ?? "clean"], fontWeight: WEIGHT[b.font ?? "clean"], fontSize: (b.size ?? 0.08) * stageW, lineHeight: 1.1, textAlign: al, color: b.color ?? inkNow, userSelect: on ? "text" : "none", WebkitUserSelect: on ? "text" : "none", ...(b.color2 ? { background: `linear-gradient(90deg, ${b.color ?? inkNow}, ${b.color2})`, WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent" } : {}) } as CSSProperties}>{b.text}</span>
                  )}
                </div>
              );
            })}
          </div>
  );
  const editEl = <>{selB ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              {selB.kind !== "img" ? <button onPointerDown={(e) => { e.preventDefault(); const o = ["clean", "hand", "serif"] as const; upd(selB.id, { font: o[(o.indexOf(selB.font ?? "clean") + 1) % 3] }); }} aria-label="Change font" style={{ ...small, fontFamily: FAMS[selB.font ?? "clean"] }}>{{ clean: "Aa clean", hand: "Aa hand", serif: "Aa classic" }[selB.font ?? "clean"]}</button> : null}
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <button aria-label="Smaller" onPointerDown={(e) => { e.preventDefault(); upd(selB.id, selB.kind === "img" ? { w: Math.max(0.08, (selB.w ?? 0.4) / 1.15) } : { size: Math.max(0.03, (selB.size ?? 0.08) / 1.15) }); }} style={small}>−</button>
                <span style={{ fontFamily: bold, fontSize: 13, minWidth: 26, textAlign: "center" }}>{Math.round((selB.kind === "img" ? (selB.w ?? 0.4) : (selB.size ?? 0.08)) * 100)}</span>
                <button aria-label="Bigger" onPointerDown={(e) => { e.preventDefault(); upd(selB.id, selB.kind === "img" ? { w: Math.min(0.95, (selB.w ?? 0.4) * 1.15) } : { size: Math.min(0.24, (selB.size ?? 0.08) * 1.15) }); }} style={small}>+</button>
              </span>
              {selB.kind !== "img" ? <>
                <button aria-label="Alignment" onPointerDown={(e) => { e.preventDefault(); const o = ["left", "center", "right"] as const; upd(selB.id, { align: o[(o.indexOf(selB.align ?? "center") + 1) % 3] }); }} style={small}>{ico({ left: "M4 6h16M4 10h10M4 14h16M4 18h10", center: "M4 6h16M7 10h10M4 14h16M7 18h10", right: "M4 6h16M10 10h10M4 14h16M10 18h10" }[selB.align ?? "center"], 16)}</button>
                <button aria-label="Text color" onPointerDown={(e) => { e.preventDefault(); setCp({ t: "box", n: 1 }); }} style={dot(selB.color2 ? `linear-gradient(135deg, ${selB.color ?? inkNow} 50%, ${selB.color2} 50%)` : (selB.color ?? inkNow), false, 34)} />
              </> : <button onPointerDown={(e) => { e.preventDefault(); upd(selB.id, { rad: selB.rad === "50%" ? "0" : selB.rad === "r" ? "50%" : "r" }); }} style={small}>{selB.rad === "50%" ? "circle" : selB.rad === "r" ? "rounded" : "square"}</button>}
              <button aria-label="Delete" onPointerDown={(e) => { e.preventDefault(); txt.current = null; setBoxes((B) => B.filter((x) => x.id !== selB.id)); setSel(null); }} style={{ ...small, color: c.roseInk }}>{ico("M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13", 16)}</button>
            </div>
          ) : cur ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ ...lbl, flex: "none" }}>{cur[0]}</span>
                <input id="fly-field" value={cur[1]} onChange={(e) => set(cur[3](e.target.value.slice(0, cur[2])))} autoComplete="off" aria-label={cur[0]} style={{ ...input, flex: 1, userSelect: "text", WebkitUserSelect: "text" } as CSSProperties} />
                <button onClick={() => setField(null)} style={small}>done</button>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
                <button aria-label="Smaller" onClick={() => set({ fsz: { ...look.fsz, [field!]: Math.max(0.5, (look.fsz[field!] ?? 1) - 0.1) } })} style={small}>−</button>
                <span style={{ fontFamily: bold, fontSize: 13, minWidth: 34, textAlign: "center" }}>{Math.round((look.fsz[field!] ?? 1) * 100)}%</span>
                <button aria-label="Bigger" onClick={() => set({ fsz: { ...look.fsz, [field!]: Math.min(2, (look.fsz[field!] ?? 1) + 0.1) } })} style={small}>+</button>
                <button aria-label="Text color" onClick={() => setCp({ t: "field", n: 1 })} style={dot(look.fcol2[field!] ? `linear-gradient(135deg, ${look.fcol[field!] ?? inkNow} 50%, ${look.fcol2[field!]} 50%)` : (look.fcol[field!] ?? inkNow), false, 34)} />
              </div>
            </div>
          ) : null}</>;
  const hit = field ? hits.find((h) => h.k === field) : undefined, low = !!hit && hit.t + hit.h > 82;
  const nearEl = wide && cur && hit && !selB ? (
    <div style={{ position: "absolute", zIndex: 5, left: `clamp(0px, calc(${hit.l + hit.w / 2}% - 215px), calc(100% - 430px))`, ...(low ? { bottom: `calc(${100 - hit.t}% + 10px)` } : { top: `calc(${hit.t + hit.h}% + 10px)` }), width: 430, maxWidth: "100%", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 7, padding: "7px 8px 7px 14px", borderRadius: rad.md, background: c.card, border: `1px solid ${c.edge}`, boxShadow: "0 8px 24px rgba(40,24,14,0.18)" } as CSSProperties}>
      <input id="fly-field" value={cur[1]} onChange={(e) => set(cur[3](e.target.value.slice(0, cur[2])))} onKeyDown={(e) => { if (e.key === "Enter") setField(null); }} autoComplete="off" aria-label={cur[0]} placeholder={cur[0]} style={{ ...input, border: 0, flex: 1, minWidth: 0, userSelect: "text", WebkitUserSelect: "text" } as CSSProperties} />
      <button aria-label="Smaller" onClick={() => set({ fsz: { ...look.fsz, [field!]: Math.max(0.5, (look.fsz[field!] ?? 1) - 0.1) } })} style={small}>−</button>
      <button aria-label="Bigger" onClick={() => set({ fsz: { ...look.fsz, [field!]: Math.min(2, (look.fsz[field!] ?? 1) + 0.1) } })} style={small}>+</button>
      <button aria-label="Text color" onClick={() => setCp({ t: "field", n: 1 })} style={dot(look.fcol2[field!] ? `linear-gradient(135deg, ${look.fcol[field!] ?? inkNow} 50%, ${look.fcol2[field!]} 50%)` : (look.fcol[field!] ?? inkNow), false, 30)} />
      <button onClick={() => setField(null)} style={small}>done</button>
    </div>
  ) : null;
  const panelEl = <>
          {tab === "looks" && (wide || (!selB && !cur)) ? (showBrowse ? (
            <>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search flyer looks" placeholder="search looks · formal, snow, retro…" autoComplete="off" style={{ ...input, height: 42, borderRadius: rad.md, border: 0, background: c.soft, padding: "0 12px", flex: 1, userSelect: "text", WebkitUserSelect: "text" } as CSSProperties} />
                {wide ? null : <button onClick={() => { setBrowse(false); setQ(""); }} style={small}>done</button>}
              </div>
              {fq ? (
                <>
                  <span style={lbl}>{results.length ? `${results.length} look${results.length === 1 ? "" : "s"} for "${fq}"` : `nothing for "${fq}" · try formal, snow, retro or party`}</span>
                  {grid(results, true)}
                </>
              ) : (
                <>
                  <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontFamily: display, fontSize: 17 }}>{auto && !theme && org?.name ? <>made for <span style={{ textTransform: "none" }}>{org.name}</span></> : `${THEMES[themeId].label} looks`}</span>
                    <span style={{ fontFamily: font, fontSize: 12.5, color: c.muted2 }}>{auto && !theme ? "picked for your org's vibe · switch below" : "curated set · switch anytime"}</span>
                  </span>
                  <div style={{ display: "flex", gap: 8, flex: "none", scrollbarWidth: "none", overflowX: "auto", margin: "0 -16px", padding: "2px 16px" }}>
                    {Object.keys(THEMES).sort((a, b) => (a === auto ? -1 : b === auto ? 1 : 0)).map((k) => <button key={k} onClick={() => setTheme(k)} style={chip(themeId === k)}>{THEMES[k].label}{auto === k ? " · yours" : ""}</button>)}
                  </div>
                  {grid(THEMES[themeId].looks)}
                  <span style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 4 }}><span style={{ fontFamily: display, fontSize: 17 }}>more looks</span><span style={{ fontFamily: font, fontSize: 12.5, color: c.muted2 }}>all made with your event's info · scroll and tap one</span></span>
                  {grid(PRESETS)}
                </>
              )}
            </>
          ) : (
            <button onClick={() => setBrowse(true)} style={{ display: "flex", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.lg, border: `1px solid ${c.div}`, background: c.card, cursor: "pointer", textAlign: "left" }}>
              <span aria-hidden style={{ width: 46, height: 58, borderRadius: rad.sm, flex: "none", background: img ? `url(${img}) center / cover` : c.soft }} />
              <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2 }}><span style={{ fontFamily: font, fontSize: 12.5, color: c.muted2 }}>look</span><span style={{ fontFamily: bold, fontSize: 15, color: c.ink }}>{curLook ? `${curLook.name} · ${curLook.theme}` : "custom"}</span></span>
              <span style={{ ...small, background: c.soft, border: 0 }}>{ico("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4", 15)}change</span>
            </button>
          )) : null}

          {tab === "text" && (wide || (!selB && !cur)) ? (
            <>
              <input id="fly-name" value={look.name} onChange={(e) => set({ name: e.target.value.slice(0, 60) })} placeholder="event name" autoComplete="off" style={{ ...input, fontFamily: bold, userSelect: "text", WebkitUserSelect: "text" } as CSSProperties} />
              <span style={{ display: "flex", gap: 12 }}>
                <input value={look.when} onChange={(e) => set({ when: e.target.value.slice(0, 30) })} placeholder="when · e.g. fri 7pm" autoComplete="off" style={{ ...input, userSelect: "text", WebkitUserSelect: "text" } as CSSProperties} />
                <input value={look.place} onChange={(e) => set({ place: e.target.value.slice(0, 40) })} placeholder="where" autoComplete="off" style={{ ...input, userSelect: "text", WebkitUserSelect: "text" } as CSSProperties} />
              </span>
              <input value={look.sub} onChange={(e) => set({ sub: e.target.value.slice(0, 50) })} placeholder="small line · everyone welcome" autoComplete="off" style={{ ...input, userSelect: "text", WebkitUserSelect: "text" } as CSSProperties} />
              <div style={{ display: "flex", gap: 8, flex: "none", scrollbarWidth: "none", overflowX: "auto", margin: "0 -16px", padding: "2px 16px" }}>{FREE.map((f) => <button key={f} aria-pressed={look.free === f} onClick={() => set({ free: f })} style={chip(look.free === f || (f !== "nothing" && false))}>{f}</button>)}</div>
              {look.free !== "nothing" ? <input value={look.free} onChange={(e) => set({ free: e.target.value.slice(0, 40) || "nothing" })} placeholder="what is it? · e.g. free pizza" autoComplete="off" style={{ ...input, userSelect: "text", WebkitUserSelect: "text" } as CSSProperties} /> : null}
              <span><button onClick={() => addBox({ id: nid(), kind: "text", text: "your text", x: 0.5, y: 0.5, size: 0.08, align: "center", color: inkNow, font: "clean" })} style={small}>{ico("M5 6V4h14v2M12 4v16M9 20h6", 16)}add text</button></span>
              <span style={lbl}>headline font</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{([["", "auto"], ["clean", "clean"], ["hand", "handwritten"], ["serif", "classic"]] as const).map(([id, label]) => <button key={id} aria-pressed={look.font === id} onClick={() => set({ font: id })} style={chip(look.font === id)}>{label}</button>)}</div>
            </>
          ) : null}

          {tab === "style" && (wide || (!selB && !cur)) ? (
            <>
              {colors.length ? (
                <>
                  <span style={{ display: "flex", justifyContent: "space-between" }}><span style={lbl}>every color in this flyer · tap to change it</span><button onClick={() => set({ remap: {} })} style={{ ...lbl, border: 0, background: "transparent", cursor: "pointer" }}>reset</button></span>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{colors.map((k) => <button key={k} aria-label={`Change ${k}`} onClick={() => setCp({ t: "pal", n: 1, k })} style={dot(look.remap[k] || k, !!look.remap[k])} />)}</div>
                </>
              ) : null}
              <span style={{ display: "flex", alignItems: "center", gap: 18 }}>{circ("ink", "text")}{circ("acc", "highlight")}<span style={{ flex: 1 }} /><button onClick={() => set({ inkO: "", accO: "" })} style={{ ...lbl, border: 0, background: "transparent", cursor: "pointer" }}>reset</button></span>
              <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
                <span style={lbl}>background</span>
                <span style={{ display: "inline-flex", padding: 3, borderRadius: rad.lg, background: c.soft }}>{([["photos", "photos"], ["grads", "gradients"], ["custom", "make your own"]] as const).map(([id, label]) => <button key={id} aria-pressed={bgTab === id} onClick={() => { setBgTab(id); if (id === "custom") set({ bg: "custom" }); }} style={{ height: 30, padding: "0 12px", borderRadius: 15, border: 0, cursor: "pointer", fontFamily: bold, fontSize: 13, color: c.ink, background: bgTab === id ? c.card : "transparent", boxShadow: bgTab === id ? "0 1px 3px rgba(78,68,64,0.14)" : "none" }}>{label}</button>)}</span>
              </span>
              {bgTab !== "custom" ? (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 10 }}>{(bgTab === "photos" ? PHS : GR).map((b) => <button key={b.k} aria-label={`${b.name} background`} aria-pressed={look.bg === b.k} onClick={() => set({ bg: b.k })} style={{ aspectRatio: "4 / 5", borderRadius: rad.md, border: `2px solid ${c.bg}`, boxShadow: `0 0 0 2px ${look.bg === b.k ? c.ink : "transparent"}`, background: swatch(b), cursor: "pointer", padding: 0 }} />)}</div>
              ) : (
                <>
                  <span style={lbl}>first color</span><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{PAL.map((p) => <button key={p} aria-label={p} onClick={() => set({ c1: p, bg: "custom" })} style={dot(p, look.c1 === p, 32)} />)}</div>
                  <span style={lbl}>second color</span><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{PAL.map((p) => <button key={p} aria-label={p} onClick={() => set({ c2: p, bg: "custom" })} style={dot(p, look.c2 === p, 32)} />)}</div>
                  <div style={{ display: "flex", gap: 8 }}>{(["smooth", "glow", "blend"] as const).map((t) => <button key={t} aria-pressed={look.ctype === t} onClick={() => set({ ctype: t, bg: "custom" })} style={chip(look.ctype === t)}>{t}</button>)}</div>
                </>
              )}
              <span style={{ ...lbl, marginTop: 4 }}>extras</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{FX.map(([id, label]) => <button key={id} aria-pressed={!!look.fx[id]} onClick={() => set({ fx: { ...look.fx, [id]: !look.fx[id] } })} style={chip(!!look.fx[id])}>{label}</button>)}</div>
              <span style={{ display: "flex", gap: 8 }}>
                <button onClick={() => pickFile((src) => addBox({ id: nid(), kind: "img", src, x: 0.5, y: 0.42, w: 0.5, rad: "0" }))} style={small}>add image</button>
                <button onClick={() => { const ex = boxes.find((b) => b.logo); if (ex) { setSel(ex.id); flash("your logo's already on it · drag or pinch to adjust"); return; } addBox({ id: nid(), logo: true, kind: "img", src: org?.logo || "/goose.png", x: 0.82, y: 0.12, w: 0.2, rad: org?.logo ? "50%" : "0" }); }} style={small}>add logo</button>
              </span>
            </>
          ) : null}
  </>;
  const hb = (label: string, d: string, go: () => void, o: { off?: boolean; main?: boolean; bare?: boolean } = {}) => <button key={label} aria-label={label} disabled={o.off} onClick={go} style={{ height: 40, minWidth: 40, padding: o.bare ? 0 : "0 14px", borderRadius: rad.md, border: o.bare ? 0 : `1px solid ${o.main ? c.ink : c.line}`, background: o.main ? c.ink : o.bare ? "transparent" : c.card, color: o.main ? c.bg : c.ink, fontFamily: bold, fontSize: 14.5, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, opacity: o.off ? 0.32 : 1 }}>{d ? ico(d, 17) : null}{o.bare ? null : label}</button>;
  const undoRedo = <>{hb("Undo", "M8 14L3.5 9.5 8 5M3.5 9.5H15a5.5 5.5 0 0 1 0 11h-4", () => jump(past, later), { bare: true, off: !past.current.length })}{hb("Redo", "M16 14l4.5-4.5L16 5M20.5 9.5H9a5.5 5.5 0 0 0 0 11h4", () => jump(later, past), { bare: true, off: !later.current.length })}</>;
  const TABS = [["looks", "looks", "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z"], ["text", "text", "M5 6V4h14v2M12 4v16M9 20h6"], ["style", "colors & style", "M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.6 0-1.2-1-1.4-1-2.6 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3zM7.5 12h.01M10 7.5h.01M15 7.5h.01"]] as const;
  const dark = isDark(c.bg);
  // a computer: laid out like the page editor. tools down the left with what they open beside them, the flyer with the rest
  if (wide) return (
    <Modal visible={open} animationType="fade" onRequestClose={onClose}>
      <div style={{ position: "fixed", inset: 0, background: c.bg, display: "flex", flexDirection: "column", color: c.ink, userSelect: "none", WebkitUserSelect: "none" } as CSSProperties}>
        <div style={{ flex: "none", display: "flex", alignItems: "center", gap: 8, height: 66, padding: "0 20px 0 12px", borderBottom: `1px solid ${c.div}` }}>
          <button aria-label="Back" onClick={onClose} style={{ width: 40, height: 40, border: 0, background: "transparent", color: c.ink, cursor: "pointer" }}>{ico("M15 5l-7 7 7 7", 20)}</button>
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}><span style={{ fontFamily: display, fontSize: 20, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{look.name.trim() || "flyer"}</span><span style={{ fontFamily: font, fontSize: 12.5, color: c.muted2 }}>{note || "flyer"}</span></span>
          {undoRedo}{hb("download", "M12 4v11M7 11l5 5 5-5M5 20h14", download)}{hb("use this flyer", "", finish, { main: true })}
        </div>
        <div style={{ flex: 1, minHeight: 0, display: "flex" }}>
          <div role="tablist" style={{ flex: "none", width: 84, padding: "8px 0", background: dark ? c.soft : "#FAFAF9", borderRight: `1px solid ${c.div}`, display: "flex", flexDirection: "column", gap: 2 }}>
            {TABS.map(([id, label, d]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} style={{ border: 0, background: "transparent", color: tab === id ? c.ink : c.muted2, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 3, padding: "6px 4px", fontFamily: bold, fontSize: 12 }}><span style={{ width: 40, height: 34, borderRadius: rad.md, display: "inline-flex", alignItems: "center", justifyContent: "center", background: tab === id ? c.card : "transparent" }}>{ico(d, 19)}</span>{label === "colors & style" ? "style" : label}</button>)}
          </div>
          <div style={{ flex: "none", width: 326, overflowY: "auto", scrollbarWidth: "none", padding: "16px 16px 60px", background: dark ? c.soft : "#FAFAF9", borderRight: `1px solid ${c.div}`, display: "flex", flexDirection: "column", gap: 13 }}>{panelEl}</div>
          <div onPointerDown={(e) => { if (e.target === e.currentTarget) { (document.activeElement as HTMLElement | null)?.blur?.(); setTimeout(() => { setSel(null); setField(null); }, 0); } }} style={{ flex: 1, minWidth: 0, background: dark ? "#1B1B1C" : "#ECECEB", display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 24px 24px", gap: 14, overflowY: "auto" }}>
            {/* what you can do to the part you've picked, where the page editor keeps it */}
            <div style={{ flex: "none", minHeight: 58, maxWidth: 560, display: "flex", alignItems: "center", justifyContent: "center" }}>{selB ? <div style={{ padding: "8px 12px", borderRadius: rad.md, background: c.card, border: `1px solid ${c.edge}`, boxShadow: "0 4px 16px rgba(40,24,14,0.12)" }}>{editEl}</div> : <span style={{ fontFamily: font, fontSize: 13.5, color: c.muted2 }}>click any words to change them · drag what you add</span>}</div>
            <div style={{ position: "relative", flex: "none", width: "100%", maxWidth: "min(560px, calc((100vh - 190px) * 0.8))" }}>{stageEl}{nearEl}</div>
          </div>
        </div>
        {cp ? (
          <div style={{ position: "fixed", inset: 0, zIndex: 5, display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
            <button aria-label="Close" onClick={() => setCp(null)} style={{ flex: 1, border: 0, background: "rgba(40,20,10,0.18)" }} />
            <div style={{ background: c.bg, borderRadius: "22px 22px 0 0", padding: "14px 16px calc(env(safe-area-inset-bottom, 0px) + 18px)", display: "flex", flexDirection: "column", gap: 12, boxShadow: "0 -10px 30px rgba(40,20,10,0.18)" }}>
              <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span style={{ fontFamily: display, fontSize: 17 }}>{{ box: "text color", field: "text color", ink: "main text color", acc: "highlight color", pal: "change this color everywhere" }[cp.t]}{cpG2 ? (cp.n === 2 ? " · second" : " · first") : ""}</span><button onClick={() => setCp(null)} style={small}>done</button></span>
              {cp.t === "box" || cp.t === "field" ? (
                <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <button onClick={() => { putC(cp.t, 2, ""); setCp({ t: cp.t, n: 1 }); }} style={chip(!cpG2)}>solid</button>
                  <button onClick={() => { if (!cpG2) putC(cp.t, 2, second(getC(cp.t, 1))); setCp({ t: cp.t, n: 2 }); }} style={chip(!!cpG2)}>gradient</button>
                  {cpG2 ? <><span style={{ flex: 1 }} /><button aria-label="First color" onClick={() => setCp({ t: cp.t, n: 1 })} style={dot(isHex(getC(cp.t, 1)) ? getC(cp.t, 1) : fx.ink, cp.n === 1, 30)} /><button aria-label="Second color" onClick={() => setCp({ t: cp.t, n: 2 })} style={dot(cpG2, cp.n === 2, 30)} /></> : null}
                </span>
              ) : null}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{SWS.map((s) => <button key={s} aria-label={s} onClick={() => putC(cp.t, cp.n, s, cp.k)} style={dot(s, s === cpCur, 32)} />)}</div>
              {([["hue", hh, 360, "linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)", (v: number) => l2h(v, Math.max(ss, 40), ll > 92 || ll < 8 ? 55 : ll)], ["color", ss, 100, `linear-gradient(90deg, hsl(${hh},0%,${ll}%), hsl(${hh},100%,${ll}%))`, (v: number) => l2h(hh, v, ll)], ["light", ll, 100, `linear-gradient(90deg, #000, hsl(${hh},${ss}%,50%), #fff)`, (v: number) => l2h(hh, ss, v)]] as const).map(([name, val, max, track, to]) => (
                <input key={name} type="range" aria-label={name} min={0} max={max} value={val} onChange={(e) => putC(cp.t, cp.n, to(+e.target.value), cp.k)} style={{ width: "100%", height: 26, borderRadius: 13, background: track, appearance: "none", WebkitAppearance: "none", outline: "none", margin: 0 } as CSSProperties} />
              ))}
              {cp.t === "pal" ? <button onClick={() => { const r = { ...look.remap }; if (cp.k) delete r[cp.k]; set({ remap: r }); setCp(null); }} style={{ ...small, alignSelf: "flex-start" }}>back to the original</button> : null}
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <div style={{ position: "fixed", inset: 0, background: c.bg, display: "flex", flexDirection: "column", color: c.ink, userSelect: "none", WebkitUserSelect: "none" } as CSSProperties}>
        <div style={{ flex: "none", display: "flex", alignItems: "center", gap: 6, padding: "calc(env(safe-area-inset-top, 0px) + 8px) 14px 8px" }}>
          <button aria-label="Back" onClick={onClose} style={{ width: 40, height: 40, border: 0, background: "transparent", color: c.ink, cursor: "pointer" }}>{ico("M15 5l-7 7 7 7", 20)}</button>
          <span style={{ flex: 1, fontFamily: display, fontSize: 21 }}>make a flyer</span>
          {undoRedo}<button onClick={finish} style={{ height: 38, padding: "0 18px", borderRadius: 19, border: `1.5px solid ${c.ink}`, background: "transparent", color: c.ink, fontFamily: bold, fontSize: 15, cursor: "pointer" }}>done</button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: "4px 16px calc(env(safe-area-inset-bottom, 0px) + 28px)", display: "flex", flexDirection: "column", gap: 12 } as CSSProperties}>
          {stageEl}
          {editEl}
          {selB || cur ? null : <>
              <span style={{ fontFamily: font, fontSize: 13, color: c.muted2, textAlign: "center" }}>{note || "tap any text on the flyer to change it"}</span>
              <div role="tablist" style={{ flex: "none", display: "flex", padding: 4, borderRadius: rad.md, background: c.soft }}>
                {([["looks", "looks", "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z"], ["text", "text", "M5 6V4h14v2M12 4v16M9 20h6"], ["style", "colors & style", "M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.6 0-1.2-1-1.4-1-2.6 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3zM7.5 12h.01M10 7.5h.01M15 7.5h.01"]] as const).map(([id, label, d]) => (
                  <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} style={{ flex: 1, height: 54, borderRadius: rad.md, border: 0, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, background: tab === id ? c.card : "transparent", boxShadow: tab === id ? "0 1px 4px rgba(78,68,64,0.14)" : "none", color: tab === id ? c.ink : c.roseInk, fontFamily: bold, fontSize: 12.5 }}>{ico(d)}{label}</button>
                ))}
              </div>
          </>}
          {panelEl}
          <button onClick={download} style={{ border: 0, background: "transparent", color: c.ink, fontFamily: bold, fontSize: 14, padding: "10px 0", cursor: "pointer", display: "flex", gap: 8, alignItems: "center", justifyContent: "center", marginTop: 4 }}>{ico("M12 4v11M7 11l5 5 5-5M5 20h14", 16)}download to print · adds a qr code</button>
        </div>

        {cp ? (
          <div style={{ position: "fixed", inset: 0, zIndex: 5, display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
            <button aria-label="Close" onClick={() => setCp(null)} style={{ flex: 1, border: 0, background: "rgba(40,20,10,0.18)" }} />
            <div style={{ background: c.bg, borderRadius: "22px 22px 0 0", padding: "14px 16px calc(env(safe-area-inset-bottom, 0px) + 18px)", display: "flex", flexDirection: "column", gap: 12, boxShadow: "0 -10px 30px rgba(40,20,10,0.18)" }}>
              <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span style={{ fontFamily: display, fontSize: 17 }}>{{ box: "text color", field: "text color", ink: "main text color", acc: "highlight color", pal: "change this color everywhere" }[cp.t]}{cpG2 ? (cp.n === 2 ? " · second" : " · first") : ""}</span><button onClick={() => setCp(null)} style={small}>done</button></span>
              {cp.t === "box" || cp.t === "field" ? (
                <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <button onClick={() => { putC(cp.t, 2, ""); setCp({ t: cp.t, n: 1 }); }} style={chip(!cpG2)}>solid</button>
                  <button onClick={() => { if (!cpG2) putC(cp.t, 2, second(getC(cp.t, 1))); setCp({ t: cp.t, n: 2 }); }} style={chip(!!cpG2)}>gradient</button>
                  {cpG2 ? <><span style={{ flex: 1 }} /><button aria-label="First color" onClick={() => setCp({ t: cp.t, n: 1 })} style={dot(isHex(getC(cp.t, 1)) ? getC(cp.t, 1) : fx.ink, cp.n === 1, 30)} /><button aria-label="Second color" onClick={() => setCp({ t: cp.t, n: 2 })} style={dot(cpG2, cp.n === 2, 30)} /></> : null}
                </span>
              ) : null}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{SWS.map((s) => <button key={s} aria-label={s} onClick={() => putC(cp.t, cp.n, s, cp.k)} style={dot(s, s === cpCur, 32)} />)}</div>
              {([["hue", hh, 360, "linear-gradient(90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)", (v: number) => l2h(v, Math.max(ss, 40), ll > 92 || ll < 8 ? 55 : ll)], ["color", ss, 100, `linear-gradient(90deg, hsl(${hh},0%,${ll}%), hsl(${hh},100%,${ll}%))`, (v: number) => l2h(hh, v, ll)], ["light", ll, 100, `linear-gradient(90deg, #000, hsl(${hh},${ss}%,50%), #fff)`, (v: number) => l2h(hh, ss, v)]] as const).map(([name, val, max, track, to]) => (
                <input key={name} type="range" aria-label={name} min={0} max={max} value={val} onChange={(e) => putC(cp.t, cp.n, to(+e.target.value), cp.k)} style={{ width: "100%", height: 26, borderRadius: 13, background: track, appearance: "none", WebkitAppearance: "none", outline: "none", margin: 0 } as CSSProperties} />
              ))}
              {cp.t === "pal" ? <button onClick={() => { const r = { ...look.remap }; if (cp.k) delete r[cp.k]; set({ remap: r }); setCp(null); }} style={{ ...small, alignSelf: "flex-start" }}>back to the original</button> : null}
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
