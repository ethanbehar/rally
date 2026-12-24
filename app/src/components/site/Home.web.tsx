// rallyu.app's front page. Most people land here from Instagram, on a phone, so it sells the feeling of campus, not the
// software: short lines, one look at the app. What it leads with comes from the founders' interviews: people find out too
// late, because things are posted all over. Then clubs. Paid tasks are an extra, not the headline.
// The moving parts are HomeHero.web.tsx and HomeScatter.web.tsx.
//
// The photos in public/site/home/ are stand-ins: replace a file of the same name and nothing here changes.
//   people.jpg (3:4, the clubs moment) · app.jpg (the one look at the app, a phone screenshot)
import { useSiteScroll } from "@/lib/siteScroll";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { HERO_CSS, HomeHero } from "./HomeHero.web";
import { HomeScatter, SCATTER_CSS } from "./HomeScatter.web";
import { Torn, useOpening, useReveals } from "./motion.web";
import { Footer, Go } from "./SiteChrome.web";
import { SITE_CSS } from "./siteStyle";

const Stamp = () => (
  <svg className="stamp" viewBox="0 0 200 200" role="img" aria-label="RPI and NYU, spring 2027">
    <defs><path id="st-a" d="M100 100m-70 0a70 70 0 0 1 140 0" /><path id="st-b" d="M100 100m-83 0a83 83 0 0 0 166 0" /></defs>
    <g fill="none" stroke="currentColor"><path strokeWidth="5" d="M100 5c53-1 95 41 95 95s-41 96-96 95S4 153 5 99 47 6 100 5Z" /><path strokeWidth="2" d="M100 48c30 0 52 22 52 52s-22 53-53 52-51-23-51-53 22-51 52-51Z" /></g>
    <g fill="currentColor" style={{ fontFamily: "RallyDisplay, sans-serif", fontWeight: 900 }}>
      <text fontSize="21" letterSpacing="2.5"><textPath href="#st-a" startOffset="50%" textAnchor="middle">RPI · NYU</textPath></text>
      <text fontSize="19" letterSpacing="2.5"><textPath href="#st-b" startOffset="50%" textAnchor="middle">launching</textPath></text>
      <text x="100" y="96" fontSize="25" textAnchor="middle">spring</text><text x="100" y="125" fontSize="32" textAnchor="middle">2027</text>
    </g>
  </svg>
);

// a week, as an example
const WED: [string, string, string][] = [["mon 6pm", "pottery night", "/site/flyer-pottery"], ["tues 7:30", "candlelight concert", "/demo/concert"], ["wed 9pm", "trivia at the rat", "/site/flyer-trivia"], ["thurs 11pm", "free pancakes", "/demo/ev/pancakes"]];

