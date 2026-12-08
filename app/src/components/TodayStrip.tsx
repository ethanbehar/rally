// The things on home that are waiting on you today (a check-in, an event you're hosting, "still going?", how was it),
// as one card you slide through instead of a stack that pushes the feed down the page.
import { Children, cloneElement, isValidElement, useRef, useState, type ReactNode } from "react";
import { Animated, Platform, ScrollView, View } from "react-native";
import { useColors } from "@/lib/theme";
import { Row, T } from "./ui";

export function TodayStrip({ children }: { children: ReactNode }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;   // how far the cards have slid, so the dots can follow along
  const [at_, setAt] = useState(0);
  const [hs, setHs] = useState<Record<number, number>>({});   // each card's height, so the strip is only as tall as the one showing
  const kids = Children.toArray(children);
  const at = Math.min(at_, Math.max(0, kids.length - 1));
  if (!kids.length) return null;
  if (kids.length === 1) return <View key="one" style={{ marginHorizontal: 4 }}>{kids[0]}</View>;
  const gap = 8, cw = Math.max(0, w - 36);
  // every card is as tall as the tallest one, so the strip doesn't change height as you slide and the feed below stays put
  const tall = Math.max(0, ...Object.values(hs));
  const fill = (k: ReactNode) => {
    if (!tall || !isValidElement(k)) return k;
    const st = (k.props as any).style;
    return cloneElement(k as any, { style: typeof st === "function" ? (a: unknown) => [st(a), { minHeight: tall }] : [st, { minHeight: tall }] });
  };
  return (
    // its own key: going from one card to several must mount a fresh view, or the web never measures it and the cards don't appear
    <View key="many" onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 6 }}>
      <Row gap={8} style={{ paddingHorizontal: 10 }}>
        <T size={12.5} weight="black" color={c.muted2} style={{ flex: 1 }}>today</T>
        <View accessibilityLabel={`${at + 1} of ${kids.length}`} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          {/* small and quiet; the long one stretches from dot to dot as the cards move, not after they land */}
          {kids.map((_, i) => {
            const step = Math.max(1, cw + gap), near = [(i - 1) * step, i * step, (i + 1) * step];
            return <Animated.View key={i} style={{ height: 4, borderRadius: 2, backgroundColor: c.muted2,
              width: x.interpolate({ inputRange: near, outputRange: [4, 10, 4], extrapolate: "clamp" }),
              opacity: x.interpolate({ inputRange: near, outputRange: [0.28, 0.6, 0.28], extrapolate: "clamp" }) }} />;
          })}
        </View>
      </Row>
      {w ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} pagingEnabled={false} snapToInterval={cw + gap} snapToAlignment="start" decelerationRate="fast" scrollEventThrottle={16}
          // on the web the browser does the snapping itself, one card per flick
          style={[tall ? { height: tall + 2 } : null, Platform.OS === "web" ? ({ scrollSnapType: "x mandatory", overscrollBehaviorX: "contain" } as object) : null]}
          onScroll={(e) => { x.setValue(e.nativeEvent.contentOffset.x); setAt(Math.max(0, Math.min(kids.length - 1, Math.round(e.nativeEvent.contentOffset.x / (cw + gap))))); }}
          contentContainerStyle={{ paddingHorizontal: 4, gap, alignItems: "flex-start" }}>
          {kids.map((k, i) => <View key={i} style={[{ width: cw }, Platform.OS === "web" ? ({ scrollSnapAlign: "start", scrollSnapStop: "always", scrollMarginLeft: 4 } as object) : null]} onLayout={(e) => { const h = Math.ceil(e.nativeEvent.layout.height); if (h && (hs[i] ?? 0) < h) setHs((x) => ({ ...x, [i]: h })); }}>{fill(k)}</View>)}
        </ScrollView>
      ) : null}
    </View>
  );
}
