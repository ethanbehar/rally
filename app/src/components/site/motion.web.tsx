// The website's shared bits of paper and movement: ripped edges, taped prints, headlines that climb out of their slots,
// and things on a page's wall that drift apart as you scroll. The front page's own wall is HomeHero.web.tsx.
import { useEffect, useLayoutEffect, type CSSProperties, type ReactNode, type RefObject } from "react";

/** a ripped paper edge that lies over whatever is above it */
export const Torn = ({ fill = "#faf6ee" }: { fill?: string }) => (
  <svg className="torn" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden><path d={TEAR} fill="#fffdf6" opacity=".75" /><path d={TEAR_BACK} fill={fill} /></svg>
);

/** A headline whose words climb up out of their own slots. */
export const Rise = ({ children, from = 0.06 }: { children: string; from?: number }) => <>{children.split(" ").map((w, i) => <span key={i}>{i ? " " : ""}<span className="rise" style={{ "--d": `${from + i * 0.07}s` } as CSSProperties}><span>{w}</span></span></span>)}</>;

// things to pin on a page's wall
export const Print = ({ src, w, h, cap, tape }: { src: string; w: number; h: number; cap?: string; tape?: "a" | "b" }) => <span className={`p-print${cap ? " cap" : ""}`}>{tape ? <i className={`p-tape ${tape}`} /> : null}<img src={src} alt="" width={w} height={h} />{cap ? <em className="hand">{cap}</em> : null}</span>;
export const Flyer = ({ name, tape = "a" }: { name: string; tape?: "a" | "b" }) => <span className="p-fly"><i className={`p-tape ${tape}`} /><img src={`/site/flyer-${name}.jpg`} alt="" width={540} height={675} /></span>;
export const Ticket = ({ title, children, no }: { title: string; children: ReactNode; no: string }) => <span className="p-tick"><b>{title}</b><span>{children}</span><u>{no}</u></span>;
export const Tag = ({ children, now, live }: { children: ReactNode; now?: boolean; live?: boolean }) => <span className={`p-tag${now ? " now" : ""}`}>{live ? <i /> : null}{children}</span>;

export type Pin = { at: CSSProperties; r: number; dx: number; dy: number; dr: number; d?: number; body: ReactNode };
/** Things pinned to a wall. dx/dy: how far each drifts by the time the wall has scrolled away, in px. */
export const Pins = ({ pins }: { pins: Pin[] }) => <div className="pins" aria-hidden>{pins.map((p, i) => <div key={i} className="pin0" data-x={p.dx} data-y={p.dy} data-r={p.dr} style={p.at}><span style={{ rotate: `${p.r}deg`, "--d": `${p.d ?? 0.25 + i * 0.12}s` } as CSSProperties}>{p.body}</span></div>)}</div>;

// The page arrives already drawn and its opening plays before the app's code is here. If React then redraws the page
// from scratch, the opening would play twice. So remember the drawn one, and if it was replaced, start the new one as
// far in as the old one had got. Only for the page you landed on: pages you go to after that open normally.
let drawn = typeof document === "undefined" ? null : document.querySelector(".rs");
const useWake = typeof document === "undefined" ? useEffect : useLayoutEffect;
export function useOpening(root: RefObject<HTMLElement | null>) {
  useWake(() => {
    const was = drawn; drawn = null;
    if (!was || !root.current || was === root.current) return;
    const paint = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    root.current.style.setProperty("--e", `${Math.min(4, Math.max(0, (performance.now() - paint) / 1000)).toFixed(2)}s`);
  }, []);
}

