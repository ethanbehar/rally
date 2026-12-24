// The top of rallyu.app: a wall of prints, tickets and tape that has weight. As you scroll, the things on the wall drift
// apart and the middle print swells until it fills the screen and becomes the first scene, so there is no seam between
// the hero and the page under it.
//
// How it moves: one requestAnimationFrame loop reads the scroll position and feeds it to springs (no scroll listeners
// doing work, nothing animated but transform and opacity). Each thing has its own stiffness, so heavy prints lag and
// small tags snap. The loop sleeps when everything has settled or the hero is off screen.
//
// Every photo here is a stand-in. To swap one, replace the file of the same name in public/site/home/:
//   centre.jpg (4:5, the one that fills the screen) · flash.jpg (landscape) · polaroid.jpg (square)
// For a video in the middle print, put a muted 4:5 mp4 there and set CENTRE_VIDEO to its path.
import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Go, Nav } from "./SiteChrome.web";

const CENTRE_VIDEO = "";

type Art = {
  key: string; cls: string;
  /** where it goes as the wall comes apart, in hundredths of the screen's width and height, and how far it turns */
  x: number; y: number; r: number;
  /** how much it follows the pointer, in px */
  near: number;
  /** spring: stiffness and damping. low and loose = heavy */
  k: number; c: number;
  body: ReactNode;
};

const ART: Art[] = [
  { key: "flash", cls: "a-flash", x: -78, y: 16, r: -22, near: 16, k: 60, c: 10, body: (
    <span className="pr"><img src="/site/home/flash.jpg" alt="" width={720} height={478} /></span>) },
  { key: "polaroid", cls: "a-pola", x: 74, y: -46, r: 26, near: 22, k: 85, c: 11, body: (
    <span className="pr pola"><i className="tp" /><img src="/site/home/polaroid.jpg" alt="" width={480} height={480} /><em className="hand">the encore</em></span>) },
  { key: "flyer", cls: "a-flyer", x: 82, y: 34, r: 18, near: 12, k: 55, c: 10, body: (
    <span className="fl"><i className="tp b" /><img src="/site/flyer-bagels.jpg" alt="" width={540} height={675} /></span>) },
  { key: "ticket", cls: "a-tick", x: -70, y: -40, r: -34, near: 30, k: 130, c: 13, body: (
    <span className="tick"><b>admit one</b><span>the back room<br />doors 8pm</span><u>0412</u></span>) },
  { key: "tonight", cls: "a-tag1", x: 62, y: 10, r: 9, near: 38, k: 190, c: 15, body: <span className="tag"><i />starts in 10 mins</span> },
  { key: "near", cls: "a-tag2", x: -58, y: 44, r: -12, near: 42, k: 200, c: 15, body: <span className="tag w">2 mins away</span> },
];

