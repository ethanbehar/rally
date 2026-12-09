// rallyu.app's front page. The idea: the campus flyer wall, the place every event used to live, with Rally on it.
// The flyers are made with Rally's own flyer maker; the screens are the real app; the photos are real campus photos.
import { schoolKey } from "@/lib/schoolKey";
import { useSiteScroll } from "@/lib/siteScroll";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import * as api from "@/lib/api";
import { Footer, Go, Nav } from "./SiteChrome.web";
import { SITE_CSS } from "./siteStyle";

import { fx } from "@/lib/theme";
// where each flyer sits on the wall (percent of the wall), how far it's turned, and its tape colour
const WALL: { img: string; alt: string; x: number; y: number; w: number; r: number; tape: "" | "blue" | "butter"; z?: number }[] = [
  { img: "ski", alt: "Flyer: night skiing at Jiminy, Friday 5 pm, bus from the Union", x: 0, y: 3, w: 31, r: -6, tape: "" },
  { img: "jam", alt: "Flyer: weekend game jam, Saturday 6 pm, CS building", x: 67, y: 0, w: 31, r: 5, tape: "blue" },
  { img: "bagels", alt: "Flyer: free bagels tomorrow 9 am in the DCC lobby", x: 3, y: 53, w: 29, r: 4, tape: "butter" },
  { img: "pitch", alt: "Flyer: pitch night, Thursday 7 pm, the Union ballroom", x: 69, y: 50, w: 29, r: -4, tape: "" },
  { img: "trivia", alt: "Flyer: trivia at the Rat, Wednesday 9 pm", x: 22, y: 70, w: 24, r: -9, tape: "blue" },
  { img: "glow", alt: "Flyer: glow run, Saturday 8 pm at the '86 field", x: 56, y: 72, w: 23, r: 8, tape: "butter" },
];
const SCREENS: { img: string; title: string; body: string; note: string }[] = [
  { img: "home", title: "see what's on tonight", body: "every event at your school in one feed, with which of your friends saved it. save one and you get the host's updates if the room changes.", note: "free food gets its own tag" },
  { img: "map", title: "find your friends", body: "friends who choose to share show up on the map, and you can tell them you're coming in one tap. sharing stays off until you turn it on, and you pick who sees you.", note: "off until you say so" },
  { img: "org", title: "your clubs, minus the five group chats", body: "join clubs or just get their updates, get the announcements that matter, and sign up for trips. officers get sign-ups with waitlists, dues and attendance in the same place.", note: "ski club runs its whole season here" },
  { img: "tasks", title: "earn money between classes", body: "need a hand moving a couch or grabbing your order? post it. want some cash? pick up a task nearby and get paid. the money's held until the poster says it's done.", note: "pickups, moving, tutoring" },
  { img: "deals", title: "deals around town", body: "student discounts at places near campus. Rally tells you what to show at the counter.", note: "15% off bagels counts" },
];
const PRINTS: { img: string; cap: string; r: number }[] = [
  { img: "jump", cap: "this week · Alex P.", r: -4 },
  { img: "sunset", cap: "prospect park", r: 3 },
  { img: "leaves", cap: "the walk to class", r: -2 },
  { img: "river", cap: "after the rain", r: 5 },
  { img: "concert", cap: "the Rat, friday", r: -3 },
];

