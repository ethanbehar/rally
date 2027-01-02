import { NetMark } from "@/components/QuickLinks";
import { rad } from "@/lib/theme";
// A club's page blocks on the website: the same blocks officers build in the app (lib/orgBlocks.ts), drawn as plain
// HTML so search engines read them, with the sub-pages as tabs (each has its own #link), photo carousels that scroll
// and snap, and the club's colour and background.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { OrgHours, OrgPage, PageSection } from "@/lib/api";
import { logOrgClick } from "@/lib/api";
import { lineFor, openNow } from "@/components/OrgHours";
import { ownClip, accentOf, countdownTo, daysUntil, socialOf, BLOCKS, blocksOn, fewOf, hasContent, linkFor, navTabs, pageOfItem, tabsOf, videoEmbed } from "@/lib/orgBlocks";
import { publicUrl } from "@/lib/supabase";
import { OrgPageBlocks } from "@/components/OrgBlocks";
import { RightNow, Ticker } from "@/components/Vibe";
import { vibeOf } from "@/lib/vibes";

const media = (p?: string | null) => (!p ? "" : p.startsWith("avatar:") ? publicUrl("avatars", p.slice(7))! : publicUrl("media", p)!);
const safeHref = (v?: string | null) => { const u = linkFor(v); return u && /^(https?:|mailto:)/i.test(u) ? u : null; };

