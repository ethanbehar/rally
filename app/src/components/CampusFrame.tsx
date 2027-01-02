// Campus on a computer: the categories stay down the left, like the sections of a shop, and what's in the one you're on
// fills the rest in a grid. A phone keeps its one column.
import type { ReactNode } from "react";
import { Platform, Pressable, View, useWindowDimensions } from "react-native";
import { goCat, useCampusCats } from "@/components/CampusCats";
import { Icon, type IconName } from "@/components/Icon";
import { T } from "@/components/ui";
import { rad, useColors } from "@/lib/theme";
import { useSchool } from "@/hooks/data";
import { useWide } from "@/lib/wide";

const ICON: Record<string, IconName> = { events: "cal", places: "pin", orgs: "people", services: "tool", talent: "music", opportunities: "cap", housing: "home", people: "smile", tasks: "dollar" };
/** how wide what's beside it gets */
export const CAMPUS_COL = 1020;
export function CampusMenu({ current, places, inTab }: { current: string; /** what this town's page is called */ places?: string; /** the category is part of the campus tab itself, not a page over it */ inTab?: boolean }) {
  const school = useSchool(), c = useColors(), cats = useCampusCats(places ?? "around " + (school.data?.city ?? "town").split(",")[0].toLowerCase()), wide = useWide(), room = useWindowDimensions().width >= 1080;
  if (!wide || !room) return null;
  const list = [...cats.slice(0, 3), { key: "tasks", title: "tasks", sub: "", seg: "tasks" as never }, ...cats.slice(3)];
  return (
    <View accessibilityRole="menu" style={{ width: 210, paddingTop: 20, paddingLeft: 18, paddingRight: 6, gap: 2 }}>
      {list.map((k) => { const on = k.key === current; return (
        <Pressable key={k.key} accessibilityRole="menuitem" accessibilityState={{ selected: on }} onPress={() => { if (!on) goCat(k, !inTab); }} style={(s) => ({ flexDirection: "row", alignItems: "center", gap: 11, height: 38, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: on ? c.edge : s.pressed || (s as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
          <Icon name={ICON[k.key] ?? "compass"} size={17} color={on ? c.ink : c.muted2} /><T size={15} weight={on ? "bold" : "semi"} lines={1} style={{ flex: 1 }}>{k.title}</T>
        </Pressable>); })}
    </View>);
}
/** things side by side on a computer, as many as fit; one under another on a phone */
export function Deck({ children, min = 300, gap = 12 }: { children: ReactNode; min?: number; gap?: number }) {
  const wide = useWide() && Platform.OS === "web";
  return <View style={wide ? ({ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))`, gap: 14, alignItems: "start" } as object) : { gap }}>{children}</View>;
}
