// The prototype's hand-feel: pull a page down for new stuff, drag a sheet away, slide a knob along a line.
import { markSwipeOpen } from "@/lib/peek";
import { pagerBegin, pagerEnd, pagerMove } from "@/lib/nav";
import { GooseRun } from "./GooseRun";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Dimensions, Easing, PanResponder, Platform, Text, View, type GestureResponderEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors, fx } from "@/lib/theme";

const web = Platform.OS === "web";
// on the web a touch event keeps its position on the first touch, not on the event itself
const pageY = (e: GestureResponderEvent) => { const n = e.nativeEvent as any; return (n.touches?.[0]?.pageY ?? n.changedTouches?.[0]?.pageY ?? n.pageY) as number; };

/**
 * Pull a tab down to refresh, with the little handwritten note that follows your finger.
 * On the phone build the system pull-to-refresh does this; on the web there is none, so this is it.
 * Spread `touch` on a wrapper, move the content by `y`, call `onScroll` from the list, and render `note`.
 */
// iPhones and iPads rubber-band a list on their own, and a flick that reaches the top carries on into that bounce.
// There the pull is read from the bounce itself. Other browsers stop dead at the top, so the pull is done by hand.
const rubber = web && typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && (navigator.maxTouchPoints ?? 0) > 1));
export function usePull(onRefresh: () => unknown, offset = 6) {
  const c = useColors();
  const top = useSafeAreaInsets().top + offset;
  const y = useRef(new Animated.Value(0)).current;        // how far it's pulled (drives the note and the banner's stretch)
  const hold = useRef(new Animated.Value(0)).current;     // the list held down a little while new stuff loads
  const at = useRef({ scroll: 0, start: null as number | null, pulled: 0, touching: false, min: 0, busy: false });
  const [label, setLabel] = useState("pull for new stuff");
  const settle = (to = 0, v = y) => Animated.timing(v, { toValue: to, duration: 320, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: false }).start();
  const refresh = (heldBy: Animated.Value) => {
    at.current.busy = true;
    setLabel("getting new stuff…");
    settle(40, heldBy); if (heldBy !== y) y.setValue(40);
    Promise.resolve(onRefresh()).catch(() => {}).finally(() => setTimeout(() => { at.current.busy = false; settle(0, heldBy); if (heldBy !== y) settle(0, y); setLabel("pull for new stuff"); }, 450));
  };
  const touch = useMemo(() => (!web ? {} : rubber ? {
    onTouchStart: () => { at.current.touching = true; at.current.min = 0; },
    onTouchEnd: () => { const s = at.current; s.touching = false; if (s.min < -64 && !s.busy) refresh(hold); },
    onTouchCancel: () => { at.current.touching = false; },
  } : {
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
      refresh(y);
    },
  }), [onRefresh]);   // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const s = at.current, o = e.nativeEvent.contentOffset.y;
    s.scroll = o;
    if (!rubber || s.busy) return;
    if (o < 0) {
      if (s.touching) { s.min = Math.min(s.min, o); setLabel(o < -64 ? "let go" : "pull for new stuff"); }
      y.setValue(Math.min(84, -o));
    } else y.setValue(0);
  };
  const note: ReactNode = !web ? null : (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top, alignItems: "center", zIndex: 5, opacity: y.interpolate({ inputRange: [0, 10, 30], outputRange: [0, 0, 1], extrapolate: "clamp" }), transform: [{ translateY: y.interpolate({ inputRange: [0, 84], outputRange: [-42, -14] }) }] }}>
      {/* the goose gets ready as you pull, and runs while the new stuff loads */}
      <GooseRun pull={y} running={label === "getting new stuff…"} />
      {/* cream handwriting straight on the photo, no pill behind it */}
      <Text maxFontSizeMultiplier={1.3} style={{ marginTop: 1, fontFamily: "Caveat_700Bold", fontSize: 20, lineHeight: 22, color: fx.cream, textShadowColor: "rgba(40,28,20,0.55)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 }}>{label}</Text>
    </Animated.View>
  );
  // `shift` moves the list itself: by hand where the browser won't bounce, and only to hold it open where it does
  return { touch, y, onScroll, note, shift: rubber ? hold : y, listStyle: rubber ? undefined : ({ overscrollBehavior: "none" } as object) };
}

/**
 * Drag something down by its handle to send it away. Past a third of a screen-thumb (or a quick flick) it closes;
 * short of that it springs back.
 */
