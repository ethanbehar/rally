// The hidden goose. Tap the goose at the top of home ten times, fast, and it climbs out of a jeans pocket:
// "you're out of pocket." Finding it is remembered, with what number you were at your school, and there's a card to share.
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Platform, Pressable, Share, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { Button, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { rad, useColors } from "@/lib/theme";

const DENIM = "#6699a4", DEEP = "#4d7f8a", STITCH = "#F2CF85";

/** Counts quick taps on the goose; ten inside four seconds opens the secret. Returns the tap to call and the card to render. */
export function usePocket() {
  const taps = useRef<number[]>([]);
  const [open, setOpen] = useState(false);
  const tap = () => { const now = Date.now(); taps.current = [...taps.current.filter((t) => now - t < 4000), now]; if (taps.current.length >= 10) { taps.current = []; setOpen(true); } };
  return { tap, card: <OutOfPocket open={open} onClose={() => setOpen(false)} /> };
}

export function OutOfPocket({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const up = useRef(new Animated.Value(0)).current;
  const [got, setGot] = useState<{ first: boolean; rank: number; total: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    up.setValue(0); setGot(null);
    Animated.sequence([Animated.delay(350), Animated.timing(up, { toValue: 1, duration: 900, easing: Easing.out(Easing.back(1.6)), useNativeDriver: Platform.OS !== "web" })]).start();
    api.eggFound("pocket").then(setGot).catch(() => setGot({ first: false, rank: 0, total: 0 }));
  }, [open, up]);
  if (!open) return null;
  const nth = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
  const share = async () => {
    const text = "i found the goose in rally. apparently i'm out of pocket." + (got?.rank ? ` (${nth(got.rank)} at my school)` : "");
    try { if (Platform.OS === "web" && typeof navigator !== "undefined" && !navigator.share) { await navigator.clipboard?.writeText(text); toast("copied"); } else await Share.share({ message: text }); } catch { /* closed the share sheet */ }
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(40,30,25,0.6)", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Pressable onPress={() => {}} style={{ width: "100%", maxWidth: 340, borderRadius: 26, backgroundColor: c.card, overflow: "hidden", alignItems: "center" }}>
          {/* the card people screenshot: denim, a pocket, and the goose coming up out of it */}
          <View style={{ width: "100%", height: 250, backgroundColor: DENIM, alignItems: "center", justifyContent: "flex-end", overflow: "hidden" }}>
            <Svg width={340} height={250} style={{ position: "absolute", left: 0, top: 0 }}>
              {[40, 110, 180, 250, 320].map((x) => <Path key={x} d={`M${x} 0 V250`} stroke={DEEP} strokeWidth={1} opacity={0.35} />)}
              <Path d="M0 26 H340" stroke={STITCH} strokeWidth={2.5} strokeDasharray="9 7" />
              <Rect x={0} y={0} width={340} height={14} fill={DEEP} />
            </Svg>
            <Animated.View style={{ position: "absolute", bottom: 108, zIndex: 1, transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [150, 0] }) }, { rotate: up.interpolate({ inputRange: [0, 0.7, 1], outputRange: ["-8deg", "6deg", "0deg"] }) }] }}>
              <Image source={require("../../assets/goose.png")} style={{ width: 150 * (400 / 388), height: 150 }} contentFit="contain" />
            </Animated.View>
            {/* the pocket's front, over the goose, so it rises out from inside */}
            <View style={{ position: "absolute", bottom: 18, zIndex: 2 }}><Svg width={220} height={150} viewBox="0 0 220 150">
              <Path d="M14 8 H206 V96 Q206 120 110 144 Q14 120 14 96 Z" fill={DENIM} stroke={DEEP} strokeWidth={3} />
              <Path d="M24 18 H196 V94 Q196 112 110 133 Q24 112 24 94 Z" fill="none" stroke={STITCH} strokeWidth={2.5} strokeDasharray="9 7" />
            </Svg></View>
          </View>
          <View style={{ padding: 20, gap: 10, alignItems: "center", alignSelf: "stretch" }}>
            <T size={26} weight="display" center>you're out of pocket</T>
            <T size={14} center color={c.muted2} asis>{got?.rank ? `you're the ${nth(got.rank)} person at your school to find the goose${got.first ? "" : ". you found it before, but it's still funny"}` : "you found the goose"}</T>
            <View style={{ alignSelf: "stretch", gap: 8, marginTop: 4 }}>
              <Button label="tell people" onPress={share} />
              <T size={13} weight="bold" color={c.muted2} center onPress={onClose}>put it back</T>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
