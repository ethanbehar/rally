// "It went through": one shared screen for finishing something that took a few steps (posting, scheduling, listing,
// sending a photo in, making a plan). A card in the middle with a check that draws itself, what happened and where it
// went, and the one next step ("see it"). It fades on its own after a moment or with a tap (Dec 12). Small instant
// things (a like, a save, "i'm in") keep their toast.
import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, View } from "react-native";
import { ToastLayer } from "@/components/ToastLayer";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { cardFill, polishedInk, polished } from "@/lib/frost";
import { tap } from "@/lib/haptics";
import { rad, useColors } from "@/lib/theme";

export type Done = { title: string; sub?: string; action?: { label: string; onPress: () => void } };
const subs = new Set<(d: Done) => void>();
/** Show the done screen from anywhere. */
export const showDone = (d: Done) => { subs.forEach((f) => f(d)); };

export function DoneOverlay() {
  const c = useColors();
  const [d, setD] = useState<Done | null>(null);
  const a = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hide = () => { if (timer.current) clearTimeout(timer.current); Animated.timing(a, { toValue: 0, duration: 180, useNativeDriver: false }).start(() => setD(null)); };
  useEffect(() => {
    const f = (x: Done) => {
      setD(x); tap(); a.setValue(0);
      Animated.spring(a, { toValue: 1, useNativeDriver: false, speed: 16, bounciness: 7 }).start();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(hide, x.action ? 3200 : 2200);
    };
    subs.add(f); return () => { subs.delete(f); };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return null;
  // above side pages and popups too, the same layer a toast uses
  return (
    <ToastLayer><Pressable accessibilityRole="alert" accessibilityLabel={d.title} onPress={hide} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", zIndex: 9999 }}>
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.scrimSoft, opacity: a.interpolate({ inputRange: [0, 1], outputRange: [0, 0.6] }) }} />
      <Animated.View style={{ width: 260, padding: 20, gap: 8, alignItems: "center", borderRadius: rad.xl, ...cardFill(c), opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }] }}>
        <Animated.View style={{ width: 54, height: 54, borderRadius: 27, ...polishedInk(c), alignItems: "center", justifyContent: "center", transform: [{ scale: a.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.4, 1.12, 1] }) }] }}>
          <Icon name="check" size={26} color={c.bg} stroke={3} />
        </Animated.View>
        <T size={18} weight="black" center asis>{d.title}</T>
        {d.sub ? <T size={13.5} color={c.muted2} center asis>{d.sub}</T> : null}
        {d.action ? (
          <Pressable accessibilityRole="button" onPress={() => { const go = d.action!.onPress; hide(); go(); }} style={({ pressed }) => ({ marginTop: 4, height: 38, paddingHorizontal: 18, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
            <T size={14} weight="bold">{d.action.label}</T><Icon name="chevron" size={11} color={c.ink} stroke={2.6} />
          </Pressable>
        ) : <View />}
      </Animated.View>
    </Pressable></ToastLayer>
  );
}
