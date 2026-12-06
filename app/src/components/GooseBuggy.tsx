// The move-out swap's mascot: the goose driving a little beach buggy, a moving box in the back and a surfboard
// strapped on, bumping along over the sand. Drawn in the goose's own soft outline so they sit together.
import { Image } from "expo-image";
import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, View } from "react-native";
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from "react-native-svg";

import { fx } from "@/lib/theme";
const native = Platform.OS !== "web";
const INK = "#6B5048";

export function GooseBuggy({ width = 220 }: { width?: number }) {
  const bump = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(bump, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.timing(bump, { toValue: 0, duration: 320, easing: Easing.in(Easing.quad), useNativeDriver: native }),
      Animated.delay(420),
    ]));
    a.start();
    return () => a.stop();
  }, [bump]);
  const u = width / 200, h = 124 * u;
  const layer = { position: "absolute", left: 0, top: 0 } as const;
  return (
    <View accessibilityLabel="The goose driving a beach buggy" style={{ width, height: h }}>
      {/* the shadow on the sand stays put while the buggy bounces */}
      <View style={{ position: "absolute", left: 26 * u, right: 22 * u, bottom: 2 * u, height: 7 * u, borderRadius: 4 * u, backgroundColor: "rgba(107,80,72,0.16)" }} />
      <Animated.View style={{ ...layer, width, height: h, transform: [{ translateY: bump.interpolate({ inputRange: [0, 1], outputRange: [0, -3 * u] }) }, { rotate: bump.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-1.2deg"] }) }] }}>
        {/* behind the goose: the surfboard and the moving boxes in the back */}
        <Svg width={width} height={h} viewBox="0 0 200 124" style={layer}>
          <G rotation={-16} origin="62, 44">
            <Ellipse cx={62} cy={44} rx={50} ry={9} fill={fx.cream} stroke={INK} strokeWidth={2.4} />
            <Line x1={16} y1={44} x2={108} y2={44} stroke="#F4A9B6" strokeWidth={3.2} strokeLinecap="round" />
          </G>
          <Rect x={38} y={48} width={36} height={26} rx={3} fill="#D9A877" stroke={INK} strokeWidth={2.4} />
          <Line x1={56} y1={48} x2={56} y2={60} stroke="#B98A5E" strokeWidth={3} />
          <G rotation={8} origin="76, 42">
            <Rect x={66} y={34} width={24} height={18} rx={2.5} fill="#E8C49A" stroke={INK} strokeWidth={2.4} />
            <Line x1={78} y1={34} x2={78} y2={43} stroke="#C99A6B" strokeWidth={2.6} />
          </G>
        </Svg>
        {/* the driver */}
        <Image source={require("../../assets/goose.png")} style={{ position: "absolute", left: 103 * u, top: 18 * u, width: 50 * u * (400 / 388), height: 50 * u }} contentFit="contain" />
        {/* in front: the windscreen, the body and the wheels */}
        <Svg width={width} height={h} viewBox="0 0 200 124" style={layer}>
          <Path d="M146 66 L156 42 L161 44 L153 68 Z" fill={fx.blue} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
          <Path d="M24 96 L20 80 Q18 68 32 68 L132 68 Q140 68 146 64 L156 62 Q166 62 172 70 L182 76 Q188 80 188 88 L188 94 Q188 100 182 100 L30 100 Q25 100 24 96 Z"
            fill={fx.pink} stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
          <Path d="M30 82 L178 82" stroke="#F4A9B6" strokeWidth={3} strokeLinecap="round" />
          <Circle cx={180} cy={86} r={3.4} fill={fx.butter} stroke={INK} strokeWidth={1.8} />
          {[52, 152].map((cx) => (
            <G key={cx}>
              <Circle cx={cx} cy={102} r={17} fill="#8C6A5C" stroke={INK} strokeWidth={2.6} />
              <Circle cx={cx} cy={102} r={7} fill={fx.blue} stroke={INK} strokeWidth={2} />
            </G>
          ))}
        </Svg>
      </Animated.View>
      {/* little puffs of sand kicked up behind */}
      <Animated.View style={{ position: "absolute", left: 2 * u, bottom: 8 * u, flexDirection: "row", alignItems: "flex-end", gap: 3 * u, opacity: bump.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.8] }) }}>
        <View style={{ width: 7 * u, height: 7 * u, borderRadius: 4 * u, backgroundColor: "#EBD3B4" }} />
        <View style={{ width: 11 * u, height: 11 * u, borderRadius: 6 * u, backgroundColor: "#EBD3B4" }} />
      </Animated.View>
    </View>
  );
}
