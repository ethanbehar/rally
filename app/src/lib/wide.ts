// A computer's window. The app is drawn for a phone, so on a wide window every page keeps to a column you can read
// across instead of running edge to edge (Jan 1). One number per kind of page, so moving between pages never jumps.
import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import { Animated, Dimensions, Easing, Platform, useWindowDimensions, type ViewStyle } from "react-native";

export const WIDE_FROM = 900;
/** the icons down the left of the tabs */
export const RAIL_W = 76;
/** pages and tabs */
export const COL = 760;
/** pages with two things side by side (admin, the club page editor) */
export const COL_WIDE = 1120;
/** popups */
export const POP = 520;
/** pages that come up as a popup (a club, an event, a profile), and the composer */
export const POP_PAGE = 640;

/** whether that strip is on screen (a link opened straight to an inside page has no tabs under it) */
export const railUp = { on: false, subs: new Set<() => void>(), set(v: boolean) { this.on = v; this.subs.forEach((f) => f()); } };
export const useRailUp = () => useSyncExternalStore((f) => { railUp.subs.add(f); return () => { railUp.subs.delete(f); }; }, () => railUp.on, () => false);

/** on a computer notifications open beside the strip, over the page you're on, and close again */
export const bellDrawer = { on: false, subs: new Set<() => void>(), set(v: boolean) { if (this.on === v) return; this.on = v; this.subs.forEach((f) => f()); } };
export const useBellDrawer = () => useSyncExternalStore((f) => { bellDrawer.subs.add(f); return () => { bellDrawer.subs.delete(f); }; }, () => bellDrawer.on, () => false);

/** the space on that strip under the pages, where social puts your orgs */
export const railSlot = { el: null as HTMLElement | null, subs: new Set<() => void>(), set(v: HTMLElement | null) { if (this.el === v) return; this.el = v; this.subs.forEach((f) => f()); } };
/** the strip is open, with names: everything you're in is listed. closed, only the first few */
export const railOpen = { on: false, subs: new Set<() => void>(), set(v: boolean) { if (this.on === v) return; this.on = v; this.subs.forEach((f) => f()); } };
export const useRailOpen = () => useSyncExternalStore((f) => { railOpen.subs.add(f); return () => { railOpen.subs.delete(f); }; }, () => railOpen.on, () => false);
export const useRailSlot = () => useSyncExternalStore((f) => { railSlot.subs.add(f); return () => { railSlot.subs.delete(f); }; }, () => railSlot.el, () => null);

/** a preview inside the page editor says which it's showing, whatever the window is */
export const PreviewWide = createContext<boolean | null>(null);
export const useWide = () => { const w = useWindowDimensions().width >= WIDE_FROM && Platform.OS === "web"; return useContext(PreviewWide) ?? w; };
/** keeps a page to a centred column on a computer; nothing on a phone */
export const column = (wide: boolean, max = COL): ViewStyle | null => (wide ? { width: "100%", maxWidth: max, alignSelf: "center" } : null);

/** the space to leave at each side of a full-screen page (a chat, a board) on a computer */
export const useGutter = (max = COL) => { const w = useWindowDimensions().width; return Platform.OS === "web" && w >= WIDE_FROM ? Math.max(0, Math.round((w - (railUp.on ? RAIL_W : 0) - max) / 2)) : 0; };

/** With the page in a column, the empty space beside it should still scroll it: a wheel turned over nothing that
 *  scrolls moves whatever is scrolling in the middle of the window. */
export function useWheelAnywhere() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const scroller = (el: Element | null): Element | null => {
      for (let e = el; e && e !== document.body; e = e.parentElement) {
        if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e;
      }
      return null;
    };
    const on = (e: WheelEvent) => {
      if (window.innerWidth < WIDE_FROM || e.ctrlKey || !e.deltaY || scroller(e.target as Element)) return;
      const mid = (window.innerWidth) / 2;
      const s = scroller(document.elementFromPoint(mid, window.innerHeight * 0.6)) ?? scroller(document.elementFromPoint(mid, window.innerHeight * 0.3));
      if (s) s.scrollTop += e.deltaY;
    };
    window.addEventListener("wheel", on, { passive: true });
    return () => window.removeEventListener("wheel", on);
  }, []);
}

/** a page arriving over the one before: in from the side on a phone, a short shift on a computer */
export function slideIn(x: Animated.Value, done = 0) {
  const w = Dimensions.get("window").width, wide = Platform.OS === "web" && w >= WIDE_FROM;
  const ms = wide ? 160 : 260; if (done >= ms) return;   // `done`: how much of it has already played
  x.setValue((wide ? 24 : w) * (1 - done / ms) ** 3);
  Animated.timing(x, { toValue: 0, duration: ms - done, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
}
