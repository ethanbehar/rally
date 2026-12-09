import { SitePage } from "@/components/Site";
import { Go } from "@/components/site/SiteChrome";

import { fx } from "@/lib/theme";
const HOW: [string, string][] = [
  ["tell us your offer", "email hello@rallyu.app with your business, the deal (\"15% off any bagel\", \"free fries with a burger\"), and when it runs. a sentence is enough."],
  ["we put it in the app", "it shows on the deals card on the campus tab, on the map near you, and in the deals list students browse."],
  ["students show it at the counter", "they open the deal in rally and show their screen. only verified students at that school can see it."],
];
const WHAT: [string, string][] = [
  ["deals", "a standing student discount, or one for a week. new deals get a \"new\" tag at the top of the list."],
  ["events", "trivia night, a pop-up, an open mic. events from local spots show on the campus feed next to club events."],
  ["paid tasks", "need flyers handed out or help at a busy weekend? post a paid task and students nearby can pick it up."],
];

export default function ForBusinesses() {
  return (
    <SitePage title="rally for local businesses" lead="the students down the street, in one app they already open every day. tell them about your deals and events.">
      <section style={{ maxWidth: 680 }}>
        <h2 style={{ fontSize: 34 }}>how a deal goes up</h2>
        <ol style={{ marginTop: 16, paddingLeft: 22, display: "grid", gap: 14, fontSize: 18 }}>
          {HOW.map(([t, b]) => <li key={t}><b>{t}</b><br /><span style={{ color: fx.inkMid }}>{b}</span></li>)}
        </ol>
      </section>
      <section style={{ maxWidth: 680, marginTop: 48 }}>
        <h2 style={{ fontSize: 34 }}>what you can post</h2>
        <ul style={{ marginTop: 16, listStyle: "none", padding: 0, display: "grid", gap: 14, fontSize: 18 }}>
          {WHAT.map(([t, b]) => <li key={t}><b>{t}</b><br /><span style={{ color: fx.inkMid }}>{b}</span></li>)}
        </ul>
      </section>
      <section style={{ maxWidth: 680, marginTop: 48 }}>
        <h2 style={{ fontSize: 34 }}>where we are</h2>
        <p style={{ marginTop: 12, fontSize: 18, color: fx.inkMid }}>rally is live at RPI in Troy, with more campuses opening as students ask for it. if you're near a campus we're not at yet, write anyway and we'll let you know when it opens.</p>
        <p style={{ marginTop: 22, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
          <a className="btn" href="mailto:hello@rallyu.app?subject=A%20student%20deal%20on%20rally">send us your deal</a>
          <Go to="/schools" className="t">schools on rally</Go>
        </p>
      </section>
    </SitePage>
  );
}
