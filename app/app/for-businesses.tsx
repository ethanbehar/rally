// The public page for local businesses (rewritten Dec 22 from the local business playbook): the class-spots offer,
// what it costs, how a night runs, and a form that reaches the rally team. Cafés and food spots are still free
// listings and deals; they're the short section at the end.
import { useState } from "react";
import { SitePage } from "@/components/Site";
import { Go } from "@/components/site/SiteChrome";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fx } from "@/lib/theme";

const DEAL: [string, string][] = [
  ["your normal price", "$25"],
  ["what a student pays on rally", "$20"],
  ["rally keeps (25%)", "$5"],
  ["you get, per student", "$15"],
];
const HOW: [string, string][] = [
  ["pick your quiet classes", "tuesday and thursday at 7, say. not the saturday that already sells out."],
  ["set how many student spots", "five a class is a good start. you can change it, or skip a week, any time."],
  ["students book and pay in the app", "they pay up front. nobody reserves and then doesn't show: you're paid for a no-show too."],
  ["check them in at the door", "open your page on rallyu.app on any phone, and tick names or type the code on their ticket. nothing to download."],
  ["unsold spots come back to you", "12 hours before class, any student spot we didn't fill is yours to sell as usual."],
  ["we send you your share", "$15 of every $20, with a running total on your page."],
];
const RULES = [
  "the student price is only sold on rally, to verified students, for their first visit to you.",
  "walk-ins pay your normal price. the student spots are a separate block.",
  "a student who comes back on their own pays you full price. that's the point.",
];
const CSS = `
.bz1 { display: grid; gap: 54px; }
.bz1 p { margin-top: 20px; font-size: 19px; line-height: 1.45; max-width: 36ch; }
.slip { justify-self: center; width: min(330px, 92%); padding: 26px 22px 30px; background: #fffdf6; box-shadow: 0 14px 30px rgba(60,38,18,.2); rotate: -2deg;
  clip-path: polygon(0 0, 100% 0, 100% 97%, 96% 100%, 92% 97%, 88% 100%, 84% 97%, 80% 100%, 76% 97%, 72% 100%, 68% 97%, 64% 100%, 60% 97%, 56% 100%, 52% 97%, 48% 100%, 44% 97%, 40% 100%, 36% 97%, 32% 100%, 28% 97%, 24% 100%, 20% 97%, 16% 100%, 12% 97%, 8% 100%, 4% 97%, 0 100%); }
.slip > b { display: block; font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 27px; letter-spacing: -.03em; padding-bottom: 12px; border-bottom: 2px dashed rgba(78,58,46,.4); }
.slip table { width: 100%; border-collapse: collapse; font-size: 16.5px; font-variant-numeric: tabular-nums; } .slip td { padding: 11px 0; border-bottom: 1px solid #eadfce; } .slip td + td { text-align: right; font-weight: 700; padding-left: 14px; }
.slip tr:last-child td { border: 0; font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 20px; }
.slip em { display: block; text-align: center; font-style: normal; font-size: 23px; color: #722C47; padding: 6px 0 8px; }
.how { list-style: none; counter-reset: n; margin: 26px 0 0; padding: 0; } .how li { counter-increment: n; position: relative; padding: 18px 0 20px 54px; border-top: 1px solid #dccdb9; font-size: 17.5px; line-height: 1.45; }
.how li::before { content: counter(n); position: absolute; left: 0; top: 10px; font-family: RallyHand, cursive; font-size: 40px; line-height: 1; color: #722C47; }
.how b { display: block; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 20px; line-height: 1.25; } .how span { color: #6b5d55; }
.rul { list-style: none; margin: 26px 0 0; padding: 0; display: grid; gap: 14px; } .rul li { font-size: 19px; line-height: 1.4; padding-left: 18px; border-left: 4px solid #D89D3F; max-width: 46ch; }
.bzf { margin-top: 26px; display: grid; gap: 16px; } .bzf label { display: grid; gap: 7px; font-size: 15px; font-family: Figtree_700Bold, Figtree, sans-serif; } .bzf .two { display: grid; gap: 16px; }
@media (min-width: 860px) { .bz1 { grid-template-columns: 1fr 1.2fr; align-items: center; } .how { columns: 2; column-gap: 60px; } .how li { break-inside: avoid; } .bzf .two { grid-template-columns: 1fr 1fr; } }
`;