const Arrow = ({ d, style }: { d: string; style?: React.CSSProperties }) => (
  <svg viewBox="0 0 120 80" aria-hidden style={{ position: "absolute", overflow: "visible", ...style }}><path d={d} fill="none" stroke={fx.ink} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

const CSS = `
.rs .hero { display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr); gap: 40px; align-items: center; padding: 30px 0 90px; }
.rs .hero h1 { font-size: clamp(54px, 7.4vw, 104px); }
.rs .hero .sub { margin-top: 24px; font-size: 20px; max-width: 30ch; color: #5b4f4a; }
.rs .hero .ctas { margin-top: 32px; display: flex; flex-wrap: wrap; gap: 18px; align-items: center; }
.rs .hero .ctas a.t { font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 16px; text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 5px; }
.rs .hero .live { margin-top: 26px; font-size: 15px; color: #6b5d55; }
.rs .board { position: relative; width: 100%; aspect-ratio: 1 / 1.02; }
.rs .fly { position: absolute; animation: rs-pin .55s cubic-bezier(.2,.9,.25,1.15) both; }
.rs .fly img { display: block; width: 100%; height: auto; box-shadow: 0 12px 24px rgba(60,38,18,0.25), 0 2px 4px rgba(60,38,18,0.16); }
.rs .fly .tape { top: -12px; left: 50%; margin-left: -46px; }
.rs .phone { position: absolute; left: 33%; top: 6%; width: 34%; z-index: 5; border: 7px solid #2f2824; border-radius: 34px; overflow: hidden; background: #2f2824;
  box-shadow: 0 30px 50px rgba(50,30,14,0.38); transform: rotate(2deg); animation: rs-phone .7s .62s cubic-bezier(.2,.9,.25,1.05) both; }
.rs .phone img { display: block; width: 100%; height: auto; border-radius: 27px; }
.rs .note { position: absolute; z-index: 6; font-size: 26px; color: var(--ink); animation: rs-ink .4s 1.2s ease-out both; white-space: nowrap; }
@keyframes rs-pin { from { opacity: 0; transform: translateY(-26px) rotate(calc(var(--r) * 1.8)) scale(1.06); } to { opacity: 1; transform: rotate(var(--r)); } }
@keyframes rs-phone { from { opacity: 0; transform: translateY(40px) rotate(6deg); } to { opacity: 1; transform: rotate(2deg); } }
@keyframes rs-ink { from { opacity: 0; } to { opacity: 1; } }

.rs .screens { padding: 110px 0 40px; }
.rs .newhere { padding: 70px 0 60px; }
.rs .newhere h2 { font-size: clamp(36px, 4.6vw, 58px); max-width: 18ch; }
.rs .newhere ul { list-style: none; padding: 0; margin-top: 30px; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 18px; }
.rs .newhere li { padding: 20px; border-radius: 20px; background: #fffdf6; border: 1px solid rgba(78,68,64,0.12); display: grid; gap: 6px; }
.rs .newhere li b { font-size: 19px; }
.rs .newhere li span { color: #5b4f4a; font-size: 16px; }
.rs .screens > .wrap > h2 { font-size: clamp(40px, 5vw, 64px); max-width: 16ch; }
.rs .row { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 64px; align-items: center; margin-top: 90px; }
.rs .row:nth-of-type(even) { grid-template-columns: minmax(0, 1fr) 300px; }
.rs .row:nth-of-type(even) .shot { order: 2; }
.rs .shot { position: relative; }
.rs .shot .frame { border: 7px solid #2f2824; border-radius: 34px; overflow: hidden; background: #2f2824; box-shadow: 0 24px 44px rgba(50,30,14,0.2); }
.rs .shot img { display: block; width: 100%; height: auto; border-radius: 27px; }
.rs .row h3 { font-size: clamp(34px, 3.6vw, 48px); max-width: 14ch; }
.rs .row p { margin-top: 16px; font-size: 18.5px; max-width: 42ch; color: #5b4f4a; }
.rs .row .hand { display: inline-block; margin-top: 18px; font-size: 28px; color: var(--pinkInk); transform: rotate(-2deg); }

.rs .potw { margin-top: 110px; padding: 80px 0 100px; }
.rs .potw h2 { font-size: clamp(38px, 4.6vw, 58px); max-width: 18ch; }
.rs .potw p.lead { margin-top: 14px; max-width: 46ch; font-size: 18px; color: #5b4f4a; }
.rs .prints { display: flex; justify-content: center; margin-top: 54px; padding: 0 10px; }
.rs .prints .print { width: 210px; flex: none; margin: 0 -14px; }
.rs .prints .print:nth-child(odd) { margin-top: 26px; }
.rs .prints .print .tape { top: -12px; left: 50%; margin-left: -46px; }

.rs .where { padding: 100px 0 30px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 60px; align-items: start; }
.rs .where h2 { font-size: clamp(40px, 5vw, 64px); }
.rs .where .count { margin-top: 18px; font-size: 19px; color: #5b4f4a; max-width: 34ch; }
.rs .camps { list-style: none; margin: 0; padding: 0; border-top: 2px solid var(--ink); }
.rs .camps li { display: flex; align-items: baseline; gap: 14px; padding: 16px 2px; border-bottom: 1px solid #e3d6c8; }
.rs .camps li b { font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 26px; letter-spacing: -0.03em; min-width: 72px; }
.rs .camps li span { flex: 1; color: #5b4f4a; }
.rs .camps li em { font-style: normal; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 14px; color: var(--blueInk); }
.rs .camps li.wait b { color: #a8968a; }
.rs .ask { margin-top: 34px; display: flex; gap: 10px; flex-wrap: wrap; }
.rs .ask input { flex: 1 1 220px; height: 48px; border-radius: 14px; border: 2px solid var(--ink); padding: 0 16px; font: inherit; font-size: 16px; background: var(--card); color: var(--ink); }

.rs .clubs { margin: 90px 0 0; padding: 80px 0; }
.rs .clubs .in { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); gap: 56px; align-items: center; }
.rs .clubs h2 { font-size: clamp(40px, 5vw, 64px); max-width: 12ch; }
.rs .clubs ul { margin: 22px 0 28px; padding: 0; list-style: none; }
.rs .clubs li { padding: 10px 0; border-bottom: 1px dashed rgba(78,68,64,0.35); font-size: 18px; }
.rs .clubs .sheet { position: relative; justify-self: center; width: min(360px, 100%); }
.rs .clubs .sheet .tape { top: -12px; left: 30px; }

@media (max-width: 900px) {
  .rs .hero { grid-template-columns: 1fr; gap: 28px; padding-bottom: 70px; }
  .rs .board { max-width: 560px; margin: 0 auto; }
  .rs .note { font-size: 21px; }
  .rs .note.n1 { left: auto !important; right: 0; top: 44% !important; transform: rotate(-3deg); }
  .rs .row, .rs .row:nth-of-type(even) { grid-template-columns: 1fr; gap: 30px; margin-top: 70px; }
  .rs .row:nth-of-type(even) .shot { order: 0; }
  .rs .shot { width: min(270px, 74%); }
  .rs .where, .rs .clubs .in { grid-template-columns: 1fr; gap: 36px; }
  .rs .prints { justify-content: flex-start; overflow-x: auto; padding: 20px 30px 24px; margin-top: 30px; scrollbar-width: none; }
  .rs .prints .print { width: 170px; }
}
`;

export default function SiteHome() {
  useSiteScroll();
  const [d, setD] = useState<api.Communities | null>(null);
  const [email, setEmail] = useState("");
  useEffect(() => { api.publicCommunities().then(setD).catch(() => {}); }, []);
  const open = d?.open ?? [];
  return (
    <div className="rs">
      <style dangerouslySetInnerHTML={{ __html: SITE_CSS + CSS }} />

      <header className="wall">
        <div className="wrap">
          <Nav />
          <div className="hero">
            <div>
              <h1>every flyer on campus, in one app</h1>
              <p className="sub">events, your clubs, friends nearby, paid tasks and student deals at your school. made by students at RPI.</p>
              <div className="ctas">
                <Go to="/join" className="btn">get rally</Go>
                <Go to="/visit/rpi" className="t">see what's on at RPI</Go>
              </div>
              <div className="onrally" aria-label="Schools on rally">
                <span className="lbl">on rally now</span>
                {(open.length ? open.map((x) => x.short) : ["RPI"]).map((n) => <Go key={n} to={`/visit/${schoolKey(n)}`} className="chip"><i />{n}</Go>)}
                {(d?.waiting ?? []).slice(0, 2).map((w) => <Go key={w.key} to={`/join?school=${encodeURIComponent(w.key)}`} className="chip wait">{w.name.replace(/^(the )?university of /i, "").replace(/ university$/i, "")}, {w.count} waiting</Go>)}
                <Go to="/clubs" className="chip">clubs</Go>
                <Go to="/schools" className="chip more">all schools</Go>
              </div>
              <p className="live">students only, with your school email.</p>
            </div>
            <div className="board" role="img" aria-label="A campus wall of event flyers with the Rally app in front">
              {WALL.map((f, i) => (
                <div key={f.img} className="fly" style={{ left: `${f.x}%`, top: `${f.y}%`, width: `${f.w}%`, transform: `rotate(${f.r}deg)`, ["--r" as string]: `${f.r}deg`, animationDelay: `${i * 0.09}s`, zIndex: f.z ?? 1 }}>
                  <span className={`tape ${f.tape}`} />
                  <img src={`/site/flyer-${f.img}.jpg`} alt="" width={540} height={675} />
                </div>
              ))}
              <div className="phone"><img src="/tour/event.jpg" alt="" width={585} height={1170} /></div>
              <span className="note hand n1" style={{ left: "64%", top: "41%" }}>12 friends saved this</span>
              <Arrow d="M10 8 C 30 30, 20 50, 4 66 M4 66 L 16 62 M4 66 L 6 53" style={{ left: "62%", top: "36%", width: 50, height: 36, transform: "scaleX(-1)" }} />
              <span className="note hand" style={{ left: "2%", top: "101%", transform: "rotate(-3deg)" }}>no more squinting at the Union wall</span>
            </div>
          </div>
        </div>
      </header>

      <section className="screens" aria-labelledby="what">
        <div className="wrap">
          <h2 id="what">the whole campus, the night you need it</h2>
          {SCREENS.map((s) => (
            <div key={s.img} className="row">
              <div className="shot"><div className="frame"><img src={`/tour/${s.img}.jpg`} alt={`Rally screen: ${s.title}`} width={585} height={1170} loading="lazy" /></div></div>
              <div>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
                <span className="hand">{s.note}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap newhere" aria-labelledby="newhere">
        <h2 id="newhere">new here? find your people in your first week</h2>
        <ul>
          <li><b>meet your class before you arrive</b><span>admitted students join their class chat with their acceptance letter, months before move-in.</span></li>
          <li><b>ask someone who's been there</b><span>current students hang out in #ask-upperclassmen and answer the questions you'd feel weird asking an RA.</span></li>
          <li><b>every club in one place</b><span>see what each one does and when it meets, then join in a tap. no hunting for the right group chat.</span></li>
          <li><b>learn the campus</b><span>which dining hall is open right now, where people study, and what's worth doing in town.</span></li>
        </ul>
        <p style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center", marginTop: 26 }}><Go to="/visit" className="btn">look around a campus</Go><Go to="/clubs/rpi" className="t">every RPI club</Go></p>
      </section>

      <section className="potw wall" aria-labelledby="potw">
        <div className="wrap">
          <h2 id="potw">the photo at the top of the app is picked by students</h2>
          <p className="lead">anyone can enter a photo each week. everyone votes, and the winner sits at the top of Rally for every student at the school.</p>
        </div>
        <div className="prints">
          {PRINTS.map((p, i) => (
            <figure key={p.img} className="print" style={{ transform: `rotate(${p.r}deg)`, margin: 0, zIndex: i % 2 ? 1 : 2 }}>
              <span className={`tape ${i % 3 === 1 ? "blue" : i % 3 === 2 ? "butter" : ""}`} />
              <img src={`/demo/${p.img}.jpg`} alt="" width={675} height={900} loading="lazy" style={{ aspectRatio: "3 / 4", objectFit: "cover" }} />
              <figcaption className="cap hand">{p.cap}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="wrap where" aria-labelledby="where">
        <div>
          <h2 id="where">schools on rally</h2>
          <p className="count">rally opens one campus at a time, once enough students there ask for it. the longest lists open first.</p>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); router.push(`/join${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ""}` as never); }}>
            <input type="email" aria-label="Your school email" placeholder="your school email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <button className="btn" type="submit">bring it to my school</button>
          </form>
        </div>
        <ul className="camps" aria-label="Campuses">
          {open.map((s) => (
            <li key={s.short}><b>{s.short}</b><span>{s.name}</span><em>{s.people >= 25 ? `${s.people.toLocaleString()} students` : "open"}</em></li>
          ))}
          {(d?.waiting ?? []).slice(0, 5).map((w) => (
            <li key={w.key} className="wait"><b>{w.name.replace(/^(the )?university of /i, "").split(/\s+/)[0]}</b><span>{w.name}</span><em style={{ color: fx.pinkInk }}>{w.count} waiting</em></li>
          ))}
          {!d ? <li><span>loading campuses</span></li> : null}
        </ul>
      </section>

      <section className="clubs wall" aria-labelledby="clubs">
        <div className="wrap in">
          <div>
            <h2 id="clubs">running a club?</h2>
            <ul>
              <li>sign-ups with waitlists and guests</li>
              <li>dues and attendance, kept for you</li>
              <li>announcements that reach members, not a group chat</li>
              <li>flyers made from your event in a minute</li>
            </ul>
            <span style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center" }}><Go to="/for-orgs" className="btn">see what officers get</Go><Go to="/clubs/rpi" className="t" label="Every RPI club">every RPI club</Go></span>
          </div>
          <figure className="sheet print" style={{ transform: "rotate(3deg)", margin: 0 }}>
            <span className="tape blue" />
            <img src="/site/flyer-pitch.jpg" alt="A pitch night flyer made in Rally" width={540} height={675} loading="lazy" />
            <figcaption className="cap hand">made in rally's flyer maker</figcaption>
          </figure>
        </div>
      </section>

      <Footer />
    </div>
  );
}
