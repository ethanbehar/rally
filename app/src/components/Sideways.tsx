// A row of things you move along: photos one at a time, what members said. A finger swipes it; a mouse gets an arrow at each end
// that has more, and the dots under it can be pressed.
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, View, type ScrollViewProps } from "react-native";
import { Icon } from "@/components/Icon";

export function Sideways({ paged, n, color = "#1E1611", bare, show, end, children, style, contentContainerStyle }: { /** one fills it at a time */ paged?: boolean; /** how many there are: dots under it */ n?: number; color?: string; /** words, with no picture behind them: the arrows sit lower */ bare?: boolean; /** go to this one */ show?: number | null; /** go to the far end */ end?: boolean; children: ReactNode } & Pick<ScrollViewProps, "style" | "contentContainerStyle">) {
  const at = useRef<ComponentRef<typeof ScrollView>>(null), [w, setW] = useState(0), [all, setAll] = useState(0), [x, setX] = useState(0), page = w ? Math.round(x / w) : 0;
  const to = (px: number) => at.current?.scrollTo({ x: Math.max(0, Math.min(all - w, px)), animated: true }), step = paged ? w : Math.round(w * 0.7);
  useEffect(() => { if (paged && w && show !== undefined && show !== null && show >= 0 && show !== page) to(show * w); }, [show, all]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (end && w) to(all); }, [end, all]);   // eslint-disable-line react-hooks/exhaustive-deps
  const arrow = (dir: 1 | -1) => (
    <Pressable accessibilityRole="button" accessibilityLabel={dir > 0 ? "Next" : "Back"} {...({ dataSet: { mouse: "1", round: "1" } } as object)} onPress={(e) => { e.stopPropagation?.(); to((paged ? page * w : x) + dir * step); }} style={({ pressed }) => ({ position: "absolute", [dir > 0 ? "right" : "left"]: bare ? 0 : 12, top: "50%", marginTop: -19, width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", zIndex: 4, backgroundColor: "rgba(20,14,10,0.62)", opacity: pressed ? 0.7 : 1 })}>
      <View style={dir < 0 ? { transform: [{ rotate: "180deg" }] } : undefined}><Icon name="chevron" size={13} color="#FFFDF6" stroke={2.8} /></View>
    </Pressable>);
  return (
    <View style={{ gap: 8 }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        <ScrollView ref={at} horizontal pagingEnabled={paged} showsHorizontalScrollIndicator={false} onContentSizeChange={(cw) => setAll(cw)} onScroll={(e) => setX(e.nativeEvent.contentOffset.x)} scrollEventThrottle={32} style={style} contentContainerStyle={contentContainerStyle}>{children}</ScrollView>
        {Platform.OS === "web" && all > w + 8 ? <>{x > 8 ? arrow(-1) : null}{x < all - w - 8 ? arrow(1) : null}</> : null}
      </View>
      {n && n > 1 ? <View style={{ flexDirection: "row", justifyContent: "center" }}>{Array.from({ length: n }, (_, i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${i + 1} of ${n}`} onPress={() => to(i * w)} style={{ width: i === page ? 21 : 11, height: 22, alignItems: "center", justifyContent: "center" }}><View {...({ dataSet: { round: "1" } } as object)} style={{ width: i === page ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: color, opacity: i === page ? 0.9 : 0.3 }} /></Pressable>)}</View> : null}
    </View>);
}