const give = (d: number, max: number, soft: number) => Math.sign(d) * max * (1 - Math.exp(-Math.abs(d) / soft));   // resists more the further it goes
export function useDragDown(onClose: () => void) {
  const y = useRef(new Animated.Value(0)).current;
  const x = useRef(new Animated.Value(0)).current;   // a slight sway sideways while it's held
  const px = (e: GestureResponderEvent) => { const n = e.nativeEvent as any; return (n.touches?.[0]?.pageX ?? n.changedTouches?.[0]?.pageX ?? n.pageX) as number; };
  const settleX = () => Animated.spring(x, { toValue: 0, useNativeDriver: false, speed: 18, bounciness: 9 }).start();
  const close = useRef(onClose);
  close.current = onClose;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => y.setValue(g.dy >= 0 ? g.dy : give(g.dy, 34, 120)),
    onPanResponderRelease: (_, g) => {
      if (g.dy > 110 || g.vy > 0.9) {
        Animated.timing(y, { toValue: 900, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => { close.current(); setTimeout(() => y.setValue(0), 400); });
      } else {
        Animated.timing(y, { toValue: 0, duration: 300, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: false }).start();
      }
    },
    onPanResponderTerminate: () => Animated.timing(y, { toValue: 0, duration: 200, useNativeDriver: false }).start(),
  }), [y]);
  // the body of the sheet: once its own scrolling is at the top, pulling down anywhere moves the whole sheet
  const st = useRef({ x0: 0, y0: 0, on: false, base: 0, last: 0, t: 0, scroll: 0 });
  const [locked, setLocked] = useState(false);   // the inner list holds still while the sheet is being dragged
  const finish = (d: number, fast: boolean) => {
    setLocked(false);
    if (d > 110 || fast) Animated.timing(y, { toValue: 900, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => { close.current(); setTimeout(() => y.setValue(0), 400); });
    else Animated.timing(y, { toValue: 0, duration: 300, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: false }).start();
  };
  const body = {
    onTouchStart: (e: GestureResponderEvent) => { st.current = { ...st.current, x0: px(e), y0: pageY(e), on: false, base: 0, last: 0, t: Date.now() }; },
    onTouchMove: (e: GestureResponderEvent) => {
      const c = st.current, dy = pageY(e) - c.y0;
      if (!c.on) { if (dy > 8 && c.scroll <= 0) { c.on = true; c.base = dy; setLocked(true); } else return; }
      c.last = Math.max(0, dy - c.base);
      y.setValue(c.last);
      x.setValue(give(px(e) - c.x0, 12, 140));
    },
    onTouchEnd: () => { const c = st.current; if (!c.on) return; c.on = false; settleX(); finish(c.last, c.last > 40 && c.last / Math.max(1, Date.now() - c.t) > 0.9); },
    onTouchCancel: () => { const c = st.current; if (!c.on) return; c.on = false; settleX(); finish(0, false); },
  };
  // the top of the sheet (handle, tabs): pull down to close, pull up and it gives then springs back, and it sways
  // a touch sideways. `skipSide` says a sideways drag that began here belongs to something else (the tab slider).
  const hd = useRef({ x0: 0, y0: 0, mode: "" as "" | "v" | "h" | "no", last: 0, t: 0 });
  const head = (skipSide?: (e: GestureResponderEvent) => boolean) => ({
    onTouchStart: (e: GestureResponderEvent) => { hd.current = { x0: px(e), y0: pageY(e), mode: "", last: 0, t: Date.now() }; },
    onTouchMove: (e: GestureResponderEvent) => {
      const c = hd.current, dx = px(e) - c.x0, dy = pageY(e) - c.y0;
      if (!c.mode) {
        if (Math.abs(dy) > 7 && Math.abs(dy) >= Math.abs(dx)) c.mode = "v";
        else if (Math.abs(dx) > 9) c.mode = skipSide?.(e) ? "no" : "h";
        else return;
      }
      if (c.mode === "no") return;
      if (c.mode === "v") { c.last = dy; y.setValue(dy > 0 ? dy : give(dy, 34, 120)); x.setValue(give(dx, 12, 140)); }
      else x.setValue(give(dx, 14, 110));
    },
    onTouchEnd: () => { const c = hd.current; const m = c.mode; c.mode = ""; if (m !== "v" && m !== "h") return; settleX(); if (m === "v") { if (c.last > 0) finish(c.last, c.last > 40 && c.last / Math.max(1, Date.now() - c.t) > 0.9); else Animated.spring(y, { toValue: 0, useNativeDriver: false, speed: 16, bounciness: 10 }).start(); } },
    onTouchCancel: () => { const c = hd.current; const m = c.mode; c.mode = ""; if (m === "v" || m === "h") { settleX(); finish(0, false); } },
  });
  const onScroll = (e: { nativeEvent: { contentOffset: { y: number } } }) => { st.current.scroll = e.nativeEvent.contentOffset.y; };
  // ---- on the web, the body drag listens to the page directly. the browser's own touch handling inside a scrolling
  // area (the bounce at the top, and cancelling our touches when it decides to scroll) kept the sheet from following
  // the finger on phones; claiming the gesture ourselves (preventDefault) stops that.
  const card = useRef<any>(null);
  useEffect(() => {
    const el = card.current as HTMLElement | null;
    if (!web || !el || !el.addEventListener) return;
    const g = { x0: 0, y0: 0, on: false, up: false, dead: false, base: 0, last: 0, t: 0, top: 0, more: false };
    // the list under the finger, if there is one: how far it's scrolled, and whether it has further to go
    const scroller = (t: EventTarget | null) => { let n = t as HTMLElement | null; while (n && n !== el) { if (n.scrollHeight > n.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return { top: n.scrollTop, more: n.scrollTop + n.clientHeight < n.scrollHeight - 2 }; n = n.parentElement; } return { top: 0, more: false }; };
    const start = (e: TouchEvent) => { const t = e.touches[0]; const sc = scroller(e.target); y.stopAnimation(); g.x0 = t.clientX; g.y0 = t.clientY; g.on = false; g.up = false; g.dead = false; g.base = 0; g.last = 0; g.t = Date.now(); g.top = sc.top; g.more = sc.more; };
    const move = (e: TouchEvent) => {
      if (g.dead) return;
      const t = e.touches[0], dy = t.clientY - g.y0, dx = t.clientX - g.x0;
      if (!g.on) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { g.dead = true; return; }   // a sideways drag belongs to something else
        // pushed up with nothing left to scroll: the card gives a little and springs back, instead of a hard stop
        if (dy < -6 && !g.more) { g.on = true; g.up = true; g.base = dy; }
        else if (dy < -6 || g.top > 0) { g.dead = true; return; }                           // scrolling the list, not pulling the sheet
        else if (dy <= 8) return;
        else { g.on = true; g.base = dy; }
      }
      if (e.cancelable) e.preventDefault();
      if (g.up) { y.setValue(give(Math.min(0, dy - g.base), 34, 120)); return; }
      g.last = Math.max(0, dy - g.base);
      y.setValue(g.last);
    };
    const end = () => {
      if (!g.on) return;
      g.on = false;
      if (g.up) { g.up = false; Animated.spring(y, { toValue: 0, useNativeDriver: false, speed: 16, bounciness: 8 }).start(); return; }
      finish(g.last, g.last > 40 && g.last / Math.max(1, Date.now() - g.t) > 0.9);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end); el.addEventListener("touchcancel", end);
    return () => { el.removeEventListener("touchstart", start); el.removeEventListener("touchmove", move); el.removeEventListener("touchend", end); el.removeEventListener("touchcancel", end); };
  });
  return { y, x, head, handlers: web ? {} : pan.panHandlers, body: web ? {} : body, onScroll, locked, card };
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
            <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: k === value ? "Figtree_700Bold" : "Figtree_600SemiBold", fontSize: 12, color: k === value ? c.ink : c.muted2, textTransform: "lowercase" }}>{label}</Text>
          </View>
        ))}
      </View>
      {w ? <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: seg / 2 - 12, width: 24, height: 24, borderRadius: 12, backgroundColor: c.card, borderWidth: 6, borderColor: c.ink, shadowColor: fx.shadow, shadowOpacity: 0.2, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, transform: [{ translateX: Animated.multiply(x, seg) }] }} /> : null}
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
  // phones already have their own swipe-from-the-edge to go back, in the browser and in a home-screen web app.
  // a second one of ours on top of it moved the page twice (the contents slid off their own background) and went
  // back two pages, so there is no strip any more: the phone's own gesture does it.
  void pan;
  const strip: ReactNode = null;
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
export function useDrop(max: number, onDown?: () => void, onUp?: () => void, /** only a pull that starts this close to the card's top edge lowers it; lower down, a pull is just the list at its top */ grab?: number) {
  const y = useRef(new Animated.Value(0)).current;
  const at = useRef({ scroll: 0, start: null as number | null, d: 0, x0: 0, t: 0, v: 0 });
  const [down, setDown] = useState(false);
  const isDown = useRef(false);
  const cb = useRef({ onDown, onUp }); cb.current = { onDown, onUp };
  // pulled all the way down, the card stays down and whatever sits behind (the live map) has the screen;
  // raising it brings the card back. both ends are announced as the move starts, so the two change together.
  // it settles on a spring that picks up at the speed your finger let go, so a small pull glides back instead of
  // jumping the first stretch; no overshoot, the card never dips past where it rests
  const snap = (to: boolean, v = 0) => {
    if (to !== isDown.current) (to ? cb.current.onDown : cb.current.onUp)?.();
    isDown.current = to; setDown(to);
    Animated.spring(y, { toValue: to ? max : 0, velocity: Math.max(-3, Math.min(3, v)), stiffness: 170, damping: 26, mass: 1, overshootClamping: true, restDisplacementThreshold: 0.5, restSpeedThreshold: 0.5, useNativeDriver: false }).start();
  };
  const touch = {
    // whichever list the finger is on (the chats or the rail) has to be at its own top for the pull to be the card's
    onTouchStart: (e: GestureResponderEvent) => { const top = web ? touch0.top : at.current.scroll; at.current.scroll = top; const edge = grab && web ? ((e as any).currentTarget?.getBoundingClientRect?.().top as number | undefined) : undefined; const inGrab = edge == null || pageY(e) - edge <= grab!; at.current.start = !isDown.current && top <= 0 && inGrab ? pageY(e) : null; at.current.d = 0; at.current.x0 = (e.nativeEvent as any).touches?.[0]?.pageX ?? (e.nativeEvent as any).pageX ?? 0; if (at.current.start != null) downGuard = () => !isDown.current; },
    onTouchMove: (e: GestureResponderEvent) => {
      const s = at.current;
      if (s.start == null) return;
      // a sideways swipe (to the next page) owns the touch: the card doesn't also move up and down under it
      const dx = (((e.nativeEvent as any).touches?.[0]?.pageX ?? (e.nativeEvent as any).pageX ?? s.x0) as number) - s.x0;
      if (swipingNow || (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(pageY(e) - s.start))) { s.start = null; y.setValue(0); return; }
      const d1 = pageY(e) - s.start, now = Date.now();
      if (now > s.t) s.v = s.v * 0.4 + ((d1 - s.d) / (now - s.t)) * 0.6;   // px per ms, smoothed
      s.t = now; s.d = d1;
      if (s.d > 0) y.setValue(Math.min(max, s.d)); else if (s.d < -6) { s.start = null; y.setValue(0); }   // going up instead: it's a scroll, let it be
    },
    onTouchEnd: () => {
      const s = at.current;
      if (s.start == null) return;
      s.start = null;
      snap(s.d > 90 || (s.v > 0.9 && s.d > 30), Date.now() - s.t < 80 ? s.v : 0);
      s.d = 0; s.v = 0;
    },
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => { if (!web) at.current.scroll = e.nativeEvent.contentOffset.y; };
  /** For a control that drags the card back up by hand: p is 0 (down) to 1 (back up). */
  const drag = (p: number) => y.setValue(max * (1 - Math.max(0, Math.min(1, p))));
  return { y, touch, onScroll, down, max, raise: () => snap(false), lower: () => snap(true), drag, settle: (up: boolean) => snap(!up) };
}


/** Hold and drag along a row of choices (tabs, segments): whatever is under your finger gets picked, the way the
 *  prototype's switchers work. Spread `row` on the row and give each choice `item(i)` so its place is known. */
export function useDragPick(onPick: (i: number) => void) {
  const pick = useRef(onPick); pick.current = onPick;
  const ref = useRef<View>(null);
  const boxes = useRef<{ x: number; w: number }[]>([]);
  const g = useRef({ left: 0, x0: 0, y0: 0, on: false, last: -1 });
  const px = (e: GestureResponderEvent) => { const n = e.nativeEvent as any; return (n.touches?.[0]?.pageX ?? n.changedTouches?.[0]?.pageX ?? n.pageX) as number; };
  const at = (x: number) => { const b = boxes.current; let best = -1, d = 1e9; b.forEach((r, i) => { if (!r) return; const dist = x < r.x ? r.x - x : x > r.x + r.w ? x - (r.x + r.w) : 0; if (dist < d) { d = dist; best = i; } }); return best; };
  const row = {
    ref,
    onTouchStart: (e: GestureResponderEvent) => { g.current = { ...g.current, x0: px(e), y0: pageY(e), on: false, last: -1 }; ref.current?.measureInWindow((x) => { g.current.left = x; }); },
    onTouchMove: (e: GestureResponderEvent) => {
      const c = g.current, x = px(e);
      if (!c.on) { if (Math.abs(x - c.x0) < 10 || Math.abs(pageY(e) - c.y0) > Math.abs(x - c.x0)) return; c.on = true; }
      const i = at(x - c.left);
      if (i >= 0 && i !== c.last) { c.last = i; pick.current(i); }
    },
  };
  const item = (i: number) => ({ onLayout: (e: { nativeEvent: { layout: { x: number; width: number } } }) => { boxes.current[i] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width }; } });
  return { row, item };
}