const worn = (f?: import("@/lib/api").TextLook) => (f ? { color: f.color, textAlign: f.align, zoom: f.size, fontWeight: f.bold ? 800 : undefined, textTransform: f.upper ? ("uppercase" as const) : undefined } : undefined);
export const BLOCK_CSS = `
.wcal{display:flex;flex-direction:column;gap:10px}
.wcal-box{background:#fffdf6;border:1px solid #eadfd2;border-radius:18px;padding:14px}
.wcal-head{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.wcal-head b{font-family:RallyDisplay,sans-serif;font-size:20px;flex:1}
.wcal-head span{color:#7b6a60;font-size:14px;font-weight:700}
.wcal-head button{width:32px;height:32px;border-radius:16px;border:0;background:#f1e8da;font-size:18px;cursor:pointer;color:#4E3A2E}
.wcal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center}
.wcal-grid i{font-style:normal;font-size:12px;font-weight:700;color:#9a8a80;padding:4px 0}
.wcal-grid button{position:relative;height:42px;border:0;background:none;border-radius:21px;font:600 15px Figtree,sans-serif;color:#4E3A2E;cursor:default}
.wcal-grid button.has{font-weight:900;cursor:pointer}
.wcal-grid button.has em{position:absolute;left:50%;bottom:5px;width:5px;height:5px;margin-left:-2.5px;border-radius:3px;background:var(--acc,#c8878b)}
.wcal-grid button.past{opacity:.45}
.wcal-grid button.today{box-shadow:inset 0 0 0 1.5px #4E3A2E}
.wcal-grid button[aria-pressed="true"]{background:var(--acc,#c8878b);color:#fffdf6;opacity:1}
.wcal-grid button[aria-pressed="true"] em{display:none}
.wcal-ev{display:flex;gap:12px;align-items:center;padding:10px;border-radius:14px;background:#fffdf6;border:1px solid #eadfd2;color:inherit;text-decoration:none}
.wcal-ev img,.wcal-date{width:56px;height:56px;border-radius:10px;object-fit:cover;flex:none}
.wcal-date{display:flex;align-items:center;justify-content:center;background:#ffd5d8;color:#722C47;font:900 22px RallyDisplay,sans-serif}
.wcal-ev b{display:block;font-size:16px}
.wcal-ev small{display:block;color:#7b6a60;font-size:14px}
.wcal-note{color:#7b6a60;font-size:14px;margin:0}

.rs .tabsbar { display: flex; gap: 26px; flex-wrap: wrap; margin: 0 0 26px; border-bottom: 1px solid #e8dccb; }
.rs .tabsbar a { padding: 10px 0; margin-bottom: -1px; border-bottom: 3px solid transparent; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 16px; color: #8a7d72; text-decoration: none; }
.rs .tabsbar a.on { border-bottom-color: var(--acc); color: var(--ink); font-family: Figtree_900Black, Figtree, sans-serif; }
.rs .rows { background: #fffdf8; border-radius: 18px; overflow: hidden; }
.rs .rows > a, .rs .rows > div { display: flex; align-items: center; gap: 14px; padding: 12px 14px; min-height: 64px; text-decoration: none; color: var(--ink); border-top: 1px solid #efe5d8; }
.rs .rows > :first-child { border-top: 0; }
.rs .rows > a:hover { background: #f6efe4; }
.rs .rows .ic { width: 42px; height: 42px; flex: none; border-radius: 12px; background: #f1e8da; color: var(--acc); display: inline-flex; align-items: center; justify-content: center; font-family: Figtree_900Black, Figtree, sans-serif; font-size: 15px; }
.rs .rows .ic.lead { background: var(--acc); color: #fffdf6; }
.rs .rows .tx { flex: 1; min-width: 0; }
.rs .rows .tx b { display: block; font-size: 16px; }
.rs .rows .tag { color: var(--acc); font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 13.5px; margin-top: 2px; }
.rs .rows .go { color: #a89a8c; }
.rs .goal .big { font-family: Figtree_900Black, Figtree, sans-serif; font-size: 30px; }
.rs .goal .bar { height: 12px; border-radius: 6px; background: #efe5d8; overflow: hidden; margin: 10px 0 12px; }
.rs .goal .bar i { display: block; height: 100%; background: var(--acc); border-radius: 6px; }
.rs .blocks { display: flex; flex-direction: column; gap: 34px; position: relative; }
.rs .blocks.bg-wash, .rs .blocks.bg-photo { padding: 26px; border-radius: 24px; }
@media (max-width: 600px) { .rs .blocks { gap: 26px; } .rs .blocks.bg-wash, .rs .blocks.bg-photo { padding: 12px; margin: 0 -12px; border-radius: 20px; } .rs .rows > a, .rs .rows > div { padding: 10px 12px; } .rs .tabsbar { gap: 20px; overflow-x: auto; flex-wrap: nowrap; scrollbar-width: none; } .rs .tabsbar::-webkit-scrollbar { display: none; } .rs .tabsbar a { white-space: nowrap; } }
.rs .blocks.bg-wash { background: color-mix(in srgb, var(--acc) 10%, transparent); }
.rs .blk h2 { font-family: RallyDisplay, sans-serif; font-weight: 900; letter-spacing: -0.02em; font-size: 26px; margin: 0 0 14px; color: inherit; }
@media (max-width: 600px) { .rs .blk h2 { font-size: 22px; } .rs .blk p.bd { font-size: 16px; } .rs .blk.boxed, .rs .blk.plain-card { padding: 18px; } .rs .blk .quotes > div { font-size: 18px; } }
.rs .blk p.bd { font-size: 17px; line-height: 1.6; white-space: pre-wrap; margin: 0 0 12px; }
.rs .blk.boxed { padding: 24px; border-radius: 22px; background: rgba(255,253,246,0.9); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
.rs .blk.color { padding: 26px; border-radius: 22px; background: var(--acc); color: #fffdf6; }
.rs .blk.photo { padding: 40px 26px; border-radius: 22px; color: #fffdf6; background-size: cover; background-position: center; position: relative; overflow: hidden; }
.rs .blk.photo::before { content: ""; position: absolute; inset: 0; background: rgba(24,16,12,0.5); }
.rs .blk.photo > * { position: relative; }
.rs .blk .sub { opacity: 0.75; font-size: 15px; }
.rs .blk .row { display: flex; gap: 14px; align-items: flex-start; padding: 8px 0; }
.rs .blk .num { width: 32px; height: 32px; border-radius: 16px; flex: none; display: flex; align-items: center; justify-content: center; background: var(--acc); color: #fffdf6; font-family: Figtree_800ExtraBold, Figtree, sans-serif; }
.rs .blk.color .num, .rs .blk.photo .num { background: #fffdf6; color: var(--acc); }
.rs .blk .bt { display: flex; align-items: center; justify-content: center; height: 52px; border-radius: 14px; background: #efe5d8; color: var(--ink); text-decoration: none; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 16px; margin-top: 10px; }
.rs .blk .bt.main { background: var(--acc); color: #fffdf6; }
.rs .blk.color .bt.main, .rs .blk.photo .bt.main { background: #fffdf6; color: var(--acc); }
.rs .blk details { border-top: 1px solid rgba(78,68,64,0.14); padding: 14px 0; }
.rs .blk details:first-of-type { border-top: 0; }
.rs .blk summary { cursor: pointer; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 17px; }
.rs .blk details p { margin: 8px 0 0; line-height: 1.55; opacity: 0.85; }
.rs .blk .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.rs .blk .cards > div { border-radius: 16px; background: var(--card); overflow: hidden; color: var(--ink); }
.rs .blk .cards img { width: 100%; height: 150px; object-fit: cover; display: block; }
.rs .blk .cards .t { padding: 14px; }
.rs .blk .stats { display: flex; flex-wrap: wrap; gap: 10px 0; }
.rs .blk .stats > div { padding-right: 20px; margin-right: 20px; border-right: 1px solid rgba(78,68,64,0.15); }
.rs .blk .stats > div:last-child { border-right: 0; }
.rs .blk .stats b { display: block; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 24px; line-height: 1.2; }

.rs .blk .tl { border-left: 2px solid rgba(78,68,64,0.18); margin-left: 6px; padding-left: 20px; }
.rs .blk .tl > div { position: relative; padding-bottom: 18px; }
.rs .blk .tl > div::before { content: ""; position: absolute; left: -27px; top: 4px; width: 12px; height: 12px; border-radius: 6px; background: var(--acc); }
.rs .blk .tl b { color: var(--acc); font-size: 14px; }
.rs .blk .team { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 14px; }
.rs .blk .team > div { text-align: center; padding: 16px; border-radius: 18px; background: var(--card); color: var(--ink); }
.rs .blk .team img, .rs .blk .team .ini { width: 96px; height: 96px; border-radius: 48px; object-fit: cover; margin: 0 auto 10px; display: flex; align-items: center; justify-content: center; background: #efe5d8; font-family: Figtree_800ExtraBold, Figtree, sans-serif; font-size: 30px; }
.rs .blk .team .role { color: var(--acc); font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 14px; }
.rs .blk .quotes { display: grid; grid-auto-flow: column; grid-auto-columns: 100%; overflow-x: auto; scroll-snap-type: x mandatory; gap: 18px; scrollbar-width: none; }
.rs .blk .quotes > div { scroll-snap-align: start; font-size: 22px; line-height: 1.45; font-family: Figtree_600SemiBold, Figtree, sans-serif; }
.rs .blk .quotes small { display: block; margin-top: 10px; font-size: 14px; opacity: 0.75; }
.rs .blk .logos { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 10px; }
.rs .blk .logos a, .rs .blk .logos span { height: 86px; border-radius: 14px; background: #fff; display: flex; align-items: center; justify-content: center; padding: 14px; color: #2a211c; text-decoration: none; font-family: Figtree_700Bold, Figtree, sans-serif; }
.rs .blk .logos img { max-width: 100%; max-height: 100%; object-fit: contain; }
.rs .blk .carousel { display: grid; grid-auto-flow: column; grid-auto-columns: 100%; overflow-x: auto; scroll-snap-type: x mandatory; border-radius: 20px; scrollbar-width: none; }
.rs .blk .carousel figure { margin: 0; scroll-snap-align: start; position: relative; aspect-ratio: 4 / 3; }
.rs .blk .carousel img { width: 100%; height: 100%; object-fit: cover; display: block; }
.rs .blk .carousel figcaption { position: absolute; left: 12px; right: 12px; bottom: 12px; padding: 10px 14px; border-radius: 14px; background: rgba(255,253,246,0.88); backdrop-filter: blur(12px); color: var(--ink); font-family: Figtree_700Bold, Figtree, sans-serif; }
.rs .blk .carnav { display: flex; justify-content: center; gap: 8px; margin-top: 10px; }
.rs .blk .carnav button { width: 38px; height: 38px; border-radius: 19px; border: 0; background: #efe5d8; cursor: pointer; font-size: 18px; color: var(--ink); }
.rs .blk .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; border-radius: 18px; overflow: hidden; }
.rs .blk .grid3.two { grid-template-columns: repeat(2, 1fr); } .rs .blk .grid3.one { grid-template-columns: 1fr; } .rs .blk .grid3.one img { aspect-ratio: 3 / 2; }
.rs .blk .grid3.card, .rs .blk .grid3.print { gap: 14px; overflow: visible; border-radius: 0; } .rs .blk .grid3.card > *, .rs .blk .grid3.print > * { background: #fffdf8; padding: 9px; border-radius: 14px; box-shadow: 0 3px 12px rgba(30,20,15,.1); } .rs .blk .grid3.print > * { border-radius: 4px; padding-bottom: 28px; } .rs .blk .grid3.print > :nth-child(odd) { transform: rotate(-1.5deg); } .rs .blk .grid3.print > :nth-child(even) { transform: rotate(1.3deg); } .rs .blk .grid3.card img { border-radius: 8px; }
.rs .blk .grid3 img { width: 100%; aspect-ratio: 1; object-fit: cover; display: block; }
.rs .blk .meet { display: flex; gap: 12px; align-items: flex-start; padding: 6px 0; }
.rs .blk .meet i { width: 36px; height: 36px; border-radius: 10px; background: #efe5d8; flex: none; display: flex; align-items: center; justify-content: center; font-style: normal; }
.rs .blk .contact a { display: flex; justify-content: space-between; gap: 12px; padding: 14px 16px; border-radius: 14px; background: var(--card); color: var(--ink); text-decoration: none; margin-top: 8px; }
.rs .cards a.pcard > div { border-radius: 16px; background: var(--card); overflow: hidden; color: var(--ink); height: 100%; }
.rs .blk .trips { display: flex; flex-direction: column; gap: 12px; }
.rs .blk .trips > div { display: flex; border-radius: 16px; background: var(--card); overflow: hidden; color: var(--ink); }
.rs .blk .trips img { width: 150px; object-fit: cover; flex: none; }
.rs .blk .trips .t { padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
.rs .blk .trips .when { padding: 3px 10px; border-radius: 11px; background: var(--acc); color: #fffdf6; font-size: 13px; font-family: Figtree_800ExtraBold, Figtree, sans-serif; }
.rs .blk .plans { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
.rs .blk .plans > div { padding: 18px; border-radius: 16px; background: #efe5d8; color: var(--ink); display: flex; flex-direction: column; gap: 4px; }
.rs .blk .plans > div.first { background: var(--acc); color: #fffdf6; }
.rs .blk .plans b { font-family: Figtree_800ExtraBold, Figtree, sans-serif; font-size: 32px; }
.rs .blk .socials { display: flex; flex-wrap: wrap; gap: 8px; }
.rs .blk .socials a { height: 40px; padding: 0 16px; border-radius: 20px; display: inline-flex; align-items: center; background: var(--card); color: var(--ink); text-decoration: none; font-family: Figtree_700Bold, Figtree, sans-serif; }
.rs .blk .cd { display: flex; gap: 16px; align-items: center; font-size: 18px; }
.rs .blk .cdn { min-width: 84px; padding: 10px 14px; border-radius: 16px; background: var(--acc); color: #fffdf6; display: flex; flex-direction: column; align-items: center; font-size: 13px; }
.rs .blk .cdn b { font-family: Figtree_800ExtraBold, Figtree, sans-serif; font-size: 34px; line-height: 1; }
.rs .morebtn { border: 0; background: none; padding: 8px 0; font: inherit; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 16px; color: inherit; text-decoration: underline; cursor: pointer; }
.rs .sidein { position: fixed; inset: 0; z-index: 90; background: rgba(20,14,10,.5); animation: rl-fadein .2s; } .rs .sidein > div { position: absolute; top: 0; right: 0; bottom: 0; width: min(560px, 100%); overflow-y: auto; background: #FAF6EE; padding: 18px 22px 60px; animation: sidein .26s cubic-bezier(.2,.8,.2,1); } @keyframes sidein { from { transform: translateX(100%); } }
.rs .sidein header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; } .rs .sidein header h2 { margin: 0; } .rs .sidein header button { border: 0; background: none; font-size: 32px; line-height: 1; width: 44px; height: 44px; cursor: pointer; color: inherit; }
.rs .opennow { margin-left: 8px; padding: 2px 8px; border-radius: 8px; background: #dce5d2; color: #40583a; font-size: 12px; font-family: Figtree_700Bold, Figtree, sans-serif; }
.rs .blk .note { font-size: 20px; line-height: 1.55; white-space: pre-wrap; }
.rs .blk .note::before { content: "“"; display: block; font-size: 54px; line-height: 0.6; color: var(--acc); font-family: Figtree_800ExtraBold, Figtree, sans-serif; }
.rs .blk.color .note::before, .rs .blk.photo .note::before { color: #fffdf6; }
`;

