// Small formatting helpers. UI copy is lowercase; names keep their capitals.
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function clock(d: Date): string {
  const h = d.getHours();
  const m = d.getMinutes();
  return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`;
}

/** The short way people text it (Dec 20): "tmrw", "tues", "thurs", not the whole word. */
const SHORT_DAYS = ["sun", "mon", "tues", "wed", "thurs", "fri", "sat"];
/** "tonight 7pm", "tmrw 10am", "fri 8pm", "sat, dec 12" */
export function when(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  // rounded, not floored: across a clock change a day is 23 or 25 hours long
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - day0) / 864e5);
  if (diff === 0) return (d.getHours() >= 17 ? "tonight " : "today ") + clock(d);
  if (diff === 1) return "tmrw " + clock(d);
  // this week: the weekday people plan by, with the date as a backup ("thu, dec 24 · 7pm"), so nobody has to work
  // out which thursday. never "next thursday": people disagree about which one that is (Dec 22)
  if (diff > 1 && diff < 7) return `${SHORT_DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()} · ${clock(d)}`;
  if (diff === -1) return "yesterday";
  // a week or more out, the weekday alone would read as this week's: say the date, then the time
  if (diff >= 7) return `${DAYS[d.getDay()].slice(0, 3)}, ${MONTHS[d.getMonth()]} ${d.getDate()} · ${clock(d)}`;
  // in the past: the date, never a bare weekday (that would sound like the one coming up)
  return `${DAYS[d.getDay()].slice(0, 3)}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** for a sentence: "just now", "5m ago", "dec 20" */
export const agoSaid = (iso: string) => { const a = ago(iso); return a === "now" ? "just now" : /^\d+[mhd]$/.test(a) ? `${a} ago` : a; };
export function ago(iso: string, now = new Date()): string {
  const s = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return Math.floor(s / 60) + "m";
  if (s < 86400) return Math.floor(s / 3600) + "h";
  if (s < 604800) return Math.floor(s / 86400) + "d";
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function initials(name: string): string {
  const stop = new Set(["of", "the", "and", "at", "for", "a", "an", "&"]);
  const w = String(name ?? "").trim().split(/\s+/).filter((x) => x && !stop.has(x.toLowerCase()));
  if (!w.length) return "?";
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
}

/** What people call each club here ("UPAC"), for the ones whose officers set it. Read once when the app opens. */
const shorts = new Map<string, string>();
export const setShorts = (list: { name: string; short: string }[]) => { shorts.clear(); for (const x of list) shorts.set(x.name, x.short); };
export const shortOf = (name?: string | null) => shorts.get(String(name ?? "")) ?? null;
/** a club's name where there isn't room for a long one */
export const tight = (name: string) => (name.length > 22 ? shortOf(name) ?? name : name);
/** The letters a club goes by, for when it has no logo. Its real initials, all of them (ASA, UPAC), since that's what people call it:
 *  small words skipped, four at most. Letters it gives itself win: "Women's Club Basketball (WCBB)", "WRPI", "RPI TV". */
export function clubInitials(name: string): string {
  const called = shortOf(name); if (called && called.length <= 5) return called.toUpperCase();
  const n = String(name ?? "").trim(), given = /\(([A-Z]{2,5})\)/.exec(n)?.[1]; if (given) return given;
  const w = n.replace(/\([^)]*\)/g, " ").split(/[\s/&+-]+/).map((x) => x.replace(/[^\p{L}\p{N}]/gu, "")).filter((x) => x && !/^(of|the|and|at|for|a|an|in|on|to)$/i.test(x));
  if (!w.length) return initials(n);
  const caps = (x: string) => /^[A-Z]{2,5}$/.test(x);
  if (w.length === 1) return caps(w[0]) ? w[0] : w[0].slice(0, 2).toUpperCase();
  if (w.length === 2 && w.every(caps) && w.join("").length <= 5) return w.join("");
  return w.slice(0, 4).map((x) => x[0]).join("").toUpperCase();
}

export const firstName = (n?: string | null) => (n || "").split(" ")[0];
/** Does this search find this thing? Built on how people actually look things up (Dec 22): half a name ("ski"),
 *  words in any order ("club ski"), the letters a club goes by ("upac" finds "Union Programs & Activities Committee"),
 *  and without caring about punctuation or accents. Every word typed has to be found somewhere. */
export function finds(query: string, name: string, ...more: (string | null | undefined)[]) {
  const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
  const q = norm(query);
  if (!q) return true;
  const called = shortOf(name); if (called && norm(called).startsWith(q)) return true;
  const hay = norm([name, ...more].filter(Boolean).join(" "));
  // the letters with and without the small words: "sotw" and "sw" both find "Students of the World"
  const all = norm(name).split(" ").filter(Boolean), big = all.filter((w) => w !== "and" && w !== "of" && w !== "the");
  if (!q.includes(" ") && q.length >= 2 && [all, big].some((ws) => ws.map((w) => w[0]).join("").startsWith(q))) return true;
  return q.split(" ").every((w) => hay.includes(w));
}
/** What to call someone in a list of people (a chat, a plan): their first name, with a last initial only when someone
 *  else in that list shares it ("Maya K."), and the whole name if even that matches. One rule everywhere (Dec 22). */
export function nameAmong(p: { id?: string; full_name: string }, people: { id?: string; full_name: string }[]) {
  const f = firstName(p.full_name), ini = (n: string) => (n.split(" ").slice(-1)[0]?.[0] ?? "").toUpperCase();
  const same = people.filter((o) => o.id !== p.id && firstName(o.full_name) === f);
  if (!same.length || p.full_name.split(" ").length < 2) return f;
  return same.some((o) => ini(o.full_name) === ini(p.full_name)) ? p.full_name : `${f} ${ini(p.full_name)}.`;
}
/** "Alex Park" → "Alex P." : how a person is credited where everyone at school can see it. */
export const shortName = (n?: string | null) => { const p = (n || "").trim().split(/\s+/).filter(Boolean); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0].toUpperCase()}` : p[0] ?? ""; };

/** "Maya + 12 others saved" style proof line from friend names and a total. */
export function proofLine(friendNames: string[], total: number, verb: string): string {
  if (!total) return "";
  const f = friendNames.slice(0, 2).map(firstName);
  const rest = total - f.length;
  if (!f.length) return `${total} ${verb}`;
  return `${f.join(", ")}${rest > 0 ? ` + ${rest} other${rest === 1 ? "" : "s"}` : ""} ${verb}`;
}

/** What to call an org by its type: "org" is the umbrella, the type picks the everyday word. */
export function orgWord(o?: { kind?: string | null; category?: string | null } | null): "club" | "chapter" | "office" | "group" | "org" {
  if (!o) return "org";
  if (o.kind === "greek") return "chapter";
  if (o.kind === "official") return "office";
  if (o.kind === "club") return o.category === "interest" || o.category === "social" ? "group" : "club";
  return "org";
}

/** Move-out swap is seasonal: it shows from six weeks before move-out (mid april) and move-in (mid august) until each ends. */
export function swapSoon(now = new Date()): boolean {
  const y = now.getFullYear(), t = now.getTime(), D = 864e5;
  // spring move-out and fall move-in (from six weeks before), plus the end of fall semester: December grads, study
  // abroad and spring sublets move out over winter break too (Dec 11: Ethan missed the button in December)
  const wins: [number, number][] = [[new Date(y, 3, 20).getTime() - 42 * D, new Date(y, 4, 15, 23, 59).getTime()], [new Date(y, 7, 15).getTime() - 42 * D, new Date(y, 8, 10, 23, 59).getTime()],
    [new Date(y, 10, 15).getTime(), new Date(y, 11, 31, 23, 59).getTime()], [new Date(y, 0, 1).getTime(), new Date(y, 0, 25, 23, 59).getTime()]];
  return wins.some(([a, b]) => t >= a && t <= b);
}

/** A count that fits a small button: 999, 1.2k, 12k, 1.2m. */
export const shortCount = (n: number) =>
  n < 1000 ? String(n) : n < 10_000 ? `${(Math.floor(n / 100) / 10).toString()}k` : n < 1_000_000 ? `${Math.floor(n / 1000)}k` : `${Math.floor(n / 100_000) / 10}m`;

/** how a channel's name reads. every org starts with one chat (stored as "general"); it shows as "main chat" so it's clearly the place to talk, not one channel among many */
export const chanName = (n?: string | null) => (!n || n === "general" ? "main chat" : n);

/** about how long something takes, short: "~30m", "~1h 30m", "~2h" */
export const aboutMins = (m: number) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return "~" + (h ? `${h}h${r ? ` ${r}m` : ""}` : `${r}m`); };