const CSS = `
.rs.home section { position: relative; }
.rs.home h2 { font-size: clamp(50px, 14.6vw, 124px); line-height: .92; letter-spacing: -.038em; word-spacing: .05em; }
.rs.home .in2 { max-width: 1180px; margin: 0 auto; padding: 0 22px; }

/* a night out, in four lines */
.wed { padding: 92px 0 100px; background: var(--paper); }
.wed ul { list-style: none; margin: 44px 0 0; padding: 0; border-top: 2px solid var(--ink); }
.wed li { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 84px; gap: 2px 16px; align-items: center; padding: 18px 0 20px; border-bottom: 1px solid #dccdb9; }
.wed li .hand { grid-column: 1; font-size: 27px; color: #722C47; } .wed li b { grid-column: 1; font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: clamp(27px, 7.6vw, 56px); letter-spacing: -.035em; line-height: 1; }
.wed li img { grid-column: 2; grid-row: 1 / 3; width: 84px; height: 84px; object-fit: cover; border: 5px solid #fffdf6; box-shadow: 0 6px 14px rgba(60,38,18,.22); }
.wed p { margin-top: 24px; font-size: 20px; }
.rs .sub2 { margin-top: 20px; font-size: 20px; line-height: 1.4; max-width: 30ch; } .rs .sub2 + .sub2 { margin-top: 10px; } .sub2 a { font-family: Figtree_700Bold, Figtree, sans-serif; text-decoration-thickness: 2px; text-underline-offset: 5px; }

/* the extra: a paid task, as a note */
.aside { padding: 90px 0 120px; background: var(--paper); }
.aside .in2 { display: grid; gap: 44px; }
.rs.home .aside h2 { font-size: clamp(36px, 9.8vw, 72px); max-width: 11ch; }
.pad { position: relative; justify-self: center; width: min(300px, 82%); padding: 30px 24px 26px 46px; rotate: -3deg; color: #3A2A1C;
  background: linear-gradient(90deg, #0000 33px, rgba(194,115,123,.55) 33px 34.5px, #0000 34.5px), repeating-linear-gradient(#fffdf6 0 33px, #d9e1e8 33px 34px); box-shadow: 0 14px 30px rgba(60,38,18,.2), 0 1px 3px rgba(60,38,18,.2); }
.pad p { font-size: min(34px, 8.1vw); line-height: 34px; }
.pad .tape { top: -12px; left: 34%; background: rgba(246,231,204,.92); box-shadow: none; }
.pad button { margin-top: 32px; height: 48px; width: 100%; border: 0; border-radius: 12px; background: var(--ink); color: var(--paper); font: inherit; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 16px; cursor: pointer; transition: transform .12s, opacity .25s; }
.pad button:active { transform: scale(.96); }
.pad .got { position: absolute; right: 12px; bottom: 26px; padding: 4px 14px 7px; border: 4px solid #722C47; border-radius: 8px; color: #722C47; font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 34px; line-height: 1; letter-spacing: -.03em; rotate: -11deg; opacity: 0; transform: scale(2.1); pointer-events: none; }
.pad.mine button { opacity: .28; }
.pad.mine .got { opacity: 1; transform: none; transition: transform .22s cubic-bezier(.5,0,.9,.4), opacity .08s; }
.pad.mine { animation: thunk .34s .2s ease-out; }
@keyframes thunk { 0% { transform: none; } 30% { transform: translateY(5px) rotate(1.2deg); } 65% { transform: translateY(-2px) rotate(-.5deg); } 100% { transform: none; } }

/* people */
.folks { padding: 74px 0 130px; background: var(--paper); overflow-x: clip; }
.folks .big { position: relative; width: 88%; margin-left: 17%; rotate: 2.5deg; background: #fffdf6; padding: 12px 12px 46px; box-shadow: 0 18px 40px rgba(60,38,18,.22), 0 1px 3px rgba(60,38,18,.2); }
.folks .big .win { overflow: hidden; }
.folks .big img { display: block; width: 100%; height: auto; }
.folks .big .hand { position: absolute; left: 18px; bottom: 11px; font-size: 25px; }
.rs .folks .damn { position: absolute; z-index: 0; top: 4px; left: 20px; font-size: min(9.4vw, 44px); line-height: 1; white-space: nowrap; rotate: -4deg; color: #722C47; }
.folks .big { z-index: 1; }
.folks h2 { position: relative; z-index: 2; margin-top: -.62em; }
@supports (animation-timeline: view()) {
  .folks .big img { animation: drift linear both; animation-timeline: view(); }
  @keyframes drift { from { transform: scale(1.18) translateY(-5%); } to { transform: scale(1.04) translateY(2%); } }
}

/* one look */
.peek { padding: 110px 0 0; background: #F6E7CC; }
.peek .in2 { display: grid; gap: 50px; justify-items: center; }
.rs.home .peek h2 { font-size: clamp(38px, 10.5vw, 84px); text-align: center; max-width: 11ch; }
.peek .ph { width: min(290px, 74vw); height: min(400px, 102vw); overflow: hidden; border: 8px solid #2f2824; border-bottom: 0; border-radius: 40px 40px 0 0; background: #2f2824; }
.peek .ph img { display: block; width: 100%; height: auto; border-radius: 32px 32px 0 0; }
.peek + section { z-index: 1; }

/* it's going round */
.wave { padding: 120px 0 130px; }
.wave .in2 { position: relative; }
.wave .stamp { position: absolute; right: 14px; bottom: -112px; width: min(42vw, 250px); color: #722C47; rotate: 11deg; }
.rs.home.awake .wave .stamp { opacity: 0; transform: scale(1.9); transition: transform .26s cubic-bezier(.5,0,.9,.4) .35s, opacity .1s .35s; }
.rs.home.awake .wave .stamp.seen { opacity: .88; transform: none; }
.wave p { margin-top: 24px; font-size: 21px; max-width: 14ch; line-height: 1.35; }

/* come */
.come { padding: 110px 0 70px; background: var(--paper); }
.come form { margin-top: 34px; display: grid; gap: 12px; max-width: 460px; }
.come input { height: 56px; border: 2px solid var(--ink); border-radius: 12px; padding: 0 16px; font: inherit; font-size: 17px; background: var(--card); color: var(--ink); min-width: 0; }
.rs.home .come .btn { height: 56px; border-radius: 12px; font-size: 17px; }
.come .ig { display: inline-block; margin-top: 26px; font-size: 17px; text-underline-offset: 5px; text-decoration-thickness: 2px; }

@media (min-width: 800px) {
  .rs.home .in2 { padding: 0 40px; }
  .aside .in2 { grid-template-columns: 1.3fr 1fr; align-items: center; }
  .wed li { grid-template-columns: 130px minmax(0, 1fr) 130px; } .wed li b { grid-column: 2; } .wed li img { grid-column: 3; grid-row: 1; width: 130px; height: 110px; } .wed li .hand { font-size: 40px; }
  .folks .big { width: 46%; margin-left: 50%; }
  .rs .folks .damn { left: max(40px, calc(50vw - 550px)); top: 170px; font-size: min(4.4vw, 62px); }
  .rs.home .folks h2 { margin-top: -4em; max-width: 7.2ch; font-size: min(7.6vw, 104px); }
  .come form { grid-template-columns: 1fr auto; max-width: 560px; }
  .wave { padding: 170px 0; }
  .wave .stamp { right: 40px; bottom: -20px; }
}
@media (prefers-reduced-motion: reduce) { .rs.home.awake .wave .stamp { opacity: 1; transform: none; } }
`;