/** A row of tabs with one pill that slides under your finger, like the bar at the bottom. `pos` runs 0..n-1. */
export function useSlidePick(n: number, index: number, onPick: (i: number) => void) {
  const pos = useRef(new Animated.Value(index)).current;
  const pick = useRef(onPick); pick.current = onPick;
  const ref = useRef<View>(null);
  const g = useRef({ left: 0, w: 0, x0: 0, y0: 0, on: false, dead: false, last: index });
  const px = (e: GestureResponderEvent) => { const n_ = e.nativeEvent as any; return (n_.touches?.[0]?.pageX ?? n_.changedTouches?.[0]?.pageX ?? n_.pageX) as number; };
  useEffect(() => { if (!g.current.on) Animated.spring(pos, { toValue: index, useNativeDriver: false, speed: 20, bounciness: 6 }).start(); }, [index]);   // eslint-disable-line react-hooks/exhaustive-deps
  const end = () => { const c = g.current; if (!c.on) return; c.on = false; Animated.spring(pos, { toValue: c.last, useNativeDriver: false, speed: 20, bounciness: 7 }).start(); };
  const row = {
    ref,
    onLayout: (e: { nativeEvent: { layout: { width: number } } }) => { g.current.w = e.nativeEvent.layout.width; },
    onTouchStart: (e: GestureResponderEvent) => { g.current = { ...g.current, x0: px(e), y0: pageY(e), on: false, dead: false }; ref.current?.measureInWindow((x) => { g.current.left = x; }); },
    onTouchMove: (e: GestureResponderEvent) => {
      const c = g.current, x = px(e); if (c.dead || !c.w) return;
      if (!c.on) {
        const dx = Math.abs(x - c.x0), dy = Math.abs(pageY(e) - c.y0);
        if (dy > 7 && dy >= dx) { c.dead = true; return; }
        if (dx < 9) return;
        c.on = true;
      }
      const seg = c.w / n;
      const at = Math.max(-0.12, Math.min(n - 1 + 0.12, (x - c.left) / seg - 0.5));
      pos.setValue(at);
      const i = Math.max(0, Math.min(n - 1, Math.round(at)));
      if (i !== c.last) { c.last = i; pick.current(i); }
    },
    onTouchEnd: end, onTouchCancel: end,
  };
  g.current.last = g.current.on ? g.current.last : index;
  return { row, pos };
}

