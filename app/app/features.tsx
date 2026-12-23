import { SitePage } from "@/components/Site";
import { Flyer, Tag } from "@/components/site/motion";
import { Go } from "@/components/site/SiteChrome";

// What rally does, told as an ordinary week instead of a list of features. The big line is what happened; the small one
// is the plain fact of what the app does, so nothing here is only a mood.
const WEEK: [string, string, string][] = [
  ["mon", "free bagels. DCC lobby. 9am.", "every public event at your school is in one feed, with which of your friends saved it."],
  ["tue", "they moved the room. you already knew.", "save an event and you hear from the host when something changes."],
  ["wed", "someone needs a couch carried. $20.", "post a paid task or pick one up. the money is held until the poster says it's done."],
  ["thu", "four numbers on the whiteboard. you're checked in.", "join your clubs, get their updates, and tap in a code at the door. no sign-in sheet."],
  ["fri", "maya's at the union. \"coming.\"", "friends who share their spot show up on a map. sharing is off until you turn it on, and you pick who sees you."],
  ["sat", "one seat left on the ski bus.", "trips and sign-ups with a waitlist. if someone drops, the next person is in."],
  ["sun", "everybody votes on one photo.", "students send in pictures of the week. the winner sits at the top of the app for the whole school."],
];
const CSS = `
.wk { list-style: none; margin: 0; padding: 0; }
.wk li { position: relative; padding: 30px 0 34px; border-top: 2px solid var(--ink); }
.wk .d { font-family: RallyHand, cursive; font-size: 34px; line-height: 1; color: #722C47; display: inline-block; rotate: -4deg; }
.rs .wk h2 { font-size: clamp(38px, 10.6vw, 84px); max-width: 12ch; margin: 10px 0 16px; }
.wk p { font-size: 18px; line-height: 1.45; max-width: 36ch; color: #6b5d55; }
.also { font-size: 20px; line-height: 1.5; max-width: 40ch; }
@media (min-width: 860px) { .wk li { display: grid; grid-template-columns: 130px minmax(0, 1fr) 300px; gap: 24px; align-items: end; padding: 40px 0 44px; } .wk .d { align-self: start; font-size: 44px; } .rs .wk h2 { margin: 0; } }
`;

export default function Features() {
  return (
    <SitePage title="what rally does" says="a week, roughly." lead="one app for what's on, who's going and what needs doing." tone="wheat"
      desc="The campus feed, clubs, sign-ups, paid tasks, a friends map and student deals, in one app for students."
      pins={[
        { at: { right: "-5%", bottom: "4%", width: "min(46%, 250px)" }, r: 7, dx: 60, dy: -50, dr: 16, body: <Flyer name="bagels" /> },
        { at: { left: "7%", bottom: "9%", width: "min(38%, 220px)" }, r: -6, dx: -70, dy: 40, dr: -18, body: <Flyer name="trivia" tape="b" /> },
        { at: { left: "36%", bottom: "28%" }, r: -3, dx: 20, dy: 90, dr: 8, body: <Tag live>starts in 20 min</Tag> },
      ]}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <ol className="wk">{WEEK.map(([d, t, b]) => <li key={d}><span className="d">{d}</span><h2 className="rv">{t}</h2><p>{b}</p></li>)}</ol>
      <div style={{ borderTop: "2px solid var(--ink)", paddingTop: 40 }}>
        <p className="also">there's also student deals, group chats that don't fall apart, a map of places worth going, and a swap for everything you can't fit in the car in may.</p>
        <div className="go2"><Go to="/join" className="btn">let me in</Go><span>free for students.</span></div>
      </div>
    </SitePage>
  );
}
