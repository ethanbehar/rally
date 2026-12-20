// Press and hold on a post, the way it works on an iPhone (Dec 12): the post lifts out of the feed and sits in the
// middle of the screen, the page behind it dims and blurs, and what you can do is a rounded list right under it. Tap
// the post to open it, tap outside (or "close") to put it back. The three dots on a card open the same thing.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Modal, PanResponder, Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { T } from "@/components/ui";
import { tap } from "@/lib/haptics";
import { rad, useColors } from "@/lib/theme";

// where the finger last went down, so the lifted thing can grow out of the spot it was pressed (web: one listener)
const lastPress = { x: 0, y: 0, at: 0 };
if (Platform.OS === "web" && typeof document !== "undefined") {
  document.addEventListener("pointerdown", (e) => { lastPress.x = e.clientX; lastPress.y = e.clientY; lastPress.at = Date.now(); }, { capture: true, passive: true });
}

export type LiftItem = { label: string; icon?: IconName; onPress: () => void; danger?: boolean; /** a short note on the right ("on", "3") */ right?: string; /** it changes what the menu shows (a rename box): run it without closing */ keepOpen?: boolean };

export function LiftMenu({ open, onClose, preview, onOpen, items, more, top }: {
  open: boolean; onClose: () => void;
  /** the post itself, drawn as it is in the feed */
  preview: ReactNode;
  /** tapping the lifted post */
  onOpen?: () => void;
  items: LiftItem[];
  /** something between the lifted thing and the list (the row of reactions on a message) */
  top?: ReactNode;
  /** the heavier ones (mute, report, block), in their own group under the rest */
  more?: LiftItem[];
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height: H, width: W } = useWindowDimensions();
  const a = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(open);
  // it grows out of where you pressed: starts small at your finger and settles in the middle (like an iPhone)
  const from = useRef({ dx: 0, dy: 0 });
  // and once it's up you can nudge it around; pull it down far enough and it goes back
  const drag = useRef(new Animated.ValueXY()).current;
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 8 || Math.abs(g.dx) > 8,
    onPanResponderMove: (_e, g) => drag.setValue({ x: g.dx / 4, y: g.dy > 0 ? g.dy / 1.6 : g.dy / 4 }),
    onPanResponderRelease: (_e, g) => {
      if (g.dy > 110 || g.vy > 1.1) closeRef.current();
      Animated.spring(drag, { toValue: { x: 0, y: 0 }, useNativeDriver: false, speed: 16, bounciness: 8 }).start();
    },
  })).current;
  useEffect(() => {
    if (open) {
      const fresh = Date.now() - lastPress.at < 4000;
      from.current = fresh ? { dx: (lastPress.x - W / 2) * 0.6, dy: (lastPress.y - H / 2) * 0.75 } : { dx: 0, dy: 0 };
      drag.setValue({ x: 0, y: 0 });
      setShown(true); tap(); Animated.spring(a, { toValue: 1, useNativeDriver: false, speed: 16, bounciness: 5 }).start();
    }
    else Animated.timing(a, { toValue: 0, duration: 160, useNativeDriver: false }).start(() => setShown(false));
  }, [open, a]);
  if (!shown) return null;
  const groups = [items, more ?? []].filter((g) => g.length);
  // the post gets what's left after the menu, and shrinks to fit if it's tall
  const menuH = groups.reduce((n, g) => n + g.length * 46, 0) + (groups.length - 1) * 7;
  const room = Math.max(220, H - insets.top - insets.bottom - menuH - 48);
  const row = (it: LiftItem, i: number) => (
    <Pressable key={it.label} accessibilityRole="button" onPress={() => { if (it.keepOpen) { it.onPress(); return; } onClose(); setTimeout(it.onPress, 180); }}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", height: 46, paddingHorizontal: 16, borderTopWidth: i ? 0.5 : 0, borderTopColor: "rgba(78,68,64,0.14)", backgroundColor: pressed ? "rgba(78,68,64,0.08)" : "transparent" })}>
      <T size={15.5} weight="semi" color={it.danger ? c.danger : c.ink} asis style={{ flex: 1 }}>{it.label}</T>
      {it.right ? <T size={13} color={c.muted2} asis style={{ marginRight: 8 }}>{it.right}</T> : null}
      {it.icon ? <Icon name={it.icon} size={17} color={it.danger ? c.danger : c.ink} /> : null}
    </Pressable>
  );
  return (
    // its own layer over everything, the tab bar and the + included
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
    <View style={{ flex: 1 }}>
      <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,20,15,0.32)", opacity: a },
        Platform.OS === "web" ? ({ backdropFilter: "blur(14px) saturate(1.2)", WebkitBackdropFilter: "blur(14px) saturate(1.2)" } as object) : null]} />
      {/* the whole layer closes it: the list scrolls over the dim, so the empty space around the post has to close too
          (on the web the scroller swallowed taps meant for the dim behind it, and you were stuck, Dec 20) */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flexGrow: 1, justifyContent: "center", paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20, paddingHorizontal: 14 }}>
        <Animated.View {...pan.panHandlers} style={{ gap: 12, transform: [
          { translateX: Animated.add(drag.x, a.interpolate({ inputRange: [0, 1], outputRange: [from.current.dx, 0] })) },
          { translateY: Animated.add(drag.y, a.interpolate({ inputRange: [0, 1], outputRange: [from.current.dy, 0] })) },
          { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Open it" onPress={() => { onClose(); if (onOpen) setTimeout(onOpen, 160); }}>
          <Animated.View pointerEvents="none" style={{ maxHeight: room, overflow: "hidden", borderRadius: rad.md, opacity: a,
            shadowColor: "#1e140f", shadowOpacity: 0.28, shadowRadius: 22, shadowOffset: { width: 0, height: 10 } }}>
            {preview}
          </Animated.View>
        </Pressable>
        {top ? <Animated.View style={{ alignSelf: "flex-start", opacity: a }}>{top}</Animated.View> : null}
        <Animated.View style={{ alignSelf: "flex-start", width: Math.min(W - 28, 290), opacity: a }}>
          {/* one list, the way an iPhone does it: the heavier ones sit under a thicker rule, not in a second box */}
          <View style={[{ borderRadius: rad.lg, overflow: "hidden", backgroundColor: "rgba(255,253,246,0.94)", borderWidth: 1, borderColor: "rgba(255,255,255,0.7)" },
            Platform.OS === "web" ? ({ backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)", boxShadow: "0 8px 30px rgba(30,20,15,0.18)" } as object) : null]}>
            {groups.map((g, gi) => (
              <View key={gi}>
                {gi ? <View style={{ height: 7, backgroundColor: "rgba(78,68,64,0.10)" }} /> : null}
                {g.map(row)}
              </View>
            ))}
          </View>
        </Animated.View>
        </Animated.View>
        </Pressable>
      </ScrollView>
    </View>
    </Modal>
  );
}