export const HERO_CSS = `
.rs.home { --wall:#722C47; }
/* a clipped body still lets the hero pin; a hidden one turns into its own scroll box and it can't */
html.site body:has(.rs.home) { overflow-x: clip !important; }
.hs { position: relative; height: 250vh; height: 250lvh; background: var(--wall); color: var(--paper); }
.hs .stage { position: sticky; top: 0; height: 100vh; height: 100lvh; overflow: hidden; background: var(--wall); }
.hs .safe { position: absolute; inset: 0 0 auto; height: 100vh; height: 100svh; pointer-events: none; --h: min(17.6vw, 11.6svh); }
.hs .safe > * { pointer-events: auto; }
.hs .topbar { position: absolute; z-index: 30; top: 0; left: 0; right: 0; }
.hs .nav { padding: 16px 0; }
.hs .nav > .btn.small { background: transparent; box-shadow: none; color: inherit; padding: 0 6px; }
.hs .nav .menu { border-color: transparent; color: inherit; }
.hs .nav .drop { color: var(--ink); }

/* the grain: one small tile, nudged a few times a second like film running through a gate */
.hs .grain { position: absolute; z-index: 25; inset: -90px; background: url(/site/home/grain.png); opacity: .75; pointer-events: none; animation: hs-gate .9s steps(1) infinite; }
@keyframes hs-gate { 0% { transform: translate(0,0); } 17% { transform: translate(-41px,23px); } 34% { transform: translate(33px,-57px); } 51% { transform: translate(-19px,-31px); } 68% { transform: translate(57px,47px); } 85% { transform: translate(-63px,11px); } }

/* the headline: each word climbs out of its own slot */
.rs .hs h1 { position: absolute; z-index: 12; top: 78px; left: 20px; right: 12px; pointer-events: none; font-size: var(--h); line-height: .97; letter-spacing: -.055em; text-wrap: nowrap; }
.hs h1 .ln { display: block; will-change: transform; }
.hs h1 .l2 { padding-left: .06em; }
.hs h1 .l3 { padding-left: .04em; }
.hs h1 .l4 { padding-left: .62em; }
.hs h1 .sm { font-weight: 400; letter-spacing: 0; line-height: 1; padding: 12px 0 0 4px; }
.hs h1 .sm > span { display: block; width: max-content; rotate: -2deg; animation: hs-in .5s ease-out both; animation-delay: calc(.85s - var(--e, 0s)); }
.hs h1 .near { font-size: 34px; } .hs h1 .want { font-size: 22px; margin-top: 3px; animation-delay: calc(1.15s - var(--e, 0s)) !important; }
.hs .m { display: inline-block; overflow: hidden; vertical-align: top; padding: .06em .07em .2em 0; margin: -.06em 0 -.2em; }
.hs .m > span { display: inline-block; transform-origin: 0 100%; }
.hs h1 .m > span { animation: hs-up .95s cubic-bezier(.16,1,.3,1) both; animation-delay: calc(var(--d) - var(--e, 0s)); }
@keyframes hs-up { from { transform: translateY(112%) rotate(5deg); } to { transform: none; } }

.hs .foot0 { position: absolute; z-index: 13; left: 20px; right: 20px; bottom: 26px; display: flex; flex-direction: column; align-items: flex-start; gap: 16px; animation: hs-in .7s ease-out both; animation-delay: calc(.75s - var(--e, 0s)); }
.hs .foot0 p { font-size: 17px; line-height: 1.35; max-width: 19ch; }
.rs .hs .go { background: var(--paper); color: var(--ink); height: 54px; padding: 0 28px; font-size: 18px; box-shadow: 0 4px 0 rgba(40,12,22,.45); }
.rs .hs .go:active { transform: translateY(3px); box-shadow: 0 1px 0 rgba(40,12,22,.45); }
@keyframes hs-in { from { opacity: 0; } to { opacity: 1; } }

/* the middle print. it is laid out at its full size and starts small, so it is sharp when it fills the screen */
.hs .centre { --s0:.225; --x0:27; --cy:77; --r0:6; --w:max(100vw, 80lvh); position: absolute; z-index: 5; left: 50%; top: 50%; width: var(--w); height: calc(var(--w) * 1.25);
  margin: calc(var(--w) * -.625) 0 0 calc(var(--w) * -.5); will-change: transform;
  transform: translate3d(calc(var(--x0) * 1vw), calc(var(--cy) * 1svh - 50lvh), 0) rotate(calc(var(--r0) * 1deg)) scale(var(--s0)); }
.hs .centre .paper { position: absolute; inset: -3.5% -3.5% -13%; background: #fffdf6; box-shadow: 0 30px 70px rgba(35,8,18,.45); }
.hs .centre img, .hs .centre video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.hs .centre .dim { position: absolute; inset: 0; background: linear-gradient(rgba(38,18,8,.05) 35%, rgba(38,18,8,.72)); opacity: 0; }
.hs .centre .set { position: absolute; inset: 0; }

.hs .art { position: absolute; will-change: transform; touch-action: pan-y; }
.hs .art .set { display: block; rotate: var(--r); }
.hs .set { animation: hs-drop .8s cubic-bezier(.2,1.25,.35,1) both; animation-delay: calc(var(--d, .15s) - var(--e, 0s)); }
@keyframes hs-drop { from { opacity: 0; transform: translateY(-46px) rotate(9deg) scale(1.12); } 45% { opacity: 1; } to { opacity: 1; transform: none; } }
.hs .pr { display: block; position: relative; background: #fffdf6; padding: 4.5%; box-shadow: 0 10px 24px rgba(35,8,18,.38), 0 1px 2px rgba(35,8,18,.3); }
.hs .pr img, .hs .fl img { display: block; width: 100%; height: auto; pointer-events: none; }
.hs .pola { padding-bottom: 24%; }
.hs .pola em { position: absolute; left: 0; right: 0; bottom: 6%; text-align: center; font-style: normal; font-size: 17px; color: var(--ink); white-space: nowrap; }
.hs .fl { display: block; position: relative; box-shadow: 0 10px 22px rgba(35,8,18,.35); }
.hs .tp { position: absolute; z-index: 2; top: -9px; left: 50%; width: 58px; height: 19px; margin-left: -29px; background: rgba(246,231,204,.86); rotate: -4deg; clip-path: polygon(0 12%, 4% 0, 97% 6%, 100% 34%, 97% 60%, 100% 100%, 3% 94%, 0 62%, 3% 40%); }
.hs .tp.b { background: rgba(227,233,239,.86); rotate: 6deg; }
.hs .tick { position: relative; display: grid; grid-template-columns: auto auto; gap: 1px 14px; padding: 10px 14px 10px 16px; background: #D89D3F; color: #3A2A1C; font-size: 12.5px; line-height: 1.25; white-space: nowrap;
  -webkit-mask: radial-gradient(circle 6px at 0 50%, #0000 97%, #000) ; mask: radial-gradient(circle 6px at 0 50%, #0000 97%, #000); }
.hs .tick b { grid-column: 1; font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 19px; letter-spacing: -.03em; line-height: 1; }
.hs .tick > span { grid-column: 1; }
.hs .tick u { grid-column: 2; grid-row: 1 / 3; text-decoration: none; writing-mode: vertical-rl; border-left: 2px dashed rgba(58,42,28,.5); padding-left: 7px; font-variant-numeric: tabular-nums; letter-spacing: .08em; text-align: center; }
.hs .tag { display: inline-flex; align-items: center; gap: 7px; height: 30px; padding: 0 11px; background: #fffdf6; color: var(--ink); font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 14px; border-radius: 4px; white-space: nowrap; box-shadow: 0 5px 12px rgba(35,8,18,.3); }
.hs .tag i { width: 8px; height: 8px; border-radius: 4px; background: #722C47; animation: hs-blink 1.6s steps(1) infinite; }
.hs .tag.w { background: #D89D3F; color: #3A2A1C; }
@keyframes hs-blink { 60% { opacity: .15; } }
/* phones: everything hangs down the right side, measured from the headline's own size (--h), so none of it touches the words */
.a-pola { z-index: 6; right: -4%; top: 72px; width: 27%; --r:7deg; --d:.46s; }
.hs .pola em { font-size: 14px; }
.a-flyer { z-index: 4; right: -2%; top: calc(80px + var(--h) * 1.95); width: 25.5%; --r:-6deg; --d:.22s; }
.a-flash { z-index: 7; left: 45%; top: calc(82px + var(--h) * 3.95); width: 30%; --r:-6deg; --d:.34s; }
.a-tick { z-index: 9; left: 2%; top: 67%; display: none; --r:-6deg; --d:.6s; }
.a-tag1 { z-index: 14; right: 5%; top: 90%; --r:4deg; --d:.75s; }
.a-tag2 { z-index: 14; right: 3%; top: calc(66px + var(--h) * 3.95); --r:-3deg; --d:.85s; }

/* what the print says once it has become the room */
.hs .scene { position: absolute; z-index: 14; left: 20px; right: 20px; bottom: calc(100lvh - 100svh + 92px); pointer-events: none; }
.rs .hs .scene h2 { font-size: min(17vw, 84px); line-height: .9; letter-spacing: -.05em; }
.hs .scene .m > span { transform: translateY(115%) rotate(4deg); transition: transform .7s cubic-bezier(.16,1,.3,1); transition-delay: calc(var(--i) * 55ms); }
.hs .scene.on .m > span { transform: none; }
.hs .scene .m { margin-right: .16em; }

@media (min-width: 800px) {
  .hs .topbar .wrap { max-width: none; padding: 0 40px; }
  .rs .hs h1 { top: 12svh; left: 40px; font-size: min(12vw, 13.4svh); line-height: .95; }
  .hs h1 .l2 { padding-left: .8em; }
  .hs h1 .l3 { padding-left: .2em; }
  .hs h1 .l4 { padding-left: 1.3em; }
  .hs h1 .near { font-size: 42px; } .hs h1 .want { font-size: 27px; } .hs h1 .want br { display: none; }
  .hs .centre { --s0:.25; --x0:13; --cy:57; --r0:5; --w:max(100vw, 80lvh); }
  .hs .foot0 { left: 40px; right: auto; bottom: 40px; }
  .hs .foot0 p { font-size: 23px; }
  .a-flash { left: 38%; top: 66%; width: 20%; }
  .a-tick { display: block; left: 23.5%; top: 84%; scale: 1.35; }
  .a-pola { right: 5%; top: 13%; width: 17%; }
  .hs .pola em { font-size: 25px; }
  .a-flyer { right: 9%; top: 56%; width: 16%; }
  .a-tag1 { right: 25%; top: 36%; scale: 1.2; }
  .a-tag2 { right: auto; left: 52%; top: 88%; scale: 1.2; }
  .hs .scene { left: 40px; bottom: 80px; }
  .rs .hs .scene h2 { font-size: min(11vw, 168px); }
}
/* a short screen (a small phone inside Instagram): fewer things, closer together */
@media (max-width: 799px) and (max-height: 620px) {
  .rs .hs h1 { top: 70px; }
  .a-flash { left: 49%; top: calc(70px + var(--h) * 3.95); width: 24%; }
  .a-tag2 { top: calc(58px + var(--h) * 3.95); }
  .hs .foot0 p { font-size: 15.5px; }
  .hs h1 .near { font-size: 27px; } .hs h1 .want { font-size: 18.5px; }
}
/* asked for less motion: the wall stays a wall, and the first scene is a still under it */
.hs .calm { display: none; }
@media (prefers-reduced-motion: reduce) {
  .hs { height: auto; }
  .hs .stage { position: relative; height: 100vh; height: 100svh; }
  .hs .stage .scene { display: none; }
  .hs .calm { display: flex; align-items: flex-end; min-height: 90svh; padding: 0 20px 90px; background: linear-gradient(rgba(38,18,8,.05) 35%, rgba(38,18,8,.72)), url(/site/home/centre.jpg) center / cover; }
  .rs .hs .calm h2 { font-size: min(17vw, 120px); line-height: .92; letter-spacing: -.045em; }
}
`;

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const ease = (t: number) => t * t * (3 - 2 * t);
const span = (p: number, a: number, b: number) => ease(clamp((p - a) / (b - a)));
type Spring = { x: number; v: number; k: number; c: number };
const spring = (k: number, c: number, x = 0): Spring => ({ x, v: 0, k, c });
const step = (s: Spring, to: number, dt: number) => { s.v += (s.k * (to - s.x) - s.c * s.v) * dt; s.x += s.v * dt; };
const still = (s: Spring, to: number) => Math.abs(s.v) < 0.002 && Math.abs(to - s.x) < 0.0006;

