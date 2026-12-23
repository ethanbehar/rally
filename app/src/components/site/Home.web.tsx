// rallyu.app's front page. Most people land here from Instagram, on a phone, so it sells the feeling of campus, not the
// software: short lines, one evening, one look at the app. The moving wall at the top is HomeHero.web.tsx.
//
// The photos in public/site/home/ are stand-ins: replace a file of the same name and nothing here changes.
//   people.jpg (3:4, the clubs moment) · app.jpg (the one look at the app, a phone screenshot)
import { useSiteScroll } from "@/lib/siteScroll";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { HERO_CSS, HomeHero } from "./HomeHero.web";
import { ADDRESS, COMPANY, CONTACT, Go } from "./SiteChrome.web";
import { SITE_CSS } from "./siteStyle";

const TEAR_BACK = "M0 60V30L29 28.8L53 28.2L67 41.0L81 36.0L99 33.3L119 29.7L145 28.3L159 27.3L174 32.7L202 32.3L213 30.6L243 27.9L265 32.3L288 31.7L311 34.0L334 39.6L355 29.0L365 40.2L385 29.7L414 35.1L438 39.3L453 32.0L480 28.9L505 28.4L529 36.8L558 38.8L577 29.8L589 34.4L609 28.0L637 34.1L661 30.1L675 27.2L691 30.7L709 32.3L736 39.5L748 32.5L761 36.3L790 29.8L815 31.2L825 37.7L841 29.4L859 30.2L877 33.2L894 35.2L909 28.3L920 28.5L940 32.0L966 34.1L990 40.7L1000 27.2L1012 32.4L1033 37.4L1050 40.5L1059 38.7L1072 39.3L1082 40.5L1107 40.9L1128 29.5L1157 33.2L1168 35.5L1188 33.6L1200 28.7L1200 34.0V60Z";
const TEAR = "M0 60V17L20 19.7L42 24.3L52 13.2L79 17.7L93 30.9L112 28.1L131 24.5L143 24.4L170 22.4L195 25.1L205 26.6L227 18.4L236 28.6L255 25.9L283 25.9L311 20.1L337 21.0L365 28.8L376 15.4L390 30.4L408 24.3L424 22.1L441 19.3L462 23.5L490 25.3L518 28.4L548 25.1L561 28.5L590 29.3L611 25.8L624 28.0L645 18.1L656 28.4L685 14.6L711 20.4L723 18.3L749 28.7L758 24.1L768 25.9L784 28.9L814 22.1L844 18.6L855 23.8L864 16.6L882 24.0L894 13.8L921 18.6L950 29.1L967 21.3L987 24.6L1009 23.1L1031 29.9L1050 20.8L1075 17.3L1090 30.6L1110 22.9L1119 20.5L1140 13.4L1162 24.4L1172 24.3L1191 25.2L1200 22.0V60Z";
/** a ripped paper edge that lies over whatever is above it */
const Torn = ({ fill }: { fill: string }) => (
  <svg className="torn" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden><path d={TEAR} fill="#fffdf6" opacity=".75" /><path d={TEAR_BACK} fill={fill} /></svg>
);

const Stamp = () => (
  <svg className="stamp" viewBox="0 0 200 200" role="img" aria-label="RPI and NYU, spring 2027">
    <defs><path id="st-a" d="M100 100m-70 0a70 70 0 0 1 140 0" /><path id="st-b" d="M100 100m-83 0a83 83 0 0 0 166 0" /></defs>
    <g fill="none" stroke="currentColor"><path strokeWidth="5" d="M100 5c53-1 95 41 95 95s-41 96-96 95S4 153 5 99 47 6 100 5Z" /><path strokeWidth="2" d="M100 48c30 0 52 22 52 52s-22 53-53 52-51-23-51-53 22-51 52-51Z" /></g>
    <g fill="currentColor" style={{ fontFamily: "RallyDisplay, sans-serif", fontWeight: 900 }}>
      <text fontSize="21" letterSpacing="2.5"><textPath href="#st-a" startOffset="50%" textAnchor="middle">RPI · NYU</textPath></text>
      <text fontSize="19" letterSpacing="2.5"><textPath href="#st-b" startOffset="50%" textAnchor="middle">first wave</textPath></text>
      <text x="100" y="96" fontSize="25" textAnchor="middle">spring</text><text x="100" y="125" fontSize="32" textAnchor="middle">2027</text>
    </g>
  </svg>
);

