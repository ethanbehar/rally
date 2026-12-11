import { pol } from "@/lib/frost";
// Small charts for the numbers pages: built from plain views so they look like the rest of the app. One colour
// only (the app's ink, at different strengths), tight rows, and the number always written out beside its bar.
import { useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import { Icon, type IconName } from "@/components/Icon";
import { Row, T } from "@/components/ui";
import { useColors, rad, fx } from "@/lib/theme";

/** Kept for older callers: shades of the one ink colour, strongest first. */
export const SERIES = [fx.ink, "#7C7069", "#A3968C", "#C4B8AD", "#DDD3C8", "#8A7E76", "#B4A89E"];

const pctOf = (v: number, total: number) => Math.round((v / Math.max(1, total)) * 100);

/** Up or down against the period before, in the ink colour (no red or green). */
export function Change({ now, before }: { now: number | null | undefined; before: number | null | undefined }) {
  const c = useColors();
  if (now == null || !before) return null;
  const ch = Math.round(((now - before) / before) * 100);
  return (
    <Row gap={2}>
      <View style={{ transform: [{ rotate: ch >= 0 ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={9} color={ch >= 0 ? c.ink : c.muted2} stroke={3} /></View>
      <T size={11} weight="bold" color={ch >= 0 ? c.ink : c.muted2}>{Math.abs(ch)}%</T>
    </Row>
  );
}

/** A big number with what it is and how it moved: one cell of a StatGrid. */
export function Stat({ n, label, before, sub, suffix = "", bare }: { n: number | string | null | undefined; label: string; before?: number | null; sub?: string; suffix?: string; /** inside a StatGrid: no card of its own */ bare?: boolean }) {
  const c = useColors();
  return (
    <View style={[{ flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 12, gap: 1 }, bare ? null : { borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }]}>
      <Row gap={6} style={{ alignItems: "baseline" }}>
        <T size={22} weight="display">{n == null ? "–" : `${n}${suffix}`}</T>
        <Change now={typeof n === "number" ? n : null} before={before} />
      </Row>
      <T size={12} weight="bold" lines={1}>{label}</T>
      {sub ? <T size={11} color={c.muted2} lines={1}>{sub}</T> : null}
    </View>
  );
}

/** Stats in rows of `per`, in one card, split by hairlines. */
export function StatGrid({ children, per = 3 }: { children: React.ReactNode[]; per?: number }) {
  const c = useColors();
  const rows: React.ReactNode[][] = [];
  children.forEach((ch, i) => { if (i % per === 0) rows.push([]); rows[rows.length - 1].push(ch); });
  return (
    <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: "row", borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
          {r.map((x, j) => <View key={j} style={{ flex: 1, minWidth: 0, borderLeftWidth: j ? 1 : 0, borderLeftColor: c.div }}>{x}</View>)}
        </View>
      ))}
    </View>
  );
}

/** Columns over time, with the last one picked out. */
export function Columns({ values, labels, height = 84, color }: { values: number[]; labels?: string[]; height?: number; color?: string }) {
  const c = useColors();
  const max = Math.max(1, ...values);
  return (
    <View style={{ gap: 4 }}>
      <View style={{ height, flexDirection: "row", alignItems: "flex-end", gap: 2 }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, height: Math.max(2, (v / max) * height), borderRadius: 3, backgroundColor: color ?? (i === values.length - 1 ? c.ink : c.grey1) }} />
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

/** Ranked rows, one line each: name, a thin bar, the count, the share. */
export function Bars({ rows, max: maxIn, total }: { rows: { label: string; value: number; icon?: IconName; note?: string; before?: number; color?: string }[]; max?: number; total?: number }) {
  const c = useColors();
  const max = maxIn ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <View>
      {rows.map((r, i) => (
        <Row key={r.label + i} gap={8} style={{ height: 30 }}>
          {r.icon ? <Icon name={r.icon} size={14} color={c.muted2} /> : null}
          <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{r.label}</T>
          {r.before != null ? <Change now={r.value} before={r.before} /> : null}
          <View style={{ width: "28%", height: 6, borderRadius: 3, backgroundColor: c.soft, overflow: "hidden" }}>
            <View style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: c.ink }} />
          </View>
          <T size={12.5} weight="black" style={{ width: 34, textAlign: "right" }}>{r.value}</T>
          {total ? <T size={12} color={c.muted2} style={{ width: 34, textAlign: "right" }}>{pctOf(r.value, total)}%</T> : null}
        </Row>
      ))}
    </View>
  );
}

