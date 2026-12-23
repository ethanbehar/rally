// A creator's month: green is open, red is booked, the way the graphic they post to their story reads. Weekdays the
// creator hasn't opened are blank. Tapping a date is the whole interface: for the creator it flips the date, for
// everyone else an open date starts a request.
import { useState } from "react";
import { Pressable, View } from "react-native";
import * as api from "@/lib/api";
import { rad, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Row, T } from "./ui";

const OPEN = "#4E9A6B", OPEN_BG = "#E4F1E8", BOOKED = "#B5484F", BOOKED_BG = "#F6E1E2";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function CreatorCalendar({ days, weekdaysOpen, onDay, busy }: { days: Record<string, api.DayState>; weekdaysOpen: boolean; /** a date was tapped, with what it shows as now */ onDay?: (day: string, state: api.DayState) => void; busy?: string | null }) {
  const c = useColors();
  const now = new Date();
  const [off, setOff] = useState(0);
  const first = new Date(now.getFullYear(), now.getMonth() + off, 1);
  const cells: (Date | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate() }, (_, i) => new Date(first.getFullYear(), first.getMonth(), i + 1))];
  const today = iso(now);
  return (
    <View style={{ gap: 8 }}>
      <Row gap={8}>
        <T size={17} weight="display" style={{ flex: 1 }}>{first.toLocaleDateString("en-US", { month: "long", year: "numeric" }).toLowerCase()}</T>
        <Pressable accessibilityLabel="Earlier month" hitSlop={10} disabled={off <= 0} onPress={() => setOff(off - 1)} style={{ transform: [{ rotate: "180deg" }], opacity: off <= 0 ? 0.25 : 1 }}><Icon name="chevron" size={16} color={c.ink} /></Pressable>
        <Pressable accessibilityLabel="Later month" hitSlop={10} disabled={off >= 11} onPress={() => setOff(off + 1)} style={{ opacity: off >= 11 ? 0.25 : 1 }}><Icon name="chevron" size={16} color={c.ink} /></Pressable>
      </Row>
      <View style={{ flexDirection: "row" }}>{["s", "m", "t", "w", "t", "f", "s"].map((d, i) => <T key={i} size={11.5} weight="bold" color={c.muted} center style={{ flex: 1 }}>{d}</T>)}</View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 4 }}>
        {cells.map((d, i) => {
          if (!d) return <View key={`b${i}`} style={{ width: `${100 / 7}%`, height: 40 }} />;
          const k = iso(d), past = k < today, st: api.DayState = days[k] ?? api.dayDefault(k, weekdaysOpen);
          const show = !past && st !== "off";
          return (
            <View key={k} style={{ width: `${100 / 7}%`, height: 40, paddingHorizontal: 2 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${d.toLocaleDateString("en-US", { month: "long", day: "numeric" })}, ${past ? "past" : st === "off" ? "not shown" : st}`} disabled={past || !onDay || busy === k} onPress={() => onDay?.(k, st)}
                style={({ pressed }) => ({ flex: 1, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: show ? (st === "open" ? OPEN_BG : BOOKED_BG) : "transparent", opacity: busy === k ? 0.4 : pressed ? 0.6 : 1, borderWidth: k === today ? 1.5 : 0, borderColor: c.ink })}>
                <T size={14} weight={show ? "bold" : "body"} color={past ? c.line : show ? (st === "open" ? OPEN : BOOKED) : c.muted}>{d.getDate()}</T>
              </Pressable>
            </View>
          );
        })}
      </View>
      <Row gap={14}>
        <Row gap={5}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: OPEN }} /><T size={12.5} color={c.muted2}>open</T></Row>
        <Row gap={5}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: BOOKED }} /><T size={12.5} color={c.muted2}>booked</T></Row>
        {!weekdaysOpen ? <T size={12.5} color={c.muted2} style={{ flex: 1, textAlign: "right" }}>message for weekdays</T> : null}
      </Row>
    </View>
  );
}
