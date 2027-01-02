// Building blocks shared by every screen. Copy is lowercase by default; pass `asis`
// for names and titles that keep their capitals.
import { PickButton } from "@/components/PickButton";
import { WIDE_FROM, COL, column, POP, POP_PAGE, useWide, slideIn, useGutter } from "@/lib/wide";
import { useFriendPic } from "@/lib/friendPics";
import { Image } from "expo-image";
import { cardFill, polished, polishedTone, polishedInk, pol, matte } from "@/lib/frost";
import { router, usePathname } from "expo-router";
import { NavigationRouteContext } from "expo-router/build/react-navigation/core/NavigationProvider";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, memo } from "react";
import {
  ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from "react-native";
import { Dimensions } from "react-native";
import { useSafeAreaInsets, SafeAreaView } from "react-native-safe-area-context";
import { clubInitials, initials as initialsOf } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import { LinearGradient } from "expo-linear-gradient";
import { quoteFor } from "@/lib/quotes";
import { useVisibleArea, revealFocused } from "@/lib/keyboard";
import { pickBox, ease, fonts, LetterCtx, type Lettering, heroGradient, pastelFor, inkOn, colorKey, shadow, useColors, rad, fx, snap, isDark } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { useQuery } from "@tanstack/react-query";
import * as api from "@/lib/api";
import { DuckSays } from "./DuckSays";
import { FIRST_POSE, POSES, firstDuck, lineFor, type Pose } from "@/lib/duck";
import { tap, thump } from "@/lib/haptics";
import { navPull } from "@/lib/nav";
import { Overlay } from "./Overlay";
import { justSwipedOpen, usePeek } from "@/lib/peek";
import { ToastLayer } from "./ToastLayer";
import { HUES, type Hue } from "./GradTile";
import { frost } from "@/lib/frost";
import Svg, { Path } from "react-native-svg";
const web = Platform.OS === "web";
/** Content a hair taller than its scroller, so a short page still pulls past the top and bottom and springs back. */
/** True for anything drawn inside a bottom popup. */
const InSheet = createContext(false);
/** How a banner pinned behind the top of a card moves. Pulled past the top, it grows from its top edge by exactly as
 *  much as the page has come down, so the picture always meets the page (no strip of blank card between them).
 *  Scrolling up, it drifts up at a third of the speed and dims a touch. `h` is the banner's own height. */
const underMove = (scroll: Animated.Value, h: number) => {
  const H = Math.max(h, 1), P = 500;
  return {
    opacity: scroll.interpolate({ inputRange: [0, 160], outputRange: [1, 0.82], extrapolate: "clamp" }),
    transform: [
      { translateY: scroll.interpolate({ inputRange: [-P, 0, 240], outputRange: [P / 2, 0, -70], extrapolate: "clamp" }) },
      { scale: scroll.interpolate({ inputRange: [-P, 0], outputRange: [1 + P / H, 1], extrapolate: "clamp" }) },
    ],
  } as object;
};
/** The one search bar look, the same as the campus and map ones: a light raised strip with a soft shadow. */
export const SEARCH_BOX = { height: 44, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, backgroundColor: "rgba(255,250,240,0.82)", shadowColor: fx.shadowDeep, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 2 }, ...(web ? ({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } as object) : {}) } as const;
/** How far a floating popup sits off the bottom: a small gap, a little more on phones with a home bar (but not the whole bar's height, which leaves it stranded). */
// 8pt at the sides. at the bottom a touch more on a phone with a home bar: against a deeply rounded screen corner an
// equal gap reads as tighter than it is.
/** An iPhone with a home bar and rounded screen corners, even when the browser reports no bottom inset (the home-screen
 *  web app sometimes reports 0, and the pop-ups went back to plain corners, Dec 22). */
const roundPhone = () => web && typeof navigator !== "undefined" && /iPhone/.test(navigator.userAgent) && typeof window !== "undefined" && Math.max(window.screen.height, window.screen.width) >= 812;
export const floatGap = (inset: number) => (inset > 0 || roundPhone() ? 14 : 8);
/** The corners of a floating popup. A card that sits 8pt inside a screen with rounded corners only looks right when
 *  its own bottom corners follow the screen's (the screen's radius minus the gap). The web can't read a phone's
 *  corner radius, but phones with a home bar (every iPhone since the X) are all close to one another, so those get
 *  a deep bottom corner; anything else (older phones, tablets, a laptop) has square screen corners and gets a plain
 *  one. The top corners are away from the screen's and stay moderate either way. */
/** a popup on a computer: an ordinary box in the middle of the window. no handle, tighter corners, and it fades in
 *  where it is instead of sliding up from the bottom like a phone's */
export const POP_LOOK = { borderRadius: 16 };
export const floatCorners = (inset: number) => {
  // android browsers don't report a home-bar inset, so those are told apart by name. nearly every android phone of
  // the last several years (pixel, galaxy s and a, oneplus) has rounded screen corners, a little tighter than an iphone's
  const android = web && typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent) && !/Tablet|SM-T|Tab /i.test(navigator.userAgent);
  // the top corners are nowhere near the screen's, so they keep the one curve the cards have always had
  const bottom = inset > 0 || roundPhone() ? 41 : android ? 34 : 26, top = 26;
  return { borderTopLeftRadius: top, borderTopRightRadius: top, borderBottomLeftRadius: bottom, borderBottomRightRadius: bottom } as const;
};
export const BOUNCE = web ? ({ minHeight: "100.5%" } as const) : undefined;
import { useTitle } from "@/lib/title";
import { useSideSwipe, useDragDown, swallowRelease, useSlidePick } from "./gestures";

/** on a computer everything is a little smaller and closer together, so a screen holds more */
export const tight = { get on() { return web && Dimensions.get("window").width >= WIDE_FROM; } };
// ---------- text ----------
type TProps = { children?: ReactNode; size?: number; weight?: "regular" | "body" | "semi" | "bold" | "black" | "display"; color?: string; asis?: boolean; style?: StyleProp<TextStyle>; lines?: number; center?: boolean; onPress?: () => void };
/** How a piece of text looks, so a box you type in on the page itself can look exactly like the words it replaces. */
export function typeStyle(c: ReturnType<typeof useColors>, own: Lettering | null, { size = 15, weight = "body", color, asis, center }: TProps, style?: StyleProp<TextStyle>): StyleProp<TextStyle> {
  const textAlign = center ? ("center" as const) : undefined;
  if (own && weight === "display") { const px = Math.round(size * own.size); return [{ fontFamily: own.display, color: color ?? c.ink, textAlign }, style, { fontSize: px, lineHeight: Math.round(px * own.line), letterSpacing: own.track * px, textTransform: own.upper ? "uppercase" : asis ? "none" : "lowercase" }]; }
  const px = own || !tight.on ? snap(size) : Math.round(snap(size) * 1.9) / 2;   // a computer: a touch smaller, so more fits
  const heavy = weight === "black" || weight === "bold" || weight === "semi";
  const family = own?.body && weight !== "display" ? (heavy ? own.bold! : own.body) : weight === "display" ? fonts.display : weight === "black" ? fonts.bodyBlack : weight === "bold" ? fonts.bodyBold : weight === "semi" ? fonts.bodySemi : weight === "regular" ? fonts.bodyRegular : fonts.body;
  return [{ fontFamily: family, fontSize: px, color: color ?? c.ink, textTransform: asis ? "none" : "lowercase", textAlign, lineHeight: Math.round(px * (weight === "display" ? 1.15 : 1.35)), letterSpacing: weight === "display" ? (size >= 22 ? -0.5 : -0.3) : 0 }, style];
}
export function T(p: TProps) {
  const c = useColors(), own = useContext(LetterCtx);
  return <Text maxFontSizeMultiplier={own && p.weight === "display" ? 1.2 : 1.3} onPress={p.onPress} numberOfLines={p.lines} style={typeStyle(c, own, p, p.style)}>{p.children}</Text>;
}
/** Inline name inside lowercase text. */
export const Name = ({ children, bold = true }: { children: ReactNode; bold?: boolean }) => (
  <Text maxFontSizeMultiplier={1.3} style={{ textTransform: "none", fontFamily: bold ? fonts.bodyBold : fonts.body }}>{children}</Text>
);

// ---------- layout ----------
/** A side page, like a chat: it slides in from the right over the page it came from, and dragging it right puts it
 *  away with that page showing underneath (the phone's own edge swipe is switched off in the app). Screen uses it;
 *  a page with its own layout can wrap itself in it, or export `withSide(Page)`. */
// a page with changes you haven't saved says so, and going back asks first (the back arrow, a swipe, tapping out).
// the page calling useUnsaved sits outside its own Screen, so the flag is shared: only the top page can be dirty
const SideCtx = createContext<{ close: () => void } | null>(null);
const unsaved = { dirty: false };
const slid = new Map<string, number>();   // when each open page began sliding in, by its route
/** Ask before leaving this side page while `dirty`. */
export function useUnsaved(dirty: boolean) {
  useEffect(() => { unsaved.dirty = dirty; return () => { unsaved.dirty = false; }; }, [dirty]);
}
/** `next`: a swipe with the finger moving left goes there (the campus categories loop this way). `onLeave`: where a
 *  swipe right or the back arrow goes instead of back. */
