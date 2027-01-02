// Press and hold on a post, the way it works on an iPhone (Dec 12): the post lifts out of the feed and sits in the
// middle of the screen, the page behind it dims and blurs, and what you can do is a rounded list right under it. Tap
// the post to open it, tap outside (or "close") to put it back. The three dots on a card open the same thing.
import { last, openMenu } from "@/lib/rightClick";
import { holdState } from "@/lib/holdState";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Animated, Modal, PanResponder, Platform, Pressable, ScrollView, View, useWindowDimensions, Easing } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { T } from "@/components/ui";
import { tap } from "@/lib/haptics";
import { rad, useColors } from "@/lib/theme";

// where the finger last went down, so the lifted thing can grow out of the spot it was pressed (web: one listener)
const lastPress = { x: 0, y: 0, at: 0, top: null as number | null };
if (Platform.OS === "web" && typeof document !== "undefined") {
  document.addEventListener("pointerdown", (e) => {
    lastPress.x = e.clientX; lastPress.y = e.clientY; lastPress.at = Date.now();
    // the top edge of the thing under the finger (the row, the card), so the lifted copy can sit exactly over it
    const el = (e.target as HTMLElement | null)?.closest?.('[tabindex="0"],[role="button"],[role="link"]') as HTMLElement | null;
    const r = el?.getBoundingClientRect();
    lastPress.top = r && r.height > 20 && r.height < window.innerHeight * 0.8 ? r.top : null;
  }, { capture: true, passive: true });
}

export type LiftItem = { label: string; icon?: IconName; onPress: () => void; danger?: boolean; /** a short note on the right ("on", "3") */ right?: string; /** it changes what the menu shows (a rename box): run it without closing */ keepOpen?: boolean };

