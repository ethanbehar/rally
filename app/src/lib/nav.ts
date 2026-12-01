// The tab bar tucks into a small icon-only pill while you scroll down and opens again when you
// scroll back up, with the + docking beside it (the prototype's behavior, same thresholds).
import { Animated, Easing, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";

/** 0 = full bar, 1 = tucked. Drives layout, so it runs on the JS side. */
export const navHide = new Animated.Value(0);

let hidden = false;
let lastY: number | null = null;
let acc = 0;
let flippedAt = 0;

export function setNavHidden(h: boolean) {
  if (h === hidden) return;
  hidden = h;
  flippedAt = Date.now();
  acc = 0;
  Animated.timing(navHide, { toValue: h ? 1 : 0, duration: 300, easing: Easing.bezier(0.2, 0.8, 0.3, 1), useNativeDriver: false }).start();
}

export function onNavScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
  const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
  const y = contentOffset.y;
  const dy = y - (lastY ?? y);
  lastY = y;
  if (!dy) return;
  if (Math.sign(dy) !== Math.sign(acc)) acc = 0;
  acc += dy;
  if (Date.now() - flippedAt < 350) return;
  const atBottom = y + layoutMeasurement.height >= contentSize.height - 48;
  if (y < 60 || atBottom) setNavHidden(false);
  else if (!hidden && acc > 70) setNavHidden(true);
  else if (hidden && acc < -45) setNavHidden(false);
}

/** Spread onto a ScrollView or FlatList inside a tab. */
export const navScroll = { onScroll: onNavScroll, scrollEventThrottle: 16 } as const;

/** The round search button on the campus tab calls this; the campus screen registers what it does. */
let focusSearch: (() => void) | null = null;
export const onCampusSearch = (fn: (() => void) | null) => { focusSearch = fn; };
export const campusSearch = () => focusSearch?.();

// tapping the status bar scrolls the current tab to the top. each tab registers how.
let topFn: (() => void) | null = null;
export const onStatusTap = (fn: (() => void) | null) => { topFn = fn; };
export const statusTap = () => topFn?.();

/** 0 = the tab bar and + are there, 1 = slid away entirely (the map has the whole screen). */
export const navGone = new Animated.Value(0);

/** While you drag the pill along the tab bar: how far toward the next (+) or previous (-) tab, -1 to 1.
 *  The page leans the same way a little, like the prototype's. */
export const navPull = new Animated.Value(0);
