// A small spreadsheet on the dashboard: type in any cell, paste a whole table in from Excel or Google Sheets, and a column of numbers adds
// itself up. There's always an empty row at the bottom, and the corner opens it big.
import { useState } from "react";
import { Platform, Pressable, ScrollView, Share, TextInput, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Button, Row, Sheet, T } from "@/components/ui";
import { toCsv, type WsTable } from "@/lib/api/workspace";
import { fonts, rad, useColors } from "@/lib/theme";

const MAXC = 12, MAXR = 200;
export const blankTable = (): WsTable => ({ cols: ["item", "who", "cost"], rows: [] });
const num = (v: string) => { const s = v.trim().replace(/[$,%\s]/g, ""); return s && Number.isFinite(Number(s)) ? Number(s) : null; };
/** empty rows at the end go */
const trim = (t: WsTable): WsTable => { const rows = t.rows.map((r) => [...r]); while (rows.length && rows[rows.length - 1].every((v) => !v?.trim())) rows.pop(); return { ...t, rows }; };
const setCell = (t: WsTable, r: number, k: number, v: string): WsTable => { const rows = t.rows.map((x) => [...x]); while (rows.length <= r) rows.push([]); rows[r] = Array.from({ length: Math.max(t.cols.length, k + 1) }, (_, i) => (i === k ? v : rows[r][i] ?? "")); return { ...t, rows }; };

