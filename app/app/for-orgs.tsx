import { SitePage } from "@/components/Site";
import { Go } from "@/components/site/SiteChrome";

import { fx } from "@/lib/theme";
const RUN: [string, string][] = [
  ["events", "post once and it reaches your members and the whole campus. cap the room, take sign-ups, send updates to everyone who saved it."],
  ["sign-ups", "waitlists that fill themselves when someone drops, and guests your members bring."],
  ["check-in and attendance", "show a 4-digit code at the door and see who came, kept for every event."],
];
const PEOPLE: [string, string][] = [
  ["members and roles", "approve join requests, invite people, give officers titles."],
  ["dues", "set what's owed and mark who has paid."],
  ["elections", "open a position, let members run, count secret ballots."],
  ["notes and handoff", "an officers-only binder so next year's board knows how things run."],
  ["rush, for Greek life", "interest sign-ups only officers see, invitations, bids and bid day."],
];
const WORD: [string, string][] = [
  ["flyers in a minute", "pick a look made for your club and it fills in your event. download a printable copy with a QR code."],
  ["announcements", "reach members in the app instead of a group chat nobody reads."],
  ["campus news", "ask to post news for the whole school. a campus mod approves it."],
];

export default function ForOrgs() {
  const group = (shot: string, title: string, items: [string, string][], note: string) => (
    <section className="feat" aria-label={title}>
      <div className="frame"><img src={`/tour/${shot}.jpg`} alt="" width={585} height={1170} loading="lazy" /></div>
      <div><h2>{title}</h2><ul>{items.map(([t, b]) => <li key={t}><b>{t}</b><span>{b}</span></li>)}</ul><span className="hand">{note}</span></div>
    </section>
  );
  return (
    <SitePage wide title="rally for clubs" lead="clubs, teams, chapters and campus offices: run it from one place. free.">
      <div>
        {group("event", "run your events", RUN, "the ski club runs its whole season here")}
        {group("org", "run your club", PEOPLE, "the treasurer will thank you")}
        <section className="feat" aria-label="get the word out">
          <div className="frame" style={{ borderWidth: 0, borderRadius: 4, background: "transparent", boxShadow: "0 14px 30px rgba(60,38,18,0.24)", transform: "rotate(-3deg)" }}><img src="/site/flyer-jam.jpg" alt="A flyer made with rally's flyer maker" width={540} height={675} loading="lazy" style={{ borderRadius: 0 }} /></div>
          <div><h2>get the word out</h2><ul>{WORD.map(([t, b]) => <li key={t}><b>{t}</b><span>{b}</span></li>)}</ul><span className="hand">this flyer took about a minute</span></div>
        </section>
        <section style={{ maxWidth: 640 }}>
          <h2 style={{ fontSize: 40 }}>how to start</h2>
          <p style={{ marginTop: 14, fontSize: 18, color: fx.inkMid }}>sign in with your school email and choose "start an org" on the campus tab. new clubs are reviewed before they appear, usually within a day. it's free for every student organization.</p>
          <p style={{ marginTop: 24 }}><Go to="/sign-in" className="btn">start your club</Go></p>
        </section>
      </div>
    </SitePage>
  );
}
