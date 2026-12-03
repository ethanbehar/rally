// "when": now, or a time picked on the prototype's calendar tiles and clock dial. Events can also set an end.
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, PanResponder, Pressable, ScrollView, View } from "react-native";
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
export function WhenField({ value, onChange, event, rough }: { value: When; onChange: (v: When) => void; event?: boolean; rough?: boolean }) {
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
      <View style={{ flexDirection: "row", alignItems: "center", gap: 18, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12 }}>
        <Dial step={step} arc={endOn ? { from: ((at.getHours() % 12) * 4 + at.getMinutes() / 15) % 48, span: Math.min(48, (value.end!.getTime() - at.getTime()) / (15 * 60000)) } : null}
          onStep={(s) => { const d = new Date(cur); const pm = d.getHours() >= 12; d.setHours((Math.floor(s / 4) % 12) + (pm ? 12 : 0), (s % 4) * 15, 0, 0); setTime(d); }} />
        <View style={{ flex: 1, minWidth: 0, alignItems: "flex-start", gap: 10 }}>
          <Readout text={`${hours % 12 || 12}:${String(mins).padStart(2, "0")}`} onStep={(dir) => setTime(new Date(cur.getTime() + dir * 15 * 60000))} />
          {endOn ? <T size={12} weight="bold" color={c.muted2} style={{ alignSelf: "center", marginTop: -8, marginBottom: -2 }}>{durText(value.end!.getTime() - at.getTime())}</T> : null}
          <View style={{ flexDirection: "row", gap: 2, padding: 3, borderRadius: 12, backgroundColor: c.grey3 }}>
            {(["am", "pm"] as const).map((ap) => {
              const on = (hours >= 12) === (ap === "pm");
              return <Pressable key={ap} onPress={() => { if (on) return; const d = new Date(cur); d.setHours((hours % 12) + (ap === "pm" ? 12 : 0)); setTime(d); }} style={{ height: 30, paddingHorizontal: 12, borderRadius: 9, backgroundColor: on ? c.card : "transparent", justifyContent: "center" }}><T size={13} weight={on ? "black" : "semi"}>{ap}</T></Pressable>;
            })}
          </View>
        </View>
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

/** The clock face: drag the hand (15-minute steps) or tap a number. */
function Dial({ step, onStep, arc }: { step: number; onStep: (s: number) => void; arc: { from: number; span: number } | null }) {
  const c = useColors();
  const box = useRef<View>(null);
  const origin = useRef({ x: 0, y: 0 });
  const last = useRef(step);
  last.current = step;
  const S = 148, R = 56;
  const toStep = (px: number, py: number) => {
    const a = (Math.atan2(px - origin.current.x, origin.current.y - py) * 180) / Math.PI;
    return ((Math.round(((a + 360) % 360) / 7.5) % 48) + 48) % 48;
  };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      const { pageX, pageY } = e.nativeEvent;
      box.current?.measure((_x, _y, w, h, ox, oy) => { origin.current = { x: ox + w / 2, y: oy + h / 2 }; const s = toStep(pageX, pageY); if (s !== last.current) onStep(s); });
    },
    onPanResponderMove: (e) => { const s = toStep(e.nativeEvent.pageX, e.nativeEvent.pageY); if (s !== last.current) onStep(s); },
  }), [onStep]);
  const deg = step * 7.5;
  const hr = Math.floor(step / 4) || 12;
  const mn = String((step % 4) * 15).padStart(2, "0");
  return (
    <View ref={box} {...pan.panHandlers} accessibilityRole="adjustable" accessibilityLabel="time" {...NO_SCROLL} style={{ width: S, height: S, borderRadius: S / 2, backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}>
      {arc ? Array.from({ length: Math.max(1, Math.round(arc.span)) }, (_, i) => {
        const a = (((arc.from + i) % 48) * 7.5 * Math.PI) / 180;
        return <View key={i} pointerEvents="none" style={{ position: "absolute", left: S / 2 + Math.sin(a) * (S / 2 - 6) - 5, top: S / 2 - Math.cos(a) * (S / 2 - 6) - 5, width: 10, height: 10, borderRadius: 5, backgroundColor: "#e3a0a8" }} />;
      }) : null}
      {Array.from({ length: 12 }, (_, i) => {
        const n = i + 1, a = (n * 30 * Math.PI) / 180;
        const on = n === hr;
        return <T key={n} size={12} weight={on ? "black" : "semi"} color={on ? c.ink : c.muted2} style={{ position: "absolute", left: S / 2 + Math.sin(a) * R - 8, top: S / 2 - Math.cos(a) * R - 8, width: 16, textAlign: "center", lineHeight: 16 }}>{n}</T>;
      })}
      <View pointerEvents="none" style={{ position: "absolute", left: S / 2, top: S / 2, width: 0, height: 0, transform: [{ rotate: `${deg}deg` }], zIndex: 2 }}>
        <View style={{ position: "absolute", left: -5, bottom: 0, width: 10, height: 46, backgroundColor: c.ink, borderTopLeftRadius: 5, borderTopRightRadius: 5 }} />
        <View style={{ position: "absolute", left: -16, top: -71, width: 32, height: 32, borderRadius: 16, backgroundColor: c.ink, alignItems: "center", justifyContent: "center", shadowColor: "#28140a", shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}>
          <View style={{ transform: [{ rotate: `${-deg}deg` }], alignItems: "center", justifyContent: "center", width: 32, height: 32 }}>
            <T size={13} weight="black" color={c.bg} style={{ lineHeight: 15 }}>{hr}</T>
            <View style={{ position: "absolute", right: -9, bottom: -7, width: 21, height: 21, borderRadius: 11, borderWidth: 2, borderColor: c.ink, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}><T size={9} weight="black" style={{ lineHeight: 10 }}>{mn}</T></View>
          </View>
        </View>
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: S / 2 - 7, top: S / 2 - 7, width: 14, height: 14, borderRadius: 7, borderWidth: 4, borderColor: c.ink, backgroundColor: c.bg, zIndex: 5 }} />
    </View>
  );
}

/** The big time: drag it up or down (or tap the chevrons) to move by 15 minutes. */
function Readout({ text, onStep }: { text: string; onStep: (dir: 1 | -1) => void }) {
  const c = useColors();
  const acc = useRef(0);
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 3,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { acc.current = 0; },
    onPanResponderMove: (_, g) => { const n = Math.trunc(-g.dy / 14); while (acc.current < n) { acc.current++; onStep(1); } while (acc.current > n) { acc.current--; onStep(-1); } },
  }), [onStep]);
  return (
    <View {...pan.panHandlers} accessibilityRole="adjustable" accessibilityLabel={`time ${text}, drag up or down`} {...NO_SCROLL} style={{ alignItems: "center", gap: 2, marginVertical: -4, paddingHorizontal: 6, paddingVertical: 2 }}>
      <Pressable accessibilityLabel="Later" hitSlop={6} onPress={() => onStep(1)}><View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={12} color={c.grey2} stroke={2.6} /></View></Pressable>
      <Animated.Text style={{ fontFamily: "Outfit_700Bold", fontSize: 34, lineHeight: 36, color: c.ink, fontVariant: ["tabular-nums"], }}>{text}</Animated.Text>
      <Pressable accessibilityLabel="Earlier" hitSlop={6} onPress={() => onStep(-1)}><View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={12} color={c.grey2} stroke={2.6} /></View></Pressable>
    </View>
  );
}