/** True when a touch began inside something that scrolls sideways (a row of cards, a week strip), so a sideways
 *  swipe there belongs to that row and not to the page. Web only; elsewhere it answers no. */
/** A sideways row that hands the swipe on once it has nowhere left to go (the calendar's days: at the first day a
 *  swipe right moves the page instead). Answers which way is free to pass: 1 = dragging right, -1 = dragging left,
 *  0 = neither (the row is mid-way, or isn't one of these). Web only. */
function edgePass(e: GestureResponderEvent): number | null {
  if (!web || typeof window === "undefined") return null;
  let el = (e.nativeEvent as any).target as HTMLElement | null;
  for (let i = 0; el && el !== document.body && i < 30; i++, el = el.parentElement) {
    if (el.dataset?.edgepass) {
      if (el.scrollLeft <= 1) return 1;
      if (el.scrollLeft >= el.scrollWidth - el.clientWidth - 1) return -1;
      return 0;
    }
  }
  return null;
}
function inSideScroller(e: GestureResponderEvent) {
  if (!web || typeof window === "undefined") return false;
  let el = (e.nativeEvent as any).target as HTMLElement | null;
  for (let i = 0; el && el !== document.body && i < 30; i++, el = el.parentElement) {
    const st = window.getComputedStyle(el);
    if ((st.overflowX === "auto" || st.overflowX === "scroll") && el.scrollWidth > el.clientWidth + 4) return true;
    if (el.classList?.contains("leaflet-container") || el.getAttribute?.("role") === "slider" || el.dataset?.noswipe) return true;
  }
  return false;
}