/** Shares of one whole, as rows (no coloured legend to decode). */
export function Split({ parts }: { parts: { label: string; value: number }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  return <Shares rows={parts.filter((p) => p.value > 0).map((p) => ({ label: p.label, pct: pctOf(p.value, total) }))} />;
}

/** Rows of percentages: "62% are in an org". */
export function Shares({ rows }: { rows: { label: string; pct: number | null | undefined }[] }) {
  const c = useColors();
  return (
    <View>
      {rows.map((r) => (
        <Row key={r.label} gap={8} style={{ height: 28 }}>
          <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{r.label}</T>
          <View style={{ width: "34%", height: 6, borderRadius: 3, backgroundColor: c.soft, overflow: "hidden" }}>
            <View style={{ width: `${Math.min(100, Math.max(r.pct ? 2 : 0, r.pct ?? 0))}%`, height: 6, borderRadius: 3, backgroundColor: c.ink }} />
          </View>
          <T size={12.5} weight="black" style={{ width: 38, textAlign: "right" }}>{r.pct == null ? "–" : `${r.pct}%`}</T>
        </Row>
      ))}
    </View>
  );
}

/** A share as a meter: "62% are in an org". */
export function Meter({ pct, label }: { pct: number | null | undefined; label: string }) {
  return <Shares rows={[{ label, pct }]} />;
}

/** Days across the top, hours down the side: darker is busier, and the busiest hours have their number written in. */
export function Heat({ cells }: { cells: { d: number; h: number; n: number }[] }) {
  const c = useColors();
  const max = Math.max(1, ...cells.map((x) => x.n));
  const at = (d: number, h: number) => cells.find((x) => x.d === d && x.h === h)?.n ?? 0;
  const hours = Array.from({ length: 18 }, (_, i) => i + 7);   // 7 am to midnight
  // the top few get their number shown
  const top = new Set([...cells].sort((a2, b2) => b2.n - a2.n).filter((x) => x.n > 0).slice(0, 6).map((x) => x.d + ":" + x.h));
  const hl = (h: number) => { const hh = h % 24; return hh === 0 ? "12a" : hh === 12 ? "12p" : hh > 12 ? `${hh - 12}p` : `${hh}a`; };
  return (
    <View style={{ gap: 3 }}>
      <Row gap={3}>
        <View style={{ width: 30 }} />
        {[1, 2, 3, 4, 5, 6, 0].map((d) => <T key={d} size={11} weight="bold" color={c.muted2} center style={{ flex: 1 }}>{["sun", "mon", "tue", "wed", "thu", "fri", "sat"][d]}</T>)}
      </Row>
      {hours.map((h) => (
        <Row key={h} gap={3}>
          <T size={10.5} color={c.muted2} style={{ width: 30 }}>{h % 3 === 1 ? hl(h) : ""}</T>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const v = at(d, h % 24), f = v / max;
            return (
              <View key={d} style={{ flex: 1, height: 20, borderRadius: 4, alignItems: "center", justifyContent: "center", backgroundColor: v ? `rgba(78,68,64,${0.1 + f * 0.82})` : c.soft }}>
                {top.has(d + ":" + (h % 24)) ? <T size={10} weight="black" color={f > 0.45 ? fx.cream : c.ink} style={{ lineHeight: 12 }}>{v}</T> : null}
              </View>
            );
          })}
        </Row>
      ))}
      <T size={11} color={c.muted2} style={{ marginTop: 4 }}>visits in each hour, new york time · the busiest are numbered</T>
    </View>
  );
}