export function SideFrame({ children, canClose = true, next, onLeave, width, full, still }: { /** the keyboard covers its bottom rather than lifting it */ still?: boolean; /** a computer: over everything, the strip of pages too */ full?: boolean | "pop"; children: ReactNode; canClose?: boolean; next?: () => void; onLeave?: () => void; /** how wide the page may get on a computer; 0 = it lays itself out */ width?: number }) {
  const peek = usePeek();
  if (peek) return <View style={{ flex: 1, backgroundColor: useColors().bg }}>{children}</View>;   // drawn inside a swipe preview
  return <SideFrameReal canClose={canClose} next={next} onLeave={onLeave} width={width} full={full} still={still}>{children}</SideFrameReal>;
}
function SideFrameReal({ children, canClose = true, next, onLeave, width, full, still }: { still?: boolean; full?: boolean | "pop"; children: ReactNode; canClose?: boolean; next?: () => void; onLeave?: () => void; width?: number }) {
  const c = useColors();
  const wide = useWide();
  const [asking, setAsking] = useState(false);
  const leave = () => (onLeave ? onLeave() : router.canGoBack() ? router.back() : router.replace("/"));
  const side = useSideSwipe(next ?? null, canClose ? () => close() : null, !canClose, undefined, true);
  const close = () => {
    if (unsaved.dirty) { Animated.spring(side.x, { toValue: 0, useNativeDriver: false, speed: 16, bounciness: 6 }).start(); setAsking(true); return; }
    leave();
  };
  const ctx = useRef({ close }); ctx.current.close = close;
  // before the first paint, or the page shows for a moment and then slides in, which looks like it arrives twice. and once
  // per page: the "loading" stand-in and the page that replaces it are two frames, so the second carries on from the first
  const at = (useContext(NavigationRouteContext) as { key?: string } | undefined)?.key, nested = !!useContext(SideCtx);
  useLayoutEffect(() => {
    if (Platform.OS !== "web" || nested || (full === "pop" && wide) || justSwipedOpen()) return;   // swiped in: your finger already brought it across
    const began = at ? slid.get(at) : undefined;
    if (at && !began) { slid.set(at, Date.now()); if (slid.size > 40) slid.delete(slid.keys().next().value as string); }
    slideIn(side.x, began ? Date.now() - began : 0);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <SideCtx.Provider value={ctx.current}>
      <Overlay onClose={close} full={full} still={still}>
        <Animated.View {...side.handlers} style={{ flex: 1, backgroundColor: c.bg, shadowColor: fx.shadow, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: -6, height: 0 }, transform: [{ translateX: side.x }] }}><View style={[{ flex: 1 }, width === 0 ? null : column(wide, width)]}>{children}</View>
          {/* pulled left it gives a little: page colour runs on past the right edge so nothing behind shows */}
          <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: "100%", width: 80, backgroundColor: c.bg }} />
        </Animated.View>
      </Overlay>
      <Sheet open={asking} onClose={() => setAsking(false)} title="leave without saving?" sub="your changes here haven't been saved">
        <Row gap={8}>
          <View style={{ flex: 1 }}><Button kind="soft" label="keep editing" onPress={() => setAsking(false)} /></View>
          <View style={{ flex: 1 }}><Button kind="danger" label="discard" onPress={() => { setAsking(false); unsaved.dirty = false; leave(); }} /></View>
        </Row>
      </Sheet>
    </SideCtx.Provider>
  );
}
/** the way out of a big popup; escape does the same */
export function CloseEsc() {
  const ctx = useContext(SideCtx), c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => (ctx ? ctx.close() : router.canGoBack() ? router.back() : router.replace("/"))} style={(st) => ({ width: 38, height: 38, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.press : "transparent" })}>
      <Icon name="close" size={16} color={c.ink} />
    </Pressable>);
}
export function BackArrow() {
  const ctx = useContext(SideCtx);
  return <IconButton name="back" onPress={() => (ctx ? ctx.close() : router.canGoBack() ? router.back() : router.replace("/"))} label="Back" />;
}
export function withSide<P extends object>(Page: (p: P) => ReactNode) {
  return function Side(p: P) { return <SideFrame><Page {...p} /></SideFrame>; };
}

/** A whole page shown inside another one (an admin tool under its tab): just its contents, no frame, no title. */
export const Embedded = createContext(false);
/** inside a popup that's already open: a page draws only what's in it */
export const Framed = createContext(false);
export function Screen({ bleed, still, beside, full, width, children, title, titleNode, next, onLeave, hero, back = true, right, scroll = true, pad = true, shiftY, floating }: { /** the page runs under the status bar and draws its own top row */ bleed?: boolean; /** see SideFrame */ still?: boolean; /** down the left of it on a computer, and it stays put while the page scrolls */ beside?: ReactNode; /** a computer: covers the strip of pages too */ full?: boolean | "pop"; /** how wide the page may get on a computer */ width?: number; children: ReactNode; /** drawn over the page and not scrolled with it (a box that floats at the bottom) */ floating?: ReactNode; title?: string; /** drawn in place of the title (a switcher) */ titleNode?: ReactNode; next?: () => void; onLeave?: () => void; /** a full-width banner at the very top (under the status bar) that scrolls away with the page, like a website */ hero?: ReactNode; back?: boolean; right?: ReactNode; scroll?: boolean; pad?: boolean; shiftY?: Animated.Value }) {
  const c = useColors();
  if (useContext(Embedded)) return <View style={{ gap: 14 }}>{right ? <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>{right}</View> : null}{children}</View>;
  const framed = useContext(Framed);
  useTitle(title);
  if (framed) return title ? <ScrollView contentContainerStyle={{ padding: 40, paddingTop: 24, gap: 12 }}><T size={22} weight="display" asis>{title}</T>{children}</ScrollView> : <View style={{ flex: 1 }}>{children}</View>;
  return <ScreenReal {...{ bleed, still, beside, full, width, title, titleNode, next, onLeave, hero, back, right, scroll, pad, shiftY, floating }}>{children}</ScreenReal>;
}
function ScreenReal({ bleed, still, beside, full, width, children, title, titleNode, next, onLeave, hero, back = true, right, scroll = true, pad = true, shiftY, floating }: Parameters<typeof Screen>[0]) {
  const c = useColors();
  const wide = useWide(), col = width === 0 ? null : column(wide, width);
  const body = <View style={[{ padding: pad ? 16 : 0, gap: wide ? 10 : 14, paddingBottom: 56 }, col]}>{children}</View>;
  return (
    <InPage.Provider value><SideFrame canClose={back} next={next} onLeave={onLeave} width={0} full={full} still={still}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={hero || bleed ? [] : ["top"]}>
      <Animated.View style={{ flex: 1, backgroundColor: c.bg, transform: [{ translateY: shiftY ?? 0 }] }}>
      {(title !== undefined || titleNode) && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: wide ? 18 : 8, paddingVertical: wide ? 12 : 6, zIndex: 10 }}>
          {back ? <BackArrow /> : <View style={{ width: 8 }} />}
          {titleNode ?? <T size={22} weight="display" asis style={{ flex: 1 }} lines={1}>{title}</T>}
          {right}
        </View>
      )}
      <View style={{ flex: 1, flexDirection: "row" }}>{wide ? beside : null}<View style={{ flex: 1, minWidth: 0 }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} contentContainerStyle={BOUNCE}>{hero ? <View style={col}>{hero}</View> : null}{body}</ScrollView> : <View style={[{ flex: 1 }, col]}>{hero}{children}</View>}
      </View></View>
      {floating && wide ? <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center" }}><View pointerEvents="box-none" style={{ flex: 1, width: "100%", maxWidth: width ?? COL }}>{floating}</View></View> : floating}
      </Animated.View>
      </SafeAreaView>
    </SideFrame></InPage.Provider>
  );
}

/**
 * A page shown as a sheet rising over whatever you were looking at (profiles, orgs, events), the way the
 * prototype previews things. Tap outside or drag the handle down to close.
 */
/** `under` is pinned to the top of the sheet behind the content (a banner): it stays put while the page scrolls over it. */
/** With `underHeight` the sheet lays the page out around the pinned picture itself: a clear gap that tall (with `over`
 *  drawn on it: a host row, a tag), then the rest on the card's own colour so it slides up over the picture. */
let sheetUp: { path: string; token: object } | null = null;
/** How far a SheetScreen has scrolled, for things in its pinned bar that come in later than the bar itself. */
export const SheetScroll = createContext<Animated.Value | null>(null);