// While a touch is dragging a page sideways, the page under it must not also scroll up and down. One listener on the
// document (it has to be able to cancel the move, so it can't be a passive one) holds scrolling for just that drag.
let sideLock = false;
// A card that is pulled down by its contents (the social card over the map): while that pull is the card's, the lists
// inside it must not also scroll or bounce. The card sets `downGuard` on touch start; the document listener checks it on
// the very first move, which is the only one the browser lets us cancel.
let downGuard: (() => boolean) | null = null;
let touch0 = { x: 0, y: 0, top: 0 };
function scrollTopUnder(el: HTMLElement | null) {
  for (let i = 0; el && el !== document.body && i < 40; i++, el = el.parentElement) {
    const st = window.getComputedStyle(el);
    if ((st.overflowY === "auto" || st.overflowY === "scroll") && el.scrollHeight > el.clientHeight + 2) return el.scrollTop;
  }
  return 0;
}
if (web && typeof document !== "undefined") {
  document.addEventListener("touchstart", (e) => { const t = e.touches[0]; if (t) touch0 = { x: t.clientX, y: t.clientY, top: scrollTopUnder(e.target as HTMLElement) }; }, { passive: true, capture: true });
  document.addEventListener("touchmove", (e) => {
    if (!e.cancelable) return;
    if (sideLock) { e.preventDefault(); return; }
    const t = e.touches[0];
    if (downGuard && t && touch0.top <= 0 && t.clientY - touch0.y > 0 && t.clientY - touch0.y >= Math.abs(t.clientX - touch0.x) && downGuard()) e.preventDefault();
  }, { passive: false, capture: true });
  const free = () => { freeScroll(); downGuard = null; };
  document.addEventListener("touchend", free, { capture: true }); document.addEventListener("touchcancel", free, { capture: true });
}
// Once the browser has started scrolling a list it won't let a touch move be cancelled, so the first-move guard above
// isn't enough: a page sliding sideways could still drift up and down. So the list under the finger is frozen
// outright (its overflow switched off) for as long as the sideways slide lasts, then put back.
let frozen: { el: HTMLElement; was: string }[] = [];
function holdScroll(e?: GestureResponderEvent) {
  sideLock = true;
  if (!web || typeof window === "undefined" || frozen.length) return;
  let el = ((e?.nativeEvent as any)?.target ?? null) as HTMLElement | null;
  for (let i = 0; el && el !== document.body && i < 40; i++, el = el.parentElement) {
    const st = window.getComputedStyle(el);
    if ((st.overflowY === "auto" || st.overflowY === "scroll") && el.scrollHeight > el.clientHeight + 2) { frozen.push({ el, was: el.style.overflowY }); el.style.overflowY = "hidden"; }
  }
}
function freeScroll() { sideLock = false; for (const f of frozen) f.el.style.overflowY = f.was; frozen = []; }
/** A sideways swipe ends with the finger lifting over whatever is under it; the browser would read that as a tap
 *  and open it (a chat, an org) behind the page change. Eat the click that follows. */
