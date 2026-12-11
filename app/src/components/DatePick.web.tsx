import { pol } from "@/lib/frost";
import { useEffect, useRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { useColors, rad } from "@/lib/theme";

const DAY = 864e5;
const sod = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const label = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}${mm ? ":" + String(mm).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`; };

/** Pick a day from the next few weeks, then a time: the prototype's inline calendar, in place of the browser's own field. */
export function DatePick({ value, onChange }: { value: Date; onChange: (d: Date) => void; onClose: () => void }) {
  const c = useColors();
  const today = sod(new Date());
  const mon = new Date(today.getTime() - ((today.getDay() + 6) % 7) * DAY);
  const vMon = sod(new Date(sod(value).getTime() - ((sod(value).getDay() + 6) % 7) * DAY + 36e5 * 3));
  const start = vMon.getTime() >= mon.getTime() + 14 * DAY ? vMon : mon;   // the two weeks showing
  const mins = value.getHours() * 60 + Math.round(value.getMinutes() / 15) * 15;
  const times = useRef<ScrollView>(null);
  useEffect(() => { times.current?.scrollTo({ x: Math.max(0, (mins / 30 - 2) * 78), animated: false }); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const setDay = (d: Date) => { const n = new Date(d); n.setHours(value.getHours(), value.getMinutes(), 0, 0); onChange(n); };
  const setMin = (m: number) => { const n = new Date(value); n.setHours(Math.floor(m / 60), m % 60, 0, 0); onChange(n); };
  const shift = (days: number) => { const n = new Date(value.getTime() + days * DAY); if (sod(n).getTime() >= today.getTime()) onChange(n); };
  return (
    <View style={{ gap: 10, padding: 12, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <T size={15} weight="black" style={{ flex: 1 }}>{value.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()} · {label(value.getHours() * 60 + value.getMinutes())}</T>
        <Pressable accessibilityLabel="A week earlier" onPress={() => shift(-7)} style={{ width: 30, height: 30, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="back" size={12} color={c.ink} /></Pressable>
        <Pressable accessibilityLabel="A week later" onPress={() => shift(7)} style={{ width: 30, height: 30, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="chevron" size={12} color={c.ink} /></Pressable>
      </View>
      <View style={{ flexDirection: "row" }}>{["m", "t", "w", "t", "f", "s", "s"].map((d, i) => <T key={i} size={11} weight="black" color={c.muted} style={{ flex: 1, textAlign: "center" }}>{d}</T>)}</View>
      {[0, 1].map((wk) => (
        <View key={wk} style={{ flexDirection: "row" }}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const d = sod(new Date(start.getTime() + (wk * 7 + i) * DAY + 36e5 * 3));
            const on = d.getTime() === sod(value).getTime();
            const past = d.getTime() < today.getTime();
            const isToday = d.getTime() === today.getTime();
            return (
              <Pressable key={i} accessibilityLabel={d.toDateString()} disabled={past} onPress={() => setDay(d)} style={{ flex: 1, alignItems: "center", paddingVertical: 2 }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: on ? c.ink : isToday ? c.pink : "transparent", alignItems: "center", justifyContent: "center", opacity: past ? 0.3 : 1 }}>
                  <T size={15} weight="black" color={on ? c.bg : isToday ? c.roseInk : c.ink}>{d.getDate()}</T>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <ScrollView ref={times} horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -12 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 6 }}>
        {Array.from({ length: 48 }, (_, i) => i * 30).map((m) => {
          const on = Math.abs(m - mins) < 15 || (m === 0 && mins >= 1425);
          return <Pressable key={m} accessibilityLabel={label(m)} onPress={() => setMin(m)} style={{ width: 72, height: 34, borderRadius: rad.sm, borderWidth: 1, borderColor: on ? c.ink : c.line, ...pol(c, on ? c.ink : "transparent"), alignItems: "center", justifyContent: "center" }}><T size={13} weight="bold" color={on ? c.bg : c.ink}>{label(m)}</T></Pressable>;
        })}
      </ScrollView>
    </View>
  );
}
