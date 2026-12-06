import { SitePage } from "@/components/Site";
import { Go } from "@/components/site/SiteChrome";

// each group of features beside the real screen it lives on
const GROUPS: { shot: string; title: string; note: string; items: [string, string][] }[] = [
  { shot: "home", title: "what's happening", note: "the feed knows which ones your friends saved", items: [
    ["the campus feed", "every public event at your school, with the friends who saved it."],
    ["updates from hosts", "save an event and you hear about room changes and cancellations right away."],
    ["several dates, one post", "a season of ski trips or a run of shows: pick your dates and sign up for each."],
    ["check-in at the door", "hosts show a 4-digit code and you tap it in. no sign-in sheet."],
    ["photo of the week", "students vote on the photo that sits at the top of the app."],
  ] },
  { shot: "map", title: "your people", note: "location is off until you turn it on", items: [
    ["the friends map", "see which friends are out, and tell them you're coming in one tap."],
    ["chats that stay organized", "messages, groups, a space for your class year and a channel for every club."],
    ["your week", "add your classes once so friends can see when you're free."],
  ] },
  { shot: "org", title: "your clubs", note: "officers: see the clubs page", items: [
    ["join, or get updates", "every club at your school, with its events and announcements in one place."],
    ["sign-ups and trips", "sign up, bring a guest, get a spot off the waitlist when someone drops."],
    ["campus news", "approved clubs and offices post news for the whole school."],
  ] },
  { shot: "deals", title: "around town", note: "Troy, filled in by students", items: [
    ["places worth going", "parks, cafés, food and things to do near campus, with what students actually do there."],
    ["student deals", "discounts at local spots. show your Rally card at the counter."],
    ["paid tasks", "need help moving a couch? post it. the money is held until you confirm it's done."],
    ["move-out swap", "sell what you're not taking home, or find what someone else left behind."],
  ] },
];

export default function Features() {
  return (
    <SitePage wide title="what rally does" lead="the flyer wall, the club group chats and the campus map, in one app.">
      <div>
        {GROUPS.map((g) => (
          <section key={g.title} className="feat" aria-labelledby={g.shot}>
            <div className="frame"><img src={`/tour/${g.shot}.jpg`} alt={`Rally screen: ${g.title}`} width={585} height={1170} loading="lazy" /></div>
            <div>
              <h2 id={g.shot}>{g.title}</h2>
              <ul>{g.items.map(([t, b]) => <li key={t}><b>{t}</b><span>{b}</span></li>)}</ul>
              <span className="hand">{g.note}</span>
            </div>
          </section>
        ))}
        <p style={{ fontSize: 19 }}>rally is free for students. <Go to="/join" className="btn" label="Get Rally">get rally</Go></p>
      </div>
    </SitePage>
  );
}
