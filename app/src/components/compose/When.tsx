// "when": a day from a two-week calendar (more weeks on tap) and a time on three small wheels, in a popup.
// Events lead with picking a date, since an event starting this second is rare; tasks lead with "now".
import { useEffect, useMemo, useRef, useState } from "react";
import { polished, pol, polishedInk, picked } from "@/lib/frost";
import { Animated, Easing, Platform, Pressable, ScrollView, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { tap as tick } from "@/lib/haptics";
import { Icon } from "@/components/Icon";
import { Label, useTint } from "@/components/compose/kit";
import { Sheet, T, useToast } from "@/components/ui";
import { useColors, rad } from "@/lib/theme";

const DAY = 86400e3;
const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const sameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime();
const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MON_FULL = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export const timeLabel = (d: Date) => `${d.getHours() % 12 || 12}${d.getMinutes() ? ":" + String(d.getMinutes()).padStart(2, "0") : ""}${d.getHours() < 12 ? "am" : "pm"}`;
export const dayLabel = (d: Date) => `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`;
const durText = (ms: number) => { const m = Math.round(ms / 60000); const h = Math.floor(m / 60), r = m % 60; return [h ? `${h} hr` : "", r ? `${r} min` : ""].filter(Boolean).join(" ") || "0 min"; };
const nextSlot = () => new Date(Math.ceil((Date.now() + 30 * 60000) / (15 * 60000)) * 15 * 60000);

// a control you drag (a dial, a wheel) keeps the gesture: the page behind it must not scroll with your finger
export const NO_SCROLL = { dataSet: { noscroll: "1" } } as object;
export type Hint = "tonight" | "tomorrow" | "week" | "anytime";
export type When = { at: Date | null; end?: Date | null; hint?: Hint | null };
export const HINTS: [Hint, string][] = [["tonight", "tonight"], ["tomorrow", "tomorrow"], ["week", "this week"], ["anytime", "anytime"]];

/** `rough` (tasks) adds "tonight / tomorrow / this week / anytime" for when an exact time doesn't matter. */
/** How far off a time is, in a couple of words: "in 40 min", "in 3 hours", "tomorrow", "in 2 days", "in 3 weeks". */
function howSoon(d: Date) {
  const ms = d.getTime() - Date.now(), min = Math.round(ms / 60000);
  if (min < -5) return "already started";
  if (min < 2) return "now";
  if (min < 60) return `in ${min} min`;
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime()) / 864e5);
  if (days === 0) { const h = Math.round(min / 60); return `in ${h} hour${h === 1 ? "" : "s"}`; }
  if (days === 1) return "tomorrow";
  if (days < 14) return `in ${days} days`;
  if (days < 60) return `in ${Math.round(days / 7)} weeks`;
  return `in ${Math.round(days / 30)} months`;
}

