// What you get when you make a page on rally, for the three kinds of people who do: a club, someone who makes things, and
// someone who offers a service. The covers are the real ones, drawn by the same code as the pages themselves.
import { View } from "react-native";
import { Cover } from "@/components/Cover";
import { SitePage } from "@/components/Site";
import { Go } from "@/components/site/SiteChrome";
import type { OrgPage } from "@/lib/api";

const page = (vibe: string, photo: string, style?: object) => ({ vibe, tone: 0, banner_path: photo, sections: [], ...(style ? { style } : null) }) as unknown as OrgPage;
const KINDS: { id: string; who: string; line: string; name: string; said: string; look: OrgPage; has: [string, string][]; go: [string, string] }[] = [
  { id: "clubs", who: "for clubs", line: "a website, minus the website.", name: "climbing club", said: "tuesdays, 7 pm, the wall", look: page("varsity", "/demo/peoples.jpg"),
    has: [["it keeps itself up to date", "your events, officers and photos from the night are already there."], ["join, pay dues, apply", "buttons that do it, not a form from 2019."], ["the board can change, the page stays", "next year's officers pick up where you left off."]], go: ["start your club's page", "/sign-in"] },
  { id: "creators", who: "for djs, bands, photographers", line: "one link for everything you make.", name: "dj maya", said: "house, late", look: page("poster", "/demo/concert.jpg"),
    has: [["play it right there", "soundcloud, spotify and youtube play on your page."], ["your dates, open or taken", "people ask to book the night they want."], ["shows fill in by themselves", "post one and it's on your page, and on campus."]], go: ["make your page", "/sign-in"] },
  { id: "services", who: "for haircuts, tutoring, headshots", line: "booked, without the back and forth.", name: "cuts by sam", said: "$25, in your dorm or mine", look: page("quiet", "/demo/leaves.jpg"),
    has: [["a price and a time", "they pick what they want and when you're free."], ["paid through rally", "you get the money when it's done."], ["reviews from people you've met", "only someone who booked you can leave one."]], go: ["offer something", "/sign-in"] },
];
const CSS = `
.how { display: grid; gap: 14px; padding: 10px 0 46px; margin: 0; list-style: none; }
.how li { display: flex; gap: 14px; align-items: baseline; font-size: 20px; line-height: 1.35; }
.how b { font-family: RallyHand, cursive; font-weight: 400; font-size: 34px; line-height: 1; color: #722C47; min-width: 26px; }
.kind { padding: 40px 0 54px; border-top: 2px solid var(--ink); scroll-margin-top: 20px; }
.kind .w { font-family: RallyHand, cursive; font-size: 30px; line-height: 1; color: #722C47; display: inline-block; rotate: -2deg; }
.rs .kind h2 { font-size: clamp(38px, 10.5vw, 76px); max-width: 11ch; margin: 10px 0 24px; }
.kind .shot { border-radius: 14px; overflow: hidden; background: #fffdf6; box-shadow: 0 22px 50px rgba(60,38,18,.24); margin-bottom: 26px; }
.kind .bar { height: 30px; display: flex; align-items: center; gap: 6px; padding: 0 12px; background: #efe7d9; font-size: 13px; color: #6b5d55; }
.kind .bar i { width: 8px; height: 8px; border-radius: 50%; background: #d3c5b6; }
.kind .bar span { margin-left: 8px; }
.kind dl { margin: 0 0 24px; display: grid; gap: 16px; }
.kind dt { font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 19px; }
.kind dd { margin: 2px 0 0; font-size: 17px; line-height: 1.45; color: #6b5d55; max-width: 42ch; }
@media (min-width: 860px) { .how { grid-template-columns: repeat(3, 1fr); } .kind { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 0 56px; align-items: center; } .kind .shot { margin: 0; } .kind:nth-of-type(even) .shot { order: -1; } }
`;
export default function YourPage() {
  return (
    <SitePage title="your page on rally" says="your own page. ten minutes." lead="for clubs, for people who make things, and for people who are good at something. it's free." tone="wheat"
      desc="Make a page for your club, your music, your photography or your side business on campus. Pick a look, press anything to change it, publish. Free for students.">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <ol className="how"><li><b>1</b>pick a look. they're made for you already.</li><li><b>2</b>press anything on it to change it.</li><li><b>3</b>publish, and put the link in your bio.</li></ol>
      {KINDS.map((k) => (
        <section key={k.id} id={k.id} className="kind">
          <div><span className="w">{k.who}</span><h2 className="rv">{k.line}</h2><dl>{k.has.map(([t, b]) => <div key={t}><dt>{t}</dt><dd>{b}</dd></div>)}</dl><Go to={k.go[1]} className="btn">{k.go[0]}</Go></div>
          <div className="shot" aria-hidden><div className="bar"><i /><i /><i /><span>rallyu.app/{k.name.replace(/\s+/g, "-")}</span></div><View style={{ height: 440 }}><Cover page={k.look} name={k.name} line={k.said} height={440} /></View></div>
        </section>
      ))}
    </SitePage>
  );
}