export default function ForBusinesses() {
  const [v, setV] = useState({ business: "", name: "", email: "", phone: "", kind: "", near: "", note: "" });
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [err, setErr] = useState("");
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(""); setState("busy");
    try { await api.businessLead(v); setState("sent"); } catch (x) { setErr(friendlyError(x)); setState("idle"); }
  };
  return (
    <SitePage title="fill your empty class spots with students" says="tuesday at 7 is half empty." tone="wheat"
      lead="give us those spots. we'll fill them with students who've never been, at a student price. you only get people who booked and paid."
      desc="Give rally the open spots in one quiet class a week. We fill them with students who've never been, at a student price. No ad spend.">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <section className="bz1">
        <div className="slip rv" style={{ ["--t" as string]: "6deg" }}>
          <b>one student</b>
          <table><tbody>{DEAL.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}</tbody></table>
          <em className="hand">thank you, come again</em>
        </div>
        <div>
          <h2 className="big">the class is running anyway.</h2>
          <p>one more person in it costs you almost nothing. the first night is free: see who turns up before we take anything.</p>
        </div>
      </section>
      <section style={{ marginTop: 76 }}>
        <h2 className="big">how it runs</h2>
        <ol className="how">{HOW.map(([t, b]) => <li key={t}><b>{t}</b><span>{b}</span></li>)}</ol>
      </section>
      <section style={{ marginTop: 76 }}>
        <h2 className="big">three rules</h2>
        <ul className="rul">{RULES.map((r) => <li key={r}>{r}</li>)}</ul>
      </section>
      <section style={{ maxWidth: 600, marginTop: 76 }} id="start">
        <h2 className="big">start with one class</h2>
        {state === "sent" ? (
          <p style={{ marginTop: 16, fontSize: 18 }}><b>got it.</b> <span style={{ color: fx.inkMid }}>someone from rally will write to {v.email} within a couple of days to set a time to come by.</span></p>
        ) : (
          <form onSubmit={send} className="bzf">
            <label>your business<input required maxLength={80} value={v.business} onChange={set("business")} className="field" /></label>
            <div className="two">
              <label>your name<input required maxLength={80} value={v.name} onChange={set("name")} className="field" /></label>
              <label>what you teach<input maxLength={40} placeholder="pilates, boxing, cooking" value={v.kind} onChange={set("kind")} className="field" /></label>
            </div>
            <div className="two">
              <label>email<input required type="email" maxLength={120} value={v.email} onChange={set("email")} className="field" /></label>
              <label>phone<input type="tel" maxLength={30} value={v.phone} onChange={set("phone")} className="field" /></label>
            </div>
            <label>which campus are you near<input maxLength={80} placeholder="RPI, in Troy" value={v.near} onChange={set("near")} className="field" /></label>
            <label>anything else<textarea maxLength={600} rows={3} value={v.note} onChange={set("note")} className="field" /></label>
            {err ? <p role="alert" style={{ fontSize: 15, color: fx.pinkInk }}>{err}</p> : null}
            <p style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
              <button className="btn" type="submit" disabled={state === "busy"}>{state === "busy" ? "sending…" : "send it"}</button>
              <a className="t" href="mailto:hello@rallyu.app?subject=Class%20spots%20on%20rally">or email hello@rallyu.app</a>
            </p>
          </form>
        )}
      </section>
      <section style={{ maxWidth: 680, marginTop: 80 }}>
        <h2 style={{ fontSize: 38, maxWidth: "16ch" }}>a café, a food spot, somewhere to study?</h2>
        <p style={{ marginTop: 12, fontSize: 18, color: fx.inkMid }}>listings and student deals are free. email <a className="t" href="mailto:hello@rallyu.app?subject=A%20student%20deal%20on%20rally">hello@rallyu.app</a> with your place and the deal ("15% off any bagel"), and it goes on the campus tab and the map.</p>
        <p style={{ marginTop: 18 }}><Go to="/schools" className="t">schools on rally</Go></p>
      </section>
    </SitePage>
  );
}