/** Steps people take: each step's share of everyone who signed up, and how many were lost since the step before. */
export function Funnel({ steps }: { steps: { label: string; n: number }[] }) {
  const c = useColors();
  const top = Math.max(1, steps[0]?.n ?? 1);
  return (
    <View>
      {steps.map((s, i) => {
        const prev = i ? steps[i - 1].n : null;
        const lost = prev ? prev - s.n : 0;
        return (
          <Row key={s.label} gap={8} style={{ height: 34 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={13} weight="bold" lines={1}>{s.label}</T>
              {i && prev ? <T size={10.5} color={c.muted2} lines={1}>{lost > 0 ? `lost ${pctOf(lost, prev)}% here` : "nobody lost here"}</T> : null}
            </View>
            <View style={{ width: "34%", height: 6, borderRadius: 3, backgroundColor: c.soft, overflow: "hidden" }}>
              <View style={{ width: `${Math.max(2, (s.n / top) * 100)}%`, height: 6, borderRadius: 3, backgroundColor: c.ink }} />
            </View>
            <T size={12.5} weight="black" style={{ width: 34, textAlign: "right" }}>{s.n}</T>
            <T size={12} color={c.muted2} style={{ width: 34, textAlign: "right" }}>{pctOf(s.n, top)}%</T>
          </Row>
        );
      })}
    </View>
  );
}

/** A titled card. */
export function Panel({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 8 }}>
      <View style={{ gap: 1 }}><T size={14.5} weight="black">{title}</T>{sub ? <T size={12} color={c.muted2}>{sub}</T> : null}</View>
      {children}
    </View>
  );
}

/** A small grey heading inside a panel. */
export function Sub({ children }: { children: string }) {
  const c = useColors();
  return <T size={12} weight="bold" color={c.muted2} style={{ marginTop: 4 }}>{children}</T>;
}

