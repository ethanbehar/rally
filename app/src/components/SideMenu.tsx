// A computer's layout for a page with sections (admin, settings): the menu stays on the left, what you picked is beside
// it, the way Discord's settings work. On a phone the same pages are a list you tap into.
import { Shade, shaded } from "@/lib/shade";
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { CloseEsc, Sheet, T } from "@/components/ui";
import { fx, rad, useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

export type MenuItem = { key: string; label: string; icon?: IconName; n?: number; /** leads somewhere else */ out?: boolean; danger?: boolean; onPress: () => void };
export function SideMenu({ groups, on, children, head, foot, max = 860 }: { groups: { label?: string; items: MenuItem[] }[]; on: string | null; children: ReactNode; /** over the list: whose settings these are */ head?: ReactNode; foot?: ReactNode; max?: number }) {
  const c = shaded(useColors(), "panel");
  return (
    <View style={{ flex: 1, flexDirection: "row" }}>
      {/* the bar's colour runs to the edge of the screen; the list itself sits beside what it opens */}
      <Shade depth="panel"><View style={{ flexGrow: 1, flexShrink: 0, flexBasis: 0, minWidth: 256, alignItems: "flex-end", backgroundColor: c.bg, borderRightWidth: 1, borderRightColor: c.div }}>
        <ScrollView showsVerticalScrollIndicator={false} style={{ width: 256, flexGrow: 1, flexShrink: 1, flexBasis: 0 }} contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 52, paddingBottom: 60 }}>
          {head ? <View style={{ paddingBottom: 16 }}>{head}</View> : null}
          {groups.map((g, i) => (
            <View key={g.label ?? i} style={{ gap: 2, paddingTop: i ? 14 : 0, marginTop: i ? 14 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              {g.label ? <T size={13} weight="bold" color={c.muted2} style={{ paddingHorizontal: 12, paddingBottom: 6 }}>{g.label}</T> : null}
              {g.items.map((m) => {
                const sel = on === m.key;
                return (
                  <Pressable key={m.key} accessibilityRole="button" accessibilityState={{ selected: sel }} onPress={m.onPress} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 42, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: sel ? c.press : st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
                    {m.icon ? <Icon name={m.icon} size={18} color={m.danger ? c.danger : sel ? c.ink : c.muted2} /> : null}
                    <T size={15.5} weight={sel ? "bold" : "semi"} asis lines={1} color={m.danger ? c.danger : c.ink} style={{ flex: 1 }}>{m.label}</T>
                    {m.n ? <View style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.alert, alignItems: "center", justifyContent: "center" }}><T size={11} weight="black" color={fx.cream} style={{ lineHeight: 13 }}>{m.n > 99 ? "99+" : m.n}</T></View> : m.out ? <Icon name="open" size={14} color={c.muted} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
          {foot}
        </ScrollView>
      </View></Shade>
      <View style={{ flexGrow: 2.6, flexShrink: 1, flexBasis: 0, minWidth: 0, flexDirection: "row" }}>
        <ScrollView key={on ?? ""} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1, flexBasis: max + 88 }} contentContainerStyle={{ paddingHorizontal: 44, paddingTop: 52, paddingBottom: 110, gap: 18 }}>{children}</ScrollView>
        <View style={{ width: 74, paddingTop: 46 }}><CloseEsc /></View>
      </View>
    </View>
  );
}
/** the name of what's open, with anything you can do to it at the right */
export function MenuTitle({ children, sub, right }: { children: string; sub?: string; right?: ReactNode }) {
  const c = useColors();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40 }}><View style={{ flex: 1, gap: 3 }}><T size={25} weight="display" asis>{children}</T>{sub ? <T size={14.5} color={c.muted2}>{sub}</T> : null}</View>{right}</View>;
}

/** A section that is a popup on a phone and simply the right-hand side on a computer. */
export function Pane({ open, onClose, title, sub, max, children }: { open: boolean; onClose: () => void; title: string; sub?: string; max?: `${number}%`; children: ReactNode }) {
  const wide = useWide();
  if (!wide) return <Sheet open={open} onClose={onClose} title={title} sub={sub} max={max}>{children}</Sheet>;
  if (!open) return null;
  return <View style={{ gap: 18 }}><MenuTitle sub={sub}>{title}</MenuTitle>{children}</View>;
}