/** The popup you're in, for things that open over its page and no further than its edges. */
export const PopHost = createContext<HTMLElement | null>(null);
type SheetScreenProps = Parameters<typeof SheetScreenReal>[0];
export function SheetScreen(p: SheetScreenProps) { return useContext(Embedded) ? <View style={{ gap: 14 }}>{p.header}{p.children}</View> : <SheetScreenReal {...p} />; }
function SheetScreenReal({ big, still, children, pad = true, under, underHeight, over, pinned, pinAt, header, onClose, tint, lower: lowerIn = 0, peek }: { /** nearly the whole window on a computer (a page with a photo filling it) */ big?: boolean; /** its picture is part of the page, so pulling down has nothing to stretch: it only closes */ still?: boolean; /** open at about half height, showing the top of the page; pulling or scrolling up opens it the rest of the way (an org opened from a post or a profile) */ peek?: boolean; /** start this much further down the screen, for pop-ups that should not be full height (a profile) */ lower?: number; /** the picture's own colour: the details under it fade from this (lib/imageTint) */ tint?: string | null; /** with `under` and no underHeight: how far down the pinned bar comes in */ pinAt?: number; children: ReactNode; /** a bar that stays at the top while the page scrolls under it */ header?: ReactNode; /** called instead of closing (swipe down, tap outside): ask first, then close yourself */ onClose?: () => void; pad?: boolean; under?: ReactNode; underHeight?: number; over?: ReactNode; /** a slim bar that fades in at the top once the banner has scrolled away */ pinned?: ReactNode }) {
  // a peeking popup has two resting heights, half and full, and it follows your finger between them (Dec 22): pull up
  // from half and it rises with the finger, then settles at full once you pass a third of the way, or back at half
  // if you don't. at full, pulling down from the top of the content brings it back to half instead of stretching the
  // content. it used to jump to full the instant you moved
  const [tall, setTall] = useState(!peek);
  const peekY = useRef(0), atTop = useRef(true), pulling = useRef(false);
  const [pull, setPull] = useState<number | null>(null);   // how far the finger has moved the top edge, while it is down
  const half = Math.max(lowerIn, Math.round(Dimensions.get("window").height * 0.4));
  const span = half - lowerIn;
  const lower = (tall ? lowerIn : half) + (pull ?? 0);
  const peekStart = (y: number) => { peekY.current = y; pulling.current = !!peek && (!tall || atTop.current); };
  const peekMove = (y: number) => {
    if (!peek || !pulling.current) return;
    const dy = y - peekY.current;
    if (!tall) setPull(Math.max(-span, Math.min(0, dy)));
    else if (dy > 0 && atTop.current) setPull(Math.min(span, dy)); else if (pull !== null) setPull(null);
  };
  const peekEnd = () => {
    if (pull === null) return;
    if (tall && pull > span / 3) { pulling.current = false; out(); return; }   // the pull stays where it is while it slides away
    if (!tall && pull < -span / 3) setTall(true);
    setPull(null); pulling.current = false;
  };
  const c = useColors();
  const wide = useWide();
  const insets = useSafeAreaInsets();
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const close = () => (closeRef.current ? closeRef.current() : leave());
  // one rise per page: the loading sheet and the loaded one are two components, and without this the page came up
  // twice (blank, then again with its content). the second one on the same page simply takes the first one's place
  const path = usePathname();
  const token = useRef({}).current;
  const took = useRef(sheetUp?.path === path).current;
  const up = useRef(new Animated.Value(took ? 1 : 0)).current;
  const drag = useDragDown(close);
  // closing any other way (the ×, a tap outside, pulling down from fully open) slides it away too, the same as a
  // drag down does. it used to vanish when closed from fully open (Dec 24)
  const going = useRef(false);
  const out = () => {
    if (going.current) return; going.current = true;
    Animated.timing(up, { toValue: 0, duration: wide ? 100 : 230, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => close());
  };
  const sy = useRef(new Animated.Value(0)).current;   // how far the content has scrolled
  const [underH, setUnderH] = useState(underHeight ?? 150), [pop, setPop] = useState<HTMLElement | null>(null);
  useEffect(() => {
    sheetUp = { path, token };
    if (!took) Animated.timing(up, { toValue: 1, duration: wide ? 140 : 420, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: false }).start();
    return () => { if (sheetUp?.token === token) sheetUp = null; };
  }, [up]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    // in its own top layer on the web, like side pages, so opening one from a side page puts it on top
    <InPage.Provider value={false}><SheetScroll.Provider value={sy}><Overlay onClose={out}>
    <View style={{ flex: 1 }}>
      <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.scrim, opacity: up }}>
        <Pressable accessibilityLabel="Close" onPress={out} style={{ flex: 1 }} />
      </Animated.View>
      <PopHost.Provider value={pop}><Animated.View ref={drag.card} onTouchStart={(e) => peekStart(e.nativeEvent.pageY)} onTouchMove={(e) => peekMove(e.nativeEvent.pageY)} onTouchEnd={peekEnd} onTouchCancel={peekEnd} style={{ position: "absolute", left: 8, right: 8, bottom: wide ? 44 : floatGap(insets.bottom), top: wide ? 44 : insets.top + 34 + lower, ...(wide ? { maxWidth: (big ? 1180 : POP_PAGE), width: "100%", marginHorizontal: "auto" as const } : null), ...(Platform.OS === "web" ? ({ transitionProperty: "top", transitionDuration: pull === null ? "260ms" : "0ms", transitionTimingFunction: "cubic-bezier(.2,.8,.2,1)" } as object) : null), backgroundColor: c.bg, ...glassCard(c), ...(under || underHeight ? { borderTopWidth: 0 } : null), ...(wide ? POP_LOOK : floatCorners(insets.bottom)), overflow: "hidden", opacity: wide ? up : 1, transform: [{ translateY: Animated.add(up.interpolate({ inputRange: [0, 1], outputRange: [wide ? 14 : 900, 0] }), drag.y) }] }}>
        {under ? <Animated.View pointerEvents="none" onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (h && h !== underH) setUnderH(h); }} style={[{ position: "absolute", top: 0, left: 0, right: 0 }, underMove(sy, underH)]}>{under}</Animated.View> : null}
        <ScrollView onScroll={(e) => { atTop.current = e.nativeEvent.contentOffset.y <= 0; drag.onScroll(e); sy.setValue(e.nativeEvent.contentOffset.y); }} scrollEventThrottle={16} scrollEnabled={!drag.locked && (!peek || (tall && pull === null))} bounces={!peek && !still} {...(peek || still ? ({ dataSet: { nobounce: "1" } } as object) : null)} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} contentContainerStyle={BOUNCE}>
          {underHeight ? (
            <View style={{ flexGrow: 1 }} {...drag.body}>
              {/* a clear gap the height of the picture; what rides on the picture is drawn above the scroller, below */}
              <View style={{ height: underHeight }} />
              <View style={[{ padding: 16, gap: 14, paddingBottom: 56, flexGrow: 1 }, tint && Platform.OS === "web" ? ({ backgroundImage: `linear-gradient(${tint}, rgba(0,0,0,0) 420px)` } as object) : null]}>{children}</View>
            </View>
          ) : <View style={{ padding: pad ? 16 : 0, paddingTop: (pad ? 30 : 0) + (header ? 62 : 0), gap: 14, paddingBottom: pad ? 56 : 0, flexGrow: 1 }} {...drag.body}>{children}</View>}
        </ScrollView>
        {/* buttons that ride on the banner: they scroll away with it, and hold still when the page bounces down */}
        {over ? <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: underHeight, transform: [{ translateY: sy.interpolate({ inputRange: [-1, 0, 400], outputRange: [0, 0, -400] }) }] }}>{over}</Animated.View> : null}
        {header ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 62, paddingTop: 18, paddingHorizontal: 14, justifyContent: "center", backgroundColor: c.bg, borderBottomWidth: 1, borderBottomColor: c.div }}>{header}</View> : null}
        {pinned && (underHeight || pinAt) ? (
          <PinnedBar sy={sy} at={(underHeight || pinAt)!}>{pinned}</PinnedBar>
        ) : null}
        {/* the grab strip sits over the top of the content */}
        <View {...drag.handlers} style={{ position: "absolute", top: 0, left: 0, right: 0, height: 28, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, opacity: wide ? 0 : 1, backgroundColor: pad ? c.line : "rgba(255,253,246,0.85)" }} />
        </View>
        {/* something that opens from the side of this page stays inside the popup */}
        <View ref={setPop as never} pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 60 }} />
      </Animated.View></PopHost.Provider>
    </View>
    </Overlay></SheetScroll.Provider></InPage.Provider>
  );
}

function PinnedBar({ sy, at, children }: { sy: Animated.Value; at: number; children: ReactNode }) {
  const c = useColors();
  const [on, setOn] = useState(false);
  useEffect(() => { const id = sy.addListener(({ value }) => setOn(value > at - 70)); return () => sy.removeListener(id); }, [sy, at]);
  return (
    <Animated.View pointerEvents={on ? "auto" : "none"} style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: 22, paddingBottom: 9, paddingHorizontal: 14, backgroundColor: c.bg, borderBottomWidth: 1, borderBottomColor: c.div,
      opacity: sy.interpolate({ inputRange: [at - 90, at - 50], outputRange: [0, 1], extrapolate: "clamp" }),
      transform: [{ translateY: sy.interpolate({ inputRange: [at - 90, at - 50], outputRange: [-8, 0], extrapolate: "clamp" }) }] }}>
      {children}
    </Animated.View>
  );
}

/** A sheet that's still loading: it rises from the bottom straight away with whatever we already know (the name
 *  and picture) and soft placeholder bars, instead of a full page with a spinner covering the app. */
export function SheetLoading({ name, path, square, lower, peek }: { name?: string; path?: string | null; square?: boolean; /** the same size the loaded pop-up will open at, so it doesn't open tall and then drop (Dec 22) */ lower?: number; peek?: boolean }) {
  const bar = (w: number | `${number}%`, h = 12) => <Skeleton height={h} radius={h / 2} style={{ width: w }} />;
  return (
    <SheetScreen lower={lower} peek={peek}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {name ? <Avatar name={name} path={path ?? null} size={56} square={square} /> : <Skeleton height={56} radius={square ? 14 : 28} style={{ width: 56 }} />}
        <View style={{ flex: 1, gap: 8 }}>{name ? <T size={22} weight="display" asis lines={1}>{name}</T> : bar(160, 18)}{bar(110)}</View>
      </View>
      <Skeleton height={44} radius={12} />
      {bar("86%")}{bar("72%")}{bar("90%")}
      <Skeleton height={120} radius={16} />
    </SheetScreen>
  );
}

// ---------- motion ----------
const native = Platform.OS !== "web";

/** Fades and lifts its children in when they first appear. Stagger a list with `delay`. */
export function Appear({ children, delay = 0, from = 14, style }: { children: ReactNode; delay?: number; from?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 360, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [v, delay]);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>{children}</Animated.View>;
}

const bez = (p: readonly [number, number, number, number]) => Easing.bezier(p[0], p[1], p[2], p[3]);

/** A pushed screen slides in from the right on the web (the native stack already does this). */

/** A tab's content fades up a few points each time the tab is opened. */
export function TabIn({ children, style, next, prev, swipeOff, nextTab, prevTab, follow, peek, page, onX }: { children: ReactNode; style?: StyleProp<ViewStyle>; next?: (() => void) | null; prev?: (() => void) | null; swipeOff?: boolean; nextTab?: boolean; prevTab?: boolean; follow?: boolean; peek?: ReactNode; /** a page inside this tab (a campus category): changing it slides the new one in, and swipes change it in place */ page?: string; /** hands over how far the inner page is dragged, so the tab can move just that page (and keep its home underneath) */ onX?: (x: Animated.Value) => void }) {
  // swipe sideways to the page next door; at either end the page gives a little and springs back
  const sw = useSideSwipe(next, prev, swipeOff, { next: nextTab, prev: prevTab }, follow, !!peek, page !== undefined);
  // the preview is only drawn while it's being pulled in (it can be a whole page)
  const [peeking, setPeeking] = useState(false);
  useEffect(() => {
    if (!peek) return;
    const W = Dimensions.get("window").width;
    const id = sw.ghost.addListener(({ value }) => { const on = value < W - 0.5; setPeeking((p) => (p === on ? p : on)); });
    return () => sw.ghost.removeListener(id);
  }, [!!peek]);   // eslint-disable-line react-hooks/exhaustive-deps
  // tapped into a page (not swiped): it slides in from the right like a side page; back home, home comes in from the left
  useEffect(() => { onX?.(sw.x); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const lastPage = useRef(page);
  useEffect(() => {
    if (page === undefined || page === lastPage.current) return;
    const wasHome = lastPage.current === "home"; lastPage.current = page;
    if (Date.now() - sw.swiped.current < 400 || Platform.OS !== "web") return;
    const W = Dimensions.get("window").width;
    sw.x.setValue(wasHome ? W : page === "home" ? -W * 0.3 : W);
    Animated.timing(sw.x, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [page]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View {...sw.handlers} style={[{ flex: 1 }, style, { transform: [{ translateX: onX && page !== undefined && page !== "home" ? navPull.interpolate({ inputRange: [-1, 1], outputRange: [22, -22] }) : Animated.add(sw.x, navPull.interpolate({ inputRange: [-1, 1], outputRange: [22, -22] })) }] }]}>
      {/* (the tab next door is the real page, sliding alongside: no stand-in here, which used to cover it with a blank) */}
      {children}
      {/* the page a swipe left opens (a chat), coming in from the right edge under your finger */}
      {/* out of sight (and see-through) until a swipe pulls it in, so switching tabs never slides it across the screen */}
      {peek && peeking ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "100%", zIndex: 50, transform: [{ translateX: sw.ghost }], opacity: sw.ghost.interpolate({ inputRange: [Dimensions.get("window").width - 2, Dimensions.get("window").width - 1], outputRange: [1, 0], extrapolate: "clamp" }), shadowColor: fx.shadow, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: -6, height: 0 } }}>{peek}</Animated.View>
      ) : null}
    </Animated.View>
  );
}