/** Two series stacked in each column (new people under returning ones). */
export function Stacked({ rows, labels, height = 84 }: { rows: { a: number; b: number }[]; labels?: string[]; height?: number }) {
  const c = useColors();
  const max = Math.max(1, ...rows.map((r) => r.a + r.b));
  return (
    <View style={{ gap: 4 }}>
      <View style={{ height, flexDirection: "row", alignItems: "flex-end", gap: 2 }}>
        {rows.map((r, i) => (
          <View key={i} style={{ flex: 1, height: Math.max(2, ((r.a + r.b) / max) * height), borderRadius: 3, overflow: "hidden", backgroundColor: c.grey1 }}>
            <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${((r.a) / Math.max(1, r.a + r.b)) * 100}%`, backgroundColor: c.ink }} />
          </View>
        ))}
      </View>
      {labels ? <Row style={{ justifyContent: "space-between" }}><T size={10.5} color={c.muted2}>{labels[0]}</T><T size={10.5} color={c.muted2}>{labels[labels.length - 1]}</T></Row> : null}
    </View>
  );
}

/** A grid of shares: rows are groups, columns are steps; darker is a bigger share. */
export function Grid({ rows, cols }: { rows: { label: string; sub?: string; cells: (number | null)[] }[]; cols: string[] }) {
  const c = useColors();
  return (
    <View style={{ gap: 3 }}>
      <Row gap={3}><View style={{ flex: 1.4 }} />{cols.map((k) => <T key={k} size={10.5} weight="bold" color={c.muted2} center style={{ flex: 1 }}>{k}</T>)}</Row>
      {rows.map((r) => (
        <Row key={r.label} gap={3}>
          <View style={{ flex: 1.4 }}><T size={12} weight="bold" lines={1}>{r.label}</T>{r.sub ? <T size={10.5} color={c.muted2}>{r.sub}</T> : null}</View>
          {r.cells.map((v, i) => (
            <View key={i} style={{ flex: 1, height: 30, borderRadius: 6, alignItems: "center", justifyContent: "center", backgroundColor: v == null ? "transparent" : `rgba(78,68,64,${0.08 + (v / 100) * 0.8})`, borderWidth: v == null ? 1 : 0, borderColor: c.div, borderStyle: "dashed" }}>
              <T size={11.5} weight="black" color={v != null && v >= 50 ? fx.cream : c.ink}>{v == null ? "" : `${v}%`}</T>
            </View>
          ))}
        </Row>
      ))}
    </View>
  );
}

/** Days side by side: thin bars with the date under each, scrolled to today and swipeable back through the weeks
 *  (a faint line where each week starts). Tap a day for its numbers. `b` stacks a lighter part on top (returning
 *  people over new ones). */
export function DayBars({ days, height = 90, detail }: { days: { day: string; a: number; b?: number }[]; height?: number; detail: (i: number) => string }) {
  const c = useColors();
  const [pick, setPick] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.a + (d.b ?? 0)));
  const at = pick ?? days.length - 1;
  const ref = useRef<ScrollView>(null);
  if (!days.length) return <T size={13} color={c.muted2}>nothing yet</T>;
  const dd = (s: string) => new Date(s + "T12:00:00");
  return (
    <View style={{ gap: 6 }}>
      <T size={12.5} weight="bold" asis>{dd(days[at].day).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()} · <T size={12.5} color={c.muted2} asis>{detail(at)}</T></T>
      {days.some((d) => d.b != null) ? (
        <Row gap={12}>
          <Row gap={5}><View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: c.rose }} /><T size={11.5} color={c.muted2}>new</T></Row>
          <Row gap={5}><View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: c.grey2 }} /><T size={11.5} color={c.muted2}>coming back</T></Row>
        </Row>
      ) : null}
      <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })} contentContainerStyle={{ alignItems: "flex-end", gap: 4, paddingRight: 2 }}>
        {days.map((d, i) => {
          const date = dd(d.day), mon = date.getDay() === 1, on = i === at;
          const total = d.a + (d.b ?? 0);
          return (
            <Pressable key={d.day} accessibilityLabel={`${d.day}: ${detail(i)}`} onPress={() => setPick(i)} style={{ width: 32, alignItems: "center", gap: 3, borderLeftWidth: mon && i ? 1 : 0, borderLeftColor: c.div, paddingLeft: mon && i ? 2 : 0, opacity: on ? 1 : 0.62 }}>
              <View style={{ height, justifyContent: "flex-end", width: 22 }}>
                {/* returning people (ink) with new people (rose) at the bottom */}
                <View style={{ height: Math.max(2, (total / max) * height), borderRadius: 4, overflow: "hidden", backgroundColor: c.grey2 }}>
                  {d.b != null ? <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${(d.a / Math.max(1, total)) * 100}%`, backgroundColor: c.rose }} /> : null}
                  {on ? <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 4, borderWidth: 2, borderColor: c.ink }} /> : null}
                </View>
              </View>
              <T size={10} weight={on ? "black" : "bold"} color={on ? c.ink : c.muted2} center>{date.getDate()}</T>
              <T size={9} color={c.muted2} center>{"smtwtfs"[date.getDay()]}</T>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** A line over time you can touch: drag along it and a dot follows your finger with that point's number and date
 *  written above. Lets go on the latest point. A second, fainter line can sit behind it (`ghost`). */
