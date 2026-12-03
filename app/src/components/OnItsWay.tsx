// While a sign-in code is on its way (school mail takes about half a minute): the goose carries it along a little
// track, with a line saying what's happening, so the wait feels like something is going on rather than nothing.
import { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { Logo, T } from "@/components/ui";
import { useColors } from "@/lib/theme";

const TRIP = 30_000;
const LINES: [number, string][] = [
  [0, "writing your code on a tiny envelope"],
  [6, "the goose is waddling it over"],
  [14, "getting it past your school's mail check"],
  [22, "almost there"],
  [30, "should be in your inbox now · not there? check junk"],
];

export function OnItsWay({ sentAt, now }: { sentAt: number; now: number }) {
  const c = useColors();
  const p = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const w = useRef(0);
  useEffect(() => {
    const done = Math.min(1, (Date.now() - sentAt) / TRIP);
    p.setValue(done);
    if (done < 1) Animated.timing(p, { toValue: 1, duration: TRIP * (1 - done), easing: Easing.linear, useNativeDriver: false }).start();
    return () => p.stopAnimation();
  }, [sentAt, p]);
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      Animated.timing(bob, { toValue: 0, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [bob]);
  const secs = Math.floor((now - sentAt) / 1000);
  const line = [...LINES].reverse().find(([t]) => secs >= t)?.[1] ?? LINES[0][1];
  const arrived = secs >= 30;
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 8, paddingVertical: 4 }}>
      <View onLayout={(e) => { w.current = e.nativeEvent.layout.width; }} style={{ height: 34, justifyContent: "flex-end" }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft, overflow: "hidden" }}>
          <Animated.View style={{ height: 6, borderRadius: 3, backgroundColor: c.rose, width: p.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }} />
        </View>
        {/* the goose rides the front of the bar, bobbing; it stands still once it has arrived */}
        <Animated.View pointerEvents="none" style={{ position: "absolute", bottom: 2, left: p.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }), marginLeft: -14, transform: [{ translateY: arrived ? 0 : bob.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] }}>
          <Logo height={28} />
        </Animated.View>
      </View>
      <T size={12.5} weight={arrived ? "bold" : "regular"} color={arrived ? c.ink : c.muted2}>{line}</T>
    </View>
  );
}