/** Pops in from small, the way menu items and badges arrive. */
export function Pop({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 220, delay, easing: Easing.out(Easing.back(1.4)), useNativeDriver: native }).start();
  }, [v, delay]);
  return <Animated.View style={[style, { opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>{children}</Animated.View>;
}

/** Wobbles every few seconds to say "look here" (the prototype's nudge), only while `on`. */
export function Nudge({ children, on = true }: { children: ReactNode; on?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) { v.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(3200),
      Animated.timing(v, { toValue: 1, duration: 130, useNativeDriver: native }),
      Animated.timing(v, { toValue: -1, duration: 150, useNativeDriver: native }),
      Animated.timing(v, { toValue: 0.5, duration: 130, useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 130, useNativeDriver: native }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [on, v]);
  return <Animated.View style={{ transform: [{ rotate: v.interpolate({ inputRange: [-1, 1], outputRange: ["-8deg", "8deg"] }) }, { scale: v.interpolate({ inputRange: [-1, 0, 1], outputRange: [1.06, 1, 1.06] }) }] }}>{children}</Animated.View>;
}

/** A small count on a rose dot with a cream edge, popping in when it appears. */
export function Badge({ n, style }: { n: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  if (!n) return null;
  return (
    <Pop style={style}>
      {/* how many people are waiting on you: chats with friends, and anyone who @mentioned you */}
      <View accessibilityLabel={`${n} unread`} style={{ minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: c.alert, borderWidth: 2, borderColor: c.card, alignItems: "center", justifyContent: "center" }}><T size={10} weight="black" color={fx.cream} style={{ lineHeight: 12 }}>{n > 9 ? "9+" : n}</T></View>
    </Pop>
  );
}

/** A live dot: the dot breathes while a ring spreads out from it. */
export function LiveDot({ size = 8, color }: { size?: number; color?: string }) {
  const c = useColors();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  const col = color ?? c.rose;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={{ position: "absolute", width: size, height: size, borderRadius: size, backgroundColor: col, opacity: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.55, 0, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 3.2, 3.2] }) }] }} />
      <Animated.View style={{ width: size, height: size, borderRadius: size, backgroundColor: col, opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.6, 1] }) }} />
    </View>
  );
}

/** Something you can switch on (34 tall; a soft fill when on). */
export function Chip({ label, on, onPress, icon, asis }: { label: string; on?: boolean; onPress?: () => void; icon?: IconName; asis?: boolean }) {
  const c = useColors();
  return (
    <Bounce onPress={onPress} scale={0.96} style={{ height: 34, paddingHorizontal: 13, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...pickBox(c, on) }}>
      {icon ? <Icon name={icon} size={14} color={on ? c.ink : c.muted2} /> : null}
      <T size={13.5} weight="bold" asis={asis} color={on ? c.ink : c.muted2}>{label}</T>
    </Bounce>
  );
}

/** A pressable that sinks slightly under the finger and springs back. */
export function Bounce({ children, onPress, onLongPress, style, scale = 0.96, disabled, label, delayLongPress = 200 }: { children: ReactNode; onPress?: () => void; onLongPress?: () => void; style?: StyleProp<ViewStyle>; scale?: number; disabled?: boolean; label?: string; delayLongPress?: number }) {
  const v = useRef(new Animated.Value(1)).current;
  const held = useRef(false);
  const to = (n: number, bounce = n === 1 ? 10 : 0) => Animated.spring(v, { toValue: n, useNativeDriver: native, speed: 40, bounciness: bounce }).start();
  // pressing sinks it a touch; holding long enough for the menu lifts it a hair past its size. kept small on purpose:
  // a card that visibly jumps under your thumb is distracting
  const hold = onLongPress ? () => { held.current = true; swallowRelease(); thump(); to(1.012, 4); onLongPress(); } : undefined;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} delayLongPress={delayLongPress}
      onPress={onPress ? () => { if (!web) tap(); onPress(); } : undefined} onLongPress={hold}
      onPressIn={() => { held.current = false; to(scale); }} onPressOut={() => { if (held.current) setTimeout(() => to(1), 140); else to(1); }}>
      <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** A soft pulsing block shown while content loads. */
export function Skeleton({ height = 120, radius = 16, style }: { height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const v = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0.45, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[{ height, borderRadius: radius, backgroundColor: c.soft, opacity: v }, style]} />;
}

/** Whether you can moderate here (a mod at your school, or an admin, signed in with two-step). */
export function useCanModerate() {
  const q = useQuery({ queryKey: ["myRole"], queryFn: api.myRole, staleTime: 600_000 });
  return q.data === "mod" || q.data === "admin";
}
/** The small mark beside anything only moderators can do, so nobody wonders why they have that button. */
export function ModOnly({ label = "mods only" }: { label?: string }) {
  const c = useColors();
  return (
    <View accessibilityLabel="moderators only" style={{ flexDirection: "row", alignItems: "center", gap: 3, height: 18, paddingHorizontal: 6, borderRadius: 5, backgroundColor: c.ink, alignSelf: "center" }}>
      <Icon name="shield" size={9} color={c.bg} stroke={2.6} /><T size={10} weight="black" color={c.bg} style={{ lineHeight: 12 }}>{label}</T>
    </View>
  );
}

export function Card({ children, style, onPress, onLongPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; onLongPress?: () => void }) {
  const c = useColors();
  const s: StyleProp<ViewStyle> = [{ ...cardFill(c), borderRadius: rad.lg, borderWidth: 1, padding: tight.on ? 12 : 14, gap: tight.on ? 8 : 10 }, style];
  return onPress ? <Bounce onPress={onPress} onLongPress={onLongPress} style={s} scale={0.99}>{children}</Bounce> : <View style={s}>{children}</View>;
}

/** On / off, drawn our way: a pill that fills dark when it's on, with a cream knob that slides across and shows a
 *  tick. Used everywhere a setting is switched on or off (it takes the same props as the system switch). */
/** keeps its own shape on a club's page, whatever that page's corners are */
const ROUND = { dataSet: { round: "1" } } as object;
export function Toggle({ value, onValueChange, disabled, accessibilityLabel }: { value: boolean; onValueChange?: (v: boolean) => void; disabled?: boolean; accessibilityLabel?: string; trackColor?: unknown }) {
  const c = useColors();
  const k = useWide(), x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => { Animated.timing(x, { toValue: value ? 1 : 0, duration: 170, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [value, x]);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={accessibilityLabel} accessibilityState={{ checked: value, disabled: !!disabled }} disabled={disabled} hitSlop={8}
      onPress={() => { tap(); onValueChange?.(!value); }} style={{ opacity: disabled ? 0.45 : 1 }}>
      <Animated.View {...ROUND} style={{ width: k ? 42 : 50, height: k ? 25 : 30, borderRadius: 15, padding: 3, borderWidth: 1.5, borderColor: x.interpolate({ inputRange: [0, 1], outputRange: [c.line, c.ink] }), backgroundColor: x.interpolate({ inputRange: [0, 1], outputRange: [c.soft, c.ink] }) }}>
        <Animated.View {...ROUND} style={{ width: k ? 16 : 21, height: k ? 16 : 21, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: x.interpolate({ inputRange: [0, 1], outputRange: [c.muted, fx.cream] }), transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, k ? 17 : 20] }) }] }}>
          <Animated.View style={{ opacity: x }}><Icon name="check" size={k ? 9 : 11} color={fx.ink} stroke={3.2} /></Animated.View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

export function Row({ children, gap = 10, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap }, style]}>{children}</View>;
}

/** System card header: bigger display text, no icon tile (matches the prototype). */
export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Row style={{ justifyContent: "space-between" }}>
      <T size={19} weight="display">{title}</T>
      {action ? <Pressable onPress={onAction} hitSlop={8}><Row gap={2}><T size={13} weight="bold">{action}</T><Icon name="chevron" size={14} /></Row></Pressable> : null}
    </Row>
  );
}

// ---------- buttons ----------
type BtnProps = { label: string; onPress?: () => void; kind?: "ink" | "soft" | "outline" | "blue" | "danger" | "denim"; icon?: IconName; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean; /** the label has a name in it: keep its capitals */ asis?: boolean };
/** The button rule: one dark ("ink") button per screen at most, for the one main thing to do there. A second choice is
 *  "soft", a quiet third is "outline", and anything that removes or ends something is "danger". The round + is the
 *  only rose button. */
/** inside a full page (not a popup): on a computer a big button there keeps to a button's size instead of running the whole column */
const InPage = createContext(false);
export function Button({ label, onPress, kind = "ink", icon, loading, disabled, style, small, asis }: BtnProps) {
  const c = useColors();
  const tightly = useWide(), capped = [useContext(InPage), tightly].every(Boolean);
  // the prototype's filled secondary button is the warm gray, not a pastel
  const bg = { ink: c.ink, soft: c.soft, outline: "transparent", blue: c.btnGray, danger: "transparent", denim: c.denim }[kind];
  const fg = { ink: c.bg, soft: c.ink, outline: c.ink, blue: c.btnGrayFg, danger: c.danger, denim: "#FFF8EC" }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={disabled || loading ? undefined : () => { if (!web) tap(); onPress?.(); }}
      style={({ pressed }) => [{
        minHeight: tightly ? (small ? 32 : 40) : small ? 36 : 44, paddingHorizontal: small ? 12 : 16, borderRadius: small ? 10 : 12, ...(capped ? { maxWidth: 360 } : null),
        backgroundColor: disabled ? c.soft : bg, borderWidth: kind === "outline" ? 1 : 0, borderColor: "rgba(78,68,64,0.22)",
        // the second-choice button is polished glass, like the buttons on an event card's photo, not a flat beige block
        // soft and outline are both the polished pane now (one light button style across the app, Dec 11)
        ...((kind === "soft" || kind === "outline") && !disabled ? polished(c) : kind === "ink" && !disabled ? polishedInk(c) : kind === "denim" && !disabled ? polishedTone(c, c.denim) : null),
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, opacity: pressed ? 0.8 : 1,
        transform: [{ scale: pressed ? (small ? 0.98 : 0.99) : 1 }],
      }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <>
        {icon ? <View style={{ flexShrink: 0 }}><Icon name={icon} size={16} color={disabled ? c.muted2 : fg} /></View> : null}
        <T size={small ? 13 : 15} weight={small ? "bold" : "black"} color={disabled ? c.muted2 : fg} asis={asis}>{label}</T>
      </>}
    </Pressable>
  );
}

/** The close button, the prototype's: a small bold x in a soft round chip. Used wherever something closes. */
export function CloseX({ onPress, label = "Close", size = 36 }: { onPress?: () => void; label?: string; size?: number }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress} style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", ...pol(c, pressed ? c.line : c.soft)})}>
      <Icon name="close" size={Math.round(size / 3)} color={c.ink} stroke={2.8} />
    </Pressable>
  );
}
export function IconButton({ name, onPress, label, size = 20, bg, square }: { name: IconName; onPress?: () => void; label: string; size?: number; bg?: string; square?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityLabel={label} onPress={onPress ? () => { if (!web) tap(); onPress(); } : undefined} hitSlop={6} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: square ? 12 : 20, alignItems: "center", justifyContent: "center", backgroundColor: pressed && !bg ? c.press : bg ?? "transparent", opacity: pressed ? 0.8 : 1 })}>
      <Icon name={name} size={size} color={c.ink} />
    </Pressable>
  );
}

