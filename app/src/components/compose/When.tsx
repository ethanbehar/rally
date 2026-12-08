// "when": a day from a two-week calendar (more weeks on tap) and a time on three small wheels, in a popup.
// Events lead with picking a date, since an event starting this second is rare; tasks lead with "now".
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, PanResponder, Pressable, ScrollView, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { tap as tick } from "@/lib/haptics";
import { Icon } from "@/components/Icon";
import { Label } from "@/components/compose/kit";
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
  const nowBtn = (
    <Animated.View style={{ width: w.interpolate({ inputRange: [0, 1], outputRange: [96, 56] }), height: 48 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: !later && !value.hint }} onPress={() => { onChange({ at: null, end: null }); setOpen(false); }}
        style={{ flex: 1, borderRadius: rad.md, borderWidth: 1.5, borderColor: later || value.hint ? c.line : c.ink, backgroundColor: later || value.hint ? "transparent" : c.ink, alignItems: "center", justifyContent: "center" }}>
        <T size={later ? 13 : 15} weight="semi" color={later || value.hint ? c.ink : c.bg}>now</T>
      </Pressable>
    </Animated.View>
  );
  const sub = at ? (event && value.end ? `${timeLabel(at)}–${sameDay(at, value.end) ? timeLabel(value.end) : `${DOW[value.end.getDay()]} ${timeLabel(value.end)}`}` : timeLabel(at)) : "";
  const pickAt = () => { if (!at) onChange({ at: nextSlot(), end: null }); setOpen(true); };
  // tasks: four equal tiles, two by two (now, tonight, this week, pick a time), and a line under it says how long the post stays up
  const grid = rough ? (() => {
    const tile = (key: string, on: boolean, onPress: () => void, child: ReactNode, label?: string) => (
      <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => { tick(); onPress(); }}
        style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: rad.md, borderWidth: 1.5, borderColor: on ? c.ink : c.edge, backgroundColor: on ? c.soft : pressed ? c.press : "transparent",
          alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, paddingHorizontal: 6, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        {child}
      </Pressable>
    );
    const word = (on: boolean, text: string) => <T size={14} weight={on ? "semi" : "body"} color={c.ink} lines={1}>{text}</T>;
    const nowOn = !at && !value.hint;
    const opts = [
      tile("now", nowOn, () => { onChange({ at: null, end: null }); setOpen(false); }, word(nowOn, "asap")),
      // tonight and this week cover most rough times; "tomorrow" and "anytime" only show on a task that already has one
      ...HINTS.filter(([k]) => k === "tonight" || k === "week" || value.hint === k).map(([k, label]) => { const on = !at && value.hint === k; return tile(k, on, () => onChange({ at: null, end: null, hint: k }), word(on, k === "tonight" ? "by tonight" : label)); }),
      tile("at", !!at, pickAt, at ? (
        <View style={{ minWidth: 0, alignItems: "center" }}>
          <T size={12.5} weight="semi" color={c.ink} lines={1} style={{ lineHeight: 15 }}>{dayLabel(at).replace(/^\w+, /, "")}</T>
          <T size={11} weight="body" color={c.muted2} lines={1} style={{ lineHeight: 13 }}>{timeLabel(at)}</T>
        </View>
      ) : <><Icon name="cal" size={15} color={c.ink} />{word(false, "schedule")}</>, at ? "Change the scheduled time" : "Schedule it for a set time"),
    ];
    // asap / by tonight / this week are deadlines (done anytime before then); "schedule" is a set time to do it at.
    // One time, not a range: "help me move at 3" is how people say it, and any slack goes in the details
    const up = at ? `done at ${timeLabel(at)}, ${dayLabel(at)}` : value.hint === "tonight" ? "done anytime before midnight" : value.hint === "tomorrow" ? "done anytime before midnight tomorrow"
      : value.hint === "week" ? "done anytime in the next 7 days" : value.hint === "anytime" ? "no rush · up for two weeks" : "as soon as someone can · comes down after 3 hours"
    return (
      <View style={{ gap: 8 }}>
        {Array.from({ length: Math.ceil(opts.length / 2) }, (_, r) => <View key={r} style={{ flexDirection: "row", gap: 8 }}>{opts.slice(r * 2, r * 2 + 2)}</View>)}
        <T size={12.5} weight="body" color={c.muted2}>{up}</T>
      </View>
    );
  })() : null;
  return (
    <View style={{ gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14 }}>
      {rough ? <><Label icon="clock">when</Label>{grid}</> : (
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Label icon="cal">when</Label>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {event ? null : nowBtn}
          <Animated.View style={{ width: w.interpolate({ inputRange: [0, 1], outputRange: [event ? 150 : 48, event && value.end ? 150 : 132] }), height: 48 }}>
            <Pressable accessibilityLabel={at ? "Change the date and time" : "Pick a date and time"} accessibilityState={{ selected: later }} onPress={pickAt}
              style={{ flex: 1, borderRadius: rad.md, borderWidth: 1.5, borderColor: later || event ? c.ink : c.edge, backgroundColor: later || event ? c.soft : "transparent", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 8, overflow: "hidden" }}>
              <Icon name="cal" size={16} color={c.ink} />
              {at ? (
                <View style={{ minWidth: 0 }}>
                  <T size={13} weight="semi" color={c.ink} lines={1} style={{ lineHeight: 15 }}>{dayLabel(at)}</T>
                  <T size={11} weight="semi" color={c.ink} lines={1} style={{ opacity: 0.7, lineHeight: 13 }}>{sub}</T>
                </View>
              ) : event ? <T size={14} weight="semi" color={c.ink}>pick a date</T> : null}
            </Pressable>
          </Animated.View>
          {/* an event right this minute is the rare case: it's the small button, after the date */}
          {event ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Starting now" onPress={() => onChange({ at: new Date(Math.round(Date.now() / 300000) * 300000), end: null })}
              style={{ width: 56, height: 48, borderRadius: rad.md, borderWidth: 1.5, borderColor: c.edge, alignItems: "center", justifyContent: "center" }}>
              <T size={13} weight="semi">now</T>
            </Pressable>
          ) : null}
        </View>
      </View>
      )}
      {suggest?.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: -2 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6, alignItems: "center" }}>
          {suggest.map((g) => {
            const on = !!at && at.getTime() === g.at.getTime();
            return (
              <Pressable key={g.label} accessibilityState={{ selected: on }} onPress={() => onChange({ at: g.at, end: g.end ?? null })}
                style={{ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, borderWidth: 1.5, borderColor: on ? c.ink : c.edge, backgroundColor: on ? c.ink : "transparent", flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Icon name="clock" size={12} color={on ? c.bg : c.muted2} /><T size={12.5} weight="semi" color={on ? c.bg : c.ink}>{g.label}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {note && at ? <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: -2 }}><Icon name="people" size={13} color={c.roseInk} /><T size={12.5} weight="semi" color={c.roseInk} style={{ flex: 1 }}>{note}</T></View> : null}
      {/* the calendar and the time, in a popup so the form underneath doesn't jump */}
      <Sheet open={open && !!at} onClose={() => setOpen(false)} title={event ? "when is it?" : "when?"}>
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
        style={{ margin: 12, height: 44, borderRadius: rad.md, borderWidth: 1.5, borderColor: done ? c.ink : c.grey2, backgroundColor: done ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>
        {done ? <Icon name="check" size={18} color={c.bg} stroke={3} /> : <T size={14} weight="semi">done</T>}
      </Pressable>
    </Animated.View>
  );
}

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINS = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

/** One row of a wheel: the picked value in the middle, its neighbours faded above and below.
 *  Drag it up or down, scroll it with a mouse, or tap the arrows. */
function Wheel({ items, index, onChange, loop = true, label }: { items: string[]; index: number; onChange: (i: number) => void; loop?: boolean; label: string }) {
  const c = useColors();
  const ROW = 36, PEEK = 22, SP = 27;   // the middle row, the faded bands, and the spacing between values
  const n = items.length;
  const wrap = (i: number) => (loop ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)));
  const [shown, setShown] = useState(index);
  useEffect(() => setShown(index), [index]);
  const drag = useRef(new Animated.Value(0)).current;
  const live = useRef({ index, steps: 0 });
  live.current.index = index;
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4 && Math.abs(g.dy) > Math.abs(g.dx),
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => {
      const steps = Math.round(-g.dy / SP);
      if (steps !== live.current.steps) { live.current.steps = steps; setShown(wrap(live.current.index + steps)); tick(); }
      drag.setValue(g.dy + steps * SP);
    },
    onPanResponderRelease: (_, g) => {
      // a flick carries a few more rows
      const steps = Math.round(-g.dy / SP) + Math.round(-g.vy * 3);
      live.current.steps = 0;
      const to = wrap(live.current.index + steps);
      setShown(to); onChange(to);
      Animated.spring(drag, { toValue: 0, useNativeDriver: false, speed: 22, bounciness: 4 }).start();
    },
    onPanResponderTerminate: () => { live.current.steps = 0; setShown(live.current.index); drag.setValue(0); },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const nudge = (d: number) => { const to = wrap(index + d); if (to !== index) { onChange(to); tick(); } };
  const lastWheel = useRef(0);
  const onWheel = (e: any) => { const now = Date.now(); if (now - lastWheel.current < 90) return; lastWheel.current = now; nudge(e.deltaY > 0 ? 1 : -1); e.preventDefault?.(); };
  return (
    <View {...NO_SCROLL} {...pan.panHandlers} {...({ onWheel } as object)} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: items[index] }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]} onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === "increment" ? 1 : -1)}
      style={{ flex: 1, height: ROW + PEEK * 2, borderRadius: rad.md, backgroundColor: c.card, overflow: "hidden", cursor: "ns-resize" } as object}>
      <View pointerEvents="none" style={{ position: "absolute", left: 4, right: 4, top: PEEK, height: ROW, borderRadius: rad.sm, backgroundColor: c.soft }} />
      {[-2, -1, 0, 1, 2].map((k) => {
        const i = loop ? wrap(shown + k) : shown + k;
        if (i < 0 || i >= n) return null;
        return (
          <Animated.View key={k} pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: PEEK + k * SP, height: ROW, alignItems: "center", justifyContent: "center", transform: [{ translateY: drag }] }}>
            <T size={k === 0 ? 19 : 14} weight={k === 0 ? "semi" : "body"} color={k === 0 ? c.ink : c.muted2}>{items[i]}</T>
          </Animated.View>
        );
      })}
      <LinearGradient pointerEvents="none" colors={[c.card, c.card + "00"]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: PEEK - 4 }} />
      <LinearGradient pointerEvents="none" colors={[c.card + "00", c.card]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: PEEK - 4 }} />
      {/* the arrows sit in the faded parts: up shows the one before, down the one after */}
      <Pressable accessibilityLabel={`Earlier ${label}`} hitSlop={4} disabled={!loop && index === 0} onPress={() => nudge(-1)} style={{ position: "absolute", top: 0, left: 0, right: 0, height: PEEK, alignItems: "flex-end", justifyContent: "center", paddingRight: 7 }}>
        <View style={{ transform: [{ rotate: "-90deg" }], opacity: !loop && index === 0 ? 0.25 : 0.7 }}><Icon name="chevron" size={10} color={c.ink} stroke={2.8} /></View>
      </Pressable>
      <Pressable accessibilityLabel={`Later ${label}`} hitSlop={4} disabled={!loop && index === n - 1} onPress={() => nudge(1)} style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: PEEK, alignItems: "flex-end", justifyContent: "center", paddingRight: 7 }}>
        <View style={{ transform: [{ rotate: "90deg" }], opacity: !loop && index === n - 1 ? 0.25 : 0.7 }}><Icon name="chevron" size={11} color={c.ink} stroke={2.8} /></View>
      </Pressable>
    </View>
  );
}
