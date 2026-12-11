import { pol } from "@/lib/frost";
// An org's weekly hours: the standing times something is open (tuning hours, pool hours, the darkroom), not events to
// say you're going to. Two kinds: the same every week (a week can be off), or changing week to week (officers set each
// week, or say there are none). On the org page with "open now"; officers manage them here; they're in members' week.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "./Icon";
import { ActionList, Button, Field, Row, Segmented, Sheet, T, useToast } from "./ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const LETTER = ["s", "m", "t", "w", "t", "f", "s"];
const toMin = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + (m || 0); };
/** "19:00" → "7pm", "19:30" → "7:30pm" */
export const hm12 = (hm: string) => { const t = toMin(hm), h = Math.floor(t / 60), m = t % 60; return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`; };
/** "7–9pm", "11am–1pm" */
export const span = (a: string, b: string) => { const x = hm12(a), y = hm12(b); return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -2)}–${y}` : `${x}–${y}`; };
/** "tue & thu", "mon–fri", "every day" */
export const daysText = (ds: number[]) => {
  const d = [...ds].sort((a, b) => a - b);
  if (d.length === 7) return "every day";
  if (d.length >= 3 && d.every((x, i) => i === 0 || x === d[i - 1] + 1)) return `${DAYS[d[0]]}–${DAYS[d[d.length - 1]]}`;
  return d.map((x) => DAYS[x]).join(" & ").replace(/ & (?=.* & )/g, ", ");
};
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const nyNow = (at = new Date()) => new Date(at.toLocaleString("en-US", { timeZone: "America/New_York" }));
/** the monday of the week `plus` weeks from now, as yyyy-mm-dd */
export const weekOf = (plus = 0) => { const d = nyNow(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + plus * 7); return ymd(d); };
const weekFor = (h: api.OrgHours, plus: number) => (h.weeks ?? []).find((w) => w.week_of === weekOf(plus));
const dayName = (iso: string) => DAYS[new Date(iso + "T12:00:00").getDay()];
const timesText = (w: api.HoursWeek) => w.times.map((t) => `${dayName(t.date)} ${span(t.starts, t.ends)}`).join(", ");

/** Open right now (east coast time is the school's time). A window that ends before it starts runs past midnight. */
export function openNow(h: api.OrgHours, at = new Date()): boolean {
  const ny = nyNow(at), now = ny.getHours() * 60 + ny.getMinutes(), d = ny.getDay();
  const inside = (s: string, e: string, today: boolean, yesterday: boolean) => { const a = toMin(s), b = toMin(e); return b > a ? today && now >= a && now < b : (today && now >= a) || (yesterday && now < b); };
  if (h.kind === "varies") { const today = ymd(ny), y = new Date(ny); y.setDate(y.getDate() - 1); const yd = ymd(y); return (h.weeks ?? []).some((w) => w.times.some((t) => inside(t.starts, t.ends, t.date === today, t.date === yd))); }
  if (!h.days || !h.starts || !h.ends || weekFor(h, 0)?.none) return false;
  return inside(h.starts, h.ends, h.days.includes(d), h.days.includes((d + 6) % 7));
}
/** The line under the name: the pattern, or this week's times. */
export function lineFor(h: api.OrgHours): string {
  if (h.kind === "weekly") return `${h.days ? daysText(h.days) : ""} · ${h.starts && h.ends ? span(h.starts, h.ends) : ""}${weekFor(h, 0)?.none ? " · not this week" : ""}`;
  const w = weekFor(h, 0);
  return !w ? "this week isn't set yet" : w.none ? "none this week" : `this week: ${timesText(w)}`;
}
const readTime = (raw: string): string | null => {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s.includes("noon")) return "12:00";
  const r = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(a|p)?/); if (!r) return null;
  let h = +r[1]; const m = r[2] ? +r[2] : 0;
  if (h > 23 || m > 59) return null;
  if (r[3] === "p" && h < 12) h += 12; if (r[3] === "a" && h === 12) h = 0;
  if (!r[3] && !r[2] && h >= 1 && h <= 7) h += 12;   // a bare "7" is the evening
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

