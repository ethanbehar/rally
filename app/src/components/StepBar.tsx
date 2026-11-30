import { useEffect, useRef } from "react";
import { Animated, View } from "react-native";
import type { Seg } from "@/lib/taskFlow";
import { useColors } from "@/lib/theme";
import { T } from "./ui";

/** Segmented progress: done = rose, current = pulsing, todo = line color. */
export function StepBar({ segs, labels = true, height = 5, onDark = false }: { segs: Seg[]; labels?: boolean; height?: number; onDark?: boolean }) {
  const c = useColors();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 0, duration: 800, useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const nowBg = pulse.interpolate({ inputRange: [0, 1], outputRange: [onDark ? "rgba(255,253,246,0.25)" : c.line, "#e6b4b8"] });
  return (
    <View style={{ flexDirection: "row", gap: 4 }}>
      {segs.map((s) => (
        <View key={s.label} style={{ flex: 1, gap: 5 }}>
          <Animated.View style={{ height, borderRadius: height, backgroundColor: s.state === "done" ? c.rose : s.state === "now" ? nowBg : onDark ? "rgba(255,253,246,0.25)" : c.line }} />
          {labels ? <T size={10.5} weight={s.state === "now" ? "black" : "bold"} color={s.state === "todo" ? c.muted : c.ink} lines={1}>{s.label}</T> : null}
        </View>
      ))}
    </View>
  );
}