/** One of a few, where one is always chosen: only the chosen one has a box, so a row of them stays quiet. */
export function PickWord({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress} hitSlop={{ top: 4, bottom: 4 }} style={(s) => ({ height: tight.on ? 31 : 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: on ? c.edge : s.pressed || (s as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
      <T size={14} weight="bold" asis color={on ? c.ink : c.muted2}>{label}</T>
    </Pressable>
  );
}
/** One choice out of a few. As `tabs` it is the prototype's underline row (quiet labels on a hairline, the chosen
 *  one bold with an ink bar that grows in) for switching what a page shows; otherwise it is a row of pills for forms. */
/** One of a few: a small button that says what's picked and opens the rest (Jan 1: every picker is one of these, not a row
 *  of words). `row` is for the page editor, where you try one after another and watch the page change. */
export function Segmented<K extends string>({ options, value, onChange, look }: { options: [K, string][]; value: K; onChange: (k: K) => void; look?: "tabs" | "row" }) {
  const all = useContext(SoftTabs) === "all";
  if (look === "row") return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 2 }}>{options.map(([k, label]) => <PickWord key={k} label={label} on={value === k} onPress={() => { if (k !== value) { tap(); onChange(k); } }} />)}</View>;
  // "tabs" goes between pages, so it's the pill. a filter, or more than fits side by side, is a menu
  if ((look === "tabs" || all) && options.length <= 6) return <PageTabs options={options} value={value} onChange={onChange} />;
  return <View style={{ flexDirection: "row" }}><PickButton label="pick one" options={options} value={value} onChange={onChange} /></View>;
}
/** Going between pages that sit side by side: a soft track with one pill that glides to the picked word. Each word keeps its own
 *  width, and it scrolls sideways when there isn't room. `n` is what's waiting there. */
/** settings, admin and a club's dashboard: the tabs are words with a soft block behind the one you're on, no frame round them (Jan 2) */
export const SoftTabs = createContext<boolean | /** admin: its filters are this row too, not menus */ "all">(false);
export function PageTabs<K extends string>({ options, value, onChange, size = 14.5, height = 34 }: { options: readonly (readonly [K, string, number?])[]; value: K; onChange: (k: K) => void; size?: number; height?: number }) {
  const c = useColors(), soft = !!useContext(SoftTabs), boxes = useRef<Record<string, { x: number; w: number }>>({}), x = useRef(new Animated.Value(0)).current, w = useRef(new Animated.Value(0)).current;
  const [ready, setReady] = useState(false), sc = useRef<{ scrollTo: (o: { x: number; animated: boolean }) => void } | null>(null), room = useRef(0);
  const go = (instant?: boolean) => { const b = boxes.current[value]; if (!b) return; if (room.current) sc.current?.scrollTo({ x: Math.max(0, b.x - (room.current - b.w) / 2), animated: !instant });
    if (instant) { x.setValue(b.x); w.setValue(b.w); return; }
    Animated.parallel([Animated.spring(x, { toValue: b.x, useNativeDriver: false, speed: 20, bounciness: 4 }), Animated.spring(w, { toValue: b.w, useNativeDriver: false, speed: 20, bounciness: 4 })]).start(); };
  useEffect(() => { go(); }, [value]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <ScrollView ref={sc as never} horizontal showsHorizontalScrollIndicator={false} onLayout={(e) => { const first = !room.current; room.current = e.nativeEvent.layout.width; if (first) go(true); }} {...(Platform.OS === "web" ? ({ dataSet: { noswipe: "1" } } as object) : {})} style={{ flexGrow: 0, flexShrink: 1, alignSelf: "flex-start", maxWidth: "100%", borderRadius: soft ? rad.sm : rad.md, backgroundColor: soft ? "transparent" : c.soft }} contentContainerStyle={{ padding: soft ? 0 : 3 }}>
      <View accessibilityRole="tablist" style={{ flexDirection: "row" }}>
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: x, width: w, opacity: ready ? 1 : 0, borderRadius: soft ? 9 : rad.sm, backgroundColor: soft ? c.edge : c.card, shadowColor: "#2B1C10", shadowOpacity: soft ? 0 : 0.12, shadowRadius: 5, shadowOffset: { width: 0, height: 1 } }} />
        {options.map(([k, label, n]) => { const on = k === value; return (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { if (!on) { tap(); onChange(k); } }} onLayout={(e) => { boxes.current[k] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width }; if (on) { go(true); setReady(true); } }}
            style={(st) => ({ height: soft ? height + 2 : height, paddingHorizontal: 14, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: soft && !on && (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
            {(st) => <><T size={size} weight="bold" asis lines={1} color={on || (st as { hovered?: boolean }).hovered ? c.ink : c.muted2}>{label}</T>{n ? <T size={12} weight="black" color={c.alert}>{n}</T> : null}</>}
          </Pressable>); })}
      </View>
    </ScrollView>
  );
}
/** THE switch (Dec 11): a soft track with one pill that springs to the picked choice and follows your finger while you
 *  drag across it. Every two-to-four-way switch uses this, so they all move the same. `tone` colours the pill
 *  (default saddle); the words on it are cream. */
export function PillSwitch<K extends string>({ options, value, onChange, tone, height = 32, size = 12.5, grow, round, flat, subtle }: { /** barely there: no track, a faint pill behind the picked word, the words in ink (home's for you / my orgs) */ subtle?: boolean; options: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void; tone?: string; height?: number; size?: number; grow?: boolean; /** fully round ends (the home feed's for you / my orgs) */ round?: boolean; /** a flat pill that fills the track edge to edge, no gloss */ flat?: boolean }) {
  const c = useColors();
  const idx = Math.max(0, options.findIndex((o) => o[0] === value));
  const slide = useSlidePick(options.length, idx, (i) => { const k = options[i]?.[0]; if (k !== undefined && k !== value) { tap(); onChange(k); } });
  const [w, setW] = useState(0);
  const pad = flat ? 2 : 3, seg = w ? (w - pad * 2) / options.length : 0;
  return (
    <View {...slide.row} onLayout={(e) => { slide.row.onLayout(e); setW(e.nativeEvent.layout.width); }} {...(Platform.OS === "web" ? ({ dataSet: { noswipe: "1" } } as object) : {})}
      style={{ flexDirection: "row", padding: pad, borderRadius: round ? 999 : rad.md, backgroundColor: subtle ? "transparent" : c.soft, ...(grow ? { flex: 1 } : null) }}>
      {seg ? <Animated.View pointerEvents="none" style={{ position: "absolute", top: pad, bottom: pad, left: pad, width: seg, borderRadius: round ? 999 : rad.sm, ...(subtle ? { backgroundColor: c.soft } : flat ? { backgroundColor: tone ?? c.ink, ...matte } : tone ? polishedTone(c, tone) : { backgroundColor: c.card, shadowColor: "#2B1C10", shadowOpacity: 0.12, shadowRadius: 5, shadowOffset: { width: 0, height: 1 } }), transform: [{ translateX: Animated.multiply(slide.pos, seg) }] }} /> : null}
      {options.map(([k, label], i) => {
        // the words cross-fade with the pill as it passes, instead of flipping colour at the end
        const near = slide.pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: "clamp" });
        return (
          <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: k === value }} onPress={() => { if (k !== value) { tap(); onChange(k); } }} hitSlop={4}
            style={{ flex: 1, minWidth: 0, height, paddingHorizontal: 10, alignItems: "center", justifyContent: "center" }}>
            <T size={size} weight="bold" color={c.muted2} lines={1} asis>{label}</T>
            <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", opacity: near }}>
              <T size={size} weight="bold" color={subtle || (!tone && !flat) ? c.ink : c.bg} lines={1} asis>{label}</T>
            </Animated.View>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- tab header ----------
/** The gradient header every tab opens with. Content sits on the wash in cream text; the page
 *  below starts as a rounded sheet that overlaps it (use <HeroSheet>). */
/** How a banner fills the gap when its page is pulled down past the top. The copy inside the scrolling page can't be
 *  relied on to paint above the page's own top edge on an iPhone, so a second copy (`BannerBack`) sits behind the
 *  page, pinned to the top of the screen, and grows downward from there; the one in the page steps aside while pulled.
 *  `y` is the page's scroll position (negative while pulled); `h` is the banner's height. */
// The banner in the page stays put and solid; when you pull past the top, the copy behind the page (BannerBack)
// fills the space above it. No cross-fade: scroll events lag on a fast fling, and a fade keyed to them could leave
// the page's banner see-through for a moment.
export function stretchUp(_y: Animated.Value, _h: number) {
  return {};
}
export function BannerBack({ y, h, children, pin }: { y: Animated.Value; h: number; children: ReactNode; always?: boolean; pin?: boolean }) {
  // one banner, behind the page and outside its scroll. pinned, it never moves: the page slides up over it. otherwise
  // scrolling up carries it away with the page, and pulling down past the top leaves it where it is
  // on a computer it runs the whole width of the window, past the column the page keeps to
  const wide = useWide(), side = useGutter();
  if (pin) return <View pointerEvents="none" style={{ position: "absolute", top: 0, left: wide ? -side : 0, right: wide ? -side : 0, height: h, overflow: "hidden" }}>{children}</View>;
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: h, overflow: "hidden",
      transform: [{ translateY: y.interpolate({ inputRange: [0, 2000], outputRange: [0, -2000], extrapolateLeft: "clamp" }) }] }}>{children}</Animated.View>
  );
}
/** The same banner as a `Hero` with `stretch`, for behind the page: put it before the ScrollView. */
export function HeroBack({ y, height = 150, photo }: { y: Animated.Value; height?: number; photo?: string | number | null }) {
  const insets = useSafeAreaInsets();
  const fill = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
  return (
    <BannerBack y={y} h={height + insets.top} always>
      <LinearGradient {...({ dataSet: { strip: heroGradient[1] } } as object)} colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={fill} />
      {photo ? <Image source={typeof photo === "string" ? { uri: photo } : photo} style={fill} contentFit="cover" /> : null}
      <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0.4)", "rgba(30,20,15,0)"]} locations={[0, 0.4]} style={fill} />
    </BannerBack>
  );
}
export function Hero({ children, height = 150, photo, background, stretch, fade }: { children?: ReactNode; height?: number; photo?: string | number | null; background?: ReactNode; stretch?: Animated.Value; fade?: string }) {
  const insets = useSafeAreaInsets();
  const fill = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
  // pulled past the top, the banner behind the page (HeroBack) stretches to fill the gap. this one steps aside
  // while that happens, so there's only ever one photo on screen, never two stacked
  const away = stretch ? stretch.interpolate({ inputRange: [-1, 0], outputRange: [0, 1], extrapolate: "clamp" }) : 1;
  const art = (
    <>
      <Animated.View pointerEvents="none" style={[fill, { opacity: away }]}>
        <LinearGradient {...({ dataSet: { strip: heroGradient[1] } } as object)} colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={fill} />
        {photo ? <Image source={typeof photo === "string" ? { uri: photo } : photo} style={fill} contentFit="cover" transition={250} /> : null}
        {background ? <View pointerEvents="none" style={fill}>{background}</View> : null}
        {fade ? <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0.4)", "rgba(30,20,15,0)"]} locations={[0, 0.4]} style={fill} />
          : photo || background ? <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0.45)", "rgba(30,20,15,0.08)", "rgba(30,20,15,0.3)"]} locations={[0, 0.5, 1]} style={fill} /> : null}
      </Animated.View>
      {/* melts into the page instead of ending on a hard edge */}
      {fade ? <LinearGradient pointerEvents="none" colors={[fade + "00", fade + "B3", fade]} locations={[0.35, 0.75, 1]} style={fill} /> : null}
    </>
  );
  return (
    <View style={{ minHeight: height + insets.top, overflow: stretch ? "visible" : "hidden" }}>
      {stretch ? <Animated.View pointerEvents="none" style={[fill, stretchUp(stretch, height + insets.top)]}>{art}</Animated.View> : art}
      <View style={{ minHeight: height + insets.top, paddingTop: insets.top + 20, paddingHorizontal: 16, paddingBottom: 34 }}>{children}</View>
    </View>
  );
}
/** Campus photos that ship with the app, used until a school or person sets their own banner. */
export const BANNERS = { campus: require("../../assets/banner-campus.jpg") as number, profile: require("../../assets/banner-profile.jpg") as number };
/** The goose out and about: what the home banner shows when a school has no photo of the week yet (a new school,
 *  a break). One per season, plus fireworks for the big moments. */