/** Things marked .rv settle into place when you reach them. Nothing is hidden until this has run. */
export function useReveals(root: RefObject<HTMLElement | null>, on?: unknown) {
  useEffect(() => {
    const el = root.current; if (!el) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("seen"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -10% 0px" });
    el.querySelectorAll(".rv:not(.seen), .stamp:not(.seen)").forEach((x) => { if (x.getBoundingClientRect().top < window.innerHeight) x.classList.add("seen"); else io.observe(x); });
    el.classList.add("awake");
    return () => io.disconnect();
  }, [on]);   // eslint-disable-line react-hooks/exhaustive-deps
}

/** Pins drift with the scroll, each on its own spring. One loop, transform only, asleep when nothing moves. */
export function useDrift(wall: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const w = wall.current; if (!w || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ps = Array.from(w.querySelectorAll<HTMLElement>(".pin0")).map((el, i) => ({ el, dx: +el.dataset.x!, dy: +el.dataset.y!, dr: +el.dataset.r!, k: 60 + i * 35, c: 9 + i * 1.5, x: 0, v: 0 }));
    if (!ps.length) return;
    let raf = 0, last = 0, seen = true;
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.032, last ? (now - last) / 1000 : 0.016) / 2; last = now;
      const p = Math.min(1.2, Math.max(0, -w.getBoundingClientRect().top / (w.offsetHeight || 1)));
      let rest = true;
      for (const o of ps) {
        for (let i = 0; i < 2; i++) { o.v += (o.k * (p - o.x) - o.c * o.v) * dt; o.x += o.v * dt; }
        if (Math.abs(o.v) > 0.002 || Math.abs(p - o.x) > 0.0006) rest = false;
        o.el.style.transform = `translate3d(${o.dx * o.x}px,${o.dy * o.x}px,0) rotate(${o.dr * o.x}deg)`;
      }
      if (seen && !rest) raf = requestAnimationFrame(frame); else last = 0;
    };
    const wake = () => { if (!raf && seen) raf = requestAnimationFrame(frame); };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); }); io.observe(w);
    window.addEventListener("scroll", wake, { passive: true });
    return () => { cancelAnimationFrame(raf); seen = false; io.disconnect(); window.removeEventListener("scroll", wake); };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
}

// ripped edges, drawn once
const TEAR_BACK = "M0 60V30L29 28.8L53 28.2L67 41.0L81 36.0L99 33.3L119 29.7L145 28.3L159 27.3L174 32.7L202 32.3L213 30.6L243 27.9L265 32.3L288 31.7L311 34.0L334 39.6L355 29.0L365 40.2L385 29.7L414 35.1L438 39.3L453 32.0L480 28.9L505 28.4L529 36.8L558 38.8L577 29.8L589 34.4L609 28.0L637 34.1L661 30.1L675 27.2L691 30.7L709 32.3L736 39.5L748 32.5L761 36.3L790 29.8L815 31.2L825 37.7L841 29.4L859 30.2L877 33.2L894 35.2L909 28.3L920 28.5L940 32.0L966 34.1L990 40.7L1000 27.2L1012 32.4L1033 37.4L1050 40.5L1059 38.7L1072 39.3L1082 40.5L1107 40.9L1128 29.5L1157 33.2L1168 35.5L1188 33.6L1200 28.7L1200 34.0V60Z";
const TEAR = "M0 60V17L20 19.7L42 24.3L52 13.2L79 17.7L93 30.9L112 28.1L131 24.5L143 24.4L170 22.4L195 25.1L205 26.6L227 18.4L236 28.6L255 25.9L283 25.9L311 20.1L337 21.0L365 28.8L376 15.4L390 30.4L408 24.3L424 22.1L441 19.3L462 23.5L490 25.3L518 28.4L548 25.1L561 28.5L590 29.3L611 25.8L624 28.0L645 18.1L656 28.4L685 14.6L711 20.4L723 18.3L749 28.7L758 24.1L768 25.9L784 28.9L814 22.1L844 18.6L855 23.8L864 16.6L882 24.0L894 13.8L921 18.6L950 29.1L967 21.3L987 24.6L1009 23.1L1031 29.9L1050 20.8L1075 17.3L1090 30.6L1110 22.9L1119 20.5L1140 13.4L1162 24.4L1172 24.3L1191 25.2L1200 22.0V60Z";
