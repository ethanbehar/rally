import { fx } from "@/lib/theme";
// When a post goes out, the goose takes off in its plane from the + button, loops up the screen leaving a dotted
// trail, and is gone. A second and a half, once per post.
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Modal, Platform, View, useWindowDimensions } from "react-native";
import { GooseRide, seasonRide, type Ride } from "@/components/GooseRide";
import { useHomeLook } from "@/components/HomeExtras";
import { onPosted } from "@/lib/posted";

const N = 44;   // points along the path
export function Takeoff() {
  const lookQ = useHomeLook();
  const ride = (lookQ.data?.ride ?? seasonRide()) as Ride | "none";
  const { width: W, height: H } = useWindowDimensions();
  const [on, setOn] = useState(false);
  const t = useRef(new Animated.Value(0)).current;
  // from the + button (bottom right), a climb to the left with two loops in it, out through the top
  const path = useMemo(() => Array.from({ length: N }, (_, i) => {
    const k = i / (N - 1), loop = Math.sin(k * Math.PI * 4);
    return { x: W - 96 - k * (W * 0.55) + Math.cos(k * Math.PI * 4) * 46 - 46, y: H - 170 - k * (H * 0.86) + loop * 54 };
  }), [W, H]);
  useEffect(() => onPosted(() => {
    setOn(true); t.setValue(0);
    Animated.timing(t, { toValue: 1, duration: 1700, easing: Easing.bezier(0.45, 0.05, 0.4, 1), useNativeDriver: Platform.OS !== "web" }).start(() => setOn(false));
  }), [t]);
  if (!on) return null;
  const ks = path.map((_, i) => i / (N - 1));
  const angle = path.map((p, i) => { const q = path[Math.min(N - 1, i + 1)], r = path[Math.max(0, i - 1)]; return `${Math.max(-50, Math.min(50, (Math.atan2(q.y - r.y, -(q.x - r.x)) * 180) / Math.PI))}deg`; });
  return (
    <Modal visible transparent animationType="none">
      <View pointerEvents="none" style={{ flex: 1 }}>
        {path.filter((_, i) => i % 2 === 1).map((p, j) => { const k = (j * 2 + 1) / (N - 1); return (
          <Animated.View key={j} style={{ position: "absolute", left: p.x + 44, top: p.y + 34, width: 6, height: 6, borderRadius: 3, backgroundColor: fx.cream, borderWidth: 1, borderColor: "#6B5048",
            opacity: t.interpolate({ inputRange: [Math.max(0, k - 0.001), Math.min(0.999, k + 0.04), Math.min(1, k + 0.3), Math.min(1, k + 0.45) + 0.0005], outputRange: [0, 1, 1, 0], extrapolate: "clamp" }) }} />
        ); })}
        {/* the plane is drawn facing right, so it's flipped to fly left */}
        <Animated.View style={{ position: "absolute", left: 0, top: 0, transform: [{ translateX: t.interpolate({ inputRange: ks, outputRange: path.map((p) => p.x) }) }, { translateY: t.interpolate({ inputRange: ks, outputRange: path.map((p) => p.y) }) }, { rotate: t.interpolate({ inputRange: ks, outputRange: angle }) }, { scaleX: -1 }] }}>
          {ride === "none" ? null : <GooseRide ride={ride} height={64} play={false} />}
        </Animated.View>
      </View>
    </Modal>
  );
}