export const GOOSE_SCENES = {
  snow: require("../../assets/goose/snow.jpg") as number, parachute: require("../../assets/goose/parachute.jpg") as number,
  beach: require("../../assets/goose/beach.jpg") as number, city: require("../../assets/goose/city.jpg") as number,
  fireworks: require("../../assets/goose/fireworks.jpg") as number,
};
/** Which scene the season calls for, by name (the name is also the key an uploaded replacement is kept under). */
export function gooseSceneKey(d = new Date()): keyof typeof GOOSE_SCENES { const m = d.getMonth(); return m === 11 || m < 2 ? "snow" : m < 5 ? "parachute" : m < 8 ? "beach" : "city"; }
export function gooseScene(d = new Date()): number {
  const m = d.getMonth();   // dec–feb snow, mar–may the parachute, jun–aug the beach, sep–nov the city
  return m === 11 || m < 2 ? GOOSE_SCENES.snow : m < 5 ? GOOSE_SCENES.parachute : m < 8 ? GOOSE_SCENES.beach : GOOSE_SCENES.city;
}

/** The founding member badge: given to the first people at a school. A small round mark beside the name, the size
 *  of the verified check; tapping it (see FoundingBadge) says what it is. */
export function Founding({ size = 18 }: { size?: number } = {}) {
  const c = useColors();
  return <View accessibilityLabel="Founding member" style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: c.butter, borderWidth: 1.2, borderColor: c.butterInk }}><Icon name="star" size={size * 0.56} color={c.butterInk} stroke={2.6} /></View>;
}
/** The goose. */
export function Logo({ height = 44 }: { height?: number }) {
  return <Image source={require("../../assets/goose.png")} style={{ height, width: height * (400 / 388) }} contentFit="contain" />;
}
/** The cream sheet that rides up over the hero. */
/** The frosted cream of the home and map cards (Dec 11: popups too): the screen behind shows through, softly blurred,
 *  with a thin bright edge along the top. Plain cream off the web. */
export function glassCard(c: ReturnType<typeof useColors>): object {
  // solid cream since Dec 20: the see-through, blurred top with its bright rim read as too polished. (The name stays so
  // every panel and popup that used it changed together.)
  return { backgroundColor: c.bg };
}

export function HeroSheet({ children, style, glass }: { children: ReactNode; style?: StyleProp<ViewStyle>; /** the map card's frosted cream: the photo behind shows through, softly blurred */ glass?: boolean }) {
  const c = useColors();
  const frosted = glass && Platform.OS === "web";
  return <View style={[{ marginTop: -28, borderTopLeftRadius: rad.xl, borderTopRightRadius: rad.xl, backgroundColor: c.bg, paddingTop: 12, gap: 8, shadowColor: fx.shadowDeep, shadowOpacity: 0.12, shadowRadius: 22, shadowOffset: { width: 0, height: -8 } }, frosted ? glassCard(c) : null, style]}>{children}</View>;
}

