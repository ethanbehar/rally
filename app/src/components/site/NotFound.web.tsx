// The website's 404: the campus flyer wall with one flyer missing. A "LOST" poster asks for it, the goose
// waddles around looking, and you can move the flyers that are still up (each one is a real page).
// Honk at the goose enough and it finds you somewhere to go.
import { usePathname } from "expo-router";
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Go, Nav, Footer } from "./SiteChrome.web";
import { SITE_CSS } from "./siteStyle";

import { fx } from "@/lib/theme";
type Flyer = { id: string; img: string; to: string; label: string; x: number; y: number; r: number; tape: "" | "blue" | "butter" };
const START: Flyer[] = [
  { id: "a", img: "ski", to: "/features", label: "what rally does", x: 4, y: 6, r: -6, tape: "" },
  { id: "b", img: "jam", to: "/clubs/rpi", label: "every RPI club", x: 70, y: 2, r: 5, tape: "blue" },
  { id: "c", img: "pitch", to: "/for-orgs", label: "rally for clubs", x: 72, y: 52, r: -4, tape: "butter" },
  { id: "d", img: "trivia", to: "/visit", label: "look around a campus", x: 6, y: 56, r: 4, tape: "blue" },
];
const FINDS: [string, string][] = [["/", "the front page"], ["/clubs/rpi", "every RPI club"], ["/visit/rpi", "what's on at RPI"], ["/features", "what rally does"], ["/for-businesses", "rally for local businesses"], ["/join", "bring rally to your school"]];
const HONKS = ["quack", "QUACK", "quack?", "quack quack", "QUACK!!"];

