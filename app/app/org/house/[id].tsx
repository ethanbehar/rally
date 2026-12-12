import { pol } from "@/lib/frost";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Loading, Row, Screen, T } from "@/components/ui";
import { CalendarSheet, type CalEvent } from "@/components/CalendarSheet";
import { useOrg } from "@/hooks/data";
import { when } from "@/lib/format";
import { useColors, rad } from "@/lib/theme";

/** House tools: the chapter's month at a glance, with every event the house has on the calendar. */
export default function House() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrg(id);
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [day, setDay] = useState<number | null>(null);
  const [cal, setCal] = useState<CalEvent | null>(null);
  if (!q.data) return <Screen title=""><Loading /></Screen>;
  const events = ((q.data as any).events ?? []) as any[];
  const inMonth = events.filter((e) => { const d = new Date(e.starts_at); return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth(); });
  const byDay = (n: number) => inMonth.filter((e) => new Date(e.starts_at).getDate() === n);
  const first = (month.getDay() + 6) % 7, days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(first).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  const today = new Date();
  const shown = day ? byDay(day) : inMonth;
  const step = (d: number) => { setDay(null); setMonth(new Date(month.getFullYear(), month.getMonth() + d, 1)); };
  return (
    <Screen title="house calendar">
      <Row>
        <T size={19} weight="display" style={{ flex: 1 }}>{month.toLocaleDateString("en", { month: "long", year: "numeric" }).toLowerCase()}</T>
        <Pressable accessibilityLabel="Previous month" hitSlop={8} onPress={() => step(-1)} style={{ width: 38, height: 38, borderRadius: rad.md, ...pol(c, c.soft), alignItems: "center", justifyContent: "center", transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={c.ink} /></Pressable>
        <Pressable accessibilityLabel="Next month" hitSlop={8} onPress={() => step(1)} style={{ width: 38, height: 38, borderRadius: rad.md, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="chevron" size={15} color={c.ink} /></Pressable>
      </Row>
      <View style={{ flexDirection: "row" }}>{["m", "t", "w", "t", "f", "s", "s"].map((d, i) => <T key={i} size={11.5} weight="bold" color={c.muted2} style={{ width: `${100 / 7}%`, textAlign: "center" }}>{d}</T>)}</View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {cells.map((n, i) => {
          const has = n ? byDay(n).length : 0;
          const isToday = n === today.getDate() && month.getMonth() === today.getMonth() && month.getFullYear() === today.getFullYear();
          return (
            <Pressable key={i} disabled={!n} accessibilityLabel={n ? `${n}, ${has} event${has === 1 ? "" : "s"}` : undefined} onPress={() => setDay(day === n ? null : n)} style={{ width: `${100 / 7}%`, height: 46, alignItems: "center", justifyContent: "center" }}>
              {n ? <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: day === n ? c.ink : isToday ? c.pink : "transparent" }}><T size={14} weight={has ? "black" : "regular"} color={day === n ? c.bg : c.ink}>{n}</T></View> : null}
              {has ? <View style={{ position: "absolute", bottom: 3, width: 5, height: 5, borderRadius: 3, backgroundColor: c.rose }} /> : null}
            </Pressable>
          );
        })}
      </View>
      <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>{day ? `${month.toLocaleDateString("en", { month: "short" }).toLowerCase()} ${day}` : "this month"} · {shown.length}</T>{day ? <Pressable hitSlop={8} onPress={() => setDay(null)}><T size={13} weight="bold" color={c.muted2}>clear</T></Pressable> : null}</Row>
      {shown.map((e) => (
        <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
          <View style={{ flex: 1 }}><T size={15} weight="black" asis lines={1}>{e.title}</T><T size={12.5} color={c.muted2} asis lines={1}>{when(e.starts_at)}{e.location_name ? " · " + e.location_name : ""}</T></View>
          <Pressable accessibilityLabel="Add to calendar" hitSlop={10} onPress={() => setCal(e)}><Icon name="cal" size={18} color={c.muted2} /></Pressable>
        </Pressable>
      ))}
      {!shown.length ? <T size={14} color={c.muted2}>nothing on the house calendar {day ? "that day" : "this month"}</T> : null}
      <Button kind="soft" icon="plus" label="add an event" onPress={() => router.push(`/compose?kind=event&org=${id}`)} />
      <CalendarSheet event={cal} onClose={() => setCal(null)} />
    </Screen>
  );
}