// ---------- inputs ----------
/** How close a text box is to its limit: nothing until you're most of the way there, then how many are left. */
export function Left({ value, max, style }: { value?: string | null; max?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const n = (value ?? "").length;
  if (!max || n < Math.max(max - 30, max * 0.8)) return null;
  const left = max - n;
  return <View style={style}><T size={11.5} weight="bold" color={left <= 0 ? c.danger : c.muted2} style={{ textAlign: "right" }}>{left <= 0 ? "that's the limit" : `${left} left`}</T></View>;
}
/** every box you type in: the same height, the same cream, the same edge, and a soft ring while you're in it (`data-box`) */
export const boxLook = (c: ReturnType<typeof useColors>) => ({ minHeight: tight.on ? 40 : 46, paddingHorizontal: tight.on ? 12 : 14, borderRadius: rad.md, ...(polished(c) as object), color: c.ink, fontSize: tight.on ? 15 : 16, fontFamily: fonts.body });
export const inBox = { dataSet: { box: "1" } } as object;
export function Field(props: TextInputProps & { label?: string; /** a tick inside the box: what's typed here is saved */ saved?: boolean }) {
  const c = useColors();
  const { saved, ...rest } = props;
  return (
    <View style={{ gap: 6 }}>
      {props.label ? <T size={13} weight="bold" color={c.muted2}>{props.label}</T> : null}
      <View>
        <TextInput maxFontSizeMultiplier={1.3}
          placeholderTextColor={c.ph}
          {...inBox}
          {...rest}
          // a box that grows: the first line sits in the middle of the box, the same as a one-line field
          style={[boxLook(c), props.multiline ? { paddingTop: tight.on ? 9 : 13, paddingBottom: tight.on ? 9 : 13, lineHeight: 22, textAlignVertical: "top" } : null, saved ? { paddingRight: 38 } : null, props.style]}
        />
        {saved ? <SavedTick top={tight.on ? 11 : props.multiline ? 15 : 16} /> : null}
      </View>
      <Left value={props.value} max={props.maxLength} style={{ marginTop: -2 }} />
    </View>
  );
}
/** The small "saved" tick that sits inside the right end of a box. */
export function SavedTick({ top = 16 }: { top?: number }) {
  const c = useColors();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 220, useNativeDriver: false }).start(); }, [a]);
  return (
    <Animated.View pointerEvents="none" accessibilityLabel="Saved" style={{ position: "absolute", right: 12, top, width: 18, height: 18, borderRadius: 9, backgroundColor: c.soft, alignItems: "center", justifyContent: "center", opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
      <Icon name="check" size={10} color={c.muted2} stroke={3} />
    </Animated.View>
  );
}

// ---------- avatars ----------
/** Photo if there is one, otherwise initials on a pastel tile with the soft letter shadow. */
// memoised: a picture only redraws when what it shows changes, so typing in a chat (which redraws the messages)
// doesn't make every photo on screen blink
export const Avatar = memo(AvatarImpl);
function AvatarImpl({ name, path, size = 38, square = false, uri, bg, id, tile: own }: { name: string; path?: string | null; size?: number; square?: boolean; uri?: string | null; bg?: string; /** a colour picked by the page (a club by its kind), instead of by name */ tile?: string; /** the person's or org's id: picks their colour, so it never changes (not even if they rename) */ id?: string | null }) {
  const c = useColors();
  // a picture you picked for this friend (only you see it) wins over their own
  const mine = useFriendPic(square ? null : id);
  const src = uri ?? publicUrl("avatars", mine ?? path);
  const r = square ? Math.round(size * 0.28) : size / 2;
  if (src) return <Image source={{ uri: src }} style={{ width: size, height: size, borderRadius: r, backgroundColor: c.soft }} contentFit="cover" />;
  // no photo: a flat tile in one of the theme's soft colours (the same one each time for the same name), drawn like
  // the spaces on social's strip: a hairline edge and initials in ink, no sheen. `bg` (an org's own colour) is no
  // longer used for this, but stays so callers needn't change
  void bg; void id;
  // a blank name gets the plain soft tile; a name gets pink, sand, dusty blue or beak tint, with that colour's own ink
  const tile = own ?? (colorKey(name) === "?" ? c.soft : pastelFor(colorKey(name), c));
  // a square is a club or a group: all its letters, smaller the more there are
  const said = square ? clubInitials(name) : initialsOf(name), px = Math.round(size * ([0.34, 0.34, 0.34, 0.3, 0.25, 0.21][said.length] ?? 0.2));
  return (
    <View style={{ width: size, height: size, borderRadius: r, backgroundColor: tile, borderWidth: size >= 24 ? 1 : 0.5, borderColor: "rgba(78,68,64,0.08)", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <Text maxFontSizeMultiplier={1} style={{ fontFamily: fonts.displayBold, fontSize: px, lineHeight: Math.round(px * 1.4), color: inkOn(tile, c), textAlign: "center", width: size, overflow: "visible" }}>{said}</Text>
    </View>
  );
}

/** A space's picture (your class, the incoming class, where you live): a cream tile with a hairline edge and the
 *  space's mark in ink, the same as the messages button beside it on the rail, so they read as one quiet set. */
export function SpaceAvatar({ label, icon, size = 50, faded, seed }: { label?: string; icon?: IconName; bg?: string; size?: number; faded?: boolean; /** picks its theme colour, the same one every time */ seed?: string }) {
  const c = useColors();
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), backgroundColor: faded ? c.card : pastelFor(seed ?? label ?? icon ?? "space", c), borderWidth: 1, borderColor: "rgba(78,68,64,0.08)", opacity: faded ? 0.85 : 1, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {icon ? <Icon name={icon} size={Math.round(size * 0.42)} color={faded ? c.muted : c.ink} /> : (
        <Text maxFontSizeMultiplier={1} style={{ fontFamily: fonts.displayBold, fontSize: Math.round(size * 0.32), lineHeight: Math.round(size * 0.32 * 1.4), color: c.ink, textAlign: "center", width: size, overflow: "visible" }}>{label}</Text>
      )}
    </View>
  );
}

/** A group chat's picture when it has none of its own: its members' photos gathered into one circle. */
export function GroupAvatar({ people, size = 43 }: { people: { full_name: string; avatar_path?: string | null }[]; size?: number }) {
  const c = useColors();
  const ps = people.slice(0, 5), n = ps.length;
  if (n <= 1) return <Avatar name={ps[0]?.full_name ?? "group"} path={ps[0]?.avatar_path} size={size} />;
  // like Apple's group pictures: loose circles of different sizes, a little overlapping, not a grid. each is
  // [size, middle x, middle y] as fractions of the big circle; the first person is the biggest
  const lay: [number, number, number][] = n === 2 ? [[0.58, 0.38, 0.4], [0.44, 0.7, 0.69]]
    : n === 3 ? [[0.5, 0.36, 0.38], [0.38, 0.73, 0.35], [0.36, 0.6, 0.75]]
    : n === 4 ? [[0.44, 0.34, 0.36], [0.34, 0.72, 0.3], [0.3, 0.3, 0.74], [0.38, 0.67, 0.7]]
    : [[0.4, 0.33, 0.35], [0.3, 0.72, 0.27], [0.26, 0.24, 0.73], [0.34, 0.64, 0.68], [0.2, 0.86, 0.54]];
  const ring = Math.max(1, size / 32);
  return (
    // a soft glassy denim circle (groups are about people), not flat grey (Dec 11)
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.denimSoft, overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.8)" },
      Platform.OS === "web" ? ({ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 3px rgba(78,58,46,0.12)" } as object) : null]}>
      {/* smaller ones first, so the bigger ones sit on top where they overlap */}
      {ps.map((p, i) => ({ p, i })).reverse().map(({ p, i }) => { const [k, x, y] = lay[i]; const d = Math.round(size * k); return (
        <View key={i} style={{ position: "absolute", left: size * x - d / 2 - ring, top: size * y - d / 2 - ring, borderRadius: d, borderWidth: ring, borderColor: c.denimSoft }}><Avatar name={p.full_name} path={p.avatar_path} size={d} /></View>
      ); })}
    </View>
  );
}
export function Faces({ names, paths, size = 22 }: { names: string[]; paths?: (string | null)[]; size?: number }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row" }}>
      {names.slice(0, 3).map((n, i) => (
        <View key={n + i} style={{ marginLeft: i ? -size * 0.3 : 0, borderRadius: size, borderWidth: 1.25, borderColor: c.card }}>
          <Avatar name={n} path={paths?.[i]} size={size} />
        </View>
      ))}
    </View>
  );
}

/** The verified check for students: a soft round tick in the app's own pastel blue, flat with a hairline, like the
 *  rest of rally (not a saturated social-network seal). */
/** A tick after a name. Students get the dark one; an office the school runs (official) gets the blue one, so the
 *  name line stays "name ✓ · date" instead of a word that reads like part of the name. */
export function VerifiedBadge({ size = 15, official }: { size?: number; official?: boolean }) {
  const c = useColors();
  return (
    <View accessibilityLabel={official ? "Official school office" : "Verified student"} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: official ? c.blueInk : c.ink, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24"><Path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={c.bg} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" /></Svg>
    </View>
  );
}

/** An org run by the school itself (student union, res life): a small word, not a verified tick. */
export function OfficialTag() {
  const c = useColors();
  return (
    <View accessibilityLabel="Official school office" style={{ height: 18, paddingHorizontal: 6, borderRadius: 6, ...polished(c), justifyContent: "center", flexShrink: 0 }}>
      <T size={10} weight="black" color={c.muted2} style={{ lineHeight: 12 }}>official</T>
    </View>
  );
}

// ---------- sheets ----------
/** `max` caps how far up the screen it can reach (a short list shouldn't fill the phone). */
export function Sheet({ more, onMore, open, onClose, children, title, sub, max = "92%", footer, under, head }: { /** stays put over the scrolling part, under the title (a search) */ head?: ReactNode; /** dots in the corner instead of the x, opening a small menu right beside them (the popup's own contents stay put) */ more?: { label: string; icon?: IconName; onPress: () => void; danger?: boolean }[]; /** dots in the corner instead of the x: opens the rest of what you can do (the popup still closes by dragging down or tapping outside) */ onMore?: () => void; open: boolean; onClose: () => void; children: ReactNode; title?: string; sub?: string; max?: `${number}%`; /** drawn behind the top of the card, edge to edge (a banner) */ under?: ReactNode; /** stays put under the scrolling part (a comment box) */ footer?: ReactNode }) {
  const c = useColors();
  const wide = useWide();
  const insets = useSafeAreaInsets();
  // with the keyboard up on the web app, the popup rides on top of it like a native sheet: its bottom on the keyboard,
  // its top never under the status bar
  const kb = useVisibleArea();
  // when the keyboard arrives (or the popup resizes over it), the field being typed in is brought to the top of the
  // popup's body: the new-channel popup used to leave its name box half under its own top edge (Dec 21)
  useEffect(() => { if (!kb || !open) return; const t = setTimeout(revealFocused, 120); return () => clearTimeout(t); }, [kb?.height, kb?.top, open]);
  // the backdrop fades while the sheet itself springs up from the bottom
  const up = useRef(new Animated.Value(0)).current;
  const drag = useDragDown(onClose);
  const sy = useRef(new Animated.Value(0)).current;
  const [tall, setTall] = useState(0);   // the content's own height, so even a short sheet rubber-bands
  // it rises from the bottom and sinks back down; only the dim behind it fades. on the way out it keeps what it
  // was showing (the caller has usually cleared its state by then)
  const [shown, setShown] = useState(open);
  const kept = useRef({ children, title, sub });
  if (open) kept.current = { children, title, sub };
  else ({ children, title, sub } = kept.current);
  useEffect(() => {
    if (open) { setShown(true); up.setValue(0); drag.y.setValue(0); Animated.timing(up, { toValue: 1, duration: wide ? 140 : 420, easing: bez(ease.sheet), useNativeDriver: false }).start(); }
    else Animated.timing(up, { toValue: 0, duration: wide ? 100 : 230, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => setShown(false));
  }, [open, up]);
  return (
    <InPage.Provider value={false}><Modal visible={open || shown} transparent animationType="none" onRequestClose={onClose}>
      {/* a popup's touches end here: they never reach the page underneath (its pull to refresh, its swipes) */}
      <View style={{ flex: 1 }} onTouchStart={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()}>
      {/* keyboard up: the strip iOS leaves see-through above the keys takes the popup's colour, so there's no gap under it */}
      {kb ? <View pointerEvents="none" style={{ position: "absolute", left: 8, right: 8, top: kb.top + kb.height - 30, height: 240, backgroundColor: c.bg }} /> : null}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={kb ? { position: "absolute", left: 0, right: 0, top: kb.top, height: kb.height, justifyContent: "flex-end" } : { flex: 1, justifyContent: wide ? "center" : "flex-end" }}>
        <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.scrim, opacity: up }}><Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1 }} /></Animated.View>
        {/* every popup floats: a rounded card clear of the bottom and the sides, the way the post composer sits */}
        <Animated.View ref={drag.card} style={{ backgroundColor: c.bg, ...glassCard(c), ...(under ? { borderTopWidth: 0 } : null), ...(wide ? POP_LOOK : floatCorners(insets.bottom)), ...(wide ? { width: "100%", maxWidth: POP, alignSelf: "center" as const } : { marginHorizontal: 8 }), marginBottom: kb || wide ? 0 : floatGap(insets.bottom), paddingTop: 10, paddingHorizontal: wide ? 20 : 14, paddingBottom: kb ? 12 : 16 + (insets.bottom > 0 ? 10 : 0), gap: 12, maxHeight: kb ? kb.height - insets.top - 14 : max, overflow: "hidden", shadowColor: fx.shadow, shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, opacity: wide ? up : 1, transform: [{ translateY: Animated.add(up.interpolate({ inputRange: [0, 1], outputRange: [wide ? 14 : 680, 0] }), drag.y) }] }}>
          {under ? <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0 }, underMove(sy, 110)]}>{under}</Animated.View> : null}
          {/* the handle and title are the grab area: drag down to dismiss */}
          <View {...drag.handlers} style={{ gap: 12, marginTop: -10, paddingTop: 10, marginHorizontal: wide ? -20 : -14, paddingHorizontal: wide ? 20 : 14 }}>
            <View style={{ alignSelf: "center", width: 40, height: wide ? 0 : 5, borderRadius: 3, backgroundColor: under ? "rgba(255,253,246,0.85)" : c.line }} />
            {title ? <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}><View style={{ flex: 1, gap: 2 }}><T size={22} weight="display" asis>{title}</T>{sub ? <T size={13} color={c.muted2} asis>{sub}</T> : null}</View>{more?.length ? <DotsMenu items={more} /> : onMore ? <Pressable accessibilityLabel="More" hitSlop={8} onPress={onMore} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", ...(pressed ? { backgroundColor: c.press } : polished(c)) })}><Icon name="more" size={17} color={c.ink} stroke={3} /></Pressable> : <CloseX onPress={onClose} size={34} />}</View> : null}
          </View>
          {head}
          <ScrollView onScroll={(e) => { drag.onScroll(e); sy.setValue(e.nativeEvent.contentOffset.y); }} scrollEventThrottle={16} scrollEnabled={!drag.locked} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} style={web && tall ? { height: tall, flexShrink: 1 } : undefined} contentContainerStyle={web && tall ? { minHeight: tall + 1 } : undefined}><View onLayout={(e) => setTall(Math.ceil(e.nativeEvent.layout.height))} style={{ gap: 12 }} {...drag.body}><InSheet.Provider value={true}>{children}</InSheet.Provider></View></ScrollView>
          {footer}
        </Animated.View>
      </KeyboardAvoidingView>
      </View>
    </Modal></InPage.Provider>
  );
}

