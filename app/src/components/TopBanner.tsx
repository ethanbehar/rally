// A heads-up that drops in from the top, the way a notification does on an iPhone: a slim frosted card you can
// answer from, open, or flick away. It never covers the page or stops you using it. Use this (not a Sheet) for
// anything that arrives on its own while someone is doing something else: an invite, a spot opening up, a reminder.
// Sheets are for things the person opened themselves. (Dec 20, docs/DESIGN.md §11)
//   tap it        → onOpen (go to the thing)
//   pull it down  → it grows to show `more` and the two answers
//   flick it up   → gone (onClose)
//   leave it      → it tucks itself away after `stay` ms (not while it's pulled open)
import { isDark } from "@/lib/isDark";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, PanResponder, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { frost } from "@/lib/frost";
import { rad, useColors } from "@/lib/theme";
import { T } from "./ui";

type Act = { label: string; onPress: () => void };
export type TopBannerProps = {
  /** changes when a different thing is shown, so the banner slides in afresh */
  id: string;
  left: ReactNode;
  title: string;
  sub?: string;
  /** shown once it's pulled open: the detail lines */
  more?: ReactNode;
  yes?: Act;
  no?: Act;
  onOpen?: () => void;
  onClose: () => void;
  stay?: number;
};

export function TopBanner({ id, left, title, sub, more, yes, no, onOpen, onClose, stay = 7000 }: TopBannerProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(-160)).current;   // where it rests (0) or hides (-160)
  const drag = useRef(new Animated.Value(0)).current;   // your finger
  const grow = useRef(new Animated.Value(0)).current;   // 0 slim, 1 pulled open
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closing = useRef(false);

  const leave = (then?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    if (timer.current) clearTimeout(timer.current);
    Animated.timing(y, { toValue: -220, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => { then?.(); onClose(); });
  };
  const expand = () => {
    if (openRef.current || !(more || yes || no)) return;
    openRef.current = true; setOpen(true);
    if (timer.current) clearTimeout(timer.current);
    Animated.timing(grow, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  };

  useEffect(() => {
    closing.current = false; openRef.current = false; setOpen(false); grow.setValue(0); drag.setValue(0); y.setValue(-160);
    Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 18, stiffness: 190, mass: 0.9 }).start();
    timer.current = setTimeout(() => leave(), stay);
    return () => { if (timer.current) clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_e, g) => drag.setValue(g.dy < 0 ? g.dy : g.dy / 5),   // follows you up, resists down
    onPanResponderRelease: (_e, g) => {
      if (g.dy < -24 || g.vy < -0.6) { leave(); return; }
      if (g.dy > 18) expand();
      Animated.spring(drag, { toValue: 0, useNativeDriver: true, damping: 20, stiffness: 220 }).start();
    },
  })).current;

  const shadow = Platform.OS === "web"
    ? ({ boxShadow: "0 10px 34px rgba(40,26,18,0.20), 0 1px 3px rgba(40,26,18,0.10)" } as object)
    : { shadowColor: "#281A12", shadowOpacity: 0.2, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } };

  return (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 6, left: 0, right: 0, alignItems: "center", zIndex: 50, transform: [{ translateY: Animated.add(y, drag) }] }}>
      <View {...pan.panHandlers} accessibilityRole="alert" style={[{ width: "100%", maxWidth: 460, paddingHorizontal: 10 }]}>
        <View style={[{ borderRadius: rad.xl, borderWidth: 1, borderColor: isDark(c.bg) ? "rgba(255,240,220,0.14)" : "rgba(255,255,255,0.8)", overflow: "hidden" }, frost(c.card, "E6"), shadow]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${sub ?? ""}`} onPress={() => (onOpen ? leave(onOpen) : expand())} style={{ flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11, paddingLeft: 12, paddingRight: 10 }}>
            {left}
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={14.5} weight="bold" asis lines={1}>{title}</T>
              {sub ? <T size={13.5} asis lines={1} color={c.muted2}>{sub}</T> : null}
            </View>
            {yes && !open ? (
              <Pressable accessibilityRole="button" hitSlop={6} onPress={() => leave(yes.onPress)} style={({ pressed }) => ({ height: 36, paddingHorizontal: 15, borderRadius: 999, backgroundColor: c.denim, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}>
                <T size={14} weight="bold" color="#FFF8EC">{yes.label}</T>
              </Pressable>
            ) : null}
          </Pressable>
          {/* pulled open: the detail and both answers, the way a notification opens up when you pull on it */}
          <Animated.View style={{ maxHeight: grow.interpolate({ inputRange: [0, 1], outputRange: [0, 260] }), opacity: grow }}>
            <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 12 }}>
              {more}
              {yes || no ? (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {no ? <Pressable accessibilityRole="button" onPress={() => leave(no.onPress)} style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: 999, backgroundColor: c.soft, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}><T size={15} weight="bold">{no.label}</T></Pressable> : null}
                  {yes ? <Pressable accessibilityRole="button" onPress={() => leave(yes.onPress)} style={({ pressed }) => ({ flex: 1.5, height: 44, borderRadius: 999, backgroundColor: c.denim, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}><T size={15} weight="bold" color="#FFF8EC">{yes.label}</T></Pressable> : null}
                </View>
              ) : null}
            </View>
          </Animated.View>
          {/* the little handle says "pull me": only while it's slim and there's more to see */}
          {!open && (more || no) ? <View style={{ alignSelf: "center", width: 34, height: 4, borderRadius: 2, backgroundColor: c.muted, opacity: 0.35, marginBottom: 6, marginTop: -3 }} /> : null}
        </View>
      </View>
    </Animated.View>
  );
}
