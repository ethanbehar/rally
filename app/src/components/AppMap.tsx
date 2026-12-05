// Usage drawn on the app itself: a phone with the four tabs along the bottom, and above each tab the parts of
// rally you reach from it. The darker a block, the bigger the share of active people who opened it.
import { View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { T } from "@/components/ui";
import { useColors } from "@/lib/theme";

type F = { name: string; views: number; people: number; before: number };
const COLS: { tab: string; label: string; icon: IconName; under: [string, string, IconName][] }[] = [
  { tab: "home feed", label: "home", icon: "home", under: [["events", "events", "cal"], ["tasks & money", "tasks", "dollar"], ["notifications", "bell", "bell"]] },
  { tab: "chats & friends", label: "social", icon: "people", under: [["orgs", "orgs", "people"], ["map", "map", "map"], ["halls & class", "halls", "cap"]] },
  { tab: "campus", label: "campus", icon: "pin", under: [["deals", "deals", "star"], ["services", "services", "tool"], ["housing & market", "housing", "box"], ["places & passport", "places", "pin"]] },
  { tab: "profiles", label: "you", icon: "smile", under: [["schedule", "schedule", "clock"], ["posting", "posting", "edit"]] },
];

export function AppMap({ features, people }: { features: F[]; people: number }) {
  const c = useColors();
  const by = Object.fromEntries(features.map((f) => [f.name, f]));
  const pct = (name: string) => (people ? Math.round(((by[name]?.people ?? 0) / people) * 100) : 0);
  // cream to rose: how much of the app's active crowd touched it
  const tint = (p: number) => `rgba(200,135,139,${(0.08 + Math.min(1, p / 100) * 0.82).toFixed(2)})`;
  const ink = (p: number) => (p >= 55 ? "#fffdf6" : c.ink);
  const cell = (name: string, label: string, icon: IconName, big?: boolean) => {
    const p = pct(name), f = by[name];
    return (
      <View key={name} accessibilityLabel={`${label}: ${p}% of people, ${f?.views ?? 0} views`} style={{ height: big ? 58 : 50, borderRadius: big ? 14 : 11, backgroundColor: tint(p), alignItems: "center", justifyContent: "center", gap: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Icon name={icon} size={big ? 14 : 11} color={ink(p)} /><T size={big ? 16 : 13.5} weight="black" color={ink(p)}>{p}%</T></View>
        <T size={10.5} weight="bold" color={ink(p)} lines={1}>{label}</T>
      </View>
    );
  };
  return (
    <View style={{ alignItems: "center", gap: 10 }}>
      <View style={{ width: "100%", maxWidth: 340, padding: 10, paddingTop: 16, borderRadius: 34, borderWidth: 3, borderColor: c.ink, backgroundColor: c.bg, gap: 8 }}>
        <View style={{ alignSelf: "center", width: 74, height: 6, borderRadius: 3, backgroundColor: c.ink, opacity: 0.85, marginBottom: 4 }} />
        {/* what sits behind each tab, stacked above it */}
        <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-end", minHeight: 224 }}>
          {COLS.map((col) => <View key={col.tab} style={{ flex: 1, gap: 6 }}>{col.under.map(([n, l, i]) => cell(n, l, i))}</View>)}
        </View>
        {/* the tab bar */}
        <View style={{ flexDirection: "row", gap: 6, padding: 6, borderRadius: 22, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          {COLS.map((col) => <View key={col.tab} style={{ flex: 1 }}>{cell(col.tab, col.label, col.icon, true)}</View>)}
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <T size={11.5} color={c.muted2}>few</T>
        {[5, 30, 55, 80, 100].map((p) => <View key={p} style={{ width: 22, height: 10, borderRadius: 3, backgroundColor: tint(p) }} />)}
        <T size={11.5} color={c.muted2}>most people</T>
      </View>
    </View>
  );
}
