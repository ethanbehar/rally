// The boxes on the today page, in whatever order you like them: hold one by its heading to move it, and "customize" for which ones are there.
// Kept on the device, since a phone's one column and a computer's two aren't the same arrangement.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { PopMenu } from "@/components/PopMenu";
import { T } from "@/components/ui";
import { useBoardDrag } from "@/lib/boardDrag";
import { useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

export type Panel = { key: string; label: string; node: ReactNode; /** which side it starts on, on a computer */ side: 0 | 1 };
type Kept = { cols: string[][]; off: string[] };
export function DashPanels({ o, panels }: { o: string; panels: Panel[] }) {
  const c = useColors(), wide = useWide(), key = `rally.dash.${o}.${wide ? 2 : 1}`, [kept, setKept] = useState<Kept | null>(null), [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => { setKept(null); AsyncStorage.getItem(key).then((v) => { const k = v ? (JSON.parse(v) as Kept) : null; if (k && Array.isArray(k.cols)) setKept(k); }).catch(() => {}); }, [key]);
  const save = (k: Kept) => { setKept(k); AsyncStorage.setItem(key, JSON.stringify(k)).catch(() => {}); };
  const off = kept?.off ?? [], all = panels.map((p) => p.key), cols: string[][] = (kept?.cols ?? (wide ? [[], []] : [[]])).map((x) => x.filter((k) => all.includes(k)));
  // one that's new since they arranged it goes where it starts
  for (const p of panels) if (!cols.some((x) => x.includes(p.key))) cols[wide ? p.side : 0].push(p.key);
  const drag = useBoardDrag((id, col, _n, ids) => { const next = cols.map((x) => x.filter((k) => k !== id)), n = Number(col), hid = next[n].filter((k) => !ids.includes(k)); next[n] = [...ids, ...hid]; save({ cols: next, off }); }, { grip: true });
  const one = (k: string) => { const p = panels.find((x) => x.key === k); return !p || off.includes(k) ? null : <View key={k} {...({ dataSet: { dcard: k } } as object)}>{p.node}</View>; };
  const flip = (k: string) => save({ cols, off: off.includes(k) ? off.filter((x) => x !== k) : [...off, k] });
  return (
    <View {...drag}>
      <View style={{ flexDirection: wide ? "row" : "column", gap: 14, alignItems: wide ? "flex-start" : "stretch" }}>{cols.map((x, n) => <View key={n} {...({ dataSet: { dcol: String(n), dlist: "1" } } as object)} style={{ flex: wide ? 1 : undefined, minWidth: 0, gap: 14, minHeight: 60 }}>{x.map(one)}</View>)}</View>
      <Pressable accessibilityRole="button" onPress={(e) => setAt({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })} style={({ pressed }) => ({ alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44, marginTop: 6, opacity: pressed ? 0.6 : 1 })}><Icon name="gear" size={14} color={c.muted2} /><T size={14} weight="bold" color={c.muted2}>customize</T></Pressable>
      <PopMenu at={at} onClose={() => setAt(null)} items={panels.map((p) => ({ label: p.label, icon: off.includes(p.key) ? "eyeOff" as const : "eye" as const, right: off.includes(p.key) ? "hidden" : undefined, onPress: () => flip(p.key) }))} />
    </View>);
}
/** a panel's heading, which is also what you hold it by */
export const grip = { dataSet: { dgrip: "1" } } as object;
