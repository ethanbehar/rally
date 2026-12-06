// Usage drawn on the app itself: a phone with rally's floating tab bar along the bottom, and above each tab the parts
// of rally you reach from it, as the app's own cream cards. Each says what share of active people opened it, with a
// thin ink bar for the same number. One colour, like the rest of the numbers page.
import { View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { T } from "@/components/ui";
import { useColors, rad, fx } from "@/lib/theme";

type F = { name: string; views: number; people: number; before: number };
const COLS: { tab: string; label: string; icon: IconName; under: [string, string, IconName][] }[] = [
  { tab: "home feed", label: "home", icon: "home", under: [["events", "events", "cal"], ["tasks & money", "tasks", "dollar"], ["notifications", "alerts", "bell"]] },
  { tab: "chats & friends", label: "social", icon: "people", under: [["orgs", "orgs", "people"], ["map", "map", "map"], ["halls & class", "halls", "cap"]] },
  { tab: "campus", label: "campus", icon: "pin", under: [["deals", "deals", "star"], ["services", "services", "tool"], ["housing & market", "market", "box"], ["places & passport", "places", "pin"]] },
  { tab: "profiles", label: "you", icon: "smile", under: [["schedule", "schedule", "clock"], ["posting", "posting", "edit"]] },
];

export function AppMap({ features, people }: { features: F[]; people: number }) {
  const c = useColors();
  const by = Object.fromEntries(features.map((f) => [f.name, f]));
  const pct = (name: string) => (people ? Math.round(((by[name]?.people ?? 0) / people) * 100) : 0);
  const bar = (p: number) => (
    <View style={{ alignSelf: "stretch", height: 3, borderRadius: 2, backgroundColor: c.soft, overflow: "hidden" }}>
      <View style={{ width: `${Math.min(100, p)}%`, height: 3, backgroundColor: c.ink }} />
    </View>
  );
  const card = (name: string, label: string, icon: IconName) => {
    const p = pct(name);
    return (
      <View key={name} accessibilityLabel={`${label}: ${p}% of people, ${by[name]?.views ?? 0} views`} style={{ paddingVertical: 7, paddingHorizontal: 7, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Icon name={icon} size={11} color={c.muted2} /><T size={10.5} weight="bold" color={c.muted2} lines={1} style={{ flex: 1 }}>{label}</T></View>
        <T size={15} weight="black" style={{ lineHeight: 17 }}>{p}%</T>
        {bar(p)}
      </View>
    );
  };
  return (
    <View style={{ alignItems: "center" }}>
      <View style={{ width: "100%", maxWidth: 340, padding: 8, paddingTop: 12, borderRadius: 30, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.bg, gap: 8 }}>
        <View style={{ alignSelf: "center", width: 60, height: 5, borderRadius: 3, backgroundColor: c.grey1, marginBottom: 2 }} />
        {/* what sits behind each tab, stacked above it */}
        <View style={{ flexDirection: "row", gap: 5, alignItems: "flex-end", minHeight: 210 }}>
          {COLS.map((col) => <View key={col.tab} style={{ flex: 1, gap: 5 }}>{col.under.map(([n, l, i]) => card(n, l, i))}</View>)}
        </View>
        {/* the tab bar, as the app draws it: a floating cream pill, icon over label */}
        <View style={{ flexDirection: "row", padding: 5, borderRadius: 26, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, shadowColor: fx.shadow, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }}>
          {COLS.map((col) => {
            const p = pct(col.tab);
            return (
              <View key={col.tab} accessibilityLabel={`${col.label}: ${p}% of people`} style={{ flex: 1, alignItems: "center", gap: 2, paddingVertical: 6 }}>
                <Icon name={col.icon} size={17} color={c.ink} />
                <T size={10.5} weight="bold">{col.label}</T>
                <T size={13} weight="black">{p}%</T>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}
