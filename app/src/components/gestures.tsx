// The prototype's hand-feel: pull a page down for new stuff, drag a sheet away, slide a knob along a line.
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, PanResponder, Platform, Text, View, type GestureResponderEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/lib/theme";

const web = Platform.OS === "web";
// on the web a touch event keeps its position on the first touch, not on the event itself
const pageY = (e: GestureResponderEvent) => { const n = e.nativeEvent as any; return (n.touches?.[0]?.pageY ?? n.changedTouches?.[0]?.pageY ?? n.pageY) as number; };

/**
 * Pull a tab down to refresh, with the little handwritten note that follows your finger.
 * On the phone build the system pull-to-refresh does this; on the web there is none, so this is it.
 * Spread `touch` on a wrapper, move the content by `y`, call `onScroll` from the list, and render `note`.
 */
export function usePull(onRefresh: () => unknown, offset = 6) {
  const c = useColors();
  const top = useSafeAreaInsets().top + offset;
  const y = useRef(new Animated.Value(0)).current;
  const at = useRef({ scroll: 0, start: null as number | null, pulled: 0 });
  const [label, setLabel] = useState("pull for new stuff");
  const settle = (to = 0) => Animated.timing(y, { toValue: to, duration: 320, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: false }).start();
  const touch = useMemo(() => (!web ? {} : {
    onTouchStart: (e: GestureResponderEvent) => { at.current.start = at.current.scroll <= 0 ? pageY(e) : null; at.current.pulled = 0; },
    onTouchMove: (e: GestureResponderEvent) => {
      const s = at.current;
      if (s.start == null || s.scroll > 0) return;
      const d = pageY(e) - s.start;
      if (d <= 0) { if (s.pulled) { s.pulled = 0; y.setValue(0); } return; }
      s.pulled = Math.min(84, d * 0.38);       // it resists, like the real thing
      y.setValue(s.pulled);
      setLabel(s.pulled > 50 ? "let go" : "pull for new stuff");
    },
    onTouchEnd: () => {
      const s = at.current;
      const go = s.pulled > 50;
      s.start = null; s.pulled = 0;
      if (!go) { settle(); return; }
      setLabel("getting new stuff…");
      settle(40);
      Promise.resolve(onRefresh()).catch(() => {}).finally(() => setTimeout(() => { settle(); setLabel("pull for new stuff"); }, 450));
    },
  }), [onRefresh]);   // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => { at.current.scroll = e.nativeEvent.contentOffset.y; };
  const note: ReactNode = !web ? null : (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top, alignItems: "center", zIndex: 5, opacity: y.interpolate({ inputRange: [0, 12, 34], outputRange: [0, 0, 1], extrapolate: "clamp" }), transform: [{ translateY: y.interpolate({ inputRange: [0, 84], outputRange: [-8, 22] }) }, { scale: y.interpolate({ inputRange: [0, 50, 84], outputRange: [0.9, 1, 1.04] }) }] }}>
      <View style={{ paddingHorizontal: 14, height: 26, borderRadius: 13, justifyContent: "center", backgroundColor: "rgba(255,253,246,0.92)", shadowColor: "#28140a", shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }}>
        <Text style={{ fontFamily: "Caveat_700Bold", fontSize: 19, lineHeight: 22, color: c.ink }}>{label}</Text>
      </View>
    </Animated.View>
  );
  return { touch, y, onScroll, note };
}

/**
 * Drag something down by its handle to send it away. Past a third of a screen-thumb (or a quick flick) it closes;
 * short of that it springs back.
 */
export function useDragDown(onClose: () => void) {
  const y = useRef(new Animated.Value(0)).current;
  const close = useRef(onClose);
  close.current = onClose;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => {
      if (g.dy > 110 || g.vy > 0.9) {
        Animated.timing(y, { toValue: 900, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => { close.current(); setTimeout(() => y.setValue(0), 60); });
      } else {
        Animated.timing(y, { toValue: 0, duration: 300, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: false }).start();
      }
    },
    onPanResponderTerminate: () => Animated.timing(y, { toValue: 0, duration: 200, useNativeDriver: false }).start(),
  }), [y]);
  return { y, handlers: pan.panHandlers };
}

