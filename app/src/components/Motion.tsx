// Small motion helpers, so nothing in the app jumps (Dec 20). Use these wherever something appears or changes place.
//   <Appear>      a thing that shows up (a menu, a row, a note) fades in and rises a few pixels
//   <Flip id=…>   a row in a list that can reorder (chats when a new message lands, people you tick in "send to
//                 friends"): when its place changes it glides there instead of jumping. Web only; elsewhere it's a
//                 plain View.
// Keep it subtle: under 300ms, a few pixels, no bounce. See docs/DESIGN.md §15.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Animated, Easing, Platform, View, type StyleProp, type ViewStyle } from "react-native";

export function Appear({ children, style, from = 6, ms = 200, delay = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; /** how far it rises, in pixels (negative drops in from above) */ from?: number; ms?: number; delay?: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: ms, delay, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== "web" }).start(); }, [a, ms, delay]);
  return <Animated.View style={[style, { opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>{children}</Animated.View>;
}

// where each row sat the last time it was drawn, by group and id (its offset inside its list, so scrolling doesn't count)
const seen = new Map<string, { top: number; left: number; at: number }>();
/** where an element sits inside the thing that scrolls it (every View is its own offset parent on the web, so
 *  offsetTop is no use): its box against the scroller's, plus how far the scroller has scrolled */
function place(el: HTMLElement) {
  let sc: HTMLElement | null = el.parentElement;
  while (sc && sc !== document.body) { const o = getComputedStyle(sc).overflowY; if ((o === "auto" || o === "scroll") && sc.scrollHeight > sc.clientHeight + 1) break; sc = sc.parentElement; }
  const r = el.getBoundingClientRect();
  if (!sc || sc === document.body) return { top: r.top + window.scrollY, left: r.left + window.scrollX };
  const b = sc.getBoundingClientRect();
  return { top: r.top - b.top + sc.scrollTop, left: r.left - b.left + sc.scrollLeft };
}
const useIso = Platform.OS === "web" && typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function Flip({ id, at, group = "list", children, style }: { id: string; /** its place in the list (0, 1, 2…): the row only glides when this changes */ at: number; /** rows only compare with rows of the same group */ group?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const ref = useRef<import("react").ComponentRef<typeof View>>(null);
  const key = group + ":" + id;
  useIso(() => {
    if (Platform.OS !== "web") return;
    const el = ref.current as unknown as HTMLElement | null;
    if (!el || typeof el.animate !== "function") return;
    const was = seen.get(key);
    if (was && was.at === at) return;                 // same place: nothing moved, whatever the page around it is doing
    const now = place(el);
    seen.set(key, { ...now, at });
    if (!was) return;                                  // first time on screen: just be there
    const dy = was.top - now.top, dx = was.left - now.left;
    if (!dy || Math.abs(dx) > 2 || Math.abs(dy) > 900) return;   // sideways means the page slid, not the row
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(0.2,0.8,0.2,1)" });
  });
  return <View ref={ref} style={style}>{children}</View>;
}
