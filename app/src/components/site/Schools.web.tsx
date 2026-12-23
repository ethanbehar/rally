import { schoolKey } from "@/lib/schoolKey";
import { PageHead } from "./PageHead";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Rise } from "./motion.web";
import { SiteShell, Go } from "./SiteChrome.web";
import * as api from "@/lib/api";

import { fx } from "@/lib/theme";
const since = (d: string) => new Date(d).toLocaleDateString("en", { month: "long", year: "numeric" }).toLowerCase();
const shortOf = (n: string) => n.replace(/^(the )?university of /i, "").replace(/ (university|college|institute of technology)$/i, "");

/** Every school on Rally, and the schools whose lists are filling up. */
export default function Schools() {
  const [d, setD] = useState<api.Communities | null>(null);
  const [email, setEmail] = useState("");
  useEffect(() => { api.publicCommunities().then(setD).catch(() => {}); }, []);
  const open = d?.open ?? [];
  return (
    <>
      <PageHead title="Schools on rally" desc="Every campus on rally, and the schools that are next." path="/schools" />
      <SiteShell tone="ox" head={<header className="pagehead small"><h1><Rise>one campus at a time.</Rise></h1><p>{d ? `${open.length} ${open.length === 1 ? "campus" : "campuses"} open${d.waiting.length ? `, and ${d.waiting.length} more ${d.waiting.length === 1 ? "school" : "schools"} with students on the list` : ""}.` : "every campus on rally, and the ones that are next."}</p></header>}>
        <div className="wrap" style={{ paddingTop: 64, paddingBottom: 100 }}>
          <h2 className="big" style={{ marginBottom: 24 }}>open now</h2>
          <ul className="slist">
            {!d ? <li><span className="nm">loading</span></li> : open.map((s) => (
              <li key={s.short}>
                <b>{s.short}</b>
                <span className="nm">{s.name}<span className="meta">{[s.city, `open since ${since(s.created_at)}`, s.people >= 25 ? `${s.people.toLocaleString()} students` : null, s.orgs >= 5 ? `${s.orgs} clubs` : null].filter(Boolean).join(" · ")}</span></span>
                <span style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}><Go to={`/clubs/${schoolKey(s.short)}`} className="st">clubs</Go><Go to={`/visit/${schoolKey(s.short)}`} className="st">what's on</Go></span>
              </li>
            ))}
          </ul>
          {d?.waiting.length ? (
            <>
              <h2 className="big" style={{ margin: "84px 0 16px" }}>coming next</h2>
              <p style={{ color: fx.inkMid, maxWidth: "52ch", marginBottom: 18 }}>these schools have students on the list. rally opens a school when enough students ask and one of them helps launch it.</p>
              <ul className="slist">
                {d.waiting.map((w) => (
                  <li key={w.key} className="w">
                    <b>{shortOf(w.name).split(/\s+/)[0]}</b>
                    <span className="nm">{w.name}<span className="meta">{w.count} {w.count === 1 ? "student" : "students"} waiting</span></span>
                    <Go to={`/join?school=${encodeURIComponent(w.key)}`} className="st">join the list</Go>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <h2 className="big" style={{ margin: "84px 0 14px" }}>yours isn't here?</h2>
          <p style={{ color: fx.inkMid, maxWidth: "52ch" }}>start your school's list with your school email. the longest lists open first.</p>
          <form style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 24, maxWidth: 560 }} onSubmit={(e) => { e.preventDefault(); router.push(`/join${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ""}` as never); }}>
            <input type="email" aria-label="Your school email" placeholder="your school email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="field" style={{ flex: "1 1 240px" }} />
            <button className="btn" type="submit">bring it to my school</button>
          </form>
        </div>
      </SiteShell>
    </>
  );
}
