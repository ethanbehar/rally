// Small charts for the numbers pages: built from plain views so they look like the rest of the app.
import { View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Row, T } from "@/components/ui";
import { useColors } from "@/lib/theme";

export const SERIES = ["#C98E8E", "#7FA7B2", "#D9B26A", "#9C8FC0", "#8FB08A", "#B98F72", "#A8A29A"];

/** A big number with what it is and how it moved. */
export function Stat({ n, label, before, sub, suffix = "" }: { n: number | string | null | undefined; label: string; before?: number | null; sub?: string; suffix?: string }) {
  const c = useColors();
  const num = typeof n === "number" ? n : null;
  const change = num != null && before != null && before > 0 ? Math.round(((num - before) / before) * 100) : null;
  return (
    <View style={{ flex: 1, minWidth: 0, padding: 12, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 2 }}>
      <T size={24} weight="display">{n == null ? "–" : `${n}${suffix}`}</T>
      <T size={12.5} weight="bold" lines={1}>{label}</T>
      {change != null ? (
        <Row gap={3}>
          <View style={{ transform: [{ rotate: change >= 0 ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={10} color={change >= 0 ? "#4E9A6B" : c.roseInk} stroke={3} /></View>
          <T size={11.5} weight="bold" color={change >= 0 ? "#4E9A6B" : c.roseInk}>{Math.abs(change)}% vs before</T>
        </Row>
      ) : sub ? <T size={11.5} color={c.muted2} lines={1}>{sub}</T> : null}
    </View>
  );
}

/** Columns over time, with the last one picked out. */
export function Columns({ values, labels, height = 110, color }: { values: number[]; labels?: string[]; height?: number; color?: string }) {
  const c = useColors();
  const max = Math.max(1, ...values);
  return (
    <View style={{ gap: 4 }}>
      <View style={{ height, flexDirection: "row", alignItems: "flex-end", gap: 3 }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, height: Math.max(2, (v / max) * height), borderRadius: 4, backgroundColor: color ?? (i === values.length - 1 ? c.ink : c.line) }} />
        ))}
      </View>
      {labels ? (
        <Row style={{ justifyContent: "space-between" }}>
          <T size={10.5} color={c.muted2}>{labels[0]}</T>
          <T size={10.5} color={c.muted2}>{labels[labels.length - 1]}</T>
        </Row>
      ) : null}
    </View>
  );
}

/** Ranked bars with an icon, a count and the share. */
export function Bars({ rows, max: maxIn, total }: { rows: { label: string; value: number; icon?: IconName; note?: string; color?: string }[]; max?: number; total?: number }) {
  const c = useColors();
  const max = maxIn ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <View style={{ gap: 9 }}>
      {rows.map((r, i) => (
        <View key={r.label + i} style={{ gap: 4 }}>
          <Row gap={8}>
            {r.icon ? <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={r.icon} size={14} color={c.ink} /></View> : null}
            <T size={13.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{r.label}</T>
            <T size={12.5} weight="black">{r.value}</T>
            {total ? <T size={12} color={c.muted2} style={{ width: 38, textAlign: "right" }}>{Math.round((r.value / Math.max(1, total)) * 100)}%</T> : null}
          </Row>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: "hidden", marginLeft: r.icon ? 34 : 0 }}>
            <View style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, height: 8, borderRadius: 4, backgroundColor: r.color ?? SERIES[i % SERIES.length] }} />
          </View>
          {r.note ? <T size={11.5} color={c.muted2} style={{ marginLeft: r.icon ? 34 : 0 }}>{r.note}</T> : null}
        </View>
      ))}
    </View>
  );
}

/** One bar split into shares, with a legend. */
export function Split({ parts }: { parts: { label: string; value: number }[] }) {
  const c = useColors();
  const total = Math.max(1, parts.reduce((a, p) => a + p.value, 0));
  const shown = parts.filter((p) => p.value > 0);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ height: 14, borderRadius: 7, flexDirection: "row", overflow: "hidden", backgroundColor: c.soft }}>
        {shown.map((p, i) => <View key={p.label} style={{ flex: p.value, backgroundColor: SERIES[i % SERIES.length], marginLeft: i ? 2 : 0 }} />)}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 4 }}>
        {shown.map((p, i) => (
          <Row key={p.label} gap={5}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: SERIES[i % SERIES.length] }} /><T size={12} weight="semi" asis>{p.label}</T><T size={12} color={c.muted2}>{Math.round((p.value / total) * 100)}%</T></Row>
        ))}
      </View>
    </View>
  );
}

/** A share as a ring-free meter: "62% are in an org". */
export function Meter({ pct, label }: { pct: number | null | undefined; label: string }) {
  const c = useColors();
  const p = pct ?? 0;
  return (
    <View style={{ gap: 4 }}>
      <Row><T size={13.5} weight="bold" style={{ flex: 1 }}>{label}</T><T size={13.5} weight="black">{pct == null ? "–" : `${p}%`}</T></Row>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.min(100, p)}%`, height: 8, backgroundColor: c.ink, borderRadius: 4 }} /></View>
    </View>
  );
}

/** Weekdays down, hours across: darker is busier. */
export function Heat({ cells }: { cells: { d: number; h: number; n: number }[] }) {
  const c = useColors();
  const max = Math.max(1, ...cells.map((x) => x.n));
  const at = (d: number, h: number) => cells.find((x) => x.d === d && x.h === h)?.n ?? 0;
  const hours = Array.from({ length: 18 }, (_, i) => i + 7);   // 7 am to midnight
  return (
    <View style={{ gap: 2 }}>
      {[1, 2, 3, 4, 5, 6, 0].map((d) => (
        <Row key={d} gap={2}>
          <T size={10.5} color={c.muted2} style={{ width: 26 }}>{["sun", "mon", "tue", "wed", "thu", "fri", "sat"][d]}</T>
          {hours.map((h) => { const v = at(d, h % 24); return <View key={h} style={{ flex: 1, height: 14, borderRadius: 3, backgroundColor: v ? `rgba(78,68,64,${0.12 + (v / max) * 0.8})` : c.soft }} />; })}
        </Row>
      ))}
      <Row style={{ marginLeft: 28, justifyContent: "space-between" }}>{["7a", "12p", "6p", "12a"].map((l) => <T key={l} size={10} color={c.muted2}>{l}</T>)}</Row>
    </View>
  );
}

/** Steps people take, each a share of the first. */
export function Funnel({ steps }: { steps: { label: string; n: number }[] }) {
  const c = useColors();
  const top = Math.max(1, steps[0]?.n ?? 1);
  return (
    <View style={{ gap: 6 }}>
      {steps.map((s, i) => (
        <View key={s.label} style={{ gap: 3 }}>
          <Row><T size={13} weight="bold" style={{ flex: 1 }}>{s.label}</T><T size={12.5} weight="black">{s.n}</T><T size={12} color={c.muted2} style={{ width: 42, textAlign: "right" }}>{Math.round((s.n / top) * 100)}%</T></Row>
          <View style={{ height: 18, borderRadius: 6, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.max(2, (s.n / top) * 100)}%`, height: 18, borderRadius: 6, backgroundColor: SERIES[i % SERIES.length] }} /></View>
        </View>
      ))}
    </View>
  );
}

/** A titled white box. */
export function Panel({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ padding: 14, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 12 }}>
      <View style={{ gap: 2 }}><T size={15} weight="black">{title}</T>{sub ? <T size={12.5} color={c.muted2}>{sub}</T> : null}</View>
      {children}
    </View>
  );
}
