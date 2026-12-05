// "when": now, or a day picked on the calendar tiles and a time from the usual ones or a list. Events can also set an end.
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T, useToast } from "@/components/ui";
import { useColors } from "@/lib/theme";

const DAY = 86400e3;
const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const sameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime();
const DOW = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export const timeLabel = (d: Date) => `${d.getHours() % 12 || 12}${d.getMinutes() ? ":" + String(d.getMinutes()).padStart(2, "0") : ""} ${d.getHours() < 12 ? "am" : "pm"}`;
export const dayLabel = (d: Date) => `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`;
const durText = (ms: number) => { const m = Math.round(ms / 60000); const h = Math.floor(m / 60), r = m % 60; return [h ? `${h} hr` : "", r ? `${r} min` : ""].filter(Boolean).join(" ") || "0 min"; };
const nextSlot = () => new Date(Math.ceil((Date.now() + 30 * 60000) / (15 * 60000)) * 15 * 60000);

// a control you drag (a dial, a wheel) keeps the gesture: the page behind it must not scroll with your finger
export const NO_SCROLL = { dataSet: { noscroll: "1" } } as object;
export type Hint = "tonight" | "tomorrow" | "week" | "anytime";
export type When = { at: Date | null; end?: Date | null; hint?: Hint | null };
export const HINTS: [Hint, string][] = [["tonight", "tonight"], ["tomorrow", "tomorrow"], ["week", "this week"], ["anytime", "anytime"]];
export const hintLabel = (h?: string | null) => HINTS.find(([k]) => k === h)?.[1] ?? null;