export default function SiteHome() {
  useSiteScroll();
  const root = useRef<HTMLDivElement>(null);
  const [mine, setMine] = useState(false);
  const [email, setEmail] = useState("");
  useOpening(root);
  useReveals(root);
  return (
    <div className="rs home" ref={root}>
      <style dangerouslySetInnerHTML={{ __html: SITE_CSS + HERO_CSS + SCATTER_CSS + CSS }} />
      <HomeHero />

      <main>
        <HomeScatter />

        <section className="wed">
          <Torn fill="#faf6ee" />
          <div className="in2">
            <h2 className="rv">what a normal week looks like</h2>
            <ul>{WED.map(([t, what, img], i) => <li key={t} className="rv" style={{ ["--t" as string]: i % 2 ? "2deg" : "-2deg" }}><span className="hand">{t}</span><b>{what}</b><img src={`${img}.jpg`} alt="" loading="lazy" style={{ rotate: `${[-4, 3, -2, 5][i]}deg` }} /></li>)}</ul>
            <p className="rv">there's actually a lot going on, it's just hard to find.</p>
          </div>
        </section>

        <section className="folks">
          <p className="damn hand rv">"those damn cell phones"</p>
          <div className="rv" style={{ ["--t" as string]: "-5deg" }}>
            <figure className="big">
              <div className="win"><img src="/site/home/people.jpg" alt="Two students mid-jump off a giant wooden chair in the fall" width={694} height={900} loading="lazy" /></div>
              <figcaption className="hand">fall</figcaption>
            </figure>
          </div>
          <div className="in2"><h2 className="rv">get off your phone and actually go</h2>
            <p className="sub2 rv">not sure where to start? <Go to="/clubs">see the clubs</Go></p>
            <p className="sub2 rv">run a club? <Go to="/for-orgs">here's what you get</Go></p></div>
        </section>

        <section className="peek">
          <Torn fill="#F6E7CC" />
          <div className="in2">
            <h2 className="rv">this is what it looks like</h2>
            <div className="ph rv" style={{ ["--d" as string]: ".1s" }}><img src="/site/home/app.jpg" alt="An event open in the rally app" width={780} height={1160} loading="lazy" /></div>
          </div>
        </section>

        <section className="aside">
          <Torn fill="#faf6ee" />
          <div className="in2">
            <h2 className="rv">you can also make some money</h2>
            <div className="rv" style={{ display: "grid", ["--t" as string]: "7deg", ["--d" as string]: ".08s" }}>
              <div className={`pad${mine ? " mine" : ""}`}>
                <span className="tape" />
                <p className="hand">help me move<br />a couch? 2nd floor<br />$20 + i'll buy pizza</p>
                <button type="button" onClick={() => setMine(true)} disabled={mine}>i'll do it</button>
                <span className="got" aria-live="polite">{mine ? "yours" : ""}</span>
              </div>
            </div>
          </div>
        </section>

        <section className="wave wall">
          <Torn fill="#E6D2BB" />
          <div className="in2">
            <h2 className="rv">we're starting at RPI and NYU</h2>
            <p className="rv" style={{ ["--d" as string]: ".1s" }}>spring 2027. we're two students, one at each.</p>
            <Stamp />
          </div>
        </section>

        <section className="come">
          <Torn fill="#faf6ee" />
          <div className="in2">
            <h2 className="rv">want in?</h2>
            <form className="rv" onSubmit={(e) => { e.preventDefault(); router.push(`/join${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ""}` as never); }}>
              <input type="email" aria-label="Your school email" placeholder="you@school.edu" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" />
              <button className="btn" type="submit">sign me up</button>
            </form>
            <a className="ig" href="https://www.instagram.com/rally.universe/" target="_blank" rel="noopener">or follow us on instagram</a>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