export function LiftMenu({ open, onClose, preview, onOpen, items, more, top, snug }: {
  /** only as wide as what it is: a word or two (a category, a channel's name) */ snug?: boolean;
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
  // opened by a right click: a small menu right where you clicked, the way a computer does it
  const byClick = open && Platform.OS === "web" && Date.now() - last.at < 500;
  useEffect(() => {
    if (!byClick) return;
    const all = [...items, ...(more ?? [])];
    openMenu(last.x, last.y, [...(onOpen ? [{ label: "open", icon: "open" as const, go: onOpen }] : []), ...all.map((i) => ({ label: i.label, icon: i.icon ?? ("more" as const), danger: i.danger, go: () => { void i.onPress(); } }))]); last.at = 0; onClose();
  }, [byClick]);   // eslint-disable-line react-hooks/exhaustive-deps
  // while it closes it keeps showing what it had: the caller clears the held thing the moment you let go, and the menu
  // used to finish its fade with an empty card (a thin white line) over the reactions (Dec 22)
  const kept = useRef({ preview, items, more, top });
  if (open) kept.current = { preview, items, more, top };
  ({ preview, items, more, top } = kept.current);
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height: H, width: W } = useWindowDimensions();
  const a = useRef(new Animated.Value(0)).current;
  const b = useRef(new Animated.Value(0)).current, b2 = useRef(new Animated.Value(0)).current;   // the list, then the reactions
  const [shown, setShown] = useState(open);
  // it grows out of where you pressed: starts small at your finger and settles in the middle (like an iPhone)
  const pressAt = useRef<{ x: number; y: number; top: number | null } | null>(null);
  const [box, setBox] = useState<{ h: number; ph: number } | null>(null);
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
      pressAt.current = fresh ? { x: lastPress.x, y: lastPress.y, top: lastPress.top } : null;
      if (!shown) setBox(null);
      drag.setValue({ x: 0, y: 0 });
      setShown(true); tap();
    }
    else { Animated.timing(b, { toValue: 0, duration: 120, useNativeDriver: false }).start(); Animated.timing(b2, { toValue: 0, duration: 90, useNativeDriver: false }).start(); Animated.timing(a, { toValue: 0, duration: 190, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => setShown(false)); }
  }, [open, a]);
  // it comes up once it has been measured and placed (see `top_` below)
  useEffect(() => {
    if (!(open && box)) return;
    Animated.spring(a, { toValue: 1, useNativeDriver: false, speed: 16, bounciness: 6 }).start();
    b.setValue(0); b2.setValue(0);
    Animated.sequence([Animated.delay(50), Animated.spring(b, { toValue: 1, useNativeDriver: false, speed: 18, bounciness: 7 })]).start();
    Animated.sequence([Animated.delay(140), Animated.spring(b2, { toValue: 1, useNativeDriver: false, speed: 18, bounciness: 10 })]).start();
  }, [open, box, a]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { holdState.open = false; }, []);
  // while it's up the page behind can't scroll: the finger that's still down from the hold used to drag the feed, and
  // closing used to jump it (the browser moved focus back to the card and scrolled to it)
  useEffect(() => {
    if (!shown || Platform.OS !== "web" || typeof document === "undefined") return;
    const stop = (e: TouchEvent) => { if (!(e.target as HTMLElement | null)?.closest?.("[data-liftmenu]")) e.preventDefault(); };
    document.addEventListener("touchmove", stop, { passive: false });
    return () => document.removeEventListener("touchmove", stop);
  }, [shown]);
  holdState.open = shown;
  if (!shown) return null;
  const groups = [items, more ?? []].filter((g) => g.length);
  // the post gets what's left after the menu, and shrinks to fit if it's tall
  const menuH = groups.reduce((n, g) => n + g.length * 46, 0) + (groups.length - 1) * 7;
  const room = Math.max(220, H - insets.top - insets.bottom - menuH - 48);
  const row = (it: LiftItem, i: number) => (
    <Pressable key={it.label} accessibilityRole="button" onPress={() => { if (it.keepOpen) { it.onPress(); return; } onClose(); setTimeout(it.onPress, 180); }}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", height: 46, paddingHorizontal: 16, borderTopWidth: i ? 0.5 : 0, borderTopColor: "rgba(78,68,64,0.14)", backgroundColor: pressed ? "rgba(78,68,64,0.08)" : "transparent" })}>
      <View style={{ width: 24, marginRight: 12, alignItems: "center" }}>{it.icon ? <Icon name={it.icon} size={19} stroke={1.9} color={it.danger ? c.danger : c.ink} /> : null}</View>
      <T size={15.5} weight="semi" color={it.danger ? c.danger : c.ink} asis style={{ flex: 1 }}>{it.label}</T>
      {it.right ? <T size={13} color={c.muted2} asis>{it.right}</T> : null}
    </Pressable>
  );
  // where it sits: the lifted thing stays about where you pressed it (near the bottom if you pressed near the bottom),
  // moved only as far as it takes for it and its list to fit on the screen
  const lo = insets.top + 14, hi = H - insets.bottom - 14;
  // exactly over the thing you pressed when its edge is known (so it reads as that same row lifting off the page, the
  // way a message does in iMessage); otherwise centred on your finger
  const want = pressAt.current ? (pressAt.current.top ?? pressAt.current.y - (box?.ph ?? 0) / 2) : H / 2 - (box?.ph ?? 0) / 2;
  const top_ = box ? Math.max(lo, Math.min(want, hi - box.h)) : lo;
  // it grows out of the spot you pressed, so it reads as that card lifting, not something flying in
  // it only travels if it had to move to fit on the screen
  const fromDy = box && pressAt.current ? (pressAt.current.top ?? top_) - top_ : 0;
  const body = (
    <View {...({ dataSet: { liftmenu: "1", nofade: "1" } } as object)} style={Platform.OS === "web" ? ({ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999 } as object) : { flex: 1 }}>
      <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,20,15,0.26)", opacity: a },
        Platform.OS === "web" ? ({ backdropFilter: "blur(1.5px)", WebkitBackdropFilter: "blur(1.5px)" } as object) : null]} />
      {/* the whole layer closes it: the list scrolls over the dim, so the empty space around the post has to close too
          (on the web the scroller swallowed taps meant for the dim behind it, and you were stuck, Dec 20) */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flexGrow: 1, minHeight: H, paddingBottom: insets.bottom + 14, paddingHorizontal: 14 }}>
        <Animated.View {...pan.panHandlers} onLayout={(e) => { const h = e.nativeEvent.layout.height; setBox((b) => (b && Math.abs(b.h - h) <= 2 ? b : { h, ph: b?.ph || Math.min(h, room) })); }} style={{ gap: 12, marginTop: top_, opacity: box ? 1 : 0, transform: [
          { translateX: drag.x },
          { translateY: Animated.add(drag.y, a.interpolate({ inputRange: [0, 1], outputRange: [fromDy, 0] })) }] }}>
        <Pressable style={snug ? { alignSelf: "flex-start", maxWidth: "100%" } : undefined} accessibilityRole="button" accessibilityLabel="Open it" onPress={() => { onClose(); if (onOpen) setTimeout(onOpen, 200); }}   /* the card settles back into the feed first (190ms), then the page opens */>
          <Animated.View pointerEvents="none" onLayout={(e) => { const ph = e.nativeEvent.layout.height; setBox((b) => (b && Math.abs(b.ph - ph) < 2 ? b : { h: b?.h ?? 0, ph })); }} style={{ maxHeight: room, overflow: "hidden", borderRadius: rad.md, opacity: a.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 1] }),
            transform: [{ scale: a.interpolate({ inputRange: [0, 0.5, 1], outputRange: snug ? [0.86, 1.08, 1] : [1, 1.025, 1] }) }],
            shadowColor: "#1e140f", shadowOpacity: 0.28, shadowRadius: 22, shadowOffset: { width: 0, height: 10 } }}>
            {/* a card's own hairline border read as a white outline against the dimmed page: it's clipped off here (Dec 22) */}
            <View style={{ margin: -1 }}>{preview}</View>
          </Animated.View>
        </Pressable>
        {top ? <Animated.View style={{ alignSelf: "flex-start", opacity: b2, transform: [{ scale: b2.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }], ...(Platform.OS === "web" ? ({ transformOrigin: "left center" } as object) : null) }}>{top}</Animated.View> : null}
        <Animated.View style={{ alignSelf: "flex-start", width: Math.min(W - 28, 290), opacity: b, transform: [{ scale: b.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }, { translateY: b.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }], ...(Platform.OS === "web" ? ({ transformOrigin: "left top" } as object) : null) }}>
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
  );
  // on the web it's a plain fixed layer put straight on the page (a Modal there hands focus back to the card when it
  // closes, and the browser scrolls to it: that was the little jump). on a phone build it's a Modal over everything
  if (Platform.OS === "web") return createPortal(body, document.body);
  return <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>{body}</Modal>;
}