function Carousel({ b }: { b: PageSection }) {
  const pics = (b.items ?? []).filter((i) => i.img);
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const step = (d: number) => el?.scrollBy({ left: d * el.clientWidth, behavior: "smooth" });
  if (b.layout === "mess" || b.layout === "tall" || b.layout === "grid" || b.layout === "two" || b.frame) return <div className={`grid3${b.layout === "two" || b.layout === "mess" || b.layout === "tall" ? " two" : b.layout === "grid" ? "" : " one"}${b.frame ? ` ${b.frame}` : ""}`}>{pics.map((i, n) => ownClip(i.img) ? <video key={n} src={`${media(i.img)}#t=0.1`} controls playsInline preload="metadata" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", background: "#1E140F" }} /> : <a key={n} href={media(i.img)} target="_blank" rel="noopener noreferrer"><img src={media(i.img)} alt={i.a || ""} loading="lazy" /></a>)}</div>;
  return (
    <>
      <div className="carousel" ref={setEl}>{pics.map((i, n) => <figure key={n}>{ownClip(i.img) ? <video src={`${media(i.img)}#t=0.1`} controls playsInline preload="metadata" style={{ width: "100%", height: "100%", objectFit: "contain", background: "#1E140F" }} /> : <img src={media(i.img)} alt={i.a || ""} loading="lazy" />}{i.a ? <figcaption>{i.a}</figcaption> : null}</figure>)}</div>
      {pics.length > 1 ? <div className="carnav"><button type="button" aria-label="Previous photo" onClick={() => step(-1)}>‹</button><button type="button" aria-label="Next photo" onClick={() => step(1)}>›</button></div> : null}
    </>
  );
}

/** The club's weekly hours, with "open now". */
export function HoursList({ hours }: { hours: OrgHours[] }) {
  return <>{hours.map((h) => <div key={h.id} className="meet"><i aria-hidden>🕒</i><div><b>{h.title}</b>{openNow(h) ? <span className="opennow">open now</span> : null}<div className="sub">{lineFor(h)}{h.place ? " · " + h.place : ""}</div>{h.note ? <div className="sub">{h.note}</div> : null}</div></div>)}</>;
}

const BARE_WEB = new Set(["photos", "video", "team", "pages", "sponsors", "buttons", "socials", "contact", "meetings", "spaces", "events", "subteams", "list", "trips", "plans", "official"]);

/** One look for every list of things to tap or read: a card of rows with a square on the left. */
function Rows({ rows }: { rows: { ic: string; lead?: boolean; over?: string; title: string; sub?: string; tag?: string; href?: string | null; onClick?: () => void }[] }) {
  return (
    <div className="rows">
      {rows.map((r, n) => {
        const inner = <><span className={r.lead ? "ic lead" : "ic"} aria-hidden>{r.ic}</span><span className="tx">{r.over ? <span className="sub">{r.over}</span> : null}<b>{r.title}</b>{r.sub ? <span className="sub">{r.sub}</span> : null}{r.tag ? <div className="tag">{r.tag}</div> : null}</span>{r.href ? <span className="go" aria-hidden>↗</span> : null}</>;
        return r.href ? <a key={n} href={r.href} target="_blank" rel="noopener noreferrer" onClick={r.onClick}>{inner}</a> : <div key={n}>{inner}</div>;
      })}
    </div>
  );
}

function Block({ b, name, eventsCount, joinHref, hours, orgId, events }: { b: PageSection; name: string; eventsCount: number; joinHref: string; hours: OrgHours[]; orgId?: string; events: WebEv[] }) {
  // the club's officers see which links get tapped (no person is recorded on the website)
  const tap = (label: string) => () => { if (orgId) logOrgClick(orgId, label, "web"); };
  const items = (b.items ?? []).filter((i) => i.a.trim() || i.img);
  const look = b.look ?? "plain";
  // like the app: blocks that are mostly words sit on their own card so each reads as its own section
  // ("boxed", not "card": the directory's .card already means a club tile that lifts on hover)
  const cls = `blk ${look === "photo" && !b.img ? "plain" : (look === "plain" && !BARE_WEB.has(b.kind)) || look === "card" ? "boxed" : look}`;
  const style = look === "photo" && b.img ? { backgroundImage: `url("${media(b.img)}")` } : undefined;
  const body = (() => {
    switch (b.kind) {
      case "note": return <><p className="note">{b.body}</p>{b.by ? <p className="sub" style={{ marginTop: 10 }}>{b.by}</p> : null}</>;
      case "join": return <>{items.map((i, n) => <div key={n} className="row"><span className="num">{n + 1}</span><div><b>{i.a}</b>{i.b ? <div className="sub">{i.b}</div> : null}</div></div>)}<a className="bt main" href={joinHref}>join {name} on rally</a></>;
      case "ticker": return <div style={{ overflow: "hidden", borderRadius: 12, padding: "0 22px" }}><Ticker items={items.map((i) => i.a)} seed={b.id} /></div>;
      case "stickers": return <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{items.map((i, n) => <b key={n} style={{ padding: "8px 14px", borderRadius: 10, background: "var(--acc)", color: "#fffdf6" }}>{i.a}</b>)}</div>;
      case "now": return <RightNow items={items} />;
      case "faq": return <>{items.map((i, n) => <details key={n}><summary>{i.a}</summary>{i.b ? <p>{i.b}</p> : null}</details>)}</>;
      case "past": case "list": return <div className="cards">{items.map((i, n) => <div key={n}>{i.img ? <img src={media(i.img)} alt="" loading="lazy" /> : null}<div className="t"><b>{i.a}</b>{i.b ? <div className="sub">{i.b}</div> : null}</div></div>)}</div>;
      case "meetings": case "spaces": return <Rows rows={items.map((i) => ({ ic: b.kind === "meetings" ? "◷" : "⌖", title: i.a, sub: [i.b, i.c].filter(Boolean).join(" · ") || undefined }))} />;
      case "contact": return <Rows rows={items.map((i) => ({ ic: "@", over: i.a, title: i.b || i.a, href: safeHref(i.b || i.a), onClick: tap(i.a) }))} />;
      case "stats": return <div className="stats">{items.map((i, n) => <div key={n}><b>{i.a}</b><span className="sub">{i.b}</span></div>)}</div>;
      case "timeline": return <div className="tl">{items.map((i, n) => <div key={n}><b>{i.a}</b><div>{i.b}</div></div>)}</div>;
      case "team": return <div className="team">{items.map((i, n) => <div key={n}>{i.img ? <img src={media(i.img)} alt="" loading="lazy" /> : <span className="ini">{i.a.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>}<b>{i.a}</b>{i.b ? <div className="role">{i.b}</div> : null}{i.c ? <div className="sub" style={{ marginTop: 6, fontSize: 14, whiteSpace: "pre-line" }}>{i.c}</div> : null}</div>)}</div>;
      case "quotes": return <div className="quotes">{items.map((i, n) => <div key={n}>“{i.a}”{i.b ? <small>{i.b}</small> : null}</div>)}</div>;
      case "sponsors": return <div className="logos">{items.map((i, n) => { const inner = i.img ? <img src={media(i.img)} alt={i.a} loading="lazy" /> : i.a; const h = safeHref(i.b); return h ? <a key={n} href={h} target="_blank" rel="noopener noreferrer" aria-label={i.a} onClick={tap(i.a)}>{inner}</a> : <span key={n}>{inner}</span>; })}</div>;
      case "photos": return <Carousel b={b} />;
      case "video": { if (ownClip(b.url)) return <video src={publicUrl("media", b.url!)!} controls playsInline preload="metadata" style={{ width: "100%", borderRadius: 14, background: "#1E140F" }} />; const v = videoEmbed(b.url); return v && /youtube-nocookie|player\.vimeo/.test(v) ? <iframe title={`${name} video`} src={v} style={{ width: "100%", aspectRatio: "16 / 9", border: 0, borderRadius: rad.lg }} allow="encrypted-media; picture-in-picture" allowFullScreen /> : v ? <a className="bt main" href={v} target="_blank" rel="noopener noreferrer">watch the video</a> : null; }
      case "buttons": return <Rows rows={items.map((i, n) => ({ ic: "→", lead: n === 0, title: i.a, href: safeHref(i.b), onClick: tap(i.a) }))} />;
      case "pages": return <div className="cards">{items.map((i, n) => { const id = pageOfItem(i); return <a key={n} href={id ? `#${id}` : undefined} className="pcard" style={{ textDecoration: "none" }}><div>{i.img ? <img src={media(i.img)} alt="" loading="lazy" /> : <span style={{ display: "block", height: 6, background: "var(--acc)" }} />}<div className="t"><b>{i.a} ›</b>{i.b ? <div className="sub">{i.b}</div> : null}</div></div></a>; })}</div>;
      case "trips": return <div className="trips">{items.map((i, n) => { const h = safeHref(i.url); return <div key={n}>{i.img ? <img src={media(i.img)} alt="" loading="lazy" /> : null}<div className="t">{i.b ? <span className="when">{i.b}</span> : null}<b>{i.a}</b>{i.c ? <div className="sub">{i.c}</div> : null}{h ? <a className="bt main" href={h} target="_blank" rel="noopener noreferrer" onClick={tap(`sign up · ${i.a}`)} style={{ height: 40, display: "inline-flex", padding: "0 18px" }}>sign up</a> : null}</div></div>; })}</div>;
      case "plans": return <div className="plans">{items.map((i, n) => <div key={n} className={n === 0 ? "first" : ""}><span className="sub">{i.a}</span><b>{i.b}</b>{i.c ? <span className="sub">{i.c}</span> : null}</div>)}</div>;
      case "socials": if (b.layout === "icons" || b.layout === "small") return <p style={{ display: "flex", flexWrap: "wrap", gap: "6px 24px", margin: 0 }}>{items.map((i, n) => <a key={n} href={safeHref(i.a) ?? undefined} target="_blank" rel="noopener noreferrer" onClick={tap(socialOf(i.a))} aria-label={socialOf(i.a)} style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44, color: "var(--acc)" }}><NetMark net={socialOf(i.a)} size={b.layout === "icons" ? 26 : 17} color={accentOf(null)} />{b.layout === "small" ? socialOf(i.a) : null}</a>)}</p>;
        return <Rows rows={items.map((i) => { const net = socialOf(i.a); return { ic: net.slice(0, 1).toUpperCase(), title: net, sub: i.a.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), href: safeHref(i.a), onClick: tap(net) }; })} />;
      case "subteams": return <Rows rows={items.map((i) => ({ ic: i.a.slice(0, 1).toUpperCase(), title: i.a, sub: i.b, tag: i.c }))} />;
      case "official": return <Rows rows={items.map((i) => ({ ic: "§", over: i.a, title: i.b ?? "", href: /^https?:|@/.test(i.b ?? "") ? safeHref(i.b) : null, onClick: tap(i.a) }))} />;
      case "goal": return <div className="goal">{items.map((i, n) => { const have = Number(String(i.b ?? "").replace(/[^0-9.]/g, "")) || 0, need = Number(String(i.c ?? "").replace(/[^0-9.]/g, "")) || 0, pct = need ? Math.min(1, have / need) : 0, h = safeHref(i.url);
        return <div key={n}><div className="big">${have.toLocaleString("en")}</div><div className="sub">of ${need.toLocaleString("en")} · {i.a}</div><div className="bar"><i style={{ width: `${Math.max(2, pct * 100)}%` }} /></div>{h ? <a className="bt main" href={h} target="_blank" rel="noopener noreferrer" onClick={tap(`give · ${i.a}`)}>chip in</a> : null}</div>; })}</div>;
      case "countdown": { const i = items[0], d = countdownTo(i?.b); if (!i || !d) return null; const n = daysUntil(d); return <div className="cd"><span className="cdn"><b>{n <= 0 ? "now" : n}</b>{n > 0 ? (n === 1 ? "day" : "days") : ""}</span><span><b>{n <= 0 ? `${i.a} is today` : `until ${i.a}`}</b><span className="sub" style={{ display: "block" }}>{d.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }).toLowerCase()}</span></span></div>; }
      case "hours": return hours.length ? <HoursList hours={hours} /> : null;
      case "events": return events.length ? <WebCal events={events} joinHref={joinHref} /> : <p className="bd">{eventsCount ? `${eventsCount} on the calendar.` : "nothing on the calendar right now."} <a href="/sign-in">open rally</a></p>;
      default: return null;
    }
  })();
  return (
    <section className={cls} style={style} aria-label={b.title || undefined}>
      {b.title && b.kind !== "quotes" ? <h2 style={worn(b.fmt?.title)}>{b.title}</h2> : null}
      {b.body?.trim() && b.kind !== "note" ? <LongWords text={b.body} style={worn(b.fmt?.body)} /> : null}
      {body}
    </section>
  );
}


