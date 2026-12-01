import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Text, View } from "react-native";
import { fonts, useColors } from "@/lib/theme";
import { Logo, T } from "./ui";

const WORDS = ["events", "clubs", "side tasks", "campus"];
const ROW = 40;

/** The opening beat, timed like the prototype's: the goose pops in, the words under "rally" roll quickly through
 *  what it does (events, clubs, side tasks) and land on "campus", "all in one place" fades up, then the app shows. */
export function Splash() {
  const c = useColors();
  const [gone, setGone] = useState(false);
  const pop = useRef(new Animated.Value(0)).current;
  const name = useRef(new Animated.Value(0)).current;
  const roll = useRef(new Animated.Value(0)).current;
  const tag = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const n = false;   // plain JS animation: the same on the phone and in the browser
    Animated.timing(pop, { toValue: 1, duration: 450, easing: Easing.bezier(0.2, 1.4, 0.4, 1), useNativeDriver: n }).start();
    Animated.timing(name, { toValue: 1, duration: 350, delay: 80, easing: Easing.out(Easing.quad), useNativeDriver: n }).start();
    Animated.timing(roll, { toValue: WORDS.length - 1, duration: 750, delay: 250, easing: Easing.bezier(0.3, 0.05, 0.15, 1), useNativeDriver: n }).start();
    Animated.timing(tag, { toValue: 1, duration: 300, delay: 1000, easing: Easing.out(Easing.quad), useNativeDriver: n }).start();
    Animated.timing(fade, { toValue: 0, duration: 350, delay: 1550, easing: Easing.out(Easing.quad), useNativeDriver: n }).start(() => setGone(true));
  }, [pop, name, roll, tag, fade]);
  if (gone) return null;
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 60, backgroundColor: c.bg, alignItems: "center", justifyContent: "center", gap: 14, paddingBottom: 40, opacity: fade }}>
      <Animated.View style={{ opacity: pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
        <Logo height={116} />
      </Animated.View>
      <Animated.View style={{ opacity: name }}><T size={46} weight="display" style={{ letterSpacing: -1, lineHeight: 48 }}>rally</T></Animated.View>
      <Animated.View style={{ width: 300, height: ROW, overflow: "hidden", opacity: name }}>
        <Animated.View style={{ transform: [{ translateY: roll.interpolate({ inputRange: [0, WORDS.length - 1], outputRange: [0, -(WORDS.length - 1) * ROW] }) }] }}>
          {WORDS.map((w, i) => (
            <View key={w} style={{ height: ROW, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: ROW, color: i % 2 ? "#c8878b" : c.money }}>{w}</Text>
            </View>
          ))}
        </Animated.View>
      </Animated.View>
      <Animated.View style={{ marginTop: -6, opacity: tag, transform: [{ translateY: tag.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
        <T size={15} color={c.muted}>all in one place</T>
      </Animated.View>
    </Animated.View>
  );
}