export function LineChart({ points, height = 130, fmt = (n: number) => String(n), ghost }: { points: { label: string; value: number }[]; height?: number; fmt?: (n: number) => string; ghost?: number[] }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const box = useRef<View>(null);
  if (points.length < 2) return <T size={13} color={c.muted2}>not enough yet</T>;
  const vals = points.map((p) => p.value);
  const top = Math.max(1, ...vals, ...(ghost ?? []));
  // round the top of the scale up to a tidy number, so the counts on the left read cleanly
  const step = Math.pow(10, Math.floor(Math.log10(top)));
  const max = Math.ceil(top / step) * step || 1;
  const pad = 6, AX = 34;
  const X = (i: number) => pad + (i / (points.length - 1)) * Math.max(1, w - pad * 2);
  const Y = (v: number) => pad + (1 - v / max) * (height - pad * 2);
  const path = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  const i = at ?? points.length - 1;
  // where the finger is along the chart (works the same for a mouse)
  const pick = (e: any) => {
    const n = e.nativeEvent, px = (n.touches?.[0]?.pageX ?? n.changedTouches?.[0]?.pageX ?? n.pageX) as number;
    const el = box.current as unknown as HTMLElement | null;
    const left = el && typeof el.getBoundingClientRect === "function" ? el.getBoundingClientRect().left : 0;
    setAt(Math.max(0, Math.min(points.length - 1, Math.round(((px - left - pad) / Math.max(1, w - pad * 2)) * (points.length - 1)))));
  };
  const nice = (v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v)));
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <T size={22} weight="display">{fmt(points[i].value)}</T>
        <T size={12} color={c.muted2} asis>{points[i].label}</T>
      </View>
      <View style={{ flexDirection: "row" }}>
        {/* the counts up the left side */}
        <View style={{ width: AX, height, justifyContent: "space-between", paddingVertical: pad - 6 }}>
          {[max, max / 2, 0].map((v) => <T key={v} size={10} color={c.muted2}>{nice(v)}</T>)}
        </View>
        <View ref={box} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[{ flex: 1, height, borderRadius: rad.sm }, { touchAction: "none", cursor: "crosshair" } as object]}
          // the finger belongs to the chart: it mustn't also drag the page or the row of cards
          onTouchStart={(e) => { e.stopPropagation(); pick(e); }} onTouchMove={(e) => { e.stopPropagation(); pick(e); }} onTouchEnd={() => setAt(null)}
          {...({ onMouseMove: pick, onMouseLeave: () => setAt(null) } as object)}>
          {w ? (
            <Svg width={w} height={height} pointerEvents="none">
              {[0, 0.5, 1].map((f) => <Line key={f} x1={0} x2={w} y1={pad + f * (height - pad * 2)} y2={pad + f * (height - pad * 2)} stroke={c.div} strokeWidth={1} />)}
              {ghost && ghost.length === points.length ? <Path d={path(ghost)} stroke={c.grey1} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
              <Path d={`${path(vals)} L${X(points.length - 1).toFixed(1)},${height - pad} L${X(0).toFixed(1)},${height - pad} Z`} fill="rgba(78,68,64,0.06)" />
              <Path d={path(vals)} stroke={c.ink} strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
              <Line x1={X(i)} x2={X(i)} y1={0} y2={height} stroke={c.grey2} strokeWidth={1} strokeDasharray="3,3" />
              <Circle cx={X(i)} cy={Y(points[i].value)} r={at != null ? 7 : 5} fill={c.ink} stroke={c.card} strokeWidth={2} />
            </Svg>
          ) : null}
        </View>
      </View>
      <Row style={{ justifyContent: "space-between", paddingLeft: AX }}><T size={10.5} color={c.muted2} asis>{points[0].label}</T><T size={10.5} color={c.muted2} asis>{points[points.length - 1].label}</T></Row>
    </View>
  );
}

/** A section of the numbers page: its own heading, and a row of cards you swipe through sideways (the names of the
 *  cards along the top: tap one to jump to it). */
