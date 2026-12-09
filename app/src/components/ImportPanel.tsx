// Add many events at once, as the Rally account: paste rows copied from a spreadsheet, or the text of a calendar
// (.ics) file. Nothing here uses AI: it reads columns. Rows it can't read are shown, not guessed at.
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Button, Card, Row, T, useToast } from "./ui";

export type Draft = { title: string; starts_at: string | null; ends_at: string | null; place: string | null; details: string | null; link: string | null; why?: string };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "12/14", "12/14/26", "2026-12-14", "dec 14", "monday dec 14" → a day. A date with no year is the next one coming. */
export function readDay(raw: string, now = new Date()): Date | null {
  const s = raw.trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/,/g, " ");
  let y: number | null = null, m: number | null = null, d: number | null = null;
  let r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (r) { y = +r[1]; m = +r[2] - 1; d = +r[3]; }
  else if ((r = s.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/))) { m = +r[1] - 1; d = +r[2]; y = r[3] ? (+r[3] < 100 ? 2000 + +r[3] : +r[3]) : null; }
  else {
    const mi = MONTHS.findIndex((k) => new RegExp(`\\b${k}[a-z]*\\b`).test(s));
    const dm = s.match(/\b(\d{1,2})\b(?!\s*(?::|am|pm))/);
    const ym = s.match(/\b(20\d{2})\b/);
    if (mi >= 0 && dm) { m = mi; d = +dm[1]; y = ym ? +ym[1] : null; }
  }
  if (m === null || d === null || m < 0 || m > 11 || d < 1 || d > 31) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let out = new Date(y ?? now.getFullYear(), m, d);
  if (y === null && out.getTime() < today.getTime() - 864e5) out = new Date(now.getFullYear() + 1, m, d);
  return out.getMonth() === m ? out : null;
}
/** "7pm", "7:30 pm", "19:00", "noon" → minutes after midnight. */
export function readTime(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s.includes("noon")) return 720;
  if (s.includes("midnight")) return 0;
  const r = s.match(/(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/);
  if (!r) return null;
  let h = +r[1]; const mm = r[2] ? +r[2] : 0; const ap = r[3]?.[0];
  if (h > 24 || mm > 59) return null;
  if (ap === "p" && h < 12) h += 12;
  if (ap === "a" && h === 12) h = 0;
  if (!ap && !r[2] && h >= 1 && h <= 7) h += 12;   // a bare "7" for an event is the evening
  return h * 60 + mm;
}

function splitRow(line: string): string[] {
  if (line.includes("\t")) return line.split("\t").map((x) => x.trim());
  const out: string[] = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (ch === "," && !q) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const icsDate = (v: string): string | null => {
  const r = v.match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!r) return null;
  const [y, mo, d, h, mi] = [+r[1], +r[2] - 1, +r[3], r[4] ? +r[4] : 12, r[5] ? +r[5] : 0];
  return (r[7] ? new Date(Date.UTC(y, mo, d, h, mi)) : new Date(y, mo, d, h, mi)).toISOString();
};
function readIcs(text: string): Draft[] {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const out: Draft[] = []; let cur: Record<string, string> | null = null;
  for (const l of lines) {
    if (l.startsWith("BEGIN:VEVENT")) cur = {};
    else if (l.startsWith("END:VEVENT") && cur) {
      const un = (v?: string) => (v ?? "").replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1").trim() || null;
      const starts = cur.DTSTART ? icsDate(cur.DTSTART) : null;
      out.push({ title: un(cur.SUMMARY) ?? "", starts_at: starts, ends_at: cur.DTEND ? icsDate(cur.DTEND) : null, place: un(cur.LOCATION), details: un(cur.DESCRIPTION), link: un(cur.URL), why: !un(cur.SUMMARY) ? "no title" : !starts ? "no start time" : undefined });
      cur = null;
    } else if (cur) { const i = l.indexOf(":"); if (i > 0) cur[l.slice(0, i).split(";")[0].toUpperCase()] = l.slice(i + 1); }
  }
  return out;
}

/** Rows of: title, date, start, end, place, details, link. A header row is skipped. */
export function readRows(text: string, now = new Date()): Draft[] {
  if (/BEGIN:VCALENDAR|BEGIN:VEVENT/.test(text)) return readIcs(text);
  const out: Draft[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [title = "", date = "", start = "", end = "", place = "", details = "", link = ""] = splitRow(line);
    if (/^(title|event|name)$/i.test(title) && /date|day|when/i.test(date)) continue;
    const day = readDay(date, now), t0 = readTime(start), t1 = readTime(end);
    const at = (min: number) => new Date(day!.getFullYear(), day!.getMonth(), day!.getDate(), Math.floor(min / 60), min % 60);
    const starts = day && t0 !== null ? at(t0) : null;
    let ends = day && t0 !== null && t1 !== null ? at(t1) : null;
    if (starts && ends && ends <= starts) ends = new Date(ends.getTime() + 864e5);   // ends after midnight
    const url = /^https?:\/\//i.test(link) ? link : /^[\w-]+(\.[\w-]+)+\//.test(link) || /^[\w-]+\.(com|org|edu|net|io|co)\b/i.test(link) ? "https://" + link : null;
    out.push({ title: title.slice(0, 80), starts_at: starts?.toISOString() ?? null, ends_at: ends?.toISOString() ?? null, place: place || null, details: details || null, link: url,
      why: title.length < 2 ? "no title" : !day ? `can't read the date "${date}"` : t0 === null ? `can't read the time "${start}"` : starts!.getTime() < now.getTime() - 3600e3 ? "already happened" : undefined });
  }
  return out;
}

