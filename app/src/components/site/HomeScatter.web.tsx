// The main thing rally fixes, shown instead of said: one event, posted in four places, none of which you saw. As you scroll
// the four scraps are pulled into one pile and the pile becomes a single card. Same springs as the hero.
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Torn } from "./motion.web";

// where each scrap starts, from the middle of the pile, in hundredths of the screen's width and height
const SCRAPS: { x: number; y: number; r: number; k: number; c: number; body: ReactNode }[] = [
  { x: -21, y: -18, r: -7, k: 70, c: 11, body: <span className="s-story"><i /><b>a story</b><em>gone in 2 hours</em></span> },
  { x: 20, y: -10, r: 5, k: 110, c: 13, body: <span className="s-chat"><b>the group chat</b><span>wait is this still happening</span><u>214 unread</u></span> },
  { x: -19, y: 10, r: 4, k: 90, c: 12, body: <span className="s-serv"><b># announcements</b><span>muted since september</span></span> },
  { x: 21, y: 16, r: -6, k: 60, c: 10, body: <span className="s-fly"><img src="/site/flyer-trivia.jpg" alt="" width={540} height={675} loading="lazy" /><img className="over" src="/site/flyer-pitch.jpg" alt="" width={540} height={675} loading="lazy" /></span> },
];
export const SCATTER_CSS = `
.sc { position: relative; height: 230vh; height: 230lvh; background: #E6D2BB; }
.sc .st { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: hidden; }
.sc .grain { position: absolute; inset: 0; background: url(/site/home/grain.png); opacity: .6; pointer-events: none; }
.sc .says { position: absolute; z-index: 6; top: 9svh; left: 20px; right: 20px; }
.rs.home .sc h2 { font-size: min(14.2vw, 11.5svh, 124px); }
.sc .says h2 + h2 { position: absolute; top: 0; left: 0; }
.sc .m2 { display: inline-block; overflow: hidden; vertical-align: top; padding: .06em .08em .2em 0; margin: -.06em .1em -.2em 0; }
.sc .m2 > span { display: inline-block; transition: transform .65s cubic-bezier(.16,1,.3,1), opacity .25s; transition-delay: calc(var(--i) * 45ms); }
.sc h2.two .m2 > span { transform: translateY(130%) rotate(4deg); opacity: 0; } .sc .done h2.two .m2 > span { transform: none; opacity: 1; }
.sc .done h2.one .m2 > span { transform: translateY(-130%); opacity: 0; transition-delay: 0s; }
.sc .pile { position: absolute; left: 50%; top: 63%; width: 0; height: 0; }
.sc .scrap { position: absolute; left: 0; top: 0; will-change: transform; transform: translate3d(calc(var(--x) * 1vw), calc(var(--y) * 1vh), 0) rotate(var(--r)); }
.sc .scrap > span { position: absolute; transform: translate(-50%, -50%); box-shadow: 0 9px 22px rgba(60,38,18,.26); }
.s-story { width: 104px; height: 168px; border-radius: 12px; background: #722C47; color: #faf6ee; padding: 14px 12px; display: flex; flex-direction: column; justify-content: flex-end; line-height: 1.2; }
.s-story i { position: absolute; top: 8px; left: 8px; right: 8px; height: 3px; border-radius: 2px; background: linear-gradient(90deg, #faf6ee 88%, rgba(250,246,238,.35) 88%); }
.s-story b, .s-chat b, .s-serv b { font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 16px; } .s-story em { font-style: normal; font-size: 13.5px; opacity: .85; }
.s-chat { width: 186px; padding: 13px 14px 14px; border-radius: 12px; background: #fffdf6; line-height: 1.3; } .s-chat span { display: block; font-size: 14.5px; color: #6b5d55; } .s-chat u { position: absolute; top: -11px; right: -8px; text-decoration: none; background: #722C47; color: #faf6ee; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 12.5px; padding: 3px 9px; border-radius: 6px; }
.s-serv { width: 180px; padding: 14px; border-radius: 8px; background: #566A7C; color: #fffdf6; line-height: 1.3; } .s-serv span { display: block; font-size: 14px; }
.s-fly { width: 118px; } .s-fly img { display: block; width: 100%; height: auto; } .s-fly .over { position: absolute; left: 26%; top: 30%; rotate: 9deg; box-shadow: 0 6px 14px rgba(60,38,18,.3); }
.sc .one1 { position: absolute; left: 0; top: 0; width: min(292px, 76vw); translate: -50% -50%; will-change: transform; opacity: 0; background: #fffdf6; border-radius: 14px; box-shadow: 0 16px 36px rgba(60,38,18,.28); overflow: hidden; }
.sc .one1 .im { position: relative; height: min(23svh, 190px); background: #22211f url(/site/flyer-trivia.jpg) center 14% / cover; }
.sc .one1 .when { position: absolute; left: 12px; bottom: -13px; background: #D89D3F; color: #3A2A1C; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 13.5px; padding: 4px 10px; border-radius: 4px; rotate: -2deg; }
.sc .one1 .tx { padding: 24px 16px 16px; line-height: 1.3; } .sc .one1 b { display: block; font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 27px; letter-spacing: -.03em; line-height: 1; margin-bottom: 6px; } .sc .one1 p { font-size: 15.5px; color: #6b5d55; }
.sc .one1 .who { display: flex; align-items: center; margin-top: 12px; font-size: 15px; color: #4E3A2E; } .sc .one1 .who img { width: 28px; height: 28px; border-radius: 14px; object-fit: cover; border: 2px solid #fffdf6; margin-right: -9px; } .sc .one1 .who span { margin-left: 17px; }
@media (max-height: 620px) and (max-width: 799px) { .sc .pile { top: 68%; scale: .8; } }
@media (min-width: 800px) {
  .sc .says { left: 40px; right: 40px; }
  .sc .pile { left: 62%; top: 56%; scale: 1.25; } .rs.home .sc h2 { max-width: 6ch; }
  .sc .scrap { --mx: .55; }
}
@media (prefers-reduced-motion: reduce) {
  .sc { height: auto; } .sc .st { position: relative; height: auto; min-height: 100svh; padding-bottom: 60px; }
  .sc .says h2 + h2, .sc .one1 { display: none; }
}
`;
const W = ({ children }: { children: string }) => <>{children.split(" ").map((w, i) => <span key={i} className="m2" style={{ "--i": i } as CSSProperties}><span>{w}</span></span>)}</>;
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function HomeScatter() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = root.current; if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const st = el.querySelector<HTMLElement>(".st")!, card = el.querySelector<HTMLElement>(".one1")!;
    const ss = Array.from(el.querySelectorAll<HTMLElement>(".scrap")).map((n, i) => ({ n, s: SCRAPS[i], x: 0, v: 0 }));
    const pop = { x: 0, v: 0 };
    let raf = 0, last = 0, seen = false;
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.032, last ? (now - last) / 1000 : 0.016) / 2; last = now;
      const H = st.offsetHeight, w = st.offsetWidth, wide = w >= 800 ? 0.5 : 1;
      const p = clamp(-el.getBoundingClientRect().top / Math.max(1, el.offsetHeight - H));
      let rest = true;
      ss.forEach((o, i) => {
        const t = clamp((p - 0.12 - i * 0.05) / 0.34), to = t * t * (3 - 2 * t);
        for (let k = 0; k < 2; k++) { o.v += (o.s.k * (to - o.x) - o.s.c * o.v) * dt; o.x += o.v * dt; }
        if (Math.abs(o.v) > 0.002 || Math.abs(to - o.x) > 0.0006) rest = false;
        const f = 1 - o.x;
        o.n.style.transform = `translate3d(${o.s.x * wide * w / 100 * f}px,${o.s.y * H / 100 * f}px,0) rotate(${o.s.r * (0.4 + f * 0.6)}deg) scale(${0.72 + 0.28 * f})`;
        o.n.style.opacity = String(clamp((1 - pop.x) * 1.6));
      });
      const on = p > 0.6, to = on ? 1 : 0;
      for (let k = 0; k < 2; k++) { pop.v += (170 * (to - pop.x) - 15 * pop.v) * dt; pop.x += pop.v * dt; }
      if (Math.abs(pop.v) > 0.004 || Math.abs(to - pop.x) > 0.001) rest = false;
      card.style.opacity = String(clamp(pop.x * 2.2)); card.style.transform = `rotate(${(1 - pop.x) * -9 - 1.5}deg) scale(${0.62 + 0.38 * pop.x})`;
      st.classList.toggle("done", on);
      if (seen && !rest) raf = requestAnimationFrame(frame); else last = 0;
    };
    const wake = () => { if (!raf && seen) raf = requestAnimationFrame(frame); };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); }); io.observe(el);
    window.addEventListener("scroll", wake, { passive: true });
    return () => { cancelAnimationFrame(raf); seen = false; io.disconnect(); window.removeEventListener("scroll", wake); };
  }, []);
  return (
    <section className="sc" ref={root}>
      <Torn fill="#E6D2BB" />
      <div className="st">
        <div className="grain" aria-hidden />
        <div className="says"><h2 className="one"><W>it was posted in four places.</W></h2><h2 className="two"><W>now it's in one.</W></h2></div>
        <div className="pile" aria-hidden>
          {SCRAPS.map((s, i) => <div key={i} className="scrap" style={{ "--x": s.x, "--y": s.y, "--r": `${s.r}deg` } as CSSProperties}>{s.body}</div>)}
          <div className="one1"><div className="im"><span className="when">wed · 9pm</span></div><div className="tx"><b>trivia at the rat</b><p>teams of four. everyone welcome.</p><div className="who"><img src="/demo/av/w1.jpg" alt="" /><img src="/demo/av/m3.jpg" alt="" /><img src="/demo/av/w10.jpg" alt="" /><span>3 friends going</span></div></div></div>
        </div>
      </div>
    </section>
  );
}