function swallowTap() {
  if (!web || typeof window === "undefined") return;
  const kill = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
  window.addEventListener("click", kill, true);
  setTimeout(() => window.removeEventListener("click", kill, true), 450);
}

/** Holding something opens a menu under your finger. When the finger lifts, the browser taps whatever is there
 *  now (a row of that menu, or the dim behind it). Eat that one tap. */
export function swallowRelease() {
  if (!web || typeof window === "undefined") return;
  const kill = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
  let done = false;
  const stop = () => window.removeEventListener("click", kill, true);
  const up = () => { if (done) return; done = true; setTimeout(stop, 450); for (const t of ["touchend", "touchcancel", "pointerup"]) window.removeEventListener(t, up, true); };
  window.addEventListener("click", kill, true);
  for (const t of ["touchend", "touchcancel", "pointerup"]) window.addEventListener(t, up, true);
  setTimeout(() => { up(); }, 20000);
}

// whether a sideways swipe is under way: a row your finger landed on drops its pressed look as soon as the page
// starts moving, since the finger is now dragging the page, not pressing the row
let swipingNow = false;
let swipeEndedAt = 0;   // a swipe that just finished (closing a chat, say) doesn't run straight on into the page under it
const swipeSubs = new Set<(v: boolean) => void>();
function setSwiping(v: boolean) { if (swipingNow === v) return; swipingNow = v; if (!v) swipeEndedAt = Date.now(); swipeSubs.forEach((f) => f(v)); }
export function useSwiping() {
  const [v, setV] = useState(swipingNow);
  useEffect(() => { swipeSubs.add(setV); return () => { swipeSubs.delete(setV); }; }, []);
  return v;
}

