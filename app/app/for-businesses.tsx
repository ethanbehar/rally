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
const box: React.CSSProperties = { height: 48, padding: "0 14px", borderRadius: 12, border: `1px solid #E5C9C2`, background: "#FFFDF6", fontSize: 16, fontFamily: "inherit", color: fx.ink, width: "100%", boxSizing: "border-box" };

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
    <SitePage title="fill your empty class spots with students" lead="give rally the open spots in one quiet class a week. we fill them with students who've never been, at a student price. no ad spend, and you're only sent students who book and pay.">
      <section style={{ maxWidth: 680 }}>
        <h2 style={{ fontSize: 34 }}>the deal</h2>
        <table style={{ marginTop: 16, width: "100%", maxWidth: 460, borderCollapse: "collapse", fontSize: 18 }}>
          <tbody>
            {DEAL.map(([a, b], i) => (
              <tr key={a} style={{ borderTop: i ? `1px solid #E5C9C2` : undefined }}>
                <td style={{ padding: "10px 0", color: i === 3 ? fx.ink : fx.inkMid, fontWeight: i === 3 ? 700 : 400 }}>{a}</td>
                <td style={{ padding: "10px 0", textAlign: "right", fontWeight: 700 }}>{b}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ marginTop: 14, fontSize: 18, color: fx.inkMid }}>one more person in a class that's already running costs you almost nothing. the first night is free: see who turns up before we take anything.</p>
      </section>
      <section style={{ maxWidth: 680, marginTop: 48 }}>
        <h2 style={{ fontSize: 34 }}>how it runs</h2>
        <ol style={{ marginTop: 16, paddingLeft: 22, display: "grid", gap: 14, fontSize: 18 }}>
          {HOW.map(([t, b]) => <li key={t}><b>{t}</b><br /><span style={{ color: fx.inkMid }}>{b}</span></li>)}
        </ol>
      </section>
      <section style={{ maxWidth: 680, marginTop: 48 }}>
        <h2 style={{ fontSize: 34 }}>the three rules</h2>
        <ul style={{ marginTop: 16, paddingLeft: 22, display: "grid", gap: 10, fontSize: 18, color: fx.inkMid }}>
          {RULES.map((r) => <li key={r}>{r}</li>)}
        </ul>
      </section>
      <section style={{ maxWidth: 560, marginTop: 48 }} id="start">
        <h2 style={{ fontSize: 34 }}>start with one class</h2>
        {state === "sent" ? (
          <p style={{ marginTop: 16, fontSize: 18 }}><b>got it.</b> <span style={{ color: fx.inkMid }}>someone from rally will write to {v.email} within a couple of days to set a time to come by.</span></p>
        ) : (
          <form onSubmit={send} style={{ marginTop: 16, display: "grid", gap: 12 }}>
            <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 700 }}>your business<input required maxLength={80} value={v.business} onChange={set("business")} style={box} /></label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 700 }}>your name<input required maxLength={80} value={v.name} onChange={set("name")} style={box} /></label>
              <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 700 }}>what you teach<input maxLength={40} placeholder="pilates, boxing, cooking" value={v.kind} onChange={set("kind")} style={box} /></label>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 700 }}>email<input required type="email" maxLength={120} value={v.email} onChange={set("email")} style={box} /></label>
              <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 700 }}>phone<input type="tel" maxLength={30} value={v.phone} onChange={set("phone")} style={box} /></label>
            </div>
            <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 700 }}>which campus are you near<input maxLength={80} placeholder="RPI, in Troy" value={v.near} onChange={set("near")} style={box} /></label>
            <label style={{ display: "grid", gap: 6, fontSize: 14, fontWeight: 700 }}>anything else<textarea maxLength={600} rows={3} value={v.note} onChange={set("note")} style={{ ...box, height: "auto", padding: "12px 14px", resize: "vertical" }} /></label>
            {err ? <p role="alert" style={{ fontSize: 15, color: fx.pinkInk }}>{err}</p> : null}
            <p style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
              <button className="btn" type="submit" disabled={state === "busy"}>{state === "busy" ? "sending…" : "send it"}</button>
              <a className="t" href="mailto:hello@rallyu.app?subject=Class%20spots%20on%20rally">or email hello@rallyu.app</a>
            </p>
          </form>
        )}
      </section>
      <section style={{ maxWidth: 680, marginTop: 56 }}>
        <h2 style={{ fontSize: 28 }}>a café, a food spot, somewhere to study?</h2>
        <p style={{ marginTop: 12, fontSize: 18, color: fx.inkMid }}>listings and student deals are free. email <a className="t" href="mailto:hello@rallyu.app?subject=A%20student%20deal%20on%20rally">hello@rallyu.app</a> with your place and the deal ("15% off any bagel"), and it goes on the campus tab and the map.</p>
        <p style={{ marginTop: 18 }}><Go to="/schools" className="t">schools on rally</Go></p>
      </section>
    </SitePage>
  );
}