export function Section({ title, sub, pages, top, summary, icon }: { title: string; sub?: string; pages: { key: string; label: string; node: React.ReactNode }[]; /** controls above the cards that apply to all of them */ top?: React.ReactNode;
  /** given: the section starts folded as one row with this line (the number that matters), and opens on a tap */ summary?: string; icon?: IconName }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const [at, setAt] = useState(0);
  const ref = useRef<ScrollView>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = pages.filter(Boolean);
  const [open, setOpen] = useState(summary === undefined);
  if (!shown.length) return null;
  if (!open) return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: false }} onPress={() => setOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingHorizontal: 14, paddingVertical: 10, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
      {icon ? <Icon name={icon} size={18} color={c.ink} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <T size={15.5} weight="black">{title}</T>
        <T size={12.5} color={c.muted2} asis lines={1}>{summary}</T>
      </View>
      <Icon name="chevron" size={12} color={c.muted2} stroke={2.6} />
    </Pressable>
  );
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 8, marginTop: 6 }}>
      <Pressable disabled={summary === undefined} accessibilityRole={summary === undefined ? undefined : "button"} accessibilityState={summary === undefined ? undefined : { expanded: true }} onPress={() => setOpen(false)} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <View style={{ flex: 1, gap: 1 }}><T size={18} weight="display">{title}</T>{sub ? <T size={12.5} color={c.muted2}>{sub}</T> : null}</View>
        {summary !== undefined ? <View style={{ transform: [{ rotate: "-90deg" }], marginTop: 6 }}><Icon name="chevron" size={12} color={c.muted2} stroke={2.6} /></View> : null}
      </Pressable>
      {top}
      {shown.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {shown.map((p, i) => (
            <Pressable hitSlop={8} key={p.key} onPress={() => { setAt(i); ref.current?.scrollTo({ x: i * (w + 10), animated: true }); }} style={{ height: 28, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", ...pol(c, i === at ? c.ink : c.soft)}}>
              <T size={12.5} weight="bold" color={i === at ? c.bg : c.ink}>{p.label}</T>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {w ? (
        <ScrollView ref={ref} horizontal pagingEnabled={false} snapToInterval={w + 10} decelerationRate="fast" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}
          scrollEventThrottle={16} onScroll={(e) => {
            const x = e.nativeEvent.contentOffset.x, i = Math.round(x / (w + 10));
            if (i !== at) setAt(i);
            // land on a card once the swipe stops (not css snapping: that can catch the page's own scrolling)
            if (settle.current) clearTimeout(settle.current);
            settle.current = setTimeout(() => { if (Math.abs(i * (w + 10) - x) > 1) ref.current?.scrollTo({ x: i * (w + 10), animated: true }); }, 120);
          }}
          style={{ marginHorizontal: 0 }}>
          {shown.map((p) => (
            <View key={p.key} style={{ width: w, padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 8 }}>
              <T size={14.5} weight="black">{p.label}</T>
              {p.node}
            </View>
          ))}
        </ScrollView>
      ) : null}
      {/* which card you're on, under the row */}
      {shown.length > 1 ? (
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 5, marginTop: 2 }}>
          {shown.map((q, j) => <View key={q.key} style={{ width: j === at ? 14 : 5, height: 5, borderRadius: 3, backgroundColor: j === at ? c.ink : c.grey1 }} />)}
        </View>
      ) : null}
    </View>
  );
}


/** The steps people take, drawn as a line that falls from one step to the next, with how many reached each and the
 *  share of everyone who started. Tap a step for its numbers. */
export function FunnelChart({ steps, height = 120 }: { steps: { label: string; n: number }[]; height?: number }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const [at, setAt] = useState(steps.length - 1);
  if (!steps.length) return null;
  const top = Math.max(1, steps[0].n);
  const colW = w / steps.length;
  const Y = (n: number) => 6 + (1 - n / top) * (height - 12);
  const d = steps.map((s2, i) => `${i ? "L" : "M"}${(i * colW).toFixed(1)},${Y(s2.n).toFixed(1)} L${((i + 1) * colW).toFixed(1)},${Y(s2.n).toFixed(1)}`).join(" ");
  const s2 = steps[at], prev = at ? steps[at - 1].n : null;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <T size={22} weight="display">{Math.round((s2.n / top) * 100)}%</T>
        <T size={12} color={c.muted2}>{s2.label} · {s2.n}{prev ? ` · lost ${Math.round(((prev - s2.n) / Math.max(1, prev)) * 100)}% from the step before` : ""}</T>
      </View>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height }}>
        {w ? (
          <Svg width={w} height={height} pointerEvents="none">
            <Path d={`${d} L${w},${height} L0,${height} Z`} fill="rgba(78,68,64,0.08)" />
            <Path d={d} stroke={c.ink} strokeWidth={2.2} fill="none" strokeLinejoin="round" />
            <Rect x={at * colW + 1} y={0} width={colW - 2} height={height} fill="rgba(78,68,64,0.06)" rx={6} />
          </Svg>
        ) : null}
        <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, flexDirection: "row" }}>
          {steps.map((x, i) => <Pressable key={x.label} accessibilityLabel={`${x.label}: ${x.n}`} onPress={() => setAt(i)} style={{ flex: 1 }} />)}
        </View>
      </View>
      <View style={{ flexDirection: "row" }}>{steps.map((x, i) => <T key={x.label} size={10} weight={i === at ? "black" : "bold"} color={i === at ? c.ink : c.muted2} center style={{ flex: 1 }}>{x.label}</T>)}</View>
    </View>
  );
}
