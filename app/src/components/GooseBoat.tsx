// The loading mascot: the goose in a little boat, bobbing along on rolling waves.
import { Image } from "expo-image";
import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, View } from "react-native";

import { fx } from "@/lib/theme";
const native = Platform.OS !== "web";

export function GooseBoat({ size = 64 }: { size?: number }) {
  const bob = useRef(new Animated.Value(0)).current;
  const sea = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 620, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(bob, { toValue: 0, duration: 620, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
    ]));
    const b = Animated.loop(Animated.timing(sea, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: native }));
    a.start(); b.start();
    return () => { a.stop(); b.stop(); };
  }, [bob, sea]);
  const u = size / 64;                 // everything is drawn for 64 and scaled
  const wave = 14 * u;                 // one wave's width
  const row = (color: string, top: number, dir: 1 | -1, n: number) => (
    <Animated.View style={{ position: "absolute", left: -wave, top, flexDirection: "row", transform: [{ translateX: sea.interpolate({ inputRange: [0, 1], outputRange: dir === 1 ? [0, wave] : [wave, 0] }) }] }}>
      {Array.from({ length: n }, (_, i) => <View key={i} style={{ width: wave, height: wave, borderRadius: wave / 2, backgroundColor: color }} />)}
    </Animated.View>
  );
  return (
    <View accessibilityLabel="Loading" style={{ width: 84 * u, height: 72 * u, paddingTop: 9 * u, alignItems: "center", overflow: "hidden" }}>
      <Animated.View style={{ alignItems: "center", transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [1.5 * u, -2.5 * u] }) }, { rotate: bob.interpolate({ inputRange: [0, 1], outputRange: ["-5deg", "5deg"] }) }] }}>
        <Image source={require("../../assets/goose.png")} style={{ height: 40 * u, width: 40 * u * (400 / 388) }} contentFit="contain" />
        {/* the boat: a rim and a rounded hull */}
        <View style={{ marginTop: -9 * u, width: 58 * u, height: 4 * u, borderRadius: 2 * u, backgroundColor: fx.tanInk }} />
        <View style={{ width: 50 * u, height: 13 * u, borderBottomLeftRadius: 13 * u, borderBottomRightRadius: 13 * u, backgroundColor: "#C28F62" }} />
      </Animated.View>
      {/* two rows of waves rolling opposite ways, in front of the hull */}
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 13 * u, overflow: "hidden" }}>
        {row(fx.sky, 4 * u, -1, 9)}
        {row(fx.blue, 7 * u, 1, 9)}
      </View>
    </View>
  );
}
