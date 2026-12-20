import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, View, type LayoutChangeEvent } from "react-native";
import { PIN_STOPS } from "@/lib/pins";
import { useColors, fx } from "@/lib/theme";
import { Icon } from "./Icon";
import { T } from "./ui";

type Key = (typeof PIN_STOPS)[number]["key"];
const KNOB = 48;

/** Drag a circle across the five kinds (or tap one). Snaps to the nearest stop. */
export function PinSelector({ value, onChange }: { value: Key; onChange: (k: Key) => void }) {
  const c = useColors();
  const n = PIN_STOPS.length;
  const [w, setW] = useState(0);
  const idx = Math.max(0, PIN_STOPS.findIndex((s) => s.key === value));
  const [hover, setHover] = useState(idx);
  const x = useRef(new Animated.Value(0)).current;
  const track = useRef<import("react").ComponentRef<typeof View>>(null);
  const left = useRef(0);
  const seg = (w - 8) / n;
  const xFor = (i: number) => 4 + seg * i + (seg - KNOB) / 2;

  useEffect(() => {
    if (!w) return;
    setHover(idx);
    Animated.spring(x, { toValue: xFor(idx), useNativeDriver: true, friction: 7, tension: 90 }).start();
  }, [idx, w]); // eslint-disable-line react-hooks/exhaustive-deps

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 5 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderMove: (_e, g) => {
      const lx = g.moveX - left.current;
      const f = Math.max(0, Math.min(n - 1, (lx - 4) / seg - 0.5));
      x.setValue(xFor(f));
      const k = Math.round(f);
      setHover((h) => { if (h !== k) Haptics.selectionAsync().catch(() => {}); return k; });
    },
    onPanResponderRelease: (_e, g) => {
      const f = Math.max(0, Math.min(n - 1, (g.moveX - left.current - 4) / seg - 0.5));
      const k = Math.round(f);
      Animated.spring(x, { toValue: xFor(k), useNativeDriver: true, friction: 7, tension: 90 }).start();
      onChange(PIN_STOPS[k].key);
    },
  }), [seg, n, onChange]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = PIN_STOPS[hover] ?? PIN_STOPS[0];
  return (
    <View style={{ gap: 6 }}>
      <View
        accessibilityRole="radiogroup"
        ref={track}
        onLayout={(e: LayoutChangeEvent) => { setW(e.nativeEvent.layout.width); track.current?.measureInWindow((px: number) => { left.current = px; }); }}
        {...pan.panHandlers}
        style={{ height: 56, padding: 4, borderRadius: 28, backgroundColor: c.soft, flexDirection: "row" }}
      >
        {w ? (
          <Animated.View pointerEvents="none" style={{ position: "absolute", top: 4, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: c[cur.color] as string, alignItems: "center", justifyContent: "center", transform: [{ translateX: x }], shadowColor: fx.ink, shadowOpacity: 0.22, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, zIndex: 1 }}>
            <Icon d={cur.icon} size={20} color={fx.ink} stroke={2.1} />
          </Animated.View>
        ) : null}
        {PIN_STOPS.map((s) => (
          <Pressable key={s.key} accessibilityRole="radio" accessibilityLabel={s.label} accessibilityState={{ checked: s.key === value }} onPress={() => onChange(s.key)} style={{ flex: 1, alignItems: "center", justifyContent: "center", opacity: 0.45 }}>
            <Icon d={s.icon} size={18} color={c.ink} stroke={2} />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", paddingHorizontal: 4 }}>
        {PIN_STOPS.map((s, i) => (
          <T key={s.key} size={12} weight={i === hover ? "black" : "bold"} color={i === hover ? c.ink : c.muted2} center style={{ flex: 1 }} lines={1}>{s.label}</T>
        ))}
      </View>
    </View>
  );
}
