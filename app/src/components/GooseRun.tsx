// The pull-to-refresh goose, like Reddit's: as you pull it crouches and leans back, getting ready; let go and it
// runs (in place, with its little legs going and dust flying off behind it) until the new stuff is in.
import { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { Image } from "expo-image";

export function GooseRun({ pull, running, size = 46 }: { pull: Animated.Value; running: boolean; size?: number }) {
  const step = useRef(new Animated.Value(0)).current;   // 0..1, one stride
  useEffect(() => {
    if (!running) { step.stopAnimation(); step.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(step, { toValue: 1, duration: 260, easing: Easing.linear, useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [running, step]);
  // getting ready: squat down and lean back the further you pull
  const ready = pull.interpolate({ inputRange: [0, 30, 84], outputRange: [0, 0.25, 1], extrapolate: "clamp" });
  const bob = step.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -5, 0, -5, 0] });
  const tilt = step.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: ["6deg", "10deg", "6deg", "2deg", "6deg"] });
  const legA = step.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["-35deg", "35deg", "-35deg"] });
  const legB = step.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["35deg", "-35deg", "35deg"] });
  const dust = (k: number) => {
    const p = Animated.modulo(Animated.add(step, k / 3), 1);
    return (
      <Animated.View key={k} style={{ position: "absolute", left: size * 0.05, bottom: 6 + k * 5, width: 10 + k * 3, height: 3, borderRadius: 2, backgroundColor: "rgba(120,98,86,0.45)",
        opacity: running ? p.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.9, 0] }) : 0,
        transform: [{ translateX: p.interpolate({ inputRange: [0, 1], outputRange: [0, -26] }) }] }} />
    );
  };
  const leg = (rot: Animated.AnimatedInterpolation<string>, x: number) => (
    <Animated.View style={{ position: "absolute", bottom: 0, left: size * x, width: 3, height: 9, borderRadius: 2, backgroundColor: "#E2A24A", opacity: running ? 1 : 0, transform: [{ translateY: -4 }, { rotate: rot }, { translateY: 4 }] }} />
  );
  return (
    <View style={{ width: size * 1.6, height: size + 8, alignItems: "center", justifyContent: "flex-end" }}>
      {[0, 1, 2].map(dust)}
      {leg(legA, 0.62)}{leg(legB, 0.74)}
      <Animated.View style={{ marginBottom: running ? 7 : 2, transform: [
        { translateY: running ? bob : ready.interpolate({ inputRange: [0, 1], outputRange: [0, 4] }) },
        { rotate: running ? tilt : ready.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-14deg"] }) },
        { scaleY: running ? 1 : ready.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }) },
        { scaleX: running ? 1 : ready.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
      ] }}>
        <Image source={require("../../assets/goose.png")} style={{ width: size * (400 / 388), height: size }} contentFit="contain" />
      </Animated.View>
    </View>
  );
}
