import { useEffect } from "react";
// The tab bar tucks into a small icon-only pill while you scroll down and opens again when you
// scroll back up, with the + docking beside it (the prototype's behavior, same thresholds).
import { Animated, Easing, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";

/** 0 = full bar, 1 = tucked. Drives layout, so it runs on the JS side. */
export const navHide = new Animated.Value(0);

let hidden = false;
let lastY: number | null = null;
let acc = 0;
let flippedAt = 0;

export const navIsHidden = () => hidden;
/** A page that wants the small bar the whole time it's open (social: the chats need the room). */
let pinned = false;
export function setNavPinned(on: boolean) { pinned = on; setNavHidden(on, true, 440); }

export function setNavHidden(h: boolean, force?: boolean, ms = 300) {
  if (pinned && !force) return;
  if (h === hidden) return;
  hidden = h;
  flippedAt = Date.now();
  acc = 0;
  Animated.timing(navHide, { toValue: h ? 1 : 0, duration: ms, easing: ms > 300 ? Easing.bezier(0.4, 0, 0.2, 1) : Easing.bezier(0.2, 0.8, 0.3, 1), useNativeDriver: false }).start();
}

export function onNavScroll(e: NativeSyntheticEvent<NativeScrollEvent>, loose?: boolean) {
  if (pinned) return;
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

/** The round search button on the campus tab calls this; the campus screen registers what it does. */
let focusSearch: (() => void) | null = null;
export const onCampusSearch = (fn: (() => void) | null) => { focusSearch = fn; };
export const campusSearch = () => focusSearch?.();
/** Whether campus is showing one of its categories: the round search button hides there (each has its own). */
let inCat = false; const catSubs = new Set<(v: boolean) => void>();
export const setCampusInCat = (v: boolean) => { if (v === inCat) return; inCat = v; catSubs.forEach((f) => f(v)); };
export const onCampusInCat = (f: (v: boolean) => void) => { catSubs.add(f); f(inCat); return () => { catSubs.delete(f); }; };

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
// the tab bar lights the tab you picked straight away, before the navigator has caught up
let pickedFn: ((i: number | null) => void) | null = null;
export const onTabPicked = (fn: ((i: number | null) => void) | null) => { pickedFn = fn; };
let sliding = false;
// arrives a touch past the page and eases back onto it
const LAND = Easing.out(Easing.cubic);   // lands on the page, no overshoot (overshooting showed the next page's edge)
/** The row slides to tab `to`. The navigating (`go`) waits until it has landed: switching tabs re-renders a lot,
 *  and doing that first is what made a tap feel late and the slide stutter. */
function slideTo(to: number, ms: number, go?: () => void) {
  const mine = pagerBusy; sliding = true;
  if (go) pickedFn?.(to);
  Animated.timing(pagerPos, { toValue: to, duration: ms, easing: go ? LAND : Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
    if (pagerBusy !== mine) return;
    sliding = false;
    go?.();
    // hand the pages back to the navigator once it has caught up with the tab change
    // (after the navigator's own 220ms tab change has finished: handing over mid-way blended the two pages for a moment)
    setTimeout(() => { if (pagerBusy === mine) { pagerOn.setValue(0); pickedFn?.(null); } }, go ? 280 : 0);
  });
}
/** Let go. `by` is -1, 0 or 1: the tab to settle on, relative to where the swipe started. `go` does the navigating. */
export function pagerEnd(by: number, go?: () => void) { slideTo(pagerFrom + by, by ? 300 : 200, by ? go : undefined); }
/** A tapped tab: the pages slide across to it like a swipe (not a fade in from blank). `go` does the navigating. */
export function pagerGo(to: number, width: number, go: () => void) {
  if (to === tabNow.index && !sliding) { go(); return; }
  pagerBusy += 1;
  // a second tap mid-slide carries on from where the row is
  if (!sliding) { pagerFrom = tabNow.index; tabNow.width = width; pagerW.setValue(width); pagerPos.setValue(pagerFrom); pagerOn.setValue(1); }
  slideTo(to, 340, go);
}

/** Sliding a finger along the page picker (Dec 22): the row of pages leans toward the page you're over, with the real
 *  neighbouring page showing at the edge. `v` is how far, in pages (a small fraction). */
let leaning = false;
export function pagerLean(v: number, width: number) {
  if (!leaning) { leaning = true; pagerBusy += 1; sliding = true; pagerFrom = tabNow.index; tabNow.width = width; pagerW.setValue(width); pagerOn.setValue(1); }
  pagerPos.setValue(pagerFrom + v);
}
/** Finger up. With `stay` the row eases back onto its page; otherwise the tab change that follows carries on from the lean. */
export function pagerLeanEnd(stay: boolean) { if (!leaning) return; leaning = false; if (stay) slideTo(pagerFrom, 240); }

/** For a screen that slides in over the tabs (a chat, a task): the page bar drops away as the screen arrives and
 *  comes back as it leaves, instead of sitting on top of the incoming screen (Dec 22). */
export function useNavAway(/** a chat drawn beside the list, which hides nothing */ off?: boolean) {
  useEffect(() => {
    if (off) return;
    const t = setTimeout(() => Animated.timing(navGone, { toValue: 1, duration: 200, useNativeDriver: false }).start(), 0);
    return () => { clearTimeout(t); Animated.timing(navGone, { toValue: 0, duration: 240, useNativeDriver: false }).start(); };
  }, [off]);
}
