// A list in the club dashboard: one box, one line a row. The name first, then what there is to say about it on the same line.
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { T } from "@/components/ui";
import { rad, useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

export function DashBox({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>{children}</View>;
}
export const DashHead = ({ children }: { children: string }) => <T size={13} weight="black" color={useColors().muted2}>{children}</T>;
/** what doesn't fit beside the name on a phone is left out: put what matters most first */
export function DashRow({ title, at, face, icon, more, right, onPress, first, off }: { title: string; /** a word at the far right, like a day */ at?: string | null; face?: ReactNode; icon?: IconName; more?: (string | null | undefined | false)[]; right?: ReactNode; onPress?: () => void; first?: boolean; off?: boolean }) {
  const c = useColors(), wide = useWide(), said = (more ?? []).filter(Boolean) as string[];
  return (
    <Pressable accessibilityRole={onPress ? "button" : undefined} disabled={!onPress} onPress={onPress} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingHorizontal: 14, paddingVertical: 7, borderTopWidth: first ? 0 : 1, borderTopColor: c.div, backgroundColor: onPress && (st.pressed || (st as { hovered?: boolean }).hovered) ? c.soft : "transparent", cursor: onPress ? "pointer" : "auto" } as object)}>
      {face ?? (icon ? <Icon name={icon} size={17} color={off ? c.muted2 : c.ink} /> : null)}
      <T size={15} weight="bold" asis lines={1} color={off ? c.muted2 : c.ink} style={{ flex: wide ? 1.7 : 1, minWidth: 0 }}>{title}</T>
      {wide ? said.map((x, i) => <T key={i} size={14} color={c.muted2} asis lines={1} style={{ flex: 1, minWidth: 0 }}>{x}</T>) : said[0]?.trim() ? <T size={13.5} color={c.muted2} asis lines={1} style={{ flexShrink: 1, maxWidth: "45%" }}>{said[0]}</T> : null}
      {at ? <T size={14} color={c.muted2} asis lines={1}>{at}</T> : null}
      {right}
    </Pressable>
  );
}

/** A computer has the room for what you're working on and something useful beside it; a phone has one under the other. `even` splits it down
 *  the middle; `first` puts the side on top on a phone. */
export function Two({ main, side, even, first }: { main: ReactNode; side: ReactNode; even?: boolean; first?: boolean }) {
  const wide = useWide(), [w, setW] = useState(0), two = w ? w >= 720 : wide, a = <View style={{ flex: two ? (even ? 1 : 1.9) : undefined, minWidth: 0, gap: 14 }}>{main}</View>, b = side ? <View style={{ flex: two ? 1 : undefined, minWidth: 0, gap: 14 }}>{side}</View> : null;
  return <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: two ? "row" : "column", gap: two ? 18 : 14, alignItems: two ? "flex-start" : "stretch" }}>{!two && first ? <>{b}{a}</> : <>{a}{b}</>}</View>;
}
/** a card for the side: a heading and what's under it */
export function SideCard({ title, right, children }: { title?: string; right?: ReactNode; children: ReactNode }) {
  const c = useColors();
  return <View style={{ borderRadius: rad.lg, backgroundColor: c.card, padding: 16, gap: 10 }}>{title ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28 }}><T size={16} weight="display" style={{ flex: 1 }}>{title}</T>{right}</View> : null}{children}</View>;
}
/** a word, a number, and how much of the whole that is. press it to see just those */
export function CountBar({ label, n, of, on, onPress, color }: { label: string; n: number | string; of: number; on?: boolean; onPress?: () => void; color?: string }) {
  const c = useColors(), v = typeof n === "number" ? n : 0;
  return <Pressable accessibilityRole={onPress ? "button" : undefined} accessibilityState={onPress ? { selected: !!on } : undefined} disabled={!onPress} onPress={onPress} style={(st) => ({ gap: 6, marginHorizontal: -8, paddingHorizontal: 8, paddingVertical: 7, borderRadius: rad.sm, backgroundColor: on || (onPress && (st.pressed || (st as { hovered?: boolean }).hovered)) ? c.soft : "transparent" })}><View style={{ flexDirection: "row", gap: 8 }}><T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{label}</T><T size={14.5} color={c.muted2}>{n}</T></View><View style={{ height: 6, borderRadius: 3, backgroundColor: on ? c.edge : c.soft, overflow: "hidden" }}><View style={{ width: `${of ? Math.min(100, (v / of) * 100) : 0}%`, height: 6, borderRadius: 3, backgroundColor: color ?? c.denim }} /></View></Pressable>;
}