/** The three dots, and the small menu that drops from them right where they are (the page or popup behind stays as it is). */
export function DotsMenu({ items, size = 34, tone = "soft" }: { items: { label: string; icon?: IconName; onPress: () => void; danger?: boolean }[]; size?: number; /** "glass" sits over a photo */ tone?: "soft" | "glass" }) {
  const c = useColors();
  const btn = useRef<import("react").ComponentRef<typeof View>>(null);
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  const show = () => btn.current?.measureInWindow((x, y, w, h) => { const W = Dimensions.get("window").width; setAt({ top: y + h + 6, right: Math.max(8, W - (x + w)) }); });
  return (
    <>
      <Pressable ref={btn} accessibilityLabel="More" hitSlop={8} onPress={show} style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", ...pol(c, tone === "glass" ? c.glassBtn : pressed || at ? c.press : c.soft)})}><Icon name="more" size={size / 2} color={c.ink} stroke={3} /></Pressable>
      <Modal visible={!!at} transparent animationType="fade" onRequestClose={() => setAt(null)}>
        <View style={{ flex: 1 }} onTouchStart={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()}>
          <Pressable accessibilityLabel="Close menu" onPress={() => setAt(null)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          {at ? (
            <View style={{ position: "absolute", top: at.top, right: at.right, minWidth: 210, maxWidth: 290, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, overflow: "hidden", shadowColor: fx.shadow, shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } }}>
              {items.map((it, i) => (
                <Pressable key={it.label} onPress={() => { setAt(null); it.onPress(); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 44, paddingHorizontal: 13, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
                  {it.icon ? <Icon name={it.icon} size={16} color={it.danger ? c.danger : c.ink} /> : null}
                  <T size={14.5} weight="bold" asis lines={1} color={it.danger ? c.danger : c.ink} style={{ flex: 1 }}>{it.label}</T>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}

/** A list of actions in a sheet (report reasons, menus). */
export function ActionList({ items }: { items: { label: string; icon?: IconName; onPress: () => void; danger?: boolean; right?: string }[] }) {
  const c = useColors();
  return (
    <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
      {items.map((it, i) => (
        // icon on the left like every other list in the app; nothing on the right, since these act rather than open a page
        <Pressable key={it.label} onPress={it.onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
          {it.icon ? <Icon name={it.icon} size={17} color={it.danger ? c.danger : c.ink} /> : null}
          <T size={15} weight="bold" asis color={it.danger ? c.danger : c.ink} style={{ flex: 1 }}>{it.label}</T>{it.right ? <T size={14} weight="bold" asis color={c.muted2}>{it.right}</T> : null}
        </Pressable>
      ))}
    </View>
  );
}

// ---------- toast ----------
export type ToastAction = { label: string; onPress: () => void };
export type ToastOpts = { /** a bigger toast with the duck on it, for a first time */ duck?: Pose };
const ToastCtx = createContext<(msg: string, action?: ToastAction, opts?: ToastOpts) => void>(() => {});
// what the toast is about, read from its words: a warning, a no, or (most of the time) something that worked
const BAD = /^(couldn|can't|cannot|that's|not |no |something went|try again|too )|failed|wrong|error/i;
const toastHue = (m: string): Hue => BAD.test(m) ? "pink" : /^(hidden|muted|blocked|removed|deleted|cancel)/i.test(m) ? "tan" : /saved|copied|link/i.test(m) ? "butter" : "blue";
const toastIcon = (m: string): IconName => BAD.test(m) ? "close" : /^(hidden|muted)/i.test(m) ? "eyeOff" : /copied|link/i.test(m) ? "link" : /saved/i.test(m) ? "save" : "check";

/** A toast from outside a component (a helper in lib): shows when the app's toast is mounted. */
export const toastOut: { show: ((m: string) => void) | null } = { show: null };

export function ToastProvider({ children }: { children: ReactNode }) {
  const c = useColors();
  const [msg, setMsg] = useState("");
  const [act, setAct] = useState<ToastAction | null>(null);
  const [duck, setDuck] = useState<Pose | null>(null);
  const op = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hide = useCallback(() => Animated.timing(op, { toValue: 0, duration: 220, useNativeDriver: native }).start(() => setAct(null)), [op]);
  const [seat, setSeat] = useState({ left: 0, right: 0, bottom: 104 });
  // a toast can carry one link ("posted · open"); it stays up a little longer so there's time to tap it
  const show = useCallback((m: string, a?: ToastAction, o?: ToastOpts) => {
    // on a phone it clears the tab bar. on a computer it's low in the middle of the page itself, not of the whole window
    if (Platform.OS === "web" && window.innerWidth >= 900) { const r = (document.querySelector("[data-canvas]")?.parentElement ?? document.querySelector("main"))?.getBoundingClientRect(); setSeat(r && r.width > 200 ? { left: r.left, right: window.innerWidth - r.right, bottom: 28 } : { left: 76, right: 0, bottom: 28 }); } else setSeat({ left: 0, right: 0, bottom: 104 });
    setMsg(m); setAct(a ?? null); setDuck(o?.duck ?? null);
    clearTimeout(timer.current);
    Animated.timing(op, { toValue: 1, duration: 180, useNativeDriver: native }).start();
    timer.current = setTimeout(hide, a ? 4200 : o?.duck ? 3400 : 2600);
  }, [op, hide]);
  useEffect(() => { toastOut.show = show; return () => { if (toastOut.show === show) toastOut.show = null; }; }, [show]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <ToastLayer>
      <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: seat.left, right: seat.right, bottom: seat.bottom, alignItems: "center", opacity: op, transform: [{ translateY: op.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
        {/* plain words on a dark rounded bar, the way Instagram and iOS do it (Dec 21: it was a frosted cream pill with a
            coloured icon circle, which read as decoration). the duck version keeps its picture */}
        <View pointerEvents={act ? "auto" : "none"} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: duck ? 8 : 16, paddingRight: act ? 8 : 16, paddingVertical: duck ? 6 : 11, borderRadius: 14, maxWidth: "88%", backgroundColor: "rgba(52,38,31,0.95)", ...shadow.toast }}>
          {duck ? (
            // a first time: the duck itself, bigger, saying its line
            <Image source={POSES[duck]} style={{ width: 52, height: 52, marginVertical: -4 }} contentFit="contain" />
          ) : null}
          <T size={duck ? 15.5 : 14} weight="semi" color="#fbf6ee" lines={3} style={{ flexShrink: 1 }}>{msg}</T>
          {act ? (
            <Pressable accessibilityRole="button" onPress={() => { clearTimeout(timer.current); hide(); act.onPress(); }} style={({ pressed }) => ({ height: 30, paddingHorizontal: 10, borderRadius: 9, backgroundColor: pressed ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.14)", justifyContent: "center" })}>
              <T size={13.5} weight="bold" color="#fbf6ee">{act.label}</T>
            </Pressable>
          ) : null}
        </View>
      </Animated.View>
      </ToastLayer>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);
/** The duck's line the first time you go, save or join; nothing after that. */
export function useFirstDuck() {
  const toast = useToast();
  return useCallback((kind: "going" | "saved" | "joinedClub") => { const l = firstDuck(kind); if (l) toast(l, undefined, { duck: FIRST_POSE[kind] }); }, [toast]);
}

/** What's on its way, drawn in outline: post cards for a feed, rows for chats, a bit of both for other pages. */
export function Loading({ kind = "page" }: { kind?: "posts" | "chats" | "page" }) {
  const c = useColors();
  const bar = (w: number | `${number}%`, h = 11) => <Skeleton height={h} radius={h / 2} style={{ width: w }} />;
  const inSheet = useContext(InSheet);
  if (inSheet) return <View accessibilityLabel="Loading" style={{ gap: 10, paddingVertical: 6 }}>{bar("70%", 13)}{bar("92%")}{bar("54%")}</View>;
  const post = (photo: boolean, k: number) => (
    <View key={"p" + k} style={{ borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
      {photo ? <Skeleton height={170} radius={0} /> : null}
      <View style={{ padding: 14, gap: 11 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Skeleton height={34} radius={17} style={{ width: 34 }} />{bar(120, 12)}</View>
        {bar("78%", 17)}
        {bar("92%")}
        {bar("60%")}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 2 }}><Skeleton height={34} radius={10} style={{ width: 92 }} /><View style={{ flex: 1 }} /><Skeleton height={34} radius={10} style={{ width: 44 }} /><Skeleton height={34} radius={10} style={{ width: 44 }} /></View>
      </View>
    </View>
  );
  const row = (k: number) => (
    <View key={"r" + k} style={{ flexDirection: "row", alignItems: "center", gap: 11, height: 60, paddingHorizontal: 8 }}>
      <Skeleton height={44} radius={22} style={{ width: 44 }} />
      <View style={{ flex: 1, gap: 8 }}>{bar(k % 2 ? 130 : 96, 12)}{bar(k % 3 ? "82%" : "64%")}</View>
      {bar(24, 9)}
    </View>
  );
  // the duck, waddling slowly: "loading. no rush."
  const boat = <View style={{ alignItems: "center", paddingTop: 6, paddingBottom: 2 }}><DuckSays pose="waddle1" spot="loading" size="sm" /></View>;
  if (kind === "chats") return <View style={{ paddingVertical: 4 }}>{boat}{[0, 1, 2, 3, 4, 5].map(row)}</View>;
  if (kind === "posts") return <View style={{ padding: 12, gap: 12 }}>{boat}{post(true, 0)}{post(false, 1)}</View>;
  return <View style={{ padding: 12, gap: 12 }}>{boat}{post(false, 0)}<View>{[0, 1, 2].map(row)}</View></View>;
}
/** An empty page: the goose, what's missing, what to do about it, and a line from the goose. */
export function Empty({ title, sub, action, onAction, icon, quiet, duck = "plain", says }: { title: string; sub?: string; action?: string; onAction?: () => void; icon?: IconName; /** no duck: for a small gap inside a page */ quiet?: boolean;
  /** the duck's pose */ duck?: Pose; /** what the duck says (one line, or a few to pick from for the day); otherwise the day's line */ says?: string | readonly string[] }) {
  const c = useColors();
  return (
    <View style={{ padding: tight.on ? 18 : 28, alignItems: "center", gap: 4 }}>
      {/* the duck in its pose, the fact, and the duck's line underneath in quotes, as it always was */}
      {/* the sideways poses only work coming out of an edge; centred on their own, the duck stands up */}
      {quiet ? null : <Image source={POSES[duck === "flat" || duck === "facedown" ? "plain" : duck]} style={{ height: 52, width: 52, marginBottom: 6 }} contentFit="contain" />}
      <T size={16} weight="bold" center>{title}</T>
      {sub ? <T size={13} color={c.muted2} center>{sub}</T> : null}
      {action && onAction ? <View style={{ marginTop: 10 }}><Button small label={action} icon={icon} onPress={onAction} /></View> : null}
      {quiet ? null : <T size={12.5} color={c.faint} center style={{ marginTop: 12 }}>“{says ? (typeof says === "string" ? says : lineFor(says, says.join("|"))) : quoteFor(title)}”</T>}
    </View>
  );
}

/** How something works, in as few words as possible: one small card per step ("list it"), an arrow down to the next.
 *  No descriptions; if a step needs one, the step is too long. */
export function Steps({ steps }: { steps: { icon: IconName; label: string }[] }) {
  const c = useColors();
  const tints = [[c.pink, c.pinkInk], [c.blue, c.blueInk], [c.butter, c.butterInk], [c.tan, c.tanInk]];
  return (
    <View style={{ alignItems: "stretch" }}>
      {steps.map((st, i) => (
        <View key={st.label} style={{ alignItems: "center" }}>
          {i ? <View style={{ height: 22, alignItems: "center", justifyContent: "center" }}><Svg width={12} height={14} viewBox="0 0 12 14"><Path d="M6 1v11M1.5 7.5L6 12l4.5-4.5" fill="none" stroke={c.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></Svg></View> : null}
          <View style={{ alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 12, height: 54, paddingHorizontal: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
            <View style={{ width: 32, height: 32, borderRadius: rad.sm, backgroundColor: tints[i % 4][0], alignItems: "center", justifyContent: "center" }}><Icon name={st.icon} size={16} color={tints[i % 4][1]} /></View>
            <T size={15.5} weight="black" style={{ flex: 1 }}>{st.label}</T>
          </View>
        </View>
      ))}
    </View>
  );
}

