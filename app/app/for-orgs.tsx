import { SitePage } from "@/components/Site";
import { Flyer, Ticket } from "@/components/site/motion";
import { Go } from "@/components/site/SiteChrome";

// For the people who actually run a club: the year as it goes, and the plain list of what helps at each point.
const YEAR: { when: string; line: string; items: [string, string][] }[] = [
  { when: "september", line: "ninety names on a clipboard.", items: [
    ["members", "approve requests, invite people, give officers titles."],
    ["flyers", "pick a look and it fills in your event. print it with a QR code on it."],
    ["announcements", "they reach members in the app, not a chat nobody opens."],
  ] },
  { when: "the night of", line: "who's at the door?", items: [
    ["events", "post once. it reaches your members and the whole campus. cap the room if you need to."],
    ["sign-ups", "waitlists fill themselves when someone drops, and members can bring guests."],
    ["check-in", "hold up a 4-digit code. attendance keeps itself, every time."],
  ] },
  { when: "march", line: "somebody has to be treasurer.", items: [
    ["dues", "set what's owed and mark who has paid."],
    ["elections", "open a position, let people run, count secret ballots."],
    ["campus news", "ask to post for the whole school. a campus mod approves it."],
  ] },
  { when: "may", line: "you graduate. the club doesn't.", items: [
    ["the binder", "notes only officers see, so next year's board isn't starting from nothing."],
    ["handoff", "pass on the titles and everything stays where it was."],
    ["rush", "for Greek life: interest sign-ups only officers see, invitations, bids and bid day."],
  ] },
];
const CSS = `
.yr { padding: 34px 0 48px; border-top: 2px solid var(--ink); }
.yr .w { font-family: RallyHand, cursive; font-size: 32px; line-height: 1; color: #722C47; display: inline-block; rotate: -2deg; }
.rs .yr h2 { font-size: clamp(42px, 12vw, 88px); max-width: 11.5ch; margin: 10px 0 28px; }
.yr dl { margin: 0; display: grid; gap: 18px; }
.yr dt { font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 19px; }
.yr dd { margin: 2px 0 0; font-size: 17.5px; line-height: 1.45; color: #6b5d55; max-width: 44ch; }
.start { background: #566A7C; color: #fffdf6; padding: 34px 24px 32px; rotate: -1deg; box-shadow: 0 14px 30px rgba(60,38,18,.2); }
.rs .start h2 { font-size: clamp(38px, 10vw, 68px); }
.start p { margin-top: 16px; font-size: 18.5px; max-width: 42ch; }
@media (min-width: 860px) { .yr { display: grid; grid-template-columns: minmax(0, 6fr) minmax(0, 5fr); gap: 0 60px; padding: 48px 0 70px; } .yr .w { grid-column: 1 / -1; justify-self: start; } .rs .yr h2 { margin-bottom: 0; } .start { padding: 56px 56px 52px; } }
`;

export default function ForOrgs() {
  return (
    <SitePage title="rally for clubs" says="run the club. not the group chat." lead="for clubs, teams, chapters and campus offices. it's free." tone="denim"
      desc="Events, sign-ups with waitlists, check-in, dues, elections and flyers for student organizations. Free for every club."
      pins={[
        { at: { left: "10%", bottom: "5%", width: "min(38%, 215px)" }, r: -7, dx: -60, dy: 20, dr: -16, body: <Flyer name="pottery" /> },
        { at: { right: "2%", bottom: "10%", width: "min(41%, 230px)" }, r: 5, dx: 70, dy: -40, dr: 14, body: <Flyer name="photo" tape="b" /> },
        { at: { left: "33%", bottom: "4%" }, r: -4, dx: 10, dy: 90, dr: -10, body: <Ticket title="you're in" no="4417">off the waitlist<br />seat 38 of 38</Ticket> },
      ]}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {YEAR.map((y) => (
        <section key={y.when} className="yr">
          <span className="w">{y.when}</span>
          <h2 className="rv">{y.line}</h2>
          <dl>{y.items.map(([t, b]) => <div key={t}><dt>{t}</dt><dd>{b}</dd></div>)}</dl>
        </section>
      ))}
      <section className="start">
        <h2>start tonight.</h2>
        <p>sign in with your school email and choose "start an org" on the campus tab. a person looks at new clubs before they appear, usually within a day.</p>
        <div className="go2"><Go to="/sign-in" className="btn paper">start your club</Go></div>
      </section>
    </SitePage>
  );
}