const CSS = `
.rs.home section { position: relative; }
.rs.home h2 { font-size: clamp(50px, 14.6vw, 124px); line-height: .92; letter-spacing: -.038em; word-spacing: .05em; }
.rs.home .torn { position: absolute; z-index: 2; left: 0; bottom: calc(100% - 2px); width: 100%; height: 44px; display: block; pointer-events: none; }
.rs.home .in2 { max-width: 1180px; margin: 0 auto; padding: 0 22px; }

/* things settle into place as you reach them. only once the page is awake, so nothing is ever hidden without it */
.rs.home.awake .rv { opacity: 0; transform: translateY(44px) rotate(var(--t, 0deg)); }
.rs.home .rv { transition: opacity .5s ease-out, transform .95s cubic-bezier(.2,1.3,.35,1); transition-delay: var(--d, 0s); }
.rs.home.awake .rv.seen { opacity: 1; transform: none; }

/* a couch */
.couch { padding: 96px 0 90px; background: var(--paper); }
.couch .in2 { display: grid; gap: 54px; }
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
.folks { padding: 30px 0 130px; background: var(--paper); overflow-x: clip; }
.folks .big { position: relative; width: 88%; margin-left: 17%; rotate: 2.5deg; background: #fffdf6; padding: 12px 12px 46px; box-shadow: 0 18px 40px rgba(60,38,18,.22), 0 1px 3px rgba(60,38,18,.2); }
.folks .big .win { overflow: hidden; }
.folks .big img { display: block; width: 100%; height: auto; }
.folks .big .hand { position: absolute; left: 18px; bottom: 11px; font-size: 25px; }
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
.end { padding: 0 0 34px; background: var(--paper); font-size: 14.5px; }
.end nav { display: flex; flex-wrap: wrap; gap: 4px 20px; padding: 20px 0 14px; border-top: 2px solid var(--ink); }
.end nav a { text-decoration: none; padding: 7px 0; font-family: Figtree_700Bold, Figtree, sans-serif; }
.end small { display: block; color: #6b5d55; font-size: 13px; line-height: 1.5; }

@media (min-width: 800px) {
  .rs.home .in2 { padding: 0 40px; }
  .rs.home .torn { height: 60px; }
  .couch { padding: 160px 0 150px; }
  .couch .in2 { grid-template-columns: 1.4fr 1fr; align-items: center; }
  .folks .big { width: 46%; margin-left: 50%; }
  .folks h2 { margin-top: -4em; max-width: 7.2ch; }
  .come form { grid-template-columns: 1fr auto; max-width: 560px; }
  .wave { padding: 170px 0; }
  .wave .stamp { right: 40px; bottom: -20px; }
}
@media (prefers-reduced-motion: reduce) { .rs.home.awake .rv, .rs.home.awake .wave .stamp { opacity: 1; transform: none; } }
`;

export default function SiteHome() {
  useSiteScroll();
  const root = useRef<HTMLDivElement>(null);
  const [awake, setAwake] = useState(false);
  const [mine, setMine] = useState(false);
  const [email, setEmail] = useState("");
  useEffect(() => {
    const els = root.current?.querySelectorAll(".rv, .stamp") ?? [];
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("seen"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -12% 0px" });
    els.forEach((el) => { if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add("seen"); else io.observe(el); });
    setAwake(true);
    return () => io.disconnect();
  }, []);
  return (
    <div className={`rs home${awake ? " awake" : ""}`} ref={root}>
      <style dangerouslySetInnerHTML={{ __html: SITE_CSS + HERO_CSS + CSS }} />
      <HomeHero />

      <main>
        <section className="couch">
          <Torn fill="#faf6ee" />
          <div className="in2">
            <h2 className="rv">someone has a couch. you have arms.</h2>
            <div className="rv" style={{ display: "grid", ["--t" as string]: "7deg", ["--d" as string]: ".08s" }}>
              <div className={`pad${mine ? " mine" : ""}`}>
                <span className="tape" />
                <p className="hand">couch. two floors.<br />no elevator. sorry.<br />$20 + a slice</p>
                <button type="button" onClick={() => setMine(true)} disabled={mine}>i got it</button>
                <span className="got" aria-live="polite">{mine ? "yours" : ""}</span>
              </div>
            </div>
          </div>
        </section>

        <section className="folks">
          <div className="rv" style={{ ["--t" as string]: "-5deg" }}>
            <figure className="big">
              <div className="win"><img src="/site/home/people.jpg" alt="Two students mid-jump off a giant wooden chair in the fall" width={694} height={900} loading="lazy" /></div>
              <figcaption className="hand">some tuesday</figcaption>
            </figure>
          </div>
          <div className="in2"><h2 className="rv">you don't have to know anyone yet.</h2></div>
        </section>

        <section className="peek">
          <Torn fill="#F6E7CC" />
          <div className="in2">
            <h2 className="rv">look once. then go.</h2>
            <div className="ph rv" style={{ ["--d" as string]: ".1s" }}><img src="/site/home/app.jpg" alt="An event open in the rally app" width={780} height={1160} loading="lazy" /></div>
          </div>
        </section>

        <section className="wave wall">
          <Torn fill="#E6D2BB" />
          <div className="in2">
            <h2 className="rv">it starts at RPI and NYU.</h2>
            <p className="rv" style={{ ["--d" as string]: ".1s" }}>spring 2027. you're hearing about it early.</p>
            <Stamp />
          </div>
        </section>

        <section className="come">
          <Torn fill="#faf6ee" />
          <div className="in2">
            <h2 className="rv">see you out there.</h2>
            <form className="rv" onSubmit={(e) => { e.preventDefault(); router.push(`/join${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ""}` as never); }}>
              <input type="email" aria-label="Your school email" placeholder="you@school.edu" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" />
              <button className="btn" type="submit">save me a spot</button>
            </form>
            <a className="ig" href="https://www.instagram.com/rally.universe/" target="_blank" rel="noopener">or just watch us figure it out</a>
          </div>
        </section>
      </main>

      <footer className="end">
        <div className="in2">
          <nav aria-label="More"><Go to="/about">about</Go><Go to="/for-orgs">for clubs</Go><Go to="/for-businesses">for businesses</Go><Go to="/schools">schools</Go><Go to="/safety">safety</Go><Go to="/privacy">privacy</Go><Go to="/terms">terms</Go><a href={`mailto:${CONTACT}`}>{CONTACT}</a></nav>
          <small>© {new Date().getFullYear()} {COMPANY}, {ADDRESS.join(", ")}</small>
        </div>
      </footer>
    </div>
  );
}