/** Swipe a page sideways: left for the next thing, right for the one before. With nothing on that side the page
 *  gives a little and springs back. Spread `handlers` on the page and move it by `x`. */
export function useSideSwipe(next?: (() => void) | null, prev?: (() => void) | null, off?: boolean, tabs?: { next?: boolean; prev?: boolean }, follow?: boolean, peek?: boolean, inPlace?: boolean) {
  const x = useRef(new Animated.Value(0)).current;
  // peek: the next page (a chat) slides in from the right edge under your finger, and opens once it's most of the
  // way across. `ghost` is how far it still is from the left edge (the screen's width when it's out of sight)
  const ghost = useRef(new Animated.Value(Dimensions.get("window").width)).current;
  const fn = useRef({ next, prev, off, tabs, follow, peek, inPlace }); fn.current = { next, prev, off, tabs, follow, peek, inPlace };
  const swiped = useRef(0);   // when a swipe last changed the page (so the page doesn't also play its tap-in slide)
  const g = useRef({ x0: 0, y0: 0, ok: false, on: false, dx: 0, pager: false, last: 0, lastT: 0, v: 0, dir: 0 });
  const px = (e: GestureResponderEvent) => { const n = e.nativeEvent as any; return (n.touches?.[0]?.pageX ?? n.changedTouches?.[0]?.pageX ?? n.pageX) as number; };
  const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: false, speed: 22, bounciness: 7 }).start();
  const only = useRef(0);
  const handlers = {
    onTouchStart: (e: GestureResponderEvent) => { const p = px(e); const pass = edgePass(e); only.current = pass ?? 0; g.current = { x0: p, y0: pageY(e), ok: !fn.current.off && (pass ? true : !inSideScroller(e)) && Date.now() - swipeEndedAt > 450, on: false, dx: 0, pager: false, last: p, lastT: Date.now(), v: 0, dir: 0 }; },
    onTouchMove: (e: GestureResponderEvent) => {
      const c = g.current; if (!c.ok) return;
      const p = px(e), dx = p - c.x0, dy = pageY(e) - c.y0;
      if (!c.on) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { c.ok = false; return; }
        if (Math.abs(dx) < 16 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
        // began on a row at one of its ends: only the direction the row can't go belongs to the page
        if (only.current && (dx < 0 ? -1 : 1) !== only.current) { c.ok = false; return; }
        c.on = true; c.dir = dx < 0 ? -1 : 1; setSwiping(true);
        holdScroll(e);   // the page under the finger stops scrolling up and down while it slides sideways
        // toward another tab: the two pages travel together under the finger. anywhere else: this page just leans.
        c.pager = !!(dx < 0 ? fn.current.tabs?.next && fn.current.next : fn.current.tabs?.prev && fn.current.prev);
        if (c.pager) pagerBegin(Dimensions.get("window").width);
      }
      const now = Date.now(); if (now > c.lastT) c.v = (p - c.last) / (now - c.lastT); c.last = p; c.lastT = now;
      c.dx = dx;
      if (c.pager) {
        // only toward the side the swipe started for; pulling back past the start gives a little and no more
        const toward = dx < 0 ? !!fn.current.tabs?.next : !!fn.current.tabs?.prev;
        pagerMove(toward ? dx : 0);   // never the other way: that would show bare page behind
        // a page on top of the tabs (a chat) travels with them: it and the tab under it slide off together while
        // the next tab comes in, instead of the chat sliding away to show the tab it was opened from
        if (fn.current.follow) x.setValue(toward ? dx : 0);
        return;
      }
      if (fn.current.peek && fn.current.next) { const W = Dimensions.get("window").width; ghost.setValue(dx < 0 ? Math.max(0, W + dx) : W); if (dx < 0) return; }
      // a page on top of the tabs (a chat) slides with your finger; it gives only a little toward a side with nowhere to go
      // a swipe keeps the direction it started in: dragged back past where it began, the page stops at rest instead of
      // sliding the other way and showing whatever is behind it
      if (fn.current.follow) x.setValue((dx < 0 ? -1 : 1) !== c.dir ? 0 : (dx < 0 ? fn.current.next : fn.current.prev) ? dx : give(dx, 40, 120));
      // tab pages themselves stay put: sliding one over would show a strip of bare background beside it
    },
    onTouchEnd: () => {
      const c = g.current; if (!c.on) return; c.on = false; setSwiping(false); freeScroll(); swallowTap();
      if (c.pager) {
        const W = Dimensions.get("window").width;
        const far = Math.abs(c.dx) > W * 0.3 || (Math.abs(c.v) > 0.45 && Math.abs(c.dx) > 30 && Math.sign(c.v) === Math.sign(c.dx));
        const go = far ? (c.dx < 0 ? (fn.current.tabs?.next ? fn.current.next : null) : (fn.current.tabs?.prev ? fn.current.prev : null)) : null;
        if (go) pagerEnd(c.dx < 0 ? 1 : -1, go); else pagerEnd(0);
        if (fn.current.follow) {
          if (go) Animated.timing(x, { toValue: c.dx < 0 ? -W : W, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => setTimeout(() => x.setValue(0), 900));
          else back();
        }
        return;
      }
      if (fn.current.follow && (c.dx < 0 ? -1 : 1) !== c.dir) { back(); return; }
      const go = c.dx < -64 || (c.v < -0.45 && c.dx < -24) ? fn.current.next : c.dx > 64 || (c.v > 0.45 && c.dx > 24) ? fn.current.prev : null;
      if (fn.current.peek && fn.current.next && c.dx < 0) {
        const W = Dimensions.get("window").width;
        const open = c.dx < -W * 0.4 || (c.v < -0.4 && c.dx < -30);
        if (!open) { Animated.timing(ghost, { toValue: W, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); return; }
        const n = fn.current.next;
        Animated.timing(ghost, { toValue: 0, duration: 170, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
          markSwipeOpen(); n();
          // the real page is up on top of the preview by now: put the preview back out of sight
          setTimeout(() => ghost.setValue(W), 450);
        });
        return;
      }
      if (fn.current.follow && go) {
        const W = Dimensions.get("window").width;
        const out = c.dx < 0 ? -W : W;
        Animated.timing(x, { toValue: out, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(() => {
          if (fn.current.inPlace) {
            // the page changes inside the same screen (a campus category): the new one comes in from the side the
            // finger was heading away from
            swiped.current = Date.now(); go();
            // closing (dragged right): the page underneath is already showing, so it's simply done. on to the next
            // one (dragged left): it comes in from the right, like a side page
            if (out > 0) { x.setValue(0); return; }
            x.setValue(W);
            Animated.timing(x, { toValue: 0, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
            return;
          }
          go();
          // the page stays where it slid to (off screen) while it closes. it used to come back in from the other
          // side, which looked like the swipe went through two or three pages. if it's somehow still open a while
          // later, it settles back in place
          setTimeout(() => x.setValue(0), 900);
        });
        return;
      }
      back();
      go?.();
    },
    // once the page is sliding, it takes the touch over: the row the finger started on is let go (its pressed look
    // clears, and it can't fire a tap when the finger lifts)
    onMoveShouldSetResponderCapture: () => g.current.on,
    onResponderTerminationRequest: () => !g.current.on,
    onTouchCancel: () => { const c = g.current; if (c.on && c.pager) pagerEnd(0); c.on = false; setSwiping(false); freeScroll(); back(); ghost.setValue(Dimensions.get("window").width); },
  };
  return { x, handlers, ghost, swiped };
}