/** `rough` (tasks) adds "tonight / tomorrow / this week / anytime" for when an exact time doesn't matter. */
export function WhenField({ value, onChange, event, rough, suggest, note }: { value: When; onChange: (v: When) => void; event?: boolean; rough?: boolean;
  /** one-tap times worked out for this post ("same time as last time") */ suggest?: { label: string; at: Date; end?: Date | null }[];
  /** a line under the time: who's free then */ note?: string | null }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const later = !!value.at;
  const w = useRef(new Animated.Value(later ? 1 : 0)).current;
  useEffect(() => { Animated.spring(w, { toValue: later ? 1 : 0, useNativeDriver: false, speed: 16, bounciness: 7 }).start(); }, [later, w]);
  const at = value.at;
  const sub = at ? (event && value.end ? `${timeLabel(at)}–${sameDay(at, value.end) ? timeLabel(value.end) : `${DOW[value.end.getDay()]} ${timeLabel(value.end)}`}` : timeLabel(at)) : "";
  return (
    <View style={{ gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <T size={14} weight="semi">when</T>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Animated.View style={{ width: w.interpolate({ inputRange: [0, 1], outputRange: [96, 56] }), height: 48 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: !later && !value.hint }} onPress={() => { onChange({ at: null, end: null }); setOpen(false); }}
              style={{ flex: 1, borderRadius: 14, borderWidth: 1.5, borderColor: later || value.hint ? c.line : c.ink, backgroundColor: later || value.hint ? "transparent" : c.ink, alignItems: "center", justifyContent: "center" }}>
              <T size={later ? 13 : 15} weight="black" color={later || value.hint ? c.ink : c.bg}>now</T>
            </Pressable>
          </Animated.View>
          <Animated.View style={{ width: w.interpolate({ inputRange: [0, 1], outputRange: [48, event && value.end ? 150 : 132] }), height: 48 }}>
            <Pressable accessibilityLabel="Schedule" accessibilityState={{ selected: later }} onPress={() => { if (!at) onChange({ at: nextSlot(), end: null }); setOpen(!open || !at); }}
              style={{ flex: 1, borderRadius: 14, borderWidth: 1.5, borderColor: later ? c.ink : c.line, backgroundColor: later ? c.ink : "transparent", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 8, overflow: "hidden" }}>
              <Icon name="cal" size={16} color={later ? c.bg : c.ink} />
              {at ? (
                <View style={{ minWidth: 0 }}>
                  <T size={13} weight="black" color={c.bg} lines={1} style={{ lineHeight: 15 }}>{dayLabel(at)}</T>
                  <T size={11} weight="bold" color={c.bg} lines={1} style={{ opacity: 0.8, lineHeight: 13 }}>{sub}</T>
                </View>
              ) : null}
            </Pressable>
          </Animated.View>
        </View>
      </View>
      {rough && !at ? (
        // one slim line; it slides sideways on a narrow phone instead of wrapping onto a second row
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: -2 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6, alignItems: "center" }}>
          <T size={12} color={c.muted2} style={{ marginRight: 2 }}>or</T>
          {HINTS.map(([k, label]) => {
            const on = value.hint === k;
            return (
              <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange({ at: null, end: null, hint: on ? null : k })}
                style={{ height: 28, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1.5, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", justifyContent: "center" }}>
                <T size={12.5} weight="bold" color={on ? c.bg : c.ink}>{label}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {suggest?.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: -2 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6, alignItems: "center" }}>
          {suggest.map((g) => {
            const on = !!at && at.getTime() === g.at.getTime();
            return (
              <Pressable key={g.label} accessibilityState={{ selected: on }} onPress={() => onChange({ at: g.at, end: g.end ?? null })}
                style={{ height: 30, paddingHorizontal: 11, borderRadius: 9, borderWidth: 1.5, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Icon name="clock" size={12} color={on ? c.bg : c.muted2} /><T size={12.5} weight="bold" color={on ? c.bg : c.ink}>{g.label}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {note && at ? <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: -2 }}><Icon name="people" size={13} color={c.roseInk} /><T size={12.5} weight="bold" color={c.roseInk} style={{ flex: 1 }}>{note}</T></View> : null}
      {open && at ? <SchedPanel value={value} onChange={onChange} event={event} onDone={() => setOpen(false)} /> : null}
    </View>
  );
}

function SchedPanel({ value, onChange, event, onDone }: { value: When; onChange: (v: When) => void; event?: boolean; onDone: () => void }) {
  const c = useColors();
  const toast = useToast();
  const at = value.at!;
  const [more, setMore] = useState(false);
  const [editEnd, setEditEnd] = useState(false);
  const [done, setDone] = useState(false);
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(pop, { toValue: 1, useNativeDriver: false, speed: 14, bounciness: 6 }).start(); }, [pop]);
  const today = startOfDay(new Date());
  const weekStart = new Date(today.getTime() - today.getDay() * DAY);
  const rows = more ? 5 : 2;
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
  const tiles = useMemo(() => Array.from({ length: rows * 7 }, (_, i) => new Date(weekStart.getTime() + i * DAY)), [rows, weekStart.getTime()]);
  const endOn = !!(event && value.end);
  const hours = cur.getHours(), mins = cur.getMinutes();
  const step = ((hours % 12) * 4 + Math.round(mins / 15)) % 48;
  return (
    <Animated.View style={{ marginHorizontal: -6, borderRadius: 16, backgroundColor: c.soft, overflow: "hidden", opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }, { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }] }}>
      <View style={{ gap: 5, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 6 }}>
        <View style={{ flexDirection: "row", gap: 5 }}>
          {DOW.map((d, i) => <T key={d} size={12} weight="bold" color={i === 0 || i === 6 ? c.roseInk : c.muted2} center style={{ flex: 1, paddingBottom: 3 }}>{d}</T>)}
        </View>
        {Array.from({ length: rows }, (_, r) => (
          <View key={r} style={{ flexDirection: "row", gap: 5 }}>
            {tiles.slice(r * 7, r * 7 + 7).map((d, k) => {
              const last = !more && r === 1 && k === 6;
              if (last) return (
                <Pressable key="more" accessibilityLabel="show more weeks" onPress={() => setMore(true)} style={{ flex: 1, aspectRatio: 1, borderRadius: 10, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.grey2, alignItems: "center", justifyContent: "center" }}>
                  <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={13} color={c.muted2} stroke={2.6} /></View>
                </Pressable>
              );
              const past = d < today;
              const isToday = sameDay(d, today);
              const isStart = sameDay(d, at);
              const isEnd = !!(endOn && value.end && sameDay(d, value.end) && !isStart);
              const inRange = !!(endOn && value.end && d > at && d < startOfDay(value.end));
              const on = isStart || isEnd;
              const firstOfMonth = d.getDate() === 1;
              return (
                <Pressable key={d.toISOString()} disabled={past} accessibilityLabel={dayLabel(d)} onPress={() => pickDay(d)}
                  style={{ flex: 1, aspectRatio: 1, borderRadius: on ? 12 : 10, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.ink : inRange ? c.dimPink : c.card, borderWidth: isToday && !on ? 1.5 : 0, borderColor: c.rose, opacity: past ? 0.35 : 1 }}>
                  <T size={16} weight="black" color={on ? c.bg : c.ink} style={{ lineHeight: 18 }}>{d.getDate()}</T>
                  {isToday || firstOfMonth || isStart || isEnd ? <T size={8} weight="black" color={on ? c.bg : isToday ? c.roseInk : c.muted2} style={{ position: "absolute", bottom: 4, lineHeight: 9 }}>{isEnd ? "end" : isStart && endOn ? "start" : isToday ? "today" : MON[d.getMonth()]}</T> : null}
                </Pressable>
              );
            })}
          </View>
        ))}
        {more ? <Pressable onPress={() => setMore(false)} style={{ alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 4, height: 28, paddingHorizontal: 12 }}><View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={11} color={c.muted} stroke={2.6} /></View><T size={12} weight="bold" color={c.muted}>show less</T></Pressable> : null}
      </View>
      {event ? (
        <View style={{ marginHorizontal: 12, marginTop: 4 }}>
          <View style={{ flexDirection: "row", gap: 2, padding: 3, borderRadius: 12, backgroundColor: c.grey3 }}>
            <Pressable onPress={() => setEditEnd(false)} style={{ flex: 1, height: 38, borderRadius: 9, backgroundColor: !editEnd ? c.card : "transparent", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}>
              <T size={13} weight="semi" style={{ opacity: 0.7 }}>starts</T><T size={13} weight={!editEnd ? "black" : "semi"}>{endOn && !sameDay(at, value.end!) ? `${DOW[at.getDay()]} ${timeLabel(at)}` : timeLabel(at)}</T>
            </Pressable>
            <Pressable onPress={() => { if (!value.end) onChange({ at, end: new Date(at.getTime() + 2 * 3600e3) }); setEditEnd(true); }} style={{ flex: 1, height: 38, borderRadius: 9, backgroundColor: editEnd ? c.card : "transparent", alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}>
              {value.end ? (
                <>
                  <T size={13} weight="semi" style={{ opacity: 0.7 }}>ends</T><T size={13} weight={editEnd ? "black" : "semi"}>{sameDay(at, value.end) ? timeLabel(value.end) : `${DOW[value.end.getDay()]} ${timeLabel(value.end)}`}</T>
                  <Pressable accessibilityLabel="Remove end time" hitSlop={6} onPress={() => { onChange({ at, end: null }); setEditEnd(false); }} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.grey3, alignItems: "center", justifyContent: "center" }}><T size={13} weight="black">−</T></Pressable>
                </>
              ) : <T size={13} weight="semi" color={c.muted2}>+ end</T>}
            </Pressable>
          </View>
          {editEnd ? <T size={11} weight="semi" color={c.muted} style={{ marginTop: 6, marginLeft: 2 }}>tap a later day above for multi-day events</T> : null}
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 8 }}>
        {/* the usual times, one tap each */}
        <View style={{ flexDirection: "row", gap: 5 }}>
          {[[9, 0], [12, 0], [17, 0], [19, 0], [21, 0]].map(([h, m]) => {
            const on = hours === h && mins === m;
            return (
              <Pressable key={h} accessibilityState={{ selected: on }} onPress={() => { const d = new Date(cur); d.setHours(h, m, 0, 0); setTime(d); }}
                style={{ flex: 1, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.ink : c.card }}>
                <T size={12.5} weight="bold" color={on ? c.bg : c.ink}>{timeLabel(new Date(2000, 0, 1, h, m))}</T>
              </Pressable>
            );
          })}
        </View>
        {/* or any time, every 15 minutes, in a list that scrolls */}
        <TimeList hours={hours} mins={mins} onPick={(h, m) => { const d = new Date(cur); d.setHours(h, m, 0, 0); setTime(d); }} />
        {endOn ? <T size={12} weight="bold" color={c.muted2} center>{durText(value.end!.getTime() - at.getTime())}</T> : null}
      </View>
      <Pressable onPress={() => {
          // a tick, then the panel folds back up the way it opened before it goes
          setDone(true);
          setTimeout(() => Animated.timing(pop, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => { setDone(false); onDone(); }), 180);
        }}
        style={{ marginHorizontal: 12, marginBottom: 12, height: 46, borderRadius: 12, borderWidth: 1.5, borderColor: done ? c.ink : c.grey2, backgroundColor: done ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>
        {done ? <Icon name="check" size={18} color={c.bg} stroke={3} /> : <T size={14} weight="bold">done</T>}
      </Pressable>
    </Animated.View>
  );
}

/** Every time of day in 15-minute steps, from early morning round to the small hours, the picked one in the middle. */
function TimeList({ hours, mins, onPick }: { hours: number; mins: number; onPick: (h: number, m: number) => void }) {
  const c = useColors();
  const ref = useRef<ScrollView>(null);
  const ROW = 40;
  // the day starts at 6 am; after-midnight times come last
  const slots = useMemo(() => Array.from({ length: 96 }, (_, i) => { const q = (i + 24) % 96; return [Math.floor(q / 4), (q % 4) * 15] as [number, number]; }), []);
  const idx = slots.findIndex(([h, m]) => h === hours && m === Math.round(mins / 15) * 15 % 60);
  const placed = useRef(false);
  useEffect(() => {
    if (idx < 0) return;
    const t = setTimeout(() => { ref.current?.scrollTo({ y: Math.max(0, idx * ROW - ROW * 2), animated: placed.current }); placed.current = true; }, 30);
    return () => clearTimeout(t);
  }, [idx]);
  return (
    <View style={{ height: ROW * 5, borderRadius: 12, backgroundColor: c.card, overflow: "hidden" }}>
      <ScrollView ref={ref} nestedScrollEnabled showsVerticalScrollIndicator={false} style={{ overscrollBehavior: "contain" } as object}>
        {slots.map(([h, m], i) => {
          const on = i === idx;
          return (
            <Pressable key={i} accessibilityState={{ selected: on }} onPress={() => onPick(h, m)} style={({ pressed }) => ({ height: ROW, marginHorizontal: 4, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.ink : pressed ? c.press : "transparent" })}>
              <T size={15} weight={on ? "black" : "semi"} color={on ? c.bg : m ? c.muted2 : c.ink}>{timeLabel(new Date(2000, 0, 1, h, m))}</T>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