type Form = { id?: string; title: string; kind: "weekly" | "varies"; days: number[]; starts: string; ends: string; place: string; note: string };
type WeekForm = { h: api.OrgHours; plus: 0 | 1; rows: { day: number; starts: string; ends: string }[] };

export function OrgHoursSection({ orgId, canEdit, label = "every week", onColor }: { orgId: string; canEdit: boolean; /** "" when a page block gives it its own heading */ label?: string; onColor?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["orgHours", orgId], queryFn: () => api.orgHours(orgId) });
  const [form, setForm] = useState<Form | null>(null);
  const [menu, setMenu] = useState<api.OrgHours | null>(null);
  const [wk, setWk] = useState<WeekForm | null>(null);
  const list = q.data ?? [];
  if (!list.length && !canEdit) return null;
  const again = () => { qc.invalidateQueries({ queryKey: ["orgHours", orgId] }); qc.invalidateQueries({ queryKey: ["myOrgHours"] }); qc.invalidateQueries({ queryKey: ["myWeek"] }); };
  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); again(); toast(ok); } catch (er) { toast(friendlyError(er)); } };
  const save = async () => {
    const f = form!;
    if (f.title.trim().length < 2) { toast("name them · e.g. tuning hours"); return; }
    let s: string | null = null, e: string | null = null;
    if (f.kind === "weekly") {
      s = readTime(f.starts); e = readTime(f.ends);
      if (!f.days.length) { toast("pick at least one day"); return; }
      if (!s || !e) { toast("say when · e.g. 7pm to 9pm"); return; }
    }
    try {
      await api.orgHoursSave(orgId, { id: f.id, title: f.title.trim(), kind: f.kind, ...(f.kind === "weekly" ? { days: f.days, starts: s!, ends: e! } : {}), place: f.place.trim() || null, note: f.note.trim() || null });
      setForm(null); again(); toast(f.kind === "varies" ? "added · now set this week's times" : f.id ? "changed · members were told" : "added · members were told");
    } catch (er) { toast(friendlyError(er)); }
  };
  const saveWeek = async (none: boolean) => {
    const w = wk!, mon = new Date(weekOf(w.plus) + "T12:00:00");
    const times = none ? [] : w.rows.map((r) => { const s = readTime(r.starts), e = readTime(r.ends); const d = new Date(mon); d.setDate(d.getDate() + ((r.day + 6) % 7)); return s && e ? { date: ymd(d), starts: s, ends: e } : null; });
    if (times.some((t) => !t)) { toast("each line needs a from and a to · e.g. 7pm, 9pm"); return; }
    if (!none && !times.length) { toast("add a time, or say there are none"); return; }
    setWk(null);
    await act(() => api.orgHoursWeek(w.h.id, weekOf(w.plus), times as { date: string; starts: string; ends: string }[]), none ? "none that week · members were told" : "set · members were told");
  };
  const edit = (h: api.OrgHours) => setForm({ id: h.id, title: h.title, kind: h.kind, days: h.days ?? [], starts: h.starts ? hm12(h.starts) : "", ends: h.ends ? hm12(h.ends) : "", place: h.place ?? "", note: h.note ?? "" });
  const setWeek = (h: api.OrgHours, plus: 0 | 1) => { const cur = weekFor(h, plus); setWk({ h, plus, rows: cur && !cur.none ? cur.times.map((t) => ({ day: new Date(t.date + "T12:00:00").getDay(), starts: hm12(t.starts), ends: hm12(t.ends) })) : [{ day: 2, starts: "", ends: "" }] }); };
  return (
    <View style={{ gap: 8 }}>
      <Row><T size={13} weight="black" color={onColor ? "rgba(255,253,246,0.8)" : c.muted2} style={{ flex: 1 }}>{label}</T>{canEdit ? <T size={12.5} weight="bold" color={c.muted2} onPress={() => setForm({ title: "", kind: "weekly", days: [], starts: "", ends: "", place: "", note: "" })}>add hours</T> : null}</Row>
      {list.map((h) => { const open = openNow(h); const next = h.kind === "varies" ? weekFor(h, 1) : null; return (
        <Pressable key={h.id} disabled={!canEdit} onPress={() => setMenu(h)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card })}>
          <View style={{ width: 36, height: 36, borderRadius: rad.sm, ...pol(c, open ? c.sage : c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="clock" size={16} color={open ? c.sageInk : c.ink} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row gap={6}><T size={15} weight="black" asis lines={1} style={{ flexShrink: 1 }}>{h.title}</T>{open ? <View style={{ paddingHorizontal: 7, height: 19, borderRadius: 6, backgroundColor: c.sage, justifyContent: "center" }}><T size={10.5} weight="black" color={c.sageInk}>open now</T></View> : null}</Row>
            <T size={12.5} color={c.muted2} asis lines={2}>{lineFor(h)}{h.place ? " · " + h.place : ""}</T>
            {next ? <T size={12.5} color={c.muted2} asis lines={2}>next week: {next.none ? "none" : timesText(next)}</T> : null}
            {h.note ? <T size={12.5} color={c.muted2} asis lines={2}>{h.note}</T> : null}
          </View>
          {canEdit ? <Icon name="more" size={15} color={c.muted} /> : null}
        </Pressable>
      ); })}
      {!list.length ? <T size={13} color={c.muted2}>tuning hours, pool hours, an open studio: set them once, or week by week, and members see them in their week</T> : null}

      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.title}>
        {menu ? <ActionList items={[
          ...(menu.kind === "varies" ? [
            { label: weekFor(menu, 0) ? "change this week's times" : "set this week's times", icon: "cal" as const, onPress: () => { const h = menu; setMenu(null); setWeek(h, 0); } },
            { label: weekFor(menu, 1) ? "change next week's times" : "set next week's times", icon: "cal" as const, onPress: () => { const h = menu; setMenu(null); setWeek(h, 1); } },
          ] : [
            weekFor(menu, 0)?.none
              ? { label: "back on this week", icon: "check" as const, onPress: () => { const h = menu; setMenu(null); void act(() => api.orgHoursWeek(h.id, weekOf(0), [], false), "back on this week"); } }
              : { label: "none this week", icon: "close" as const, onPress: () => { const h = menu; setMenu(null); void act(() => api.orgHoursWeek(h.id, weekOf(0), [], true), "off this week · members were told"); } },
            weekFor(menu, 1)?.none
              ? { label: "back on next week", icon: "check" as const, onPress: () => { const h = menu; setMenu(null); void act(() => api.orgHoursWeek(h.id, weekOf(1), [], false), "back on next week"); } }
              : { label: "none next week", icon: "close" as const, onPress: () => { const h = menu; setMenu(null); void act(() => api.orgHoursWeek(h.id, weekOf(1), [], true), "off next week · members were told"); } },
          ]),
          { label: "edit", icon: "edit" as const, onPress: () => { const h = menu; setMenu(null); edit(h); } },
          { label: "take them off", icon: "trash" as const, danger: true, onPress: () => { const h = menu; setMenu(null); void act(() => api.orgHoursDelete(h.id), "taken off"); } },
        ]} /> : null}
      </Sheet>

      <Sheet open={!!wk} onClose={() => setWk(null)} title={wk ? `${wk.plus ? "next" : "this"} week's ${wk.h.title}` : ""} sub={wk ? `the week of ${new Date(weekOf(wk.plus) + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase()} · members are told when you save` : undefined}>
        {wk ? (
          <>
            {wk.rows.map((r, i) => (
              <View key={i} style={{ gap: 6, padding: 10, borderRadius: rad.md, backgroundColor: c.soft }}>
                <Row gap={4}>
                  {LETTER.map((l, d) => (
                    <Pressable key={d} accessibilityRole="radio" accessibilityState={{ selected: r.day === d }} accessibilityLabel={DAYS[d]} onPress={() => setWk({ ...wk, rows: wk.rows.map((x, j) => (j === i ? { ...x, day: d } : x)) })}
                      style={{ flex: 1, height: 34, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: r.day === d ? c.ink : c.card }}><T size={13} weight="black" color={r.day === d ? c.bg : c.ink}>{l}</T></Pressable>
                  ))}
                </Row>
                <Row gap={8}>
                  <View style={{ flex: 1 }}><Field value={r.starts} onChangeText={(v) => setWk({ ...wk, rows: wk.rows.map((x, j) => (j === i ? { ...x, starts: v } : x)) })} placeholder="from · 7pm" autoCapitalize="none" /></View>
                  <View style={{ flex: 1 }}><Field value={r.ends} onChangeText={(v) => setWk({ ...wk, rows: wk.rows.map((x, j) => (j === i ? { ...x, ends: v } : x)) })} placeholder="to · 9pm" autoCapitalize="none" /></View>
                  {wk.rows.length > 1 ? <Pressable accessibilityLabel="Remove this time" hitSlop={8} onPress={() => setWk({ ...wk, rows: wk.rows.filter((_, j) => j !== i) })} style={{ justifyContent: "center", paddingHorizontal: 4 }}><Icon name="close" size={13} color={c.muted2} /></Pressable> : null}
                </Row>
              </View>
            ))}
            {wk.rows.length < 14 ? <T size={13} weight="bold" color={c.muted2} onPress={() => setWk({ ...wk, rows: [...wk.rows, { day: (wk.rows[wk.rows.length - 1]?.day ?? 1) % 7, starts: "", ends: "" }] })}>add another time</T> : null}
            <Button label="save the week" onPress={() => saveWeek(false)} />
            <Button kind="soft" label={`no ${wk.h.title} that week`} asis onPress={() => saveWeek(true)} />
          </>
        ) : null}
      </Sheet>

      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? "change the hours" : "weekly hours"} sub="the times something's open. members see them in their week, and hear when you add or change them.">
        {form ? (
          <>
            <Field value={form.title} onChangeText={(v) => setForm({ ...form, title: v.slice(0, 40) })} placeholder="what · e.g. tuning hours" />
            <Segmented options={[["weekly", "same every week"], ["varies", "changes week to week"]]} value={form.kind} onChange={(k) => setForm({ ...form, kind: k })} />
            {form.kind === "weekly" ? (
              <>
                <Row gap={6}>
                  {LETTER.map((l, i) => { const on = form.days.includes(i); return (
                    <Pressable key={i} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={DAYS[i]} onPress={() => setForm({ ...form, days: on ? form.days.filter((d) => d !== i) : [...form.days, i] })}
                      style={{ flex: 1, height: 40, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, on ? c.ink : c.soft)}}><T size={14} weight="black" color={on ? c.bg : c.ink}>{l}</T></Pressable>
                  ); })}
                </Row>
                <Row gap={8}>
                  <View style={{ flex: 1 }}><Field value={form.starts} onChangeText={(v) => setForm({ ...form, starts: v })} placeholder="from · 7pm" autoCapitalize="none" /></View>
                  <View style={{ flex: 1 }}><Field value={form.ends} onChangeText={(v) => setForm({ ...form, ends: v })} placeholder="to · 9pm" autoCapitalize="none" /></View>
                </Row>
                <T size={12.5} color={c.muted2}>a week with none? mark it from the hours once they're up.</T>
              </>
            ) : <T size={12.5} color={c.muted2}>you'll set each week's days and times (or say there are none). on sunday evening you get a reminder if the coming week isn't set.</T>}
            <Field value={form.place} onChangeText={(v) => setForm({ ...form, place: v.slice(0, 80) })} placeholder="where · e.g. the ski shed, behind the Armory" />
            <Field value={form.note} onChangeText={(v) => setForm({ ...form, note: v.slice(0, 140) })} placeholder="anything to know · optional" />
            <Button label={form.id ? "save" : "add the hours"} onPress={save} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