const EXAMPLE = "Open mic night\t12/14\t7pm\t9pm\tMcNeil Room\tsign up at the door\nWinter market\tdec 16\t11:00 am\t3 pm\tUnion patio\thandmade gifts from student clubs\thttps://example.edu/market";

export function ImportPanel() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [skip, setSkip] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const rows = useMemo(() => readRows(text), [text]);
  const good = rows.map((r, i) => ({ r, i })).filter(({ r, i }) => !r.why && !skip[i]);
  const when = (iso: string) => new Date(iso).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase();

  const post = async () => {
    setBusy(true);
    let n = 0;
    try {
      const org = await api.rallyOrg();
      const school = (await api.mySchool()).id;
      for (const { r } of good) {
        await api.createEvent({ title: r.title, starts_at: r.starts_at!, ends_at: r.ends_at, location_name: r.place, description: r.details, link: r.link, org_id: org, school_id: school } as never);
        n += 1;
      }
      setDone(n); setText(""); setSkip({});
      qc.invalidateQueries({ queryKey: ["feed"] }); qc.invalidateQueries({ queryKey: ["myOrgs"] });
      toast(`${n} ${n === 1 ? "event" : "events"} posted as rally`);
    } catch (e) { toast(`${n} posted, then: ${friendlyError(e)}`); }
    setBusy(false);
  };

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 8 }}>
        <T size={15} weight="black">add events in bulk</T>
        <T size={13} color={c.muted2}>paste rows from a spreadsheet, one event per row, with the columns in this order. they're posted by the rally account at this school.</T>
        <View style={{ padding: 10, borderRadius: rad.sm, backgroundColor: c.soft }}><T size={12.5} weight="bold" asis>title · date · start · end · place · details · link</T></View>
        <T size={12.5} color={c.muted2}>only title, date and start are needed. a calendar file works too: open the .ics file as text and paste all of it.</T>
        <TextInput maxFontSizeMultiplier={1.3} value={text} onChangeText={(v) => { setText(v); setDone(null); }} multiline placeholder={EXAMPLE.replace(/\t/g, "   ")} placeholderTextColor={c.ph} autoCapitalize="none" autoCorrect={false}
          style={{ minHeight: 140, maxHeight: 260, padding: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, backgroundColor: c.card, color: c.ink, fontSize: 14, fontFamily: fonts.body, textAlignVertical: "top" }} />
        {!text ? <Pressable hitSlop={8} onPress={() => setText(EXAMPLE)}><T size={12.5} weight="bold" color={c.muted2}>try it with two sample rows</T></Pressable> : null}
      </Card>
      {done ? <T size={13.5} weight="bold">{done} posted. they're on the feed and the map now.</T> : null}
      {rows.length ? (
        <Card style={{ gap: 10 }}>
          <T size={13} weight="black" color={c.muted2}>{good.length} ready{rows.length - good.length ? ` · ${rows.length - good.length} left out` : ""}</T>
          {rows.map((r, i) => {
            const off = !!r.why || !!skip[i];
            return (
              <Pressable key={i} disabled={!!r.why} accessibilityRole="checkbox" accessibilityState={{ checked: !off }} onPress={() => setSkip({ ...skip, [i]: !skip[i] })} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start", opacity: off ? 0.55 : 1 }}>
                <View style={{ width: 22, height: 22, marginTop: 1, borderRadius: 6, borderWidth: 1.5, borderColor: off ? c.edge : c.ink, backgroundColor: off ? "transparent" : c.ink, alignItems: "center", justifyContent: "center" }}>{off ? null : <Icon name="check" size={13} color={c.bg} stroke={3} />}</View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={14.5} weight="bold" asis lines={1}>{r.title || "(no title)"}</T>
                  {r.why ? <T size={12.5} weight="bold" color={c.roseInk} asis>{r.why}</T>
                    : <T size={12.5} color={c.muted2} asis lines={2}>{when(r.starts_at!)}{r.ends_at ? " to " + new Date(r.ends_at).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(/\s*([ap]m)/, "$1") : ""}{r.place ? " · " + r.place : ""}{r.link ? " · has a link" : ""}</T>}
                </View>
              </Pressable>
            );
          })}
          <Row gap={8}>
            <Button small kind="outline" label="clear" style={{ flex: 1 }} onPress={() => { setText(""); setSkip({}); }} />
            <Button small icon="check" label={busy ? "posting…" : `post ${good.length} as rally`} disabled={busy || !good.length} style={{ flex: 2 }} onPress={post} />
          </Row>
        </Card>
      ) : null}
    </View>
  );
}