export function WhenField({ value, onChange, event, rough, suggest, note }: { value: When; onChange: (v: When) => void; event?: boolean; rough?: boolean;
  /** one-tap times worked out for this post ("same time as last time") */ suggest?: { label: string; at: Date; end?: Date | null }[];
  /** a line under the time: who's free then */ note?: string | null }) {
  const c = useColors();
  const tint = useTint();
  const [open, setOpen] = useState(false);
  const later = !!value.at;
  const w = useRef(new Animated.Value(later ? 1 : 0)).current;
  useEffect(() => { Animated.spring(w, { toValue: later ? 1 : 0, useNativeDriver: false, speed: 16, bounciness: 7 }).start(); }, [later, w]);
  const at = value.at;
  const nowBtn = (
    <Animated.View style={{ width: w.interpolate({ inputRange: [0, 1], outputRange: [96, 56] }), height: 48 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: !later && !value.hint }} onPress={() => { onChange({ at: null, end: null }); setOpen(false); }}
        style={{ flex: 1, borderRadius: rad.md, ...picked(c, !(later || value.hint)), alignItems: "center", justifyContent: "center" }}>
        <T size={later ? 13 : 15} weight="semi" color={later || value.hint ? c.ink : c.bg}>now</T>
      </Pressable>
    </Animated.View>
  );
  const sub = at ? (event && value.end ? `${timeLabel(at)}–${sameDay(at, value.end) ? timeLabel(value.end) : `${DOW[value.end.getDay()]} ${timeLabel(value.end)}`}` : timeLabel(at)) : "";
  const pickAt = () => { if (!at) onChange({ at: nextSlot(), end: null }); setOpen(true); };
  // tasks: four tiles in one row, no outlines, the picked one in the post's colour. asap / by tonight / this week are
  // deadlines; "schedule" opens the calendar and then shows the time picked. text matches the other sections' controls.
  const grid = rough ? (() => {
    const key = at ? "at" : value.hint ?? "now";
    const opts: [string, string][] = [["now", "asap"], ...HINTS.filter(([k]) => k === "tonight" || k === "week" || value.hint === k).map(([k, label]) => [k, k === "tonight" ? "by tonight" : label] as [string, string]),
      ["at", "pick"]];
    const pick = (k: string) => { tick(); if (k === "at") pickAt(); else if (k === "now") { onChange({ at: null, end: null }); setOpen(false); } else { onChange({ at: null, end: null, hint: k as Hint }); setOpen(false); } };
    const up = at ? `done at ${timeLabel(at)}, ${dayLabel(at)}` : value.hint === "tonight" ? "done anytime before midnight" : value.hint === "tomorrow" ? "done anytime before midnight tomorrow"
      : value.hint === "week" ? "done anytime in the next 7 days" : value.hint === "anytime" ? "no rush · up for two weeks" : "comes down after 3 hours";
    return (
      <View style={{ gap: 8 }}>
        {/* the same chips as the rest of the composer: soft beige, espresso when picked (they were underlined words) */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, paddingHorizontal: 4 }}>
          {opts.map(([k, label]) => {
            const on = k === key;
            return (
              <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={k === "at" ? (at ? "Change the date and time" : "Pick a date and time") : label} onPress={() => pick(k)}
                style={({ pressed }) => ({ height: 34, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: on ? c.ink : c.div, opacity: pressed ? 0.8 : 1 })}>
                <T size={13.5} weight="semi" color={on ? c.bg : c.ink} lines={1}>{k === "at" && at ? `${DOW[at.getDay()]} ${timeLabel(at)}` : k === "at" ? "pick" : label}</T>
              </Pressable>
            );
          })}
        </View>
        <T size={11} weight="body" color={c.muted}>{up}</T>
      </View>
    );
  })() : null;
  return (
    <View style={{ gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14 }}>
      {rough ? grid : event ? (
        // the same look as a task's "when": a row of tiles and one line under it saying what was picked. a task
        // picks a deadline (asap, tonight, this week, or a time); an event picks when it starts (a date, or now)
        <>
          {/* Dec 22, from Discord's event form: a small label over each box, the date and the time side by side,
              and the end on its own row. every box opens the same calendar and time popup */}
          {(() => {
            // Dec 24: two slim rows (starts · date · time, ends · date · time) with the label on the left, instead of four
            // tall boxes each with a label over it, so the place and the perks fit before you scroll
            const lbl = (t: string) => <T size={13} weight="black" color={c.muted2} style={{ width: 44 }}>{t}</T>;
            const box = (text: string, set: boolean, label: string, flex: number) => (
              <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tick(); pickAt(); }}
                style={({ pressed }) => ({ flex, height: 42, borderRadius: rad.md, backgroundColor: c.soft, paddingHorizontal: 12, justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
                <T size={15} weight={set ? "semi" : "body"} color={set ? c.ink : c.ph} lines={1}>{text}</T>
              </Pressable>
            );
            const end = value.end;
            return (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  {lbl("starts")}
                  {box(at ? dayLabel(at) : "add date", !!at, at ? "Change the date" : "Add a date", 1.5)}
                  {box(at ? timeLabel(at) : "add time", !!at, at ? "Change the time" : "Add a time", 1)}
                  {at ? null : <Pressable accessibilityRole="button" accessibilityLabel="Starting now" hitSlop={10} onPress={() => { tick(); onChange({ at: new Date(Math.round(Date.now() / 300000) * 300000), end: null }); }}><T size={13.5} weight="bold" color={c.muted2} style={{ width: 28 }}>now</T></Pressable>}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  {lbl("ends")}
                  {box(end && at && !sameDay(at, end) ? dayLabel(end) : "same day", !!end, "Change when it ends", 1.5)}
                  {box(end ? timeLabel(end) : "add end", !!end, end ? "Change the end time" : "Add an end time", 1)}
                  {/* keeps the two rows' boxes lined up while "now" is showing on the row above */}
                  {at ? null : <View style={{ width: 28 }} />}
                </View>
                {at ? <T size={12} color={c.muted2} style={{ marginLeft: 52 }}>{howSoon(at)}</T> : null}
              </View>
            );
          })()}
        </>
      ) : (
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Label icon="cal">when</Label>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {event ? null : nowBtn}
          <Animated.View style={{ width: w.interpolate({ inputRange: [0, 1], outputRange: [event ? 150 : 48, event && value.end ? 150 : 132] }), height: 48 }}>
            <Pressable accessibilityLabel={at ? "Change the date and time" : "Pick a date and time"} accessibilityState={{ selected: later }} onPress={pickAt}
              style={{ flex: 1, borderRadius: rad.md, ...polished(c), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 8, overflow: "hidden" }}>
              <Icon name="cal" size={16} color={tint?.ink ?? c.ink} />
              {at ? (
                <View style={{ minWidth: 0 }}>
                  <T size={13} weight="semi" color={tint?.ink ?? c.ink} lines={1} style={{ lineHeight: 15 }}>{dayLabel(at)}</T>
                  <T size={11} weight="semi" color={c.ink} lines={1} style={{ opacity: 0.7, lineHeight: 13 }}>{sub}</T>
                </View>
              ) : event ? <T size={14} weight="semi" color={tint?.ink ?? c.ink}>pick a date</T> : null}
            </Pressable>
          </Animated.View>
          {/* an event right this minute is the rare case: it's the small button, after the date */}
          {event ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Starting now" onPress={() => onChange({ at: new Date(Math.round(Date.now() / 300000) * 300000), end: null })}
              style={{ width: 56, height: 48, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...polished(c) }}>
              <T size={13} weight="semi">now</T>
            </Pressable>
          ) : null}
        </View>
      </View>
      )}
      {/* "same as last time" shows once the date picker is open, not as a third thing on the closed row */}
      {suggest?.length && (open || !event) ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: -2 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6, alignItems: "center" }}>
          {suggest.map((g) => {
            const on = !!at && at.getTime() === g.at.getTime();
            return (
              <Pressable key={g.label} accessibilityState={{ selected: on }} onPress={() => onChange({ at: g.at, end: g.end ?? null })}
                style={{ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, ...(on ? polishedInk(c) : polished(c)), flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Icon name="clock" size={12} color={on ? c.bg : c.muted2} /><T size={12.5} weight="semi" color={on ? c.bg : c.ink}>{g.label}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {note && at ? <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: -2 }}><Icon name="people" size={13} color={c.roseInk} /><T size={12.5} weight="semi" color={c.roseInk} style={{ flex: 1 }}>{note}</T></View> : null}
      {/* the calendar and the time, in a popup so the form underneath doesn't jump */}
      <Sheet open={open && !!at} onClose={() => setOpen(false)} title={event ? "date and time" : "schedule it"}>
        {at ? <SchedPanel value={value} onChange={onChange} event={event} onDone={() => setOpen(false)} /> : null}
      </Sheet>
    </View>
  );
}

function SchedPanel({ value, onChange, event, onDone }: { value: When; onChange: (v: When) => void; event?: boolean; onDone: () => void }) {
  const c = useColors();
  const toast = useToast();
  const at = value.at!;
  const [grid, setGrid] = useState(false);   // the month view, for a day past the next two weeks
  const [editEnd, setEditEnd] = useState(false);
  const [done, setDone] = useState(false);
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(pop, { toValue: 1, useNativeDriver: false, speed: 14, bounciness: 6 }).start(); }, [pop]);
  const today = startOfDay(new Date());
  const cur = editEnd && value.end ? value.end : at;
  const setTime = (d: Date) => {
    if (editEnd) {
      let e = d;
      if (e <= at) e = new Date(e.getTime() + DAY);
      if (e.getTime() - at.getTime() > 7 * DAY) { toast("a week max · use more than one date for longer"); return; }
      onChange({ at, end: e });
    } else {
      const shift = value.end ? value.end.getTime() - at.getTime() : 0;
      onChange({ at: d, end: value.end ? new Date(d.getTime() + shift) : null });
    }
  };
  const pickDay = (d: Date) => {
    if (editEnd) {
      const e = new Date(d); e.setHours(cur.getHours(), cur.getMinutes(), 0, 0);
      if (e <= at) { toast("pick a day on or after the start"); return; }
      if (e.getTime() - at.getTime() > 7 * DAY) { toast("a week max · use more than one date for longer"); return; }
      onChange({ at, end: e });
      return;
    }
    const n = new Date(d); n.setHours(at.getHours(), at.getMinutes(), 0, 0);
    setTime(n);
  };
  const endOn = !!(event && value.end);
  const curDay = startOfDay(cur);
  const weekStart = new Date(today.getTime() - today.getDay() * DAY);
  const tiles = Array.from({ length: 70 }, (_, i) => { const d = new Date(weekStart); d.setDate(weekStart.getDate() + i); return d; });
  // two weeks unless asked for more, or the picked day is further out
  const far = Math.floor((curDay.getTime() - weekStart.getTime()) / (7 * DAY)) + 1;
  const weeks = Math.min(10, Math.max(grid ? 6 : 2, far));
  const h = cur.getHours(), m = cur.getMinutes();
  const setHM = (hh: number, mm: number) => { const d = new Date(cur); d.setHours(hh, mm, 0, 0); setTime(d); };
  const pm = h >= 12;
  return (
    <Animated.View style={{ marginHorizontal: -12, marginTop: -8, borderRadius: rad.lg, overflow: "hidden", opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }, { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }] }}>
      {/* the day: this week and next as a calendar, the way everyone's used to reading dates. more weeks on tap */}
      <View style={{ gap: 5, paddingHorizontal: 12, paddingTop: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <T size={13} weight="semi" style={{ flex: 1 }}>{MON_FULL[tiles[0].getMonth()]}{tiles[weeks * 7 - 1].getMonth() !== tiles[0].getMonth() ? ` – ${MON_FULL[tiles[weeks * 7 - 1].getMonth()]}` : ""}</T>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setGrid(!grid)}><T size={12.5} weight="semi" color={c.muted2}>{grid ? "fewer weeks" : "more weeks"}</T></Pressable>
        </View>
        <View style={{ flexDirection: "row", gap: 5 }}>{DOW.map((d) => <T key={d} size={11} weight="semi" color={c.muted2} center style={{ flex: 1 }}>{d}</T>)}</View>
        {Array.from({ length: weeks }, (_, r) => (
          <View key={r} style={{ flexDirection: "row", gap: 5 }}>
            {tiles.slice(r * 7, r * 7 + 7).map((d) => {
              const past = d < today, isToday = sameDay(d, today);
              const isStart = sameDay(d, at), isEnd = !!(endOn && value.end && sameDay(d, value.end) && !isStart);
              const on = editEnd ? sameDay(d, cur) : isStart;
              const mark = isEnd || (endOn && isStart);
              return (
                <Pressable key={d.toISOString()} disabled={past} accessibilityLabel={dayLabel(d)} accessibilityState={{ selected: on }} onPress={() => pickDay(d)}
                  style={({ pressed }) => ({ flex: 1, height: 42, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.ink : mark ? c.dimPink : pressed ? c.press : c.card, opacity: past ? 0.3 : 1 })}>
                  <T size={15} weight="semi" color={on ? c.bg : c.ink}>{d.getDate()}</T>
                  {isToday || d.getDate() === 1 ? <T size={8} weight="semi" color={on ? c.bg : isToday ? c.roseInk : c.muted2} style={{ position: "absolute", bottom: 2 }}>{isToday ? "today" : MON[d.getMonth()]}</T> : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {event ? (
        <View style={{ marginHorizontal: 12, marginTop: 10 }}>
          <View style={{ flexDirection: "row", gap: 2, padding: 3, borderRadius: rad.md, backgroundColor: c.grey3 }}>
            <Pressable onPress={() => setEditEnd(false)} style={{ flex: 1, height: 36, borderRadius: rad.sm, backgroundColor: !editEnd ? c.card : "transparent", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}>
              <T size={13} weight="body" style={{ opacity: 0.7 }}>starts</T><T size={13} weight={!editEnd ? "semi" : "body"}>{endOn && !sameDay(at, value.end!) ? `${DOW[at.getDay()]} ${timeLabel(at)}` : timeLabel(at)}</T>
            </Pressable>
            <Pressable onPress={() => { if (!value.end) onChange({ at, end: new Date(at.getTime() + 2 * 3600e3) }); setEditEnd(true); }} style={{ flex: 1, height: 36, borderRadius: rad.sm, backgroundColor: editEnd ? c.card : "transparent", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}>
              {value.end ? (
                <>
                  <T size={13} weight="body" style={{ opacity: 0.7 }}>ends</T><T size={13} weight={editEnd ? "semi" : "body"}>{sameDay(at, value.end) ? timeLabel(value.end) : `${DOW[value.end.getDay()]} ${timeLabel(value.end)}`}</T>
                  <Pressable accessibilityLabel="Remove end time" hitSlop={6} onPress={() => { onChange({ at, end: null }); setEditEnd(false); }} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.grey3, alignItems: "center", justifyContent: "center" }}><T size={13} weight="semi">−</T></Pressable>
                </>
              ) : <T size={13} weight="body" color={c.muted2}>+ end</T>}
            </Pressable>
          </View>
        </View>
      ) : null}
      {/* the time: hour, minute (every 5) and am/pm, each one row you drag or nudge with the arrows */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingTop: 10 }}>
        <Wheel label="hour" items={HOURS} index={(h % 12 || 12) - 1} onChange={(i) => setHM(((i + 1) % 12) + (pm ? 12 : 0), m)} />
        <T size={20} weight="semi" color={c.muted2}>:</T>
        <Wheel label="minute" items={MINS} index={Math.round(m / 5) % 12} onChange={(i) => setHM(h, i * 5)} />
        <Wheel label="am or pm" items={["am", "pm"]} index={pm ? 1 : 0} loop={false} onChange={(i) => setHM((h % 12) + (i ? 12 : 0), m)} />
        {endOn ? <T size={12} weight="semi" color={c.muted2} style={{ width: 62 }} center>{durText(value.end!.getTime() - at.getTime())}</T> : null}
      </View>
      <Pressable onPress={() => {
          // a tick, then the panel folds back up the way it opened before it goes
          setDone(true);
          setTimeout(() => Animated.timing(pop, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => { setDone(false); onDone(); }), 180);
        }}
        style={{ margin: 12, height: 44, borderRadius: rad.md, ...picked(c, done), alignItems: "center", justifyContent: "center" }}>
        {done ? <Icon name="check" size={18} color={c.bg} stroke={3} /> : <T size={14} weight="semi">done</T>}
      </Pressable>
    </Animated.View>
  );
}

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINS = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

/** One column of a wheel, like a phone's time picker: it scrolls under your finger with momentum and snaps to the
 *  row in the middle band. Hours and minutes go round and round (the list is repeated, and quietly re-centred after
 *  it stops); am/pm doesn't. A tap on a row picks it too. */
function Wheel({ items, index, onChange, loop = true, label }: { items: string[]; index: number; onChange: (i: number) => void; loop?: boolean; label: string }) {
  const c = useColors();
  const ROW = 40, VIS = 5, H = ROW * VIS, PAD = ROW * 2;
  const n = items.length;
  const REP = loop ? 7 : 1, MID = loop ? 3 : 0;     // copies of the list; we live in the middle one
  const list = useMemo(() => Array.from({ length: n * REP }, (_, k) => items[k % n]), [items, n, REP]);
  const ref = useRef<import("react").ComponentRef<typeof ScrollView>>(null);
  const [y, setY] = useState((MID * n + index) * ROW);
  const yRef = useRef(y);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPicked = useRef(index);
  const touching = useRef(false);   // never settle under a finger: a pause mid-drag isn't the end of a swipe
  const toRow = (row: number, animated: boolean) => { const yy = row * ROW; ref.current?.scrollTo({ y: yy, animated }); yRef.current = yy; setY(yy); };
  // a new value from outside (the calendar, a reset) moves the wheel to it, unless it's the one already showing
  useEffect(() => { if (index !== lastPicked.current) { lastPicked.current = index; toRow(MID * n + index, true); } }, [index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(() => toRow(MID * n + index, false), 0); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = () => {
    if (touching.current) return;
    const row = Math.max(0, Math.min(list.length - 1, Math.round(yRef.current / ROW)));
    const i = row % n;
    // the browser's own snapping lines the row up on the web; nudging it again here made it land twice
    if (Platform.OS !== "web" && Math.abs(yRef.current - row * ROW) > 1) toRow(row, true);
    // back to the middle copy, so it never runs out of rows
    if (loop && Math.floor(row / n) !== MID) setTimeout(() => { if (!touching.current) toRow(MID * n + i, false); }, 260);
    if (i !== lastPicked.current) { lastPicked.current = i; onChange(i); }
  };
  const onScroll = (e: any) => {
    const yy = e.nativeEvent.contentOffset.y; yRef.current = yy;
    const was = Math.round(y / ROW), now = Math.round(yy / ROW);
    setY(yy);
    if (was !== now) tick();
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(commit, 220);   // the web has no "momentum ended": settle once it's been still a moment
  };
  const centre = y / ROW;
  return (
    <View {...NO_SCROLL} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: items[index] }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]} onAccessibilityAction={(e) => { const d = e.nativeEvent.actionName === "increment" ? 1 : -1; const to = loop ? (index + d + n) % n : Math.max(0, Math.min(n - 1, index + d)); onChange(to); }}
      style={{ flex: 1, height: H, overflow: "hidden", borderRadius: rad.md, backgroundColor: c.card }}>
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: PAD, height: ROW, borderRadius: rad.sm, backgroundColor: c.soft }} />
      <ScrollView ref={ref} showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} snapToInterval={ROW} decelerationRate="fast"
        onMomentumScrollEnd={commit} nestedScrollEnabled
        onTouchStart={() => { touching.current = true; if (settle.current) clearTimeout(settle.current); }}
        onTouchEnd={() => { touching.current = false; if (settle.current) clearTimeout(settle.current); settle.current = setTimeout(commit, 220); }}
        onTouchCancel={() => { touching.current = false; }}
        style={[{ height: H }, Platform.OS === "web" ? ({ scrollSnapType: "y mandatory", overscrollBehavior: "contain" } as object) : null]}
        contentContainerStyle={{ paddingVertical: PAD }}>
        {list.map((it, k) => {
          const d = Math.abs(k - centre);
          return (
            <Pressable key={k} onPress={() => { toRow(k, true); setTimeout(commit, 280); }}
              style={[{ height: ROW, alignItems: "center", justifyContent: "center" }, Platform.OS === "web" ? ({ scrollSnapAlign: "center" } as object) : null]}>
              <T size={d < 0.5 ? 20 : 17} weight={d < 0.5 ? "semi" : "body"} color={d < 0.5 ? c.ink : c.muted2} style={{ opacity: Math.max(0.25, 1 - d * 0.32) }}>{it}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      <LinearGradient pointerEvents="none" colors={[c.card, c.card + "00"]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: PAD - 6 }} />
      <LinearGradient pointerEvents="none" colors={[c.card + "00", c.card]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: PAD - 6 }} />
    </View>
  );
}
