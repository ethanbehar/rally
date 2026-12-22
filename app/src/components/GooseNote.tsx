// The goose for the two quick hellos in a chat: a wave (the goose rocks side to side with its wing up) and
// "on my way" (the goose running, the same one as pull-to-refresh). The words sit under it.
import { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import { Image } from "expo-image";
import { GooseRun } from "./GooseRun";
import { T } from "./ui";
import { useColors, rad, fx } from "@/lib/theme";

/** Which goose a message gets, if any: older builds sent these as plain words, so match those too. */
export function gooseKind(body?: string | null): "wave" | "omw" | "soon" | "later" | null {
  const b = (body ?? "").trim().toLowerCase();
  if (b === "waved at you" || b === "[[wave]]" || b === "👋") return "wave";
  if (b === "omw now" || b === "omw" || b === "on my way" || b === "[[on my way]]" || b === "i'm coming to you") return "omw";
  if (b === "i'll come by later" || b === "later" || b === "come by later") return "later";
  if (b === "i'll be there in 30" || b === "there in 30" || b === "be there in 30") return "soon";
  return null;
}

export function GooseNote({ kind, mine }: { kind: "wave" | "omw" | "soon" | "later"; mine?: boolean }) {
  const c = useColors();
  const t = useRef(new Animated.Value(0)).current;
  const still = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (kind === "omw" || kind === "soon") return;
    // a few waves when it arrives, then rest
    const a = Animated.loop(Animated.sequence([Animated.timing(t, { toValue: 1, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: false }), Animated.timing(t, { toValue: 0, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: false })]), { iterations: 4 });
    a.start(); return () => a.stop();
  }, [kind, t]);
  const size = 54;
  return (
    <View style={{ alignSelf: mine ? "flex-end" : "flex-start", alignItems: "center", gap: 4, paddingVertical: 6, paddingHorizontal: 14, borderRadius: rad.lg, backgroundColor: kind === "wave" ? c.pinkTint : kind === "later" ? c.warm : c.blueTint }}>
      {kind === "later" ? (
        // far off on a little hill, keeping an eye on you through binoculars
        <View style={{ width: size * 1.6, height: size + 8, justifyContent: "flex-end", alignItems: "flex-end", overflow: "hidden" }}>
          <View style={{ position: "absolute", left: -30, right: -30, bottom: -26, height: 36, borderRadius: 80, backgroundColor: "rgba(110,140,100,0.22)" }} />
          <Animated.View style={{ marginRight: 16, marginBottom: 6, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -1.5] }) }] }}>
            <Image source={require("../../assets/goose.png")} style={{ width: size * 0.62 * (400 / 388), height: size * 0.62 }} contentFit="contain" />
            {/* the binoculars, held up to its eyes */}
            <View style={{ position: "absolute", right: -3, top: size * 0.05, flexDirection: "row", gap: 1 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: fx.inkDark }} />
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: fx.inkDark }} />
            </View>
          </Animated.View>
        </View>
      ) : kind !== "wave" ? <GooseRun pull={still} running={kind === "omw"} size={size} /> : (
        <View style={{ width: size * 1.6, height: size + 8, alignItems: "center", justifyContent: "flex-end" }}>
          <Animated.View style={{ transform: [{ translateY: 6 }, { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ["-8deg", "8deg"] }) }, { translateY: -6 }] }}>
            <Image source={require("../../assets/goose.png")} style={{ width: size * (400 / 388), height: size }} contentFit="contain" />
          </Animated.View>
          {/* the wing, raised off its side and waving */}
          <Animated.View style={{ position: "absolute", left: size * 0.5, bottom: size * 0.2, width: 13, height: 24, borderRadius: rad.sm, backgroundColor: "#FBF7EE", borderWidth: 2, borderColor: fx.inkDark,
            transform: [{ translateY: 10 }, { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ["-25deg", "-65deg"] }) }, { translateY: -10 }] }} />
        </View>
      )}
      <T size={14} weight="display" color={kind === "wave" ? c.roseInk : kind === "later" ? c.muted : c.blueInk}>{kind === "wave" ? (mine ? "you waved" : "waved at you") : kind === "omw" ? "on my way" : kind === "later" ? "coming by later" : "there in 30"}</T>
    </View>
  );
}
