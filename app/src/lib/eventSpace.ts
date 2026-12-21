// The plain-text side of an event's sections: hosts type a section as lines (one thing per line), and this turns the
// lines into what's stored and back. Kept apart from the screen so it can be tested.
//   schedule:  "7pm · DJ Sam · main stage"      (time first, then what, then where if you like)
//   links / checklist:  "survey | https://…"    (the link is optional on a checklist)
//   contacts:  "Maya R · trip lead · 518-555-0101"
export type Row = { at: string; what: string; where?: string };
export type Item = { label: string; url?: string; role?: string; phone?: string; keep?: boolean };

/** "7", "7pm", "7:30 pm", "19:15", "noon" → "HH:MM", or null when it isn't a time */
export function parseTime(s: string): string | null {
  const t = s.trim().toLowerCase();
  if (t === "noon") return "12:00";
  if (t === "midnight") return "00:00";
  const m = t.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/);
  if (!m) return null;
  let h = Number(m[1]); const min = Number(m[2] ?? 0); const ap = m[3]?.[0];
  if (h > 23 || min > 59) return null;
  if (ap === "p" && h < 12) h += 12;
  if (ap === "a" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
export const showTime = (at: string) => { const [h, m] = at.split(":").map(Number); return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`; };

const parts = (line: string) => line.split(/\s*[·|,\t]\s*|\s+-\s+/).map((x) => x.trim()).filter(Boolean);

export function parseSchedule(text: string): Row[] {
  const rows: Row[] = [];
  for (const line of text.split("\n")) {
    const p = parts(line); if (!p.length) continue;
    let at = parseTime(p[0]), rest = p.slice(1);
    // "7pm DJ Sam" with no separator: the time is the first word
    if (!at) { const m = line.trim().match(/^(\S+(?:\s?(?:am|pm))?)\s+(.+)$/i); const t = m ? parseTime(m[1]) : null; if (t && m) { at = t; rest = parts(m[2]); } }
    if (!at || !rest.length) continue;
    rows.push({ at, what: rest[0].slice(0, 80), ...(rest[1] ? { where: rest.slice(1).join(" · ").slice(0, 60) } : null) });
  }
  return rows.sort((a, b) => a.at.localeCompare(b.at)).slice(0, 40);
}
export const scheduleText = (rows: Row[] = []) => rows.map((r) => [showTime(r.at), r.what, r.where].filter(Boolean).join(" · ")).join("\n");

const URL = /^(https?:\/\/|www\.)\S+$/i;
const YEARLY = /^(yearly|once a year|every year|annual)$/i;
/** how a yearly form is remembered across an org's events: its name, tidied */
export const formKey = (label: string) => label.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 80);
const link = (u: string) => (/^https?:\/\//i.test(u) ? u : "https://" + u);
export function parseItems(text: string, kind: "links" | "checklist" | "contacts"): Item[] {
  const out: Item[] = [];
  for (const line of text.split("\n")) {
    const raw = line.split(/\s*[|·\t]\s*/).map((x) => x.trim()).filter(Boolean);
    if (!raw.length) continue;
    if (kind === "contacts") {
      const phone = raw.find((x) => /^[+()\d][\d\s().-]{6,}$/.test(x));
      const rest = raw.filter((x) => x !== phone);
      if (!rest.length) continue;
      out.push({ label: rest[0].slice(0, 60), ...(rest[1] ? { role: rest[1].slice(0, 40) } : null), ...(phone ? { phone } : null) });
    } else {
      const url = raw.find((x) => URL.test(x));
      // "… | yearly" (or "once a year") on a checklist: a form you only do once a year for this org
      const yearly = kind === "checklist" ? raw.find((x) => YEARLY.test(x)) : undefined;
      if (yearly) raw.splice(raw.indexOf(yearly), 1);
      const label = raw.filter((x) => x !== url)[0] ?? (url ? url.replace(/^(https?:\/\/)?(www\.)?/i, "").split("/")[0] : "");
      if (!label || (kind === "links" && !url)) continue;
      out.push({ label: label.slice(0, 80), ...(url ? { url: link(url) } : null), ...(yearly ? { keep: true } : null) });
    }
  }
  return out.slice(0, 40);
}
export const itemsText = (items: Item[] = []) => items.map((i) => [i.label, i.role, i.phone, i.url, i.keep ? "yearly" : null].filter(Boolean).join(" · ")).join("\n");

/** a poll typed as lines: the question first, then one choice per line (2 to 6) */
export function parsePoll(text: string): { question: string; options: string[] } {
  const lines = text.split("\n").map((x) => x.trim()).filter(Boolean);
  return { question: (lines[0] ?? "").slice(0, 140), options: lines.slice(1, 7).map((x) => x.replace(/^[-•*]\s*/, "").slice(0, 60)) };
}
export const pollText = (q?: string, options: string[] = []) => [q, ...options].filter(Boolean).join("\n");

/** Which row of a schedule is on right now: the last one that has started, on the event's own day. -1 = none yet. */
export function nowIndex(rows: Row[], eventStart: Date, now = new Date()): number {
  if (now.toDateString() !== eventStart.toDateString()) return -1;
  const cur = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  let at = -1;
  rows.forEach((r, i) => { if (r.at <= cur) at = i; });
  return at;
}
