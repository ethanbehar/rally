// A computer's layout for a page with sections (admin, settings): the menu stays on the left, what you picked is beside
// it, the way Discord's settings work. On a phone the same pages are a list you tap into.
import { Shade, shaded } from "@/lib/shade";
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { CloseEsc, Sheet, T } from "@/components/ui";
import { fx, rad, useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

export type MenuItem = { key: string; label: string; icon?: IconName; n?: number; /** leads somewhere else */ out?: boolean; danger?: boolean; onPress: () => void; /** its parts, listed under it while it's open */ subs?: { key: string; label: string; n?: number; on: boolean; onPress: () => void }[] };
export function SideMenu({ groups, on, children, head, foot, max = 860 }: { groups: { label?: string; items: MenuItem[] }[]; on: string | null; children: ReactNode; /** over the list: whose settings these are */ head?: ReactNode; foot?: ReactNode; max?: number }) {
  const c = shaded(useColors(), "panel");
  return (
    <View style={{ flex: 1, flexDirection: "row" }}>
      <Shade depth="panel"><View style={{ flexGrow: 0, flexShrink: 0, width: 264, backgroundColor: c.bg, borderRightWidth: 1, borderRightColor: c.div }}>
        <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 22, paddingBottom: 30 }}>
          {head ? <View style={{ paddingBottom: 16 }}>{head}</View> : null}
          {groups.map((g, i) => (
            <View key={g.label ?? i} style={{ gap: 2, paddingTop: i ? 10 : 0, marginTop: i ? 10 : 0, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              {g.label ? <T size={13} weight="bold" color={c.muted2} style={{ paddingHorizontal: 12, paddingBottom: 4 }}>{g.label}</T> : null}
              {g.items.map((m) => {
                const sel = on === m.key;
                return (<View key={m.key}>
                  <Pressable accessibilityRole="button" accessibilityState={{ selected: sel }} onPress={m.onPress} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 11, height: 36, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: sel ? c.edge : st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
                    {m.icon ? <Icon name={m.icon} size={18} color={m.danger ? c.danger : sel ? c.ink : c.muted2} /> : null}
                    <T size={15} weight={sel ? "bold" : "semi"} asis lines={1} color={m.danger ? c.danger : c.ink} style={{ flex: 1 }}>{m.label}</T>
                    {m.n ? <View style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.alert, alignItems: "center", justifyContent: "center" }}><T size={11} weight="black" color={fx.cream} style={{ lineHeight: 13 }}>{m.n > 99 ? "99+" : m.n}</T></View> : m.out ? <Icon name="open" size={14} color={c.muted} /> : null}
                  </Pressable>
                  {sel && m.subs && m.subs.length > 1 ? <View style={{ marginLeft: 20, marginTop: 4, marginBottom: 6, borderLeftWidth: 2, borderLeftColor: c.div }}>{m.subs.map((x) => (
                    <Pressable key={x.key} accessibilityRole="tab" accessibilityState={{ selected: x.on }} onPress={x.onPress} style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 31, paddingLeft: 20, paddingRight: 12, marginLeft: -2, borderLeftWidth: 2, borderLeftColor: x.on ? c.ink : "transparent" }}>
                      {(st) => <><T size={14.5} weight={x.on ? "bold" : "semi"} asis lines={1} color={x.on || (st as { hovered?: boolean }).hovered ? c.ink : c.muted2} style={{ flex: 1 }}>{x.label}</T>{x.n ? <T size={12} weight="black" color={c.alert}>{x.n}</T> : null}</>}
                    </Pressable>))}</View> : null}
                </View>
                );
              })}
            </View>
          ))}
          {foot}
        </ScrollView>
      </View></Shade>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ScrollView key={on ?? ""} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ width: "100%", maxWidth: max + 80, alignSelf: "center", paddingHorizontal: 40, paddingTop: 24, paddingBottom: 40, gap: 12 }}>{children}</ScrollView>
        <View style={{ position: "absolute", top: 14, right: 14 }}><CloseEsc /></View>
      </View>
    </View>
  );
}
/** the name of what's open, with anything you can do to it at the right */
export function MenuTitle({ children, sub, right }: { children: string; sub?: string; right?: ReactNode }) {
  const c = useColors();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 36, paddingRight: 30 }}><View style={{ flex: 1, gap: 2 }}><T size={22} weight="display" asis>{children}</T>{sub ? <T size={14.5} color={c.muted2}>{sub}</T> : null}</View>{right}</View>;
}

/** A section that is a popup on a phone and simply the right-hand side on a computer. */
export function Pane({ open, onClose, title, sub, max, children }: { open: boolean; onClose: () => void; title: string; sub?: string; max?: `${number}%`; children: ReactNode }) {
  const wide = useWide();
  if (!wide) return <Sheet open={open} onClose={onClose} title={title} sub={sub} max={max}>{children}</Sheet>;
  if (!open) return null;
  return <View style={{ gap: 12 }}><MenuTitle sub={sub}>{title}</MenuTitle>{children}</View>;
}
