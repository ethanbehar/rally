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

export function onNavScroll(e: NativeSyntheticEvent<NativeScrollEvent>, loose?: boolean) {
  const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
  const y = contentOffset.y;
  // a list that barely scrolls (a few chats) only bounces: that must never tuck the bar away
  if (contentSize.height - layoutMeasurement.height < 140) { lastY = y; acc = 0; if (hidden) setNavHidden(false); return; }
  // the rubber-band past either end isn't a real scroll either
  if (y < 0 || y + layoutMeasurement.height > contentSize.height) { lastY = y; return; }
  const dy = y - (lastY ?? y);
  lastY = y;
  if (!dy) return;
  if (Math.sign(dy) !== Math.sign(acc)) acc = 0;
  acc += dy;
  if (Date.now() - flippedAt < 350) return;
  const atBottom = y + layoutMeasurement.height >= contentSize.height - 48;
  // `loose` is for a list inside a card that doesn't move (the chats): it tucks sooner, and the end of the list doesn't bring the bar back
  if (y < (loose ? 12 : 60) || (atBottom && !loose)) setNavHidden(false);
  else if (!hidden && acc > (loose ? 28 : 70)) setNavHidden(true);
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
// tapping the tab you're already on puts it back the way it opens: top of the page, menus and searches closed
let resetFn: (() => void) | null = null;
export const onTabReset = (fn: (() => void) | null) => { resetFn = fn; };
export const tabReset = () => (resetFn ?? topFn)?.();

/** 0 = the tab bar and + are there, 1 = slid away entirely (the map has the whole screen). */
export const navGone = new Animated.Value(0);

/** While you drag the pill along the tab bar: how far toward the next (+) or previous (-) tab, -1 to 1.
 *  The page leans the same way a little, like the prototype's. */
export const navPull = new Animated.Value(0);

// ---- swiping between tabs: the pages sit side by side in tab order, and the row follows your finger ----
/** Which tab is showing (0 home … 3 you). Kept up to date by the tab layout. */
export const tabNow = { index: 0, width: 390 };
/** Where the row of pages is, as a tab position: 1 is social, 1.5 is halfway from social to campus. Only used while swiping. */
export const pagerPos = new Animated.Value(0);
/** The screen's width, for the pages' spacing. */
export const pagerW = new Animated.Value(390);
/** 1 while a swipe is in charge of where the pages are, 0 otherwise (a tapped tab arrives with its own soft shift). */
export const pagerOn = new Animated.Value(0);
let pagerBusy = 0, pagerFrom = 0;
export function pagerBegin(width: number) { pagerBusy += 1; pagerFrom = tabNow.index; tabNow.width = width; pagerW.setValue(width); pagerPos.setValue(pagerFrom); pagerOn.setValue(1); }
/** Finger moved `dx` px from where the swipe began. */
export function pagerMove(dx: number) { pagerPos.setValue(pagerFrom - dx / tabNow.width); }
/** Let go. `by` is -1, 0 or 1: the tab to settle on, relative to where the swipe started. */
export function pagerEnd(by: number) {
  const mine = pagerBusy;
  Animated.timing(pagerPos, { toValue: pagerFrom + by, duration: by ? 240 : 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
    // hand the pages back to the navigator once it has caught up with the tab change
    setTimeout(() => { if (pagerBusy === mine) pagerOn.setValue(0); }, by ? 120 : 0);
  });
}
/** A tapped tab: the pages slide across to it like a swipe (not a fade in from blank). `go` does the navigating. */
export function pagerGo(to: number, width: number, go: () => void) {
  if (to === tabNow.index) { go(); return; }
  pagerBusy += 1; const mine = pagerBusy;
  pagerFrom = tabNow.index; tabNow.width = width; pagerW.setValue(width); pagerPos.setValue(pagerFrom); pagerOn.setValue(1);
  go();
  Animated.timing(pagerPos, { toValue: to, duration: 280 + 40 * Math.min(2, Math.abs(to - pagerFrom) - 1), easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
    setTimeout(() => { if (pagerBusy === mine) pagerOn.setValue(0); }, 120);
  });
}
