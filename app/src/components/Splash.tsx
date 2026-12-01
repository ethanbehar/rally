import { useEffect, useRef, useState } from "react";
import { Animated, Easing } from "react-native";
import { useColors } from "@/lib/theme";
import { Logo, T } from "./ui";

/** The opening beat from the prototype: the duck pops in on paper, then the app fades up underneath. */
export function Splash() {
  const c = useColors();
  const [gone, setGone] = useState(false);
  const pop = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.timing(pop, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
      Animated.delay(380),
      Animated.timing(fade, { toValue: 0, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start(() => setGone(true));
  }, [pop, fade]);
  if (gone) return null;
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, backgroundColor: c.bg, alignItems: "center", justifyContent: "center", gap: 10, opacity: fade }}>
      <Animated.View style={{ alignItems: "center", gap: 8, opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>
        <Logo height={86} />
        <T size={34} weight="display">rally</T>
      </Animated.View>
    </Animated.View>
  );
}