type P = { title: string; table: WsTable; onChange: (f: (t: WsTable) => WsTable) => void; onName: () => void };
export function BlockSheet(p: P) {
  const c = useColors(), [big, setBig] = useState(false);
  const tool = (label: string, icon: IconName, press: () => void) => <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={press} style={({ pressed }) => ({ width: 28, height: 28, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 0.75 })}><Icon name={icon} size={13} color={c.muted2} /></Pressable>;
  const csv = async () => { const text = toCsv(p.table.rows.map((r) => Object.fromEntries(p.table.cols.map((k, i) => [k || `column ${i + 1}`, r[i] ?? ""])))); if (Platform.OS === "web") { const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(text); a.download = `${p.title}.csv`; a.click(); } else await Share.share({ message: text, title: p.title }); };
  return (
    <View style={{ borderRadius: rad.lg, backgroundColor: c.card, padding: 16, gap: 10 }}>
      <Row gap={6} {...({ dataSet: { dgrip: "1" } } as object)} style={{ minHeight: 30, cursor: "grab" } as object}><T size={16} weight="display" asis lines={1} style={{ flex: 1 }}>{p.title}</T>{tool("Rename it", "edit", p.onName)}{tool("Open it big", "expand", () => setBig(true))}</Row>
      <Grid {...p} />
      <Sheet open={big} onClose={() => setBig(false)} title={p.title} footer={<Row gap={8}><Button small kind="soft" icon="download" label="csv" disabled={!p.table.rows.length} onPress={() => void csv()} /></Row>}><Grid {...p} roomy /></Sheet>
    </View>);
}
function Grid({ table: t, onChange, roomy }: P & { roomy?: boolean }) {
  const c = useColors(), [w, setW] = useState(0), [at, setAt] = useState<{ r: number; k: number; v: string } | null>(null), n = t.cols.length, rows = trim(t).rows, show = [...rows, ...Array.from({ length: roomy ? Math.max(2, 10 - rows.length) : rows.length ? 1 : 3 }, () => [] as string[])].slice(0, MAXR);
  const add = n < MAXC ? 34 : 0, each = Math.max(n > 3 ? 84 : 92, (w - add) / n), cell = { width: each, height: 36, justifyContent: "center" } as const;
  const input = { width: "100%", height: 35, paddingHorizontal: 9, fontSize: 14.5, color: c.ink, outlineStyle: "none" } as object;
  const sums = t.cols.map((_, k) => { const v = rows.map((r) => (r[k] ?? "").trim()).filter(Boolean), m = v.map(num); return v.length > 1 && m.every((x) => x !== null) ? { s: (m as number[]).reduce((a, b) => a + b, 0), d: v.some((x) => x.includes("$")) } : null; });
  const done = () => { const a = at; setAt(null); if (!a) return; if (a.r < 0) { if (a.v === t.cols[a.k]) return; onChange((x) => { if (!a.v.trim() && x.cols.length > 1 && x.rows.every((r) => !r[a.k]?.trim())) return { cols: x.cols.filter((_, i) => i !== a.k), rows: x.rows.map((r) => r.filter((_, i) => i !== a.k)) }; return { ...x, cols: x.cols.map((v, i) => (i === a.k ? a.v.trim().slice(0, 40) : v)) }; }); return; } if (a.v === (rows[a.r]?.[a.k] ?? "")) return; onChange((x) => trim(setCell(x, a.r, a.k, a.v.slice(0, 300)))); };
  // a whole table from somewhere else lands from the cell you pasted into
  const paste = (r: number, k: number) => (e: { clipboardData?: DataTransfer; preventDefault: () => void }) => { const s = e.clipboardData?.getData("text/plain") ?? ""; if (!/[\t\n]/.test(s.trim())) return; e.preventDefault(); setAt(null); const g = s.replace(/\r/g, "").replace(/\n$/, "").split("\n").map((l) => l.split("\t")).slice(0, MAXR - r);
    onChange((x) => { let y: WsTable = { cols: [...x.cols], rows: x.rows }; const wide = Math.min(MAXC, k + Math.max(...g.map((l) => l.length))); while (y.cols.length < wide) y.cols.push(""); g.forEach((l, i) => l.forEach((v, j) => { if (k + j < MAXC) y = setCell(y, r + i, k + j, v.slice(0, 300)); })); return trim(y); }); };
  const box = (r: number, k: number, v: string) => { const on = at?.r === r && at.k === k; return (
    <View key={k} style={[cell, { borderLeftWidth: k ? 1 : 0, borderLeftColor: c.div }, on ? ({ boxShadow: `inset 0 0 0 2px ${c.ink}` } as object) : null]}>
      <TextInput value={on ? at!.v : v} onFocus={() => setAt({ r, k, v })} onChangeText={(x) => setAt({ r, k, v: x })} onBlur={done} accessibilityLabel={r < 0 ? `Name of column ${k + 1}` : `${t.cols[k] || `Column ${k + 1}`}, row ${r + 1}`} placeholder={r < 0 ? "name" : undefined} placeholderTextColor={c.ph} {...({ onPaste: paste(Math.max(0, r), k) } as object)}
        onSubmitEditing={(e) => { const el = (e.target as unknown as HTMLElement | null)?.closest?.("[data-row]"), next = el?.nextElementSibling?.querySelectorAll("input")[k] as HTMLInputElement | undefined; if (next) setTimeout(() => next.focus(), 30); }} blurOnSubmit
        style={[input, { fontFamily: r < 0 ? fonts.bodyBold : fonts.body, ...(r >= 0 && sums[k] ? { textAlign: "right" } : null), ...(r < 0 ? { fontSize: 13, color: c.muted2 } : null) }] as never} />
    </View>); };
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, overflow: "hidden" }} {...({ dataSet: { nodrag: "1" } } as object)}>
      {w ? <ScrollView horizontal scrollEnabled={each * n + add > w + 1} showsHorizontalScrollIndicator={false}><View>
        <View {...({ dataSet: { row: "h" } } as object)} style={{ flexDirection: "row", backgroundColor: c.soft }}>{t.cols.map((v, k) => box(-1, k, v))}{add ? <Pressable accessibilityRole="button" accessibilityLabel="Add a column" onPress={() => onChange((x) => (x.cols.length < MAXC ? { ...x, cols: [...x.cols, ""] } : x))} style={{ width: add - 2, height: 36, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={11} color={c.muted2} stroke={2.6} /></Pressable> : null}</View>
        {show.map((r, i) => <View key={i} {...({ dataSet: { row: String(i) } } as object)} style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.div }}>{t.cols.map((_, k) => box(i, k, r[k] ?? ""))}{add ? <View style={{ width: add - 2 }} /> : null}</View>)}
        {sums.some(Boolean) ? <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.div, backgroundColor: c.soft }}>{sums.map((x, k) => <View key={k} style={[cell, { paddingHorizontal: 9 }]}>{x ? <T size={14.5} weight="bold" asis style={{ textAlign: "right" }}>{x.d ? "$" : ""}{x.s.toLocaleString("en", { maximumFractionDigits: 2 })}</T> : k === 0 ? <T size={13.5} color={c.muted2}>total</T> : null}</View>)}</View> : null}
      </View></ScrollView> : <View style={{ height: 110 }} />}
    </View>);
}
