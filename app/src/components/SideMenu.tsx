// A computer's layout for a page with sections (admin, settings): the menu stays on the left, what you picked is beside
// it, the way Discord's settings work. On a phone the same pages are a list you tap into.
import { Shade, shaded } from "@/lib/shade";
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { BackArrow, Sheet, T } from "@/components/ui";
import { fx, rad, useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

export type MenuItem = { key: string; label: string; icon?: IconName; n?: number; /** leads somewhere else */ out?: boolean; danger?: boolean; onPress: () => void };
export function SideMenu({ groups, on, children, head, foot, title, right, max = 860 }: { /** the page's name, with the way back beside it */ title?: string; right?: ReactNode; groups: { label?: string; items: MenuItem[] }[]; on: string | null; children: ReactNode; head?: ReactNode; foot?: ReactNode; max?: number }) {
  const c = shaded(useColors(), "panel");
  return (
    <View style={{ flex: 1, flexDirection: "row" }}>
      <Shade depth="panel"><ScrollView showsVerticalScrollIndicator={false} style={{ width: 240, backgroundColor: c.bg, flexGrow: 0, flexShrink: 0, borderRightWidth: 1, borderRightColor: c.div }} contentContainerStyle={{ padding: 10, paddingTop: 14, paddingBottom: 40, gap: 0 }}>
        {title ? <View style={{ flexDirection: "row", alignItems: "center", gap: 2, paddingBottom: 10 }}><BackArrow /><T size={22} weight="display" asis lines={1} style={{ flex: 1 }}>{title}</T>{right}</View> : null}
        {head}
        {groups.map((g, i) => (
          <View key={g.label ?? i} style={{ gap: 1, paddingTop: i ? 8 : 0, marginTop: i ? 8 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
            {g.label ? <T size={12.5} weight="bold" color={c.muted2} style={{ paddingHorizontal: 10, paddingBottom: 2 }}>{g.label}</T> : null}
            {g.items.map((m) => {
              const sel = on === m.key;
              return (
                <Pressable key={m.key} accessibilityRole="button" accessibilityState={{ selected: sel }} onPress={m.onPress} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 38, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: sel || st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
                  {m.icon ? <Icon name={m.icon} size={17} color={m.danger ? c.danger : sel ? c.ink : c.muted2} /> : null}
                  <T size={15} weight={sel ? "black" : "bold"} asis lines={1} color={m.danger ? c.danger : c.ink} style={{ flex: 1 }}>{m.label}</T>
                  {m.n ? <View style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.alert, alignItems: "center", justifyContent: "center" }}><T size={11} weight="black" color={fx.cream} style={{ lineHeight: 13 }}>{m.n > 99 ? "99+" : m.n}</T></View> : m.out ? <Icon name="chevron" size={11} color={c.muted} /> : null}
                </Pressable>
              );
            })}
          </View>
        ))}
        {foot}
      </ScrollView></Shade>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ width: "100%", maxWidth: max + 64, paddingHorizontal: 32, paddingTop: 22, paddingBottom: 110, gap: 14 }}>{children}</ScrollView>
    </View>
  );
}

/** A section that is a popup on a phone and simply the right-hand side on a computer. */
export function Pane({ open, onClose, title, sub, max, children }: { open: boolean; onClose: () => void; title: string; sub?: string; max?: `${number}%`; children: ReactNode }) {
  const c = useColors();
  const wide = useWide();
  if (!wide) return <Sheet open={open} onClose={onClose} title={title} sub={sub} max={max}>{children}</Sheet>;
  if (!open) return null;
  return <View style={{ gap: 14 }}><View style={{ gap: 2, marginBottom: 4 }}><T size={24} weight="display">{title}</T>{sub ? <T size={14} color={c.muted2}>{sub}</T> : null}</View>{children}</View>;
}