const CSS = `
.nf .board { position: relative; width: 100%; max-width: 1000px; margin: 0 auto; aspect-ratio: 1.45 / 1; min-height: 520px; touch-action: none; user-select: none; }
.nf .flyer { position: absolute; width: 24%; cursor: grab; transition: box-shadow .2s; }
.nf .flyer.drag { cursor: grabbing; z-index: 30; }
.nf .flyer img { display: block; width: 100%; height: auto; pointer-events: none; box-shadow: 0 12px 24px rgba(60,38,18,0.25), 0 2px 4px rgba(60,38,18,0.16); }
.nf .flyer.drag img { box-shadow: 0 26px 40px rgba(60,38,18,0.32), 0 4px 8px rgba(60,38,18,0.18); }
.nf .flyer .tape { top: -12px; left: 50%; margin-left: -46px; }
.nf .flyer .cap { position: absolute; left: 0; right: 0; bottom: -30px; text-align: center; font-size: 22px; opacity: 0; transition: opacity .2s; pointer-events: none; }
.nf .flyer:hover .cap { opacity: 1; }
.nf .lost { position: absolute; left: 50%; top: 8%; width: 34%; transform: translateX(-50%) rotate(-1.5deg); background: #fffdf6; padding: 26px 24px 22px; text-align: center;
  box-shadow: 0 14px 28px rgba(60,38,18,0.22); z-index: 5; }
.nf .lost .tape { top: -12px; left: 50%; margin-left: -46px; }
.nf .lost h1 { font-size: clamp(44px, 6vw, 84px); letter-spacing: -0.04em; }
.nf .lost .path { display: inline-block; margin: 10px 0 4px; padding: 3px 10px; border-radius: 8px; background: #f1e8da; font-family: ui-monospace, Menlo, monospace; font-size: 14px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nf .lost p { font-size: 16px; color: #4E3A2E; margin-top: 8px; }
.nf .lost .tear { display: flex; justify-content: center; gap: 6px; margin-top: 16px; }
.nf .lost .tear span { writing-mode: vertical-rl; font-size: 11px; padding: 8px 4px; border-left: 1px dashed #c9b8a6; color: #7a6d66; }
.nf .ghost { position: absolute; left: 39%; top: 58%; width: 22%; aspect-ratio: 0.8; border: 3px dashed rgba(78,68,64,0.28); border-radius: 4px; display: flex; align-items: center; justify-content: center; }
.nf .ghost .pin { position: absolute; top: -9px; width: 16px; height: 16px; border-radius: 50%; background: #c98e8e; box-shadow: 0 2px 3px rgba(0,0,0,0.25); }
.nf .ghost .hand { font-size: 24px; color: #7a6d66; text-align: center; padding: 0 10px; }
.nf .goose { position: absolute; bottom: 2%; width: 96px; z-index: 20; cursor: pointer; border: 0; background: transparent; padding: 0; animation: nf-walk 16s linear infinite; }
.nf .goose img { width: 100%; display: block; transform-origin: 50% 100%; animation: nf-waddle .5s ease-in-out infinite alternate; }
.nf .goose.hop img { animation: nf-hop .45s cubic-bezier(.3,1.6,.5,1); }
.nf .goose:focus-visible { outline: 3px solid #4E3A2E; outline-offset: 4px; border-radius: 12px; }
.nf .bubble { position: absolute; bottom: 100%; left: 60%; margin-bottom: 4px; background: #fffdf6; border-radius: 14px; padding: 6px 12px; font-size: 22px; white-space: nowrap;
  box-shadow: 0 6px 14px rgba(60,38,18,0.18); animation: nf-pop .25s cubic-bezier(.3,1.6,.5,1); pointer-events: none; }
.nf .found { position: absolute; left: 38.5%; top: 57%; z-index: 15; width: 23%; min-width: 220px; background: #fffdf6; padding: 18px; transform: rotate(3deg); box-shadow: 0 18px 34px rgba(60,38,18,0.3);
  animation: nf-drop .6s cubic-bezier(.2,.9,.25,1.15) both; }
.nf .found .tape { top: -12px; left: 50%; margin-left: -46px; }
.nf .found b { display: block; font-size: 20px; margin: 4px 0 12px; }
.nf .meta { display: flex; justify-content: center; gap: 18px; flex-wrap: wrap; align-items: center; margin-top: 46px; }
.nf .count { font-size: 24px; color: #7a6d66; }
@keyframes nf-walk { 0% { left: 2%; transform: scaleX(1); } 48% { left: 86%; transform: scaleX(1); } 50% { left: 86%; transform: scaleX(-1); } 98% { left: 2%; transform: scaleX(-1); } 100% { left: 2%; transform: scaleX(1); } }
@keyframes nf-waddle { from { transform: rotate(-4deg); } to { transform: rotate(4deg); } }
@keyframes nf-hop { 0% { transform: translateY(0); } 40% { transform: translateY(-34px) rotate(-8deg); } 100% { transform: translateY(0); } }
@keyframes nf-pop { from { transform: scale(0.4); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@keyframes nf-drop { from { opacity: 0; transform: translateY(-60px) rotate(12deg) scale(1.05); } to { opacity: 1; transform: rotate(3deg); } }
@media (max-width: 720px) {
  .nf .board { aspect-ratio: auto; min-height: 760px; }
  .nf .lost { width: 84%; top: 2%; }
  .nf .flyer { width: 40%; }
  .nf .ghost { display: none; }
  .nf .found { left: 10%; top: auto; bottom: 14%; width: 80%; }
}
@media (prefers-reduced-motion: reduce) {
  .nf .goose, .nf .goose img, .nf .found, .nf .bubble { animation: none !important; }
  .nf .goose { left: 6%; }
}
`;