const Words = ({ children }: { children: string }) => <>{children.split(" ").map((w, i) => <span key={i} className="m" style={{ "--i": i } as CSSProperties}><span>{w}</span></span>)}</>;

export function HomeHero() {
  const root = useRef<HTMLElement>(null);
  const kick = useRef<(key: string, dir: number) => void>(() => {});

  useEffect(() => {
    const hs = root.current;
    if (!hs || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const $ = (q: string) => hs.querySelector<HTMLElement>(q)!;
    const stage = $(".stage"), safe = $(".safe"), centre = $(".centre"), dim = $(".dim"), foot = $(".foot0"), scene = $(".scene"), top = $(".topbar");
    const lines = Array.from(hs.querySelectorAll<HTMLElement>("h1 .ln"));
    const arts = ART.map((a) => ({ a, el: $(`.${a.cls}`), out: spring(a.k, a.c), px: spring(a.k, a.c), py: spring(a.k, a.c), rot: spring(a.k * 1.3, a.c * 0.55) }));
    const zoom = spring(150, 22), type = spring(110, 17), sway = spring(70, 9), cx = spring(60, 11), cy = spring(60, 11);
    let W = 1, H = 1, travel = 1, s0 = 0.4, x0 = 0, y0 = 0, r0 = 0, raf = 0, last = 0, lastP = 0, mx = 0, my = 0, seen = true, first = true;

    const measure = () => {
      W = stage.offsetWidth; H = stage.offsetHeight; travel = Math.max(1, hs.offsetHeight - H);
      const cs = getComputedStyle(centre), n = (v: string) => parseFloat(cs.getPropertyValue(v));
      s0 = n("--s0"); x0 = n("--x0"); y0 = n("--cy") / 100 * safe.offsetHeight - H / 2; r0 = n("--r0");
    };
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.032, last ? (now - last) / 1000 : 0.016) / 2; last = now;
      const p = clamp(-hs.getBoundingClientRect().top / travel);
      if (first) { first = false; lastP = p; zoom.x = type.x = p; arts.forEach((o) => { o.out.x = p; }); }
      // how fast the page is moving: everything on the wall swings a little with it
      const speed = clamp((p - lastP) / (dt * 2), -1.6, 1.6); lastP = p;
      for (let i = 0; i < 2; i++) {
        step(zoom, p, dt); step(type, p, dt); step(sway, speed, dt); step(cx, mx, dt); step(cy, my, dt);
        for (const o of arts) { step(o.out, p, dt); step(o.px, mx, dt); step(o.py, my, dt); step(o.rot, speed * 5, dt); }
      }
      // the print: off its tape, straightens, and comes up until you're in it
      const e = span(zoom.x, 0.04, 0.66), s = Math.pow(s0, 1 - e) * (1 + 0.07 * clamp((zoom.x - 0.62) / 0.38));
      const free = 1 - e;
      centre.style.transform = `translate3d(${(x0 * W / 100 + cx.x * 10) * free}px,${(y0 + cy.x * 8) * free}px,0) rotate(${(r0 + sway.x * 4) * free}deg) scale(${s})`;
      dim.style.opacity = String(span(zoom.x, 0.5, 0.75));
      for (const o of arts) {
        const q = o.out.x, m = q * q * 0.9 + q * 0.75;   // leaves gently, then goes
        o.el.style.transform = `translate3d(${o.a.x * W / 100 * m + o.px.x * o.a.near}px,${o.a.y * H / 100 * m + o.py.x * o.a.near * 0.7}px,0) rotate(${o.a.r * m + o.rot.x}deg) scale(${1 + 0.35 * m})`;
      }
      // the headline slides apart line by line, each at its own pace
      const t = type.x;
      lines[0].style.transform = `translate3d(${-t * W * 0.75 + cx.x * -5}px,${-t * H * 0.1}px,0)`;
      lines[1].style.transform = `translate3d(${t * W * 0.95 + cx.x * -9}px,${-t * H * 0.05}px,0) skewX(${sway.x * -3}deg)`;
      lines[2].style.transform = `translate3d(${-t * W * 0.5 + cx.x * -6}px,${t * H * 0.03}px,0)`;
      lines[3].style.transform = `translate3d(${t * W * 0.8 + cx.x * -10}px,${t * H * 0.07}px,0) skewX(${sway.x * -3}deg)`;
      lines[4].style.transform = `translate3d(${-t * W * 0.35 + cx.x * -4}px,${t * H * 0.1}px,0)`;
      const gone = 1 - span(t, 0.3, 0.52); for (const l of lines) l.style.opacity = String(gone);
      const f = 1 - span(p, 0.02, 0.17); foot.style.opacity = String(f); foot.style.visibility = f < 0.02 ? "hidden" : "visible"; foot.style.animation = p > 0 ? "none" : "";
      top.style.opacity = String(1 - span(p, 0.3, 0.45)); top.style.visibility = p > 0.45 ? "hidden" : "visible";
      scene.classList.toggle("on", p > 0.6);
      const rest = still(zoom, p) && still(type, p) && still(sway, speed) && still(cx, mx) && still(cy, my) && arts.every((o) => still(o.out, p) && still(o.px, mx) && still(o.py, my) && Math.abs(o.rot.v) < 0.02 && Math.abs(o.rot.x) < 0.01);
      if (seen && !rest) raf = requestAnimationFrame(frame); else last = 0;
    };
    const wake = () => { if (!raf && seen) raf = requestAnimationFrame(frame); };
    const move = (x: number, y: number) => { mx = clamp((x / W) * 2 - 1, -1, 1); my = clamp((y / H) * 2 - 1, -1, 1); wake(); };
    const onMouse = (ev: globalThis.PointerEvent) => { if (ev.pointerType === "mouse") move(ev.clientX, ev.clientY); };
    // on a phone the wall leans toward your thumb while it's down, and lets go when you lift
    const onTouch = (ev: TouchEvent) => { const f = ev.touches[0]; if (f) move(f.clientX, f.clientY); };
    const offTouch = () => { mx = 0; my = 0; wake(); };
    // phones that share their tilt without asking (Android) lean with your hand. iPhones would need a pop-up, so no
    let b0: number | null = null;
    const needsAsk = typeof (window.DeviceOrientationEvent as unknown as { requestPermission?: unknown } | undefined)?.requestPermission === "function";
    const onTilt = (ev: DeviceOrientationEvent) => {
      if (ev.gamma == null || ev.beta == null) return;
      if (b0 == null) b0 = ev.beta;
      const nx = clamp(ev.gamma / 25, -1, 1), ny = clamp((ev.beta - b0) / 25, -1, 1);
      if (Math.abs(nx - mx) + Math.abs(ny - my) > 0.03) { mx = nx; my = ny; wake(); }
    };
    // a tap knocks a thing and it swings back
    kick.current = (key, dir) => { const o = arts.find((z) => z.a.key === key); if (o) { o.rot.v += dir * 150; o.py.v -= 7; wake(); } };

    measure(); wake();
    const io = new IntersectionObserver(([en]) => { seen = en.isIntersecting; if (seen) wake(); }); io.observe(hs);
    // only a real change of width counts: a phone's bars sliding away must not move the wall
    const ro = new ResizeObserver(() => { if (stage.offsetWidth !== W || stage.offsetHeight !== H) { measure(); wake(); } }); ro.observe(stage);
    window.addEventListener("scroll", wake, { passive: true });
    window.addEventListener("pointermove", onMouse, { passive: true });
    hs.addEventListener("touchmove", onTouch, { passive: true });
    window.addEventListener("touchend", offTouch, { passive: true });
    window.addEventListener("touchcancel", offTouch, { passive: true });
    const tilt = !needsAsk && window.matchMedia("(pointer: coarse)").matches;
    if (tilt) window.addEventListener("deviceorientation", onTilt);
    return () => {
      cancelAnimationFrame(raf); seen = false; io.disconnect(); ro.disconnect();
      window.removeEventListener("scroll", wake); window.removeEventListener("pointermove", onMouse);
      hs.removeEventListener("touchmove", onTouch); window.removeEventListener("touchend", offTouch); window.removeEventListener("touchcancel", offTouch);
      if (tilt) window.removeEventListener("deviceorientation", onTilt);
    };
  }, []);

  const tap = (key: string) => (e: PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(); kick.current(key, e.clientX > b.left + b.width / 2 ? 1 : -1); };
  return (
    <header className="hs" ref={root}>
      <div className="stage">
        <div className="topbar"><div className="wrap"><Nav /></div></div>
        <div className="centre" aria-hidden>
          <span className="set">
            <span className="paper" />
            {CENTRE_VIDEO ? <video src={CENTRE_VIDEO} poster="/site/home/centre.jpg" autoPlay muted loop playsInline /> : <img src="/site/home/centre.jpg" alt="" width={880} height={1100} fetchPriority="high" />}
            <span className="dim" />
          </span>
        </div>
        <div className="safe">
          {ART.map((a) => <div key={a.key} className={`art ${a.cls}`} aria-hidden onPointerDown={tap(a.key)}><span className="set">{a.body}</span></div>)}
          <h1 aria-label="what's going on RIGHT NOW? near you, that you actually want to go to">
            {[["what's"], ["going", "on"], ["RIGHT"], ["NOW?"]].map((l, i) => (
              <span key={i} className={`ln l${i + 1}`} aria-hidden>{l.map((w, j) => <span key={w} className="m" style={{ "--d": `${0.08 + i * 0.13 + j * 0.09}s`, marginRight: j < l.length - 1 ? ".12em" : 0 } as CSSProperties}><span>{w}</span></span>)}</span>
            ))}
            <span className="ln sm" aria-hidden><span className="hand near">near you</span><span className="hand want">that you actually <br />want to go to</span></span>
          </h1>
          <div className="foot0">
            <p>everything happening on campus, in one app.</p>
            <Go to="/join" className="btn go">sign me up</Go>
          </div>
        </div>
        <div className="grain" aria-hidden />
        <div className="scene"><h2><Words>ever find out about stuff the day after?</Words></h2></div>
      </div>
      <div className="calm"><h2>ever find out about stuff the day after?</h2></div>
    </header>
  );
}