export type WebEv = { id: string; title: string; starts_at: string; cover_path: string | null };
/** The club's calendar on its public page: a month, a dot on each day something's on, tap a day to see what. */
export function WebCal({ events, joinHref }: { events: WebEv[]; joinHref: string }) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const next = events.map((e) => new Date(e.starts_at)).filter((d) => d >= today).sort((a, b) => +a - +b)[0];
  const k = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const [m, setM] = useState(() => { const d = next ?? today; return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [pick, setPick] = useState<string | null>(next ? k(next) : null);
  const by = new Map<string, WebEv[]>(); for (const e of events) { const x = k(new Date(e.starts_at)); by.set(x, [...(by.get(x) ?? []), e]); }
  const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(m.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => new Date(m.getFullYear(), m.getMonth(), i + 1))];
  while (cells.length % 7) cells.push(null);
  const inMonth = events.filter((e) => { const d = new Date(e.starts_at); return d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); });
  const shown = pick && by.get(pick) ? by.get(pick)! : inMonth.filter((e) => new Date(e.starts_at) >= today);
  const go = (n: number) => { setM(new Date(m.getFullYear(), m.getMonth() + n, 1)); setPick(null); };
  const fmt = (iso: string) => new Date(iso).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", "");
  return (
    <div className="wcal">
      <div className="wcal-box">
        <div className="wcal-head">
          <b>{m.toLocaleDateString("en", { month: "long", year: "numeric" }).toLowerCase()}</b>
          <span>{inMonth.length ? `${inMonth.length} on` : "nothing on"}</span>
          <button type="button" aria-label="Previous month" onClick={() => go(-1)}>‹</button>
          <button type="button" aria-label="Next month" onClick={() => go(1)}>›</button>
        </div>
        <div className="wcal-grid">
          {["s", "m", "t", "w", "t", "f", "s"].map((d, i) => <i key={"h" + i}>{d}</i>)}
          {cells.map((d, i) => {
            if (!d) return <span key={i} />;
            const x = k(d), n = by.get(x)?.length ?? 0;
            return <button type="button" key={i} disabled={!n} aria-pressed={pick === x} onClick={() => setPick(pick === x ? null : x)}
              className={[n ? "has" : "", d < today ? "past" : "", +d === +today ? "today" : ""].join(" ")}>{d.getDate()}{n ? <em /> : null}</button>;
          })}
        </div>
      </div>
      {shown.map((e) => (
        <a key={e.id} className="wcal-ev" href={joinHref}>
          {e.cover_path ? <img src={media(e.cover_path)} alt="" /> : <span className="wcal-date">{new Date(e.starts_at).getDate()}</span>}
          <span><b>{e.title}</b><small>{fmt(e.starts_at)}</small></span>
        </a>
      ))}
      <p className="wcal-note">where it is and who's going are in rally, for students. <a href={joinHref}>open rally</a></p>
    </div>
  );
}