export default function NotFoundSite() {
  const path = usePathname();
  // on a phone the wall is narrow: the flyers go below the poster in two rows
  const [flyers, setFlyers] = useState(() => (typeof window !== "undefined" && window.innerWidth < 720
    ? START.map((f, i) => ({ ...f, x: i % 2 ? 54 : 4, y: i < 2 ? 40 : 62 }))
    : START));
  const [drag, setDrag] = useState<string | null>(null);
  const [honks, setHonks] = useState(0);
  const [say, setSay] = useState<string | null>(null);
  const [hop, setHop] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const grab = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);
  const [find] = useState(() => FINDS[Math.floor(Math.random() * FINDS.length)]);
  const FOUND_AT = 5;
  useEffect(() => { document.title = "lost · rally"; }, []);

  const honk = () => {
    setHonks((n) => n + 1);
    setSay(HONKS[Math.floor(Math.random() * HONKS.length)]);
    setHop(true);
    setTimeout(() => setHop(false), 460);
    setTimeout(() => setSay(null), 900);
  };

  // drag a flyer around the wall; a press without moving opens it
  const down = (e: RPointerEvent, f: Flyer) => {
    const b = board.current!.getBoundingClientRect();
    grab.current = { id: f.id, dx: e.clientX - (b.left + (f.x / 100) * b.width), dy: e.clientY - (b.top + (f.y / 100) * b.height), moved: false };
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDrag(f.id);
  };
  const move = (e: RPointerEvent) => {
    const g = grab.current; if (!g) return;
    const b = board.current!.getBoundingClientRect();
    const x = Math.max(-4, Math.min(90, ((e.clientX - g.dx - b.left) / b.width) * 100));
    const y = Math.max(-2, Math.min(80, ((e.clientY - g.dy - b.top) / b.height) * 100));
    g.moved = true;
    setFlyers((fs) => fs.map((f) => (f.id === g.id ? { ...f, x, y } : f)));
  };
  const up = (f: Flyer) => {
    const g = grab.current; grab.current = null; setDrag(null);
    if (g && !g.moved) window.location.assign(f.to);
    else setFlyers((fs) => [...fs.filter((x) => x.id !== f.id), fs.find((x) => x.id === f.id)!]);   // the one you moved ends up on top
  };

  return (
    <div className="rs nf">
      <style dangerouslySetInnerHTML={{ __html: SITE_CSS + CSS }} />
      <div className="wall" style={{ paddingBottom: 60 }}>
        <div className="wrap">
          <Nav />
          <div className="board" ref={board} onPointerMove={move}>
            <div className="lost">
              <span className="tape" />
              <h1>LOST</h1>
              <div className="path" title={path}>{path}</div>
              <p>one page, last seen on this wall. it's not here now. if found, please quack.</p>
              <div className="tear" aria-hidden>{["rallyu.app", "rallyu.app", "rallyu.app", "rallyu.app"].map((t, i) => <span key={i}>{t}</span>)}</div>
            </div>
            <div className="ghost" aria-hidden><span className="pin" /><span className="hand">a flyer used to be here</span></div>
            {flyers.map((f) => (
              <a key={f.id} href={f.to} aria-label={f.label} className={`flyer${drag === f.id ? " drag" : ""}`}
                style={{ left: `${f.x}%`, top: `${f.y}%`, transform: `rotate(${drag === f.id ? 0 : f.r}deg) scale(${drag === f.id ? 1.04 : 1})` }}
                onClick={(e) => e.preventDefault()} onPointerDown={(e) => down(e, f)} onPointerUp={() => up(f)}
                onKeyDown={(e) => { if (e.key === "Enter") window.location.assign(f.to); }}>
                <span className={`tape ${f.tape}`} />
                <img src={`/site/flyer-${f.img}.jpg`} alt="" width={540} height={675} draggable={false} />
                <span className="cap hand">{f.label}</span>
              </a>
            ))}
            <button type="button" className={`goose${hop ? " hop" : ""}`} onClick={honk} aria-label={`Quack at the duck${honks ? `, ${honks} quacks so far` : ""}`}>
              {say ? <span className="bubble hand">{say}</span> : null}
              <img src="/goose.png" alt="" />
            </button>
            {honks >= FOUND_AT ? (
              <div className="found" role="status">
                <span className="tape butter" />
                <span className="hand" style={{ fontSize: 22, color: fx.inkFaint }}>the duck found a page</span>
                <b>{find[1]}</b>
                <Go to={find[0]} className="btn">go there</Go>
              </div>
            ) : null}
          </div>
          <div className="meta">
            <span className="count hand">{honks < FOUND_AT ? (honks ? `${honks} quack${honks === 1 ? "" : "s"} · keep going, it's looking` : "tap the duck. drag the flyers.") : "good duck."}</span>
            <Go to="/" className="btn">take me to the front page</Go>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
