// The rest of something long, in from the right: a club's whole team, every photo, what one of its teams does. The page stays where it
// was underneath, and if that page is a popup it stays inside the popup. The width of a column on a computer, the whole width on a phone, where a swipe to the right puts it back.
import { useContext, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Animated, Dimensions, Easing, Modal, Platform, Pressable, ScrollView, View, type GestureResponderEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { PopHost, T } from "@/components/ui";
import { useColors } from "@/lib/theme";

export function SideDrawer({ title, wear, onClose, children }: { title: string; /** the page it belongs to: its corners and letters */ wear?: object; onClose: () => void; children: ReactNode }) {
  const c = useColors(), insets = useSafeAreaInsets(), host = useContext(PopHost), W = host?.clientWidth || Dimensions.get("window").width, wide = Math.min(W, W > 720 ? 560 : W), x = useRef(new Animated.Value(wide)).current;
  const close = () => Animated.timing(x, { toValue: wide, duration: 190, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(onClose), shut = useRef(close); shut.current = close;
  useEffect(() => {
    Animated.timing(x, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    if (Platform.OS !== "web") return;
    const under = document.querySelectorAll("[aria-modal=true]").length;   // a photo opened from in here closes first
    const key = (e: KeyboardEvent) => { if (e.key !== "Escape" || document.querySelectorAll("[aria-modal=true]").length > under) return; e.stopPropagation(); e.preventDefault(); window.addEventListener("keyup", (u) => u.stopPropagation(), { capture: true, once: true }); shut.current(); };
    window.addEventListener("keydown", key, true); return () => window.removeEventListener("keydown", key, true);
  }, [x]);
  const g = useRef({ x: 0, y: 0, t: 0, on: false, off: false, dx: 0 }).current;
  const at = (e: GestureResponderEvent) => { const p = e.nativeEvent.touches?.[0] ?? e.nativeEvent.changedTouches?.[0] ?? e.nativeEvent; return [p.pageX, p.pageY] as const; };
  // the page under it has swipes of its own, and these aren't for it
  const touch = {
    onTouchStart: (e: GestureResponderEvent) => { e.stopPropagation(); const [a, b] = at(e); Object.assign(g, { x: a, y: b, t: Date.now(), on: false, off: false, dx: 0 }); for (let n = (e.nativeEvent as unknown as { target?: HTMLElement }).target ?? null; n && n !== document.body; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(n).overflowX)) g.off = true; },
    onTouchMove: (e: GestureResponderEvent) => { e.stopPropagation(); if (g.off) return; const [a, b] = at(e), dx = a - g.x, dy = b - g.y; if (!g.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g.off = true; return; } if (dx < 12) return; g.on = true; } g.dx = Math.max(0, dx); x.setValue(g.dx); },
    onTouchEnd: (e: GestureResponderEvent) => { e.stopPropagation(); if (!g.on) return; g.on = false; if (g.dx > wide * 0.3 || g.dx / Math.max(1, Date.now() - g.t) > 0.5) shut.current(); else Animated.spring(x, { toValue: 0, useNativeDriver: false, speed: 22, bounciness: 0 }).start(); },
  };
  const body = (
    <View accessibilityLabel={title} {...touch} style={{ position: Platform.OS === "web" && !host ? "fixed" : "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999, overflow: "hidden" } as object}>
      <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(20,14,10,0.5)", opacity: x.interpolate({ inputRange: [0, wide], outputRange: [1, 0] }) }}><Pressable accessibilityLabel="Close" onPress={close} style={{ flex: 1, cursor: "auto" } as object} /></Animated.View>
      <Animated.View {...wear} style={{ ...(wear as { style?: object } | undefined)?.style, position: "absolute", top: 0, right: 0, bottom: 0, width: wide, backgroundColor: c.bg, transform: [{ translateX: x }], shadowColor: "#14100C", shadowOpacity: 0.3, shadowRadius: 40, shadowOffset: { width: -10, height: 0 } }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60, paddingTop: host ? 6 : Math.max(insets.top - 6, 0), paddingLeft: 20, paddingRight: 10 }}>
          <T size={22} weight="display" asis lines={1} style={{ flex: 1 }}>{title}</T>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}><Icon name="close" size={18} color={c.ink} stroke={2.2} /></Pressable>
        </View>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 48 + insets.bottom, gap: 24 }}>{children}</ScrollView>
      </Animated.View>
    </View>);
  if (Platform.OS === "web") return typeof document === "undefined" ? null : createPortal(body, host ?? document.body);
  return <Modal transparent visible animationType="none" onRequestClose={close}>{body}</Modal>;
}