/** The blocks (and the sub-page tabs) for a club's public page. */
export function ClubBlocks(props: Parameters<typeof PlainBlocks>[0]) {
  // a page with its own look is drawn by the same code as in the app, so it's the same page everywhere
  if (vibeOf(props.page)) return <div style={{ borderRadius: 18, overflow: "hidden", padding: "0 16px" }}><OrgPageBlocks org={{ id: props.orgId ?? "", name: props.name }} page={props.page} events={(props.events ?? []).filter((e) => new Date(e.starts_at).getTime() > Date.now() - 108e5)} editable={false} onSave={async () => {}} onJoin={() => { location.href = props.joinHref; }} /></div>;
  return <PlainBlocks {...props} />;
}
/** a few lines, and the rest when it's asked for */
function LongWords({ text, style }: { text: string; style?: CSSProperties }) {
  const [all, setAll] = useState(text.length <= 520);
  return <p className="bd" style={style}>{all ? text : <>{text.slice(0, text.lastIndexOf(" ", 380))}… <button type="button" className="morebtn" onClick={() => setAll(true)}>read more</button></>}</p>;
}
/** the rest of something long, or one of its teams on its own, in from the side */
function Aside({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const on = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on); });
  return <div className="sidein" role="dialog" aria-label={title} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}><div><header><h2>{title}</h2><button type="button" aria-label="Close" onClick={onClose}>×</button></header><div className="blocks">{children}</div></div></div>;
}
function PlainBlocks({ page, name, eventsCount, joinHref, hours = [], orgId, events = [] }: { page: OrgPage; name: string; eventsCount: number; joinHref: string; hours?: OrgHours[]; orgId?: string; events?: WebEv[] }) {
  const all = tabsOf(page), home = navTabs(page)[0].id, [side, setSide] = useState<string | null>(null), [whole, setWhole] = useState<PageSection | null>(null);
  // a link to one of its teams opens that, over the page
  useEffect(() => { const on = () => { const h = decodeURIComponent(location.hash.slice(1)); setSide(all.find((t) => t.inner && (t.id === h || t.title === h))?.id ?? null); }; on(); window.addEventListener("hashchange", on); return () => window.removeEventListener("hashchange", on); }, [all.map((t) => t.id).join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  const on = (tab: string) => blocksOn(page, tab).filter((b) => hasContent(b) && (b.kind !== "past" || !!b.items?.length) && b.kind !== "apply" && (b.kind !== "hours" || hours.length));
  const card = side ? (page.sections ?? []).flatMap((x) => (x.kind === "pages" ? x.items ?? [] : [])).find((i) => pageOfItem(i) === side) : undefined;
  const one = (b: PageSection, full?: boolean) => { const has = (b.items ?? []).filter((i) => i.a.trim() || i.img), few = full ? 0 : fewOf(b.kind, has.length); return <div key={b.id} data-sec={b.id}><Block b={few ? { ...b, items: has.slice(0, few) } : b} name={name} eventsCount={eventsCount} joinHref={joinHref} hours={hours} orgId={orgId} events={events} />{few ? <button type="button" className="morebtn" onClick={() => setWhole(b)}>see all {has.length}</button> : null}</div>; };
  const bg = page.bg?.kind ?? "plain";
  return (
    <div style={{ ["--acc" as any]: accentOf(page.accent) }}>
      <style dangerouslySetInnerHTML={{ __html: BLOCK_CSS }} />
      <div className={`blocks bg-${bg}`} style={bg === "photo" && page.bg?.path ? { backgroundImage: `linear-gradient(rgba(250,244,236,0.82), rgba(250,244,236,0.82)), url("${media(page.bg.path)}")`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
        {on(home).map((b) => one(b))}
      </div>
      {side ? <Aside title={card?.a ?? all.find((t) => t.id === side)?.title ?? ""} onClose={() => { history.replaceState(null, "", location.pathname + location.search); setSide(null); }}>{card?.img ? <img src={media(card.img)} alt="" style={{ width: "100%", height: 220, objectFit: "cover", borderRadius: 14 }} /> : null}{card?.b ? <p className="bd">{card.b}</p> : null}{on(side).map((b) => one(b, true))}</Aside> : null}
      {whole ? <Aside title={whole.title || BLOCKS[whole.kind].add} onClose={() => setWhole(null)}>{one({ ...whole, title: "", body: undefined }, true)}</Aside> : null}
    </div>
  );
}

/** The hero's banner: one picture, or a few that slowly cross-fade. */
export function HeroBanners({ paths }: { paths: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => { if (paths.length < 2) return; const t = setInterval(() => setI((n) => (n + 1) % paths.length), 5000); return () => clearInterval(t); }, [paths.length]);
  return <>{paths.map((p, n) => <img key={p} className="bn" src={media(p)} alt="" style={{ opacity: n === i ? 1 : 0, transition: "opacity 0.9s ease" }} />)}</>;
}
