// The things on home that are waiting on you today (a check-in, an event you're hosting, "still going?", how was it),
// as one card you slide through instead of a stack that pushes the feed down the page.
import { Children, useState, type ReactNode } from "react";
import { Platform, ScrollView, View } from "react-native";
import { useColors } from "@/lib/theme";
import { Row, T } from "./ui";

export function TodayStrip({ children }: { children: ReactNode }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const [at_, setAt] = useState(0);
  const [hs, setHs] = useState<Record<number, number>>({});   // each card's height, so the strip is only as tall as the one showing
  const kids = Children.toArray(children);
  const at = Math.min(at_, Math.max(0, kids.length - 1));
  if (!kids.length) return null;
  if (kids.length === 1) return <View style={{ marginHorizontal: 4 }}>{kids[0]}</View>;
  const gap = 8, cw = Math.max(0, w - 36);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 6 }}>
      <Row gap={8} style={{ paddingHorizontal: 10 }}>
        <T size={12.5} weight="black" color={c.muted2} style={{ flex: 1 }}>today</T>
        <View accessibilityLabel={`${at + 1} of ${kids.length}`} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          {kids.map((_, i) => <View key={i} style={{ width: i === at ? 14 : 5, height: 5, borderRadius: 3, backgroundColor: i === at ? c.ink : c.grey2 }} />)}
        </View>
      </Row>
      {w ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} pagingEnabled={false} snapToInterval={cw + gap} snapToAlignment="start" decelerationRate="fast" scrollEventThrottle={32}
          // on the web the browser does the snapping itself, one card per flick
          style={[hs[at] ? { height: hs[at] + 2 } : null, Platform.OS === "web" ? ({ scrollSnapType: "x mandatory", overscrollBehaviorX: "contain" } as object) : null]}
          onScroll={(e) => setAt(Math.max(0, Math.min(kids.length - 1, Math.round(e.nativeEvent.contentOffset.x / (cw + gap)))))}
          contentContainerStyle={{ paddingHorizontal: 4, gap, alignItems: "flex-start" }}>
          {kids.map((k, i) => <View key={i} style={[{ width: cw }, Platform.OS === "web" ? ({ scrollSnapAlign: "start", scrollSnapStop: "always", scrollMarginLeft: 4 } as object) : null]} onLayout={(e) => { const h = Math.ceil(e.nativeEvent.layout.height); if (h && hs[i] !== h) setHs((x) => ({ ...x, [i]: h })); }}>{k}</View>)}
        </ScrollView>
      ) : null}
    </View>
  );
}