/** A knob on a line with a few stops: tap a stop or drag the knob and it snaps to the nearest. */
export function StopSlider<K extends string>({ stops, value, onChange }: { stops: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const left = useRef(0);
  const box = useRef<View>(null);
  const n = stops.length;
  const idx = Math.max(0, stops.findIndex((s) => s[0] === value));
  const x = useRef(new Animated.Value(idx)).current;
  const dragging = useRef(false);
  const seg = w / n;
  const toIdx = (pageX: number) => Math.max(0, Math.min(n - 1, (pageX - left.current - seg / 2) / seg));
  if (!dragging.current) Animated.timing(x, { toValue: idx, duration: 220, easing: Easing.bezier(0.2, 0.8, 0.3, 1), useNativeDriver: false }).start();
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { dragging.current = true; box.current?.measureInWindow((px) => { left.current = px; x.setValue(toIdx(e.nativeEvent.pageX)); }); },
    onPanResponderMove: (e) => x.setValue(toIdx(e.nativeEvent.pageX)),
    onPanResponderRelease: (e) => { dragging.current = false; const i = Math.round(toIdx(e.nativeEvent.pageX)); Animated.timing(x, { toValue: i, duration: 180, useNativeDriver: false }).start(); onChange(stops[i][0]); },
  }), [w, n, stops, onChange]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View ref={box} onLayout={(e) => setW(e.nativeEvent.layout.width)} {...pan.panHandlers} accessibilityRole="adjustable" style={{ paddingTop: 2 }}>
      <View style={{ position: "absolute", left: seg / 2, right: seg / 2, top: 11, height: 2, backgroundColor: c.ink }} />
      <View style={{ flexDirection: "row" }}>
        {stops.map(([k, label]) => (
          <View key={k} style={{ flex: 1, alignItems: "center", gap: 8 }}>
            <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: c.ink, marginVertical: 2 }} />
            <Text style={{ fontFamily: k === value ? "Figtree_700Bold" : "Figtree_600SemiBold", fontSize: 12, color: k === value ? c.ink : c.muted2, textTransform: "lowercase" }}>{label}</Text>
          </View>
        ))}
      </View>
      {w ? <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: seg / 2 - 12, width: 24, height: 24, borderRadius: 12, backgroundColor: c.card, borderWidth: 6, borderColor: c.ink, shadowColor: "#28140a", shadowOpacity: 0.2, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, transform: [{ translateX: Animated.multiply(x, seg) }] }} /> : null}
    </View>
  );
}

/** Swipe left, right or down on something (photos, stories). Taps still go through to what is underneath. */
export function useSwipe(on: { left?: () => void; right?: () => void; down?: () => void }) {
  const ref = useRef(on);
  ref.current = on;
  return useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => (Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3) || (!!ref.current.down && g.dy > 14 && g.dy > Math.abs(g.dx) * 1.3),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > Math.abs(g.dy)) { if (g.dx < -36) ref.current.left?.(); else if (g.dx > 36) ref.current.right?.(); }
      else if (g.dy > 60) ref.current.down?.();
    },
  }), []).panHandlers;
}

/**
 * Swipe in from the left edge to go back, the screen following your finger. The phone build gets this from the
 * system; this is for the web app.
 */
export function useEdgeBack(onBack: () => void) {
  const x = useRef(new Animated.Value(0)).current;
  const back = useRef(onBack);
  back.current = onBack;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderMove: (_, g) => x.setValue(Math.max(0, g.dx)),
    onPanResponderRelease: (_, g) => {
      if (g.dx > 90 || g.vx > 0.8) Animated.timing(x, { toValue: 420, duration: 200, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => back.current());
      else Animated.timing(x, { toValue: 0, duration: 280, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: false }).start();
    },
    onPanResponderTerminate: () => Animated.timing(x, { toValue: 0, duration: 200, useNativeDriver: false }).start(),
  }), [x]);
  const strip: ReactNode = !web ? null : <View {...pan.panHandlers} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 22, zIndex: 20 }} />;
  return { x, strip };
}

/** Drag sideways on a number to change it: every few points of travel is one step. */
export function DragNumber({ value, step, min, max, onChange, children }: { value: number; step: number; min: number; max: number; onChange: (n: number) => void; children: ReactNode }) {
  const start = useRef(value);
  const cur = useRef(value);
  cur.current = value;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = cur.current; },
    onPanResponderMove: (_, g) => {
      const next = Math.max(min, Math.min(max, start.current + Math.round(g.dx / 9) * step));
      if (next !== cur.current) onChange(next);
    },
  }), [step, min, max, onChange]);
  return <View {...pan.panHandlers} accessibilityRole="adjustable">{children}</View>;
}

/**
 * A panel that drops out of the way when you pull it down (to see what is behind it) and comes back when you
 * push it up or tap it. Spread `touch` on the panel, move it by `y`, feed `onScroll` from the list inside.
 */
export function useDrop(max: number, onDown?: () => void) {
  const y = useRef(new Animated.Value(0)).current;
  const at = useRef({ scroll: 0, start: null as number | null, d: 0 });
  const [down, setDown] = useState(false);
  const isDown = useRef(false);
  const snap = (to: boolean) => {
    isDown.current = to; setDown(to);
    Animated.timing(y, { toValue: to ? max : 0, duration: 380, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: false }).start(() => {
      // pulled all the way down: hand over to whatever sits behind (the live map), then come back up quietly
      if (to && onDown) { onDown(); setTimeout(() => { isDown.current = false; setDown(false); y.setValue(0); }, 500); }
    });
  };
  const touch = {
    onTouchStart: (e: GestureResponderEvent) => { at.current.start = isDown.current || at.current.scroll <= 0 ? pageY(e) : null; at.current.d = 0; },
    onTouchMove: (e: GestureResponderEvent) => {
      const s = at.current;
      if (s.start == null) return;
      s.d = pageY(e) - s.start;
      if (!isDown.current) { if (s.scroll <= 0 && s.d > 0) y.setValue(Math.min(max, s.d)); }
      else if (s.d < 0) y.setValue(Math.max(0, max + s.d));
    },
    onTouchEnd: () => {
      const s = at.current;
      if (s.start == null) return;
      s.start = null;
      if (!isDown.current) snap(s.scroll <= 0 && s.d > 70);
      else snap(!(s.d < -40));
      s.d = 0;
    },
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => { at.current.scroll = e.nativeEvent.contentOffset.y; };
  return { y, touch, onScroll, down, raise: () => snap(false) };
}
