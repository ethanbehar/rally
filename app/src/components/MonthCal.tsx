import { pol, cardFill, polished } from "@/lib/frost";
// A month of an org's events, like a club's calendar on its website: a dot on every day something's on, tap a day
// to see what, arrows to move between months. Past days are faded; today is ringed.
import { Image } from "expo-image";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Row, T } from "@/components/ui";
import { publicUrl } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

type Ev = { id: string; title: string; starts_at: string; location_name?: string | null; cover_path?: string | null; /** where tapping it goes (an event by default) */ href?: string; kicker?: string };
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const time = (iso: string) => new Date(iso).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", "").replace(" ", "");

export function MonthCal({ events, accent, onColor, startDay, big }: { events: Ev[]; accent?: string; onColor?: boolean; /** open on this day (yyyy-mm-dd) with it picked */ startDay?: string; /** the full-screen calendar: taller days */ big?: boolean }) {
  const c = useColors();
  const dot = accent ?? c.roseInk;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  // open on the month of the next thing on, or this month
  const next = events.map((e) => new Date(e.starts_at)).filter((d) => d >= today).sort((a, b) => +a - +b)[0];
  const start = startDay ? new Date(startDay + "T12:00:00") : null;
  const [m, setM] = useState(() => { const d = start ?? next ?? today; return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [pick, setPick] = useState<string | null>(start ? key(start) : next ? key(next) : null);
  const byDay = useMemo(() => {
    const map = new Map<string, Ev[]>();
    for (const e of events) { const k = key(new Date(e.starts_at)); map.set(k, [...(map.get(k) ?? []), e]); }
    return map;
  }, [events]);
  const first = m.getDay(), days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => new Date(m.getFullYear(), m.getMonth(), i + 1))];
  while (cells.length % 7) cells.push(null);
  const inMonth = events.filter((e) => { const d = new Date(e.starts_at); return d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); });
  // under the month: the day you tapped, or everything on that month (past ones faded), in order
  const shown = (pick && byDay.get(pick) ? byDay.get(pick)! : inMonth).slice().sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at));
  // jump straight to the next thing on, whichever month it's in
  const goNext = () => { if (!next) return; setM(new Date(next.getFullYear(), next.getMonth(), 1)); setPick(key(next)); };
  const nextHere = next && next.getMonth() === m.getMonth() && next.getFullYear() === m.getFullYear() && pick === key(next);
  const move = (n: number) => { setM(new Date(m.getFullYear(), m.getMonth() + n, 1)); setPick(null); };
  const ink = onColor ? "#FFFDF6" : c.ink;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ borderRadius: rad.lg, padding: 12, gap: 8, ...(onColor ? { backgroundColor: "rgba(255,253,246,0.14)" } : cardFill(c)) }}>
        <Row gap={8}>
          <T size={17} weight="display" color={ink} style={{ flex: 1 }}>{m.toLocaleDateString("en", { month: "long", year: m.getFullYear() === today.getFullYear() ? undefined : "numeric" }).toLowerCase()}</T>
          {next && !nextHere ? (
            <Pressable accessibilityLabel="Go to the next event" onPress={goNext} style={({ pressed }) => ({ height: 28, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 4, ...(onColor ? { backgroundColor: "rgba(255,253,246,0.2)" } : polished(c)), opacity: pressed ? 0.8 : 1 })}>
              <T size={12} weight="bold" color={ink}>next · {next.toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}</T>
            </Pressable>
          ) : <T size={12.5} weight="bold" color={onColor ? "rgba(255,253,246,0.75)" : c.muted2}>{inMonth.length ? `${inMonth.length} on` : "nothing on"}</T>}
          <Pressable accessibilityLabel="Previous month" onPress={() => move(-1)} hitSlop={6} style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", ...pol(c, onColor ? "rgba(255,253,246,0.18)" : c.soft)}}><Icon name="back" size={13} color={ink} /></Pressable>
          <Pressable accessibilityLabel="Next month" onPress={() => move(1)} hitSlop={6} style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", ...pol(c, onColor ? "rgba(255,253,246,0.18)" : c.soft)}}><Icon name="chevron" size={13} color={ink} /></Pressable>
        </Row>
        <View style={{ flexDirection: "row" }}>{["s", "m", "t", "w", "t", "f", "s"].map((d, i) => <T key={i} size={11.5} weight="bold" color={onColor ? "rgba(255,253,246,0.6)" : c.muted2} center style={{ flex: 1 }}>{d}</T>)}</View>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {cells.map((d, i) => {
            if (!d) return <View key={i} style={{ width: `${100 / 7}%`, height: 42 }} />;
            const k = key(d), n = byDay.get(k)?.length ?? 0, sel = pick === k, past = d < today, now = +d === +today;
            return (
              <Pressable key={i} accessibilityLabel={`${d.toDateString()}${n ? `, ${n} on` : ""}`} onPress={() => setPick(sel ? null : k)} style={{ width: `${100 / 7}%`, height: 42, alignItems: "center", justifyContent: "center" }}>
                <View style={{ width: big ? 42 : 34, height: big ? 42 : 34, borderRadius: big ? 21 : 17, alignItems: "center", justifyContent: "center", backgroundColor: sel ? dot : n && !past ? (onColor ? "rgba(255,253,246,0.24)" : dot + "26") : "transparent", borderWidth: now && !sel ? 1.5 : 0, borderColor: ink }}>
                  <T size={14} weight={n ? "black" : "semi"} color={sel ? "#FFFDF6" : ink} style={{ opacity: past && !sel ? 0.4 : 1 }}>{d.getDate()}</T>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
      {pick && !byDay.get(pick) ? <T size={14} color={c.muted2} style={{ paddingHorizontal: 4 }}>{`nothing on ${new Date(...(pick.split("-").map(Number) as [number, number, number])).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}${inMonth.length ? ". the rest of the month:" : ""}`}</T> : null}
      {shown.map((e) => (
        <Pressable key={e.id} onPress={() => router.push((e.href ?? `/event/${e.id}`) as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.md, ...cardFill(c), opacity: pressed ? 0.8 : new Date(e.starts_at) < today ? 0.55 : 1})}>
          <View style={{ width: 54, height: 54, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.pink, alignItems: "center", justifyContent: "center" }}>
            {e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
            {e.cover_path ? null : <><T size={10.5} weight="black" color={c.roseInk}>{new Date(e.starts_at).toLocaleDateString("en", { month: "short" }).toLowerCase()}</T><T size={18} weight="display" color={c.roseInk}>{new Date(e.starts_at).getDate()}</T></>}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={15} weight="black" asis lines={2}>{e.title}</T>
            <T size={12.5} color={c.muted2} asis lines={1}>{new Date(e.starts_at).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()} · {time(e.starts_at)}{e.location_name ? ` · ${e.location_name}` : ""}</T>
          </View>
          <Icon name="chevron" size={12} color={c.muted2} />
        </Pressable>
      ))}
    </View>
  );
}
