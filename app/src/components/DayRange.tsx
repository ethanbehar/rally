// One day or a few in a row: press a day, and press another for where it ends. The button says what's picked.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { rad, useColors } from "@/lib/theme";

export type Days = { from: string | null; to: string | null };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, at = (x: string) => new Date(x + "T12:00:00");
/** "jan 2", "jan 2-4", "dec 30 - jan 2", with the year once it isn't this one */
export const daysWord = (from?: string | null, to?: string | null) => {
  if (!from) return ""; const a = at(from), b = to && to !== from ? at(to) : null, w = (d: Date, y: boolean) => d.toLocaleDateString("en", { month: "short", day: "numeric", ...(y ? { year: "numeric" } : {}) }).toLowerCase(), old = a.getFullYear() !== new Date().getFullYear();
  return !b ? w(a, old) : a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear() ? `${w(a, false)}-${b.getDate()}${old ? `, ${a.getFullYear()}` : ""}` : `${w(a, false)} - ${w(b, old)}`;
};
export function DayButton({ value, open, onPress }: { value: Days; open: boolean; onPress: () => void }) {
  const c = useColors();
  return <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={value.from ? `When: ${daysWord(value.from, value.to)}. Change` : "When it was"} onPress={onPress} style={(st) => ({ height: 50, paddingHorizontal: 13, borderRadius: rad.md, borderWidth: 1, borderColor: open ? c.ink : c.edge, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.press : c.card, flexDirection: "row", alignItems: "center", gap: 8 })}><Icon name="cal" size={17} color={c.ink} />{value.from ? <T size={15} weight="bold">{daysWord(value.from, value.to)}</T> : null}</Pressable>;
}
export function DayRange({ value, onChange }: { value: Days; onChange: (v: Days) => void }) {
  const c = useColors(), [m, setM] = useState(() => { const d = value.from ? at(value.from) : new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const pad = m.getDay(), n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), today = iso(new Date()), from = value.from, to = value.to ?? value.from;
  const press = (d: string) => onChange(!from || value.to || d < from ? { from: d, to: null } : d === from ? { from: null, to: null } : { from, to: d });
  const arrow = (by: number) => <Pressable accessibilityRole="button" accessibilityLabel={by < 0 ? "The month before" : "The month after"} hitSlop={6} onPress={() => setM(new Date(m.getFullYear(), m.getMonth() + by, 1))} style={{ width: 34, height: 34, alignItems: "center", justifyContent: "center" }}><Icon name={by < 0 ? "back" : "chevron"} size={13} color={c.ink} /></Pressable>;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>{arrow(-1)}<T size={15} weight="bold" center style={{ flex: 1 }}>{m.toLocaleDateString("en", { month: "long", year: "numeric" }).toLowerCase()}</T>{arrow(1)}</View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 2 }}>
        {["s", "m", "t", "w", "t", "f", "s"].map((d, i) => <T key={"h" + i} size={12} center color={c.muted2} style={{ width: `${100 / 7}%` }}>{d}</T>)}
        {Array.from({ length: pad }, (_, i) => <View key={"p" + i} style={{ width: `${100 / 7}%` }} />)}
        {Array.from({ length: n }, (_, i) => { const d = iso(new Date(m.getFullYear(), m.getMonth(), i + 1)), end = d === from || d === to, mid = !!from && !!to && d > from && d < to; return (
          <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: end || mid }} accessibilityLabel={at(d).toDateString()} onPress={() => press(d)} style={{ width: `${100 / 7}%`, height: 38, alignItems: "center", justifyContent: "center", ...(mid ? { backgroundColor: c.soft } : null) }}>
            <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: end ? c.ink : "transparent" }}><T size={15} weight={end || d === today ? "bold" : "body"} color={end ? c.bg : c.ink}>{i + 1}</T></View>
          </Pressable>); })}
      </View>
    </View>);
}
