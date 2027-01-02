// Rows that each open something, in one card: the settings page's look, shared with admin so the two read the same.
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { T } from "@/components/ui";
import { fx, rad, useColors } from "@/lib/theme";

export type RowT = { icon?: IconName; thumb?: ReactNode; title: string; /** a name: kept as it was typed */ asis?: boolean; /** what it's set to, at the right */ now?: string; /** how many are waiting */ n?: number; onPress: () => void; danger?: boolean; out?: boolean; plain?: boolean };
export function Group({ label, rows }: { label?: string; rows: (RowT | null | false | undefined)[] }) {
  const c = useColors();
  const list = rows.filter(Boolean) as RowT[];
  if (!list.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {label ? <T size={12.5} weight="black" color={c.muted2} style={{ paddingHorizontal: 4 }}>{label}</T> : null}
      <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
        {list.map((r, i) => (
          <Pressable key={r.title} accessibilityRole="button" onPress={r.onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
            {r.plain ? null : r.thumb ?? <Icon name={r.icon ?? "chevron"} size={18} color={r.danger ? c.danger : c.ink} />}
            <View style={{ flex: 1, alignItems: r.plain ? "center" : undefined }}><T size={15} weight="bold" lines={1} asis={r.asis} color={r.danger ? c.danger : c.ink}>{r.title}</T></View>{r.n ? <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: c.alert, alignItems: "center", justifyContent: "center" }}><T size={12} weight="black" color={fx.cream} style={{ lineHeight: 14 }}>{r.n > 99 ? "99+" : r.n}</T></View> : null}{r.now ? <T size={14} color={c.muted2} lines={1}>{r.now}</T> : null}
            {r.plain ? null : <Icon name={r.out ? "external" : "chevron"} size={r.out ? 14 : 13} color={c.muted} />}
          </Pressable>
        ))}
      </View>
    </View>
  );
}
