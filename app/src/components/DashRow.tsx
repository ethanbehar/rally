// A list in the club dashboard: one box, one line a row. The name first, then what there is to say about it on the same line.
import type { ReactNode } from "react";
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
      <T size={15} weight="bold" asis lines={1} color={off ? c.muted2 : c.ink} style={{ flex: wide ? 1.3 : 1, minWidth: 0 }}>{title}</T>
      {wide ? said.map((x, i) => <T key={i} size={14} color={c.muted2} asis lines={1} style={{ flex: 1, minWidth: 0 }}>{x}</T>) : said[0]?.trim() ? <T size={13.5} color={c.muted2} asis lines={1} style={{ flexShrink: 1, maxWidth: "45%" }}>{said[0]}</T> : null}
      {at ? <T size={14} color={c.muted2} asis lines={1}>{at}</T> : null}
      {right}
    </Pressable>
  );
}
