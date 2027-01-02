import { BugButton, useBug } from "@/components/BugButton";
import { setShorts } from "@/lib/format";
import { shaded } from "@/lib/shade";
import { YouPanel } from "@/components/YouPanel";
import { useBellCount } from "@/components/YouPanel";
import { column, RAIL_W, railUp, useWide, bellDrawer, useBellDrawer, railOpen, useRailOpen } from "@/lib/wide";
import { createPortal } from "react-dom";
import { loadFriendPics } from "@/lib/friendPics";
import { UnlockHost } from "@/components/Unlocks";
import { Takeoff } from "@/components/Takeoff";
import { GooseRide, seasonRide, type Ride } from "@/components/GooseRide";
import { useHomeLook } from "@/components/HomeExtras";
import { onPosted } from "@/lib/posted";
import { tap } from "@/lib/haptics";
import SiteHome from "@/components/site/Home";
import { SiteHead } from "@/components/site/SiteHead";
import { NotifyPromptHost } from "@/components/NotifyPrompt";
import { TownPostHost } from "@/components/Local";
import { openCheckIn, openTownPost, useScope } from "@/lib/scope";
import { InvitePrompt } from "@/components/InvitePrompt";
import { Tabs, router, usePathname } from "expo-router";
import { Fragment, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@/lib/api";
import { Animated, Dimensions, Easing, Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { LiveTaskBar } from "@/components/LiveTaskBar";
import { Logo, Appear, Avatar, Badge, Bounce, Pop, T } from "@/components/ui";
import { useNotifications, useMyOrgs, useActiveTasks, useMe, useMyWeek, useThreads, useFriends, useWarmProfiles, useCampus } from "@/hooks/data";
import { calendarLinked, importBusy, syncOut } from "@/lib/calLink";
import { useCommunityMode } from "@/lib/community";
import { CommentsHost } from "@/components/CommentsSheet";
import { TaskPreviewHost } from "@/components/TaskPreview";
import { CommunityApp } from "@/components/Community";
import { navGone, navPull, pagerLean, pagerLeanEnd, campusSearch, onCampusInCat, navHide, navIsHidden, setNavHidden, setNavPinned, pagerPos, pagerW, pagerOn, tabNow } from "@/lib/nav";
import { ease, fonts, shadow, useColors, rad, fx } from "@/lib/theme";

const TAB_LIST: { name: string; label: string; icon: IconName }[] = [
  { name: "index", label: "home", icon: "home" },
  { name: "social", label: "social", icon: "social" },
  { name: "campus", label: "campus", icon: "nearby" },
  { name: "you", label: "you", icon: "people" },
];
const TABS = TAB_LIST;

/** The page bar along the bottom. The town community passes its own pages. */
export function Bar({ index, go, unread, me, bottom, onTab, tabs: TABS = TAB_LIST }: { index: number; onTab?: (name: string) => void; go: (name: string) => void; unread: number; me?: { full_name: string; avatar_path: string | null } | null; bottom: number; tabs?: { name: string; label: string; icon: IconName }[] }) {
  const c = useColors();
  const town = useScope() === "town";
  const scheme = useIsDark() ? "dark" : "light";
  // measured, not read from the window, so it is right after the static page hydrates
  const [W, setW] = useState(0);
  const x = useRef(new Animated.Value(index)).current;
  // the tab you just picked lights up at once; the pages (and `index`) follow when the slide lands
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => { onTabPicked(setPicked); return () => onTabPicked(null); }, []);
  useEffect(() => { setPicked(null); }, [index]);
  const shown = picked ?? index;
  tabNow.index = index;   // the swipe gesture needs to know which page it starts from
  useEffect(() => { onTab?.(TABS[index]?.name ?? "index"); }, [index]);   // eslint-disable-line react-hooks/exhaustive-deps
  // the white pill glides to the chosen tab on the prototype's curve
  // going to or from social the bar changes size as the pill travels, in one move, instead of jumping once the page lands
  useEffect(() => { if (picked !== null) setNavPinned(TABS[picked]?.name === "social"); }, [picked]);
  useEffect(() => { Animated.timing(x, { toValue: shown, duration: 340, easing: Easing.bezier(...ease.slide), useNativeDriver: false }).start(); }, [shown, x]);
  // tucked: 74 in from each side, 40 tall buttons, no labels
  const bug = useBug();
  const side = navHide.interpolate({ inputRange: [0, 1], outputRange: [14, 74] });
  const cellH = navHide.interpolate({ inputRange: [0, 1], outputRange: [52, 40] });
  const cell = navHide.interpolate({ inputRange: [0, 1], outputRange: [(W - 28 - 14) / TABS.length, (W - 148 - 14) / TABS.length] });
  const labelH = navHide.interpolate({ inputRange: [0, 1], outputRange: [15, 0] });
  const labelOp = navHide.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: "clamp" });
  // hold and drag along the bar: the pill follows your finger and you land on the tab you let go over
  const dragBar = useRef({ x0: 0, on: false, at: index });
  const cellNow = (W - 28 - 14) / TABS.length;
  const fx = (e: any) => (e.nativeEvent.touches?.[0]?.pageX ?? e.nativeEvent.changedTouches?.[0]?.pageX ?? 0) as number;
  const settle = () => Animated.timing(navPull, { toValue: 0, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  // whatever happened to the last drag, a page that has just been switched to sits straight
  useEffect(() => { const t = setTimeout(() => { if (!dragBar.current.on) settle(); }, 320); return () => clearTimeout(t); }, [index]);   // eslint-disable-line react-hooks/exhaustive-deps
  const barTouch = {
    onTouchStart: (e: any) => { dragBar.current = { x0: fx(e), on: false, at: index }; },
    onTouchMove: (e: any) => {
      const d = dragBar.current, px = fx(e);
      if (!d.on) { if (Math.abs(px - d.x0) < 10) return; d.on = true; setNavHidden(false); }
      // a bar that stays small (social) is narrower: measure along the pill as it is drawn
      const small = navIsHidden();
      const f = Math.max(0, Math.min(TABS.length - 1, (px - (small ? 80 : 20)) / (small ? (W - 148 - 14) / TABS.length : cellNow) - 0.5));
      x.setValue(f);
      // the pages lean toward the one you're over: less and less the further you go, never a hard stop, and the
      // neighbouring page is really there at the edge (it was blank before, Dec 22)
      const far = f - index, lean = Math.sign(far) * 0.16 * (1 - 1 / (1 + Math.abs(far) * 0.8));
      pagerLean(lean, Dimensions.get("window").width);
      const i = Math.round(f);
      if (i !== d.at) { d.at = i; tap(); }
    },
    onTouchEnd: () => {
      const d = dragBar.current; if (!d.on) { settle(); return; } d.on = false;
      settle(); pagerLeanEnd(d.at === index);
      if (d.at !== index) go(TABS[d.at].name);
      else Animated.timing(x, { toValue: index, duration: 220, easing: Easing.bezier(...ease.slide), useNativeDriver: false }).start();
    },
    // the phone can take a touch away mid-drag (a system swipe, a call banner); never leave the page leaning
    onTouchCancel: () => { dragBar.current.on = false; settle(); pagerLeanEnd(true); Animated.timing(x, { toValue: index, duration: 220, easing: Easing.bezier(...ease.slide), useNativeDriver: false }).start(); },
  };
  if (!W) return <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ position: "absolute", left: 0, right: 0, bottom, height: 1 }} />;
  return (
    <Animated.View {...barTouch} style={{ position: "absolute", left: side, right: side, bottom, transform: [{ translateY: navGone.interpolate({ inputRange: [0, 1], outputRange: [0, 150] }) }], flexDirection: "row", padding: 6, borderRadius: 28, backgroundColor: scheme === "dark" ? "rgba(48,39,31,0.92)" : "rgba(255,255,255,0.9)", borderWidth: 1, borderColor: c.glassLine, ...shadow.bar, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(18px) saturate(1.5)", WebkitBackdropFilter: "blur(18px) saturate(1.5)" } as object) : {}) }}>
      <Animated.View style={{ position: "absolute", left: 6, top: 6, width: cell, height: cellH, borderRadius: rad.xl, backgroundColor: c.card, ...shadow.pill, transform: [{ translateX: Animated.multiply(x, cell) }] }} />
      {TABS.map((t, i) => {
        const on = shown === i;
        return (
          <Pressable key={t.name} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: on }} onPress={() => { setNavHidden(false); go(t.name); }} style={{ flex: 1 }}>
            <Animated.View style={{ height: cellH, alignItems: "center", justifyContent: "center", gap: 1 }}>
              <View style={{ height: 24, justifyContent: "center" }}>
                {t.name === "you" && me ? <Avatar name={me.full_name} path={me.avatar_path} size={24} /> : <Icon name={t.icon} size={22} color={on ? c.tanInk : c.muted} />}
              </View>
              <Animated.View style={{ height: labelH, opacity: labelOp, overflow: "hidden" }}>
                <T size={12} weight="bold" color={on ? c.tanInk : c.muted} style={{ fontFamily: fonts.displayBold, lineHeight: 15 }}>{t.name === "campus" && town ? "local" : t.label}</T>
              </Animated.View>
              {t.name === "social" ? <Badge n={unread} style={{ position: "absolute", top: 0, left: "50%", marginLeft: 6 }} /> : null}
            </Animated.View>
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

/** On a computer the pages are picked from a strip down the left, and the page starts beside it (Jan 1). A bar along the
 *  bottom is for thumbs: on a wide window it stretched from edge to edge. Icons only, until you hover: then it opens out with their names. */
const RAIL = RAIL_W;
/** Notifications, slid out from the strip: the page stays where it was behind it. */
function BellDrawer() {
  const c = useColors(), on = useBellDrawer(), path = usePathname();
  const x = useRef(new Animated.Value(0)).current;
  const [up, setUp] = useState(false);
  useEffect(() => { bellDrawer.set(false); }, [path]);
  useEffect(() => {
    if (on) setUp(true);
    Animated.timing(x, { toValue: on ? 1 : 0, duration: on ? 190 : 130, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(({ finished }) => { if (finished && !on) setUp(false); });
    if (!on) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") bellDrawer.set(false); };
    window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc);
  }, [on, x]);
  if (!up) return null;
  return createPortal(
    <View pointerEvents="box-none" style={{ position: "fixed", top: 0, bottom: 0, left: RAIL, right: 0, zIndex: 4, overflow: "hidden" } as object}>
      <Pressable accessibilityLabel="Close notifications" onPress={() => bellDrawer.set(false)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      <Animated.View accessibilityLabel="notifications" style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: 400, backgroundColor: c.bg, borderRightWidth: 1, borderRightColor: c.div, shadowColor: fx.shadow, shadowOpacity: 0.16, shadowRadius: 26, shadowOffset: { width: 10, height: 0 }, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-420, 0] }) }] }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 18, paddingRight: 12, paddingTop: 18, paddingBottom: 8 }}>
          <T size={24} weight="display" style={{ flex: 1 }}>notifications</T>
          <Pressable accessibilityLabel="Close" onPress={() => bellDrawer.set(false)} style={(st) => ({ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: (st as { hovered?: boolean }).hovered || st.pressed ? c.soft : "transparent" })}><Icon name="close" size={16} color={c.ink} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, gap: 14 }}><YouPanel go={(to) => { bellDrawer.set(false); router.push(to as never); }} /></ScrollView>
      </Animated.View>
    </View>, document.body);
}

export function Rail({ index, go, unread, me, onTab }: { index: number; go: (name: string) => void; unread: number; me?: { full_name: string; avatar_path: string | null } | null; onTab?: (name: string) => void }) {
  useEffect(() => { railUp.set(true); return () => railUp.set(false); }, []);
  // it opens over the page with every name when you stay on it a moment; passing over it on the way somewhere doesn't
  // open it, and picking something closes it
  const notesUp = useBellDrawer(), open = useRailOpen() && !notesUp, strip = useRef<HTMLElement | null>(null);
  // listened for on the strip itself: your orgs are drawn into it by social, so React would think a pointer over them had left
  useEffect(() => {
    const el = strip.current; if (!el) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const enter = (e: PointerEvent) => { if (e.pointerType === "touch") return; clearTimeout(t); t = setTimeout(() => railOpen.set(true), 260); }, leave = () => { clearTimeout(t); railOpen.set(false); };
    el.addEventListener("pointerenter", enter); el.addEventListener("pointerleave", leave); el.addEventListener("click", leave);
    return () => { leave(); el.removeEventListener("pointerenter", enter); el.removeEventListener("pointerleave", leave); el.removeEventListener("click", leave); };
  }, []);
  const c = shaded(useColors(), "strip");
  const town = useScope() === "town";
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => { onTabPicked(setPicked); return () => onTabPicked(null); }, []);
  useEffect(() => { setPicked(null); tabNow.index = index; onTab?.(TABS[index]?.name ?? "index"); }, [index]);   // eslint-disable-line react-hooks/exhaustive-deps
  const bug = useBug();
  const shown = picked ?? index, path = usePathname(), bell = useBellCount(), notes = useBellDrawer();
  const team = useQuery({ queryKey: ["myRole"], queryFn: api.myRole, staleTime: 600_000 }).data;
  const side = (label: string, icon: IconName, to: string, n = 0, dot = false) => { const isBell = to === "/notifications", on = path === to || (isBell && notes); return (
    <Pressable accessibilityRole="link" accessibilityLabel={n ? `${label}, ${n} waiting on you` : label} onPress={() => { if (isBell && path !== to) bellDrawer.set(!notes); else if (!on) router.push(to as never); }}
      style={(st) => ({ height: 52, borderRadius: rad.md, overflow: "hidden", flexDirection: "row", alignItems: "center", backgroundColor: on || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
      <View style={{ width: 56, height: 52, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={25} color={on ? c.tanInk : c.muted} />
        {n ? <Badge n={n} style={{ position: "absolute", top: 3, right: 4 }} /> : dot ? <View style={{ position: "absolute", top: 11, right: 12, width: 10, height: 10, borderRadius: 5, backgroundColor: c.rose, borderWidth: 2, borderColor: c.bg }} /> : null}
      </View>
      <View style={{ width: 140, flexShrink: 0, paddingLeft: 8 }}><T size={16} weight="bold" color={on ? c.tanInk : c.ink}>{label}</T></View>
    </Pressable>); };
  const bugRow = (
    <Pressable accessibilityRole="button" accessibilityLabel="Report a bug or an idea" onPress={bug.show} style={(st) => ({ height: 52, borderRadius: rad.md, overflow: "hidden", flexDirection: "row", alignItems: "center", backgroundColor: (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
      <View style={{ width: 56, height: 52, alignItems: "center", justifyContent: "center" }}><Icon name="flag" size={23} color={c.muted} /></View>
      <View style={{ width: 140, flexShrink: 0, paddingLeft: 8 }}><T size={16} weight="bold">report a bug</T></View>
    </Pressable>);
  return (
    // the strip keeps its place; hovering opens it over the page with each name beside its icon
    <View style={{ width: RAIL }}>{createPortal(
    <View style={{ position: "fixed", top: 0, left: 0, bottom: 0, width: RAIL, zIndex: open ? 10001 : 5 } as object}>
      <View ref={strip as never} accessibilityRole="tablist"
        style={[{ position: "absolute", top: 0, bottom: 0, left: 0, width: open ? 242 : RAIL, paddingHorizontal: 10, paddingTop: "max(104px, 24vh)" as unknown as number, paddingBottom: 26, gap: 6, overflow: "hidden", backgroundColor: `var(--home, ${c.bg})`, borderRightWidth: 1, borderRightColor: c.div }, open ? { shadowColor: fx.shadow, shadowOpacity: 0.14, shadowRadius: 20, shadowOffset: { width: 8, height: 0 } } : null,
          { transitionProperty: "width, background-color", transitionDuration: "170ms, 220ms", transitionTimingFunction: "cubic-bezier(.2,.8,.2,1)" } as object]}>
        {/* the logo lives here on a computer, not on each page's banner */}
        <Pressable accessibilityRole="button" accessibilityLabel="rally, home" onPress={() => go("index")} style={{ position: "absolute", top: 20, left: 10, right: 10, overflow: "hidden", flexDirection: "row", alignItems: "center", height: 52 }}>
          <View style={{ width: 56, alignItems: "center" }}><Logo height={42} /></View>
          <View style={{ width: 140, flexShrink: 0, paddingLeft: 8 }}><T size={23} weight="display">rally</T></View>
        </Pressable>
        {TABS.map((t, i) => {
          const on = shown === i && !notes && path !== "/notifications" && path !== "/settings", label = t.name === "campus" && town ? "local" : t.label;
          return (
            <Fragment key={t.name}>
            {/* notifications sit with the pages, just before you; settings at the very bottom */}
            {t.name === "you" ? side("notifications", "bell", "/notifications", bell.need, !bell.need && bell.dot) : null}
            <Pressable accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => { if (notes) { bellDrawer.set(false); if (shown === i) return; } go(t.name); }}
              style={(st) => ({ height: 52, borderRadius: rad.md, overflow: "hidden", flexDirection: "row", alignItems: "center", backgroundColor: on || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
              <View style={{ width: 56, height: 52, alignItems: "center", justifyContent: "center" }}>
                {t.name === "you" && me ? <Avatar name={me.full_name} path={me.avatar_path} size={29} /> : <Icon name={t.icon} size={25} color={on ? c.tanInk : c.muted} />}
                {t.name === "social" ? <Badge n={unread} style={{ position: "absolute", top: 3, right: 4 }} /> : null}
              </View>
              <View style={{ width: 140, flexShrink: 0, paddingLeft: 8 }}><T size={16} weight="bold" color={on ? c.tanInk : c.ink}>{label}</T></View>
            </Pressable>
            </Fragment>
          );
        })}
        <View style={{ flex: 1 }} />
        {/* the rally team and campus mods: their tools sit right above settings */}
        {bugRow}
        {team ? side(team.startsWith("mod") ? "campus mod" : "admin", "shield", "/admin") : null}
        {side("settings", "gear", "/settings")}
      </View>
    </View>, document.body)}<BellDrawer />{bug.sheet}</View>
  );
}

// what the + offers (tap it again to go straight to a task, as in the prototype)
const QUICK: { label: string; icon: IconName; tint: "butter" | "soft" | "tan" | "pink"; to: string }[] = [
  { label: "check in somewhere", icon: "check", tint: "pink", to: "#checkin" },
  { label: "drop a pin", icon: "pin", tint: "butter", to: "/compose?kind=pin" },
  { label: "post a task", icon: "plus", tint: "soft", to: "/compose?kind=task" },
  { label: "post an event", icon: "cal", tint: "tan", to: "/compose?kind=event" },
];

function PostButton({ bottom, barBottom, tab }: { bottom: number; barBottom: number; tab: string }) {
  const c = useColors();
  const town = useScope() === "town";
  const [open, setOpen] = useState(false);
  // while the plane is off flying (Takeoff), the + has no duck on it; it lands back after
  // the duck on the + is the ride picked in the look settings (by the season unless set)
  const lookQ = useHomeLook();
  const ride = (lookQ.data?.ride ?? seasonRide()) as Ride | "none";
  const [flying, setFlying] = useState(false);
  const [inCat, setInCat] = useState(false);
  useEffect(() => onCampusInCat(setInCat), []);
  useEffect(() => onPosted(() => { setFlying(true); setTimeout(() => setFlying(false), 2600); }), []);
  const turn = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(turn, { toValue: open ? 1 : 0, duration: 500, easing: Easing.bezier(...ease.settle), useNativeDriver: false }).start();
    Animated.timing(fade, { toValue: open ? 1 : 0, duration: 200, useNativeDriver: false }).start();
  }, [open, turn, fade]);
  const pick = (to: string) => { setOpen(false); if (to === "#checkin") openCheckIn(); else router.push(to as never); };
  // one round button that changes with the tab instead of popping in and out: the + on home turns and fades into the
  // search on campus, and on tabs with neither it shrinks away (Dec 11)
  const mode: "plus" | "search" | null = tab === "index" ? "plus" : tab === "campus" && !(town || inCat) ? "search" : null;
  const [lastMode, setLastMode] = useState<"plus" | "search">(mode ?? "plus");
  useEffect(() => { if (mode) setLastMode(mode); }, [mode]);
  const shown = useRef(new Animated.Value(mode ? 1 : 0)).current;
  const morph = useRef(new Animated.Value(mode === "search" ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(shown, { toValue: mode ? 1 : 0, useNativeDriver: false, speed: 16, bounciness: mode ? 7 : 0 }).start();
    if (mode) Animated.timing(morph, { toValue: mode === "search" ? 1 : 0, duration: 320, easing: Easing.bezier(...ease.settle), useNativeDriver: false }).start();
  }, [mode, shown, morph]);
  const act = mode ?? lastMode;
  const wide = useWide();
  // on a computer it says what it does and stays put in the corner of the window. not over a chat's send button
  if (wide) return (
    <>
      <Takeoff />
      {tab !== "index" ? null : (
        <View style={{ position: "absolute", right: 28, bottom: 28 }}>
          <Bounce label="Post something" scale={0.96} onPress={() => (town ? openTownPost() : pick("/compose"))} style={{ height: 50, paddingLeft: 17, paddingRight: 22, borderRadius: 25, backgroundColor: town ? "#DD9645" : c.rose, flexDirection: "row", alignItems: "center", gap: 10, ...shadow.fab }}>
            <Icon name="plus" size={19} color={fx.cream} stroke={2.8} /><T size={16} weight="black" color={fx.cream}>post something</T>
          </Bounce>
          {flying || ride === "none" ? null : <View pointerEvents="none" style={{ position: "absolute", left: 16, top: -23, transform: [{ rotate: "8deg" }, { scaleX: -1 }] }}><GooseRide ride={ride} height={36} play={false} /></View>}
        </View>
      )}
    </>
  );
  return (
    <>
      <Animated.View pointerEvents={open && mode === "plus" ? "auto" : "none"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.scrimSoft, opacity: fade }}>
        <Pressable accessibilityLabel="Close" onPress={() => setOpen(false)} style={{ flex: 1 }} />
      </Animated.View>
      {open && mode === "plus" ? (
        <View style={{ position: "absolute", right: 18, bottom: bottom + 70, alignItems: "flex-end", gap: 8 }}>
          {QUICK.map((q, i) => (
            <Pop key={q.label} delay={(QUICK.length - 1 - i) * 35}>
              <Bounce onPress={() => pick(q.to)} scale={0.96} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingLeft: 10, paddingRight: 16, borderRadius: 999, backgroundColor: c.card, ...shadow.lift }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c[q.tint], alignItems: "center", justifyContent: "center" }}><Icon name={q.icon} size={15} color={c.ink} stroke={2.2} /></View>
                <T size={14} weight="bold">{q.label}</T>
              </Bounce>
            </Pop>
          ))}
          <Appear delay={150} from={6}><View style={{ marginTop: 2, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: c.glass }}><T size={11} weight="bold" color={c.muted2}>tap + to post a task</T></View></Appear>
        </View>
      ) : null}
      <Takeoff />
      <Animated.View style={{ position: "absolute", right: 18, bottom, transform: [{ translateX: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, 6] }) }, { translateY: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, bottom - barBottom + 2] }) }, { scale: navHide.interpolate({ inputRange: [0, 1], outputRange: [1, 0.793] }) }] }}>
        <Animated.View pointerEvents={mode ? "auto" : "none"} style={{ opacity: shown, transform: [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
        <Bounce label={act === "search" ? "Search campus" : "Post something"} scale={0.9}
          onPress={() => { if (act === "search") { setNavHidden(false); campusSearch(); } else if (town) openTownPost(); else pick("/compose"); }}
          onLongPress={act === "search" ? undefined : () => { setNavHidden(false); if (town) openTownPost(); else setOpen(true); }}
          style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: town ? "#DD9645" : c.rose, alignItems: "center", justifyContent: "center", ...shadow.fab, overflow: "hidden" }}>
          {/* the white search face fades in over the coral + face */}
          <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: 29, backgroundColor: c.card, borderWidth: 1, borderColor: c.glassLine, opacity: morph }} />
          <Animated.View style={{ opacity: morph.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] }), transform: [{ rotate: morph.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] }) }] }}><Icon name="plus" size={24} color={fx.cream} stroke={2.8} /></Animated.View>
          <Animated.View style={{ position: "absolute", opacity: morph.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] }), transform: [{ scale: morph.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}><Icon name="search" size={23} color={c.ink} stroke={2.4} /></Animated.View>
        </Bounce>
        </Animated.View>
        {/* the duck waits on top of the + in its plane (drawn after it, so it sits in front), facing the screen; posting is what sends it off (Takeoff) */}
        {/* it rides the button's own pop: same fade and same grow from small, about the button's centre, and it fades
            out as the + turns into search. it used to blink in at full size while the button was still growing, which
            is what cut its head off for a moment (Dec 21) */}
        {flying ? null : (
          <Animated.View pointerEvents="none" style={{ position: "absolute", left: 6, top: -21, zIndex: 2,
            opacity: Animated.multiply(Animated.multiply(shown, morph.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: "clamp" })), navHide.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: "clamp" })),
            transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }, { scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }, { rotate: "8deg" }, { scaleX: -1 }] }}>
            {ride === "none" ? null : <GooseRide ride={ride} height={36} play={false} />}
          </Animated.View>
        )}
      </Animated.View>
      {tab === "you" ? <BugButton bottom={bottom} /> : null}
    </>
  );
}

import { useIsDark } from "@/lib/theme";
import { pagerGo, statusTap, tabReset, onTabPicked } from "@/lib/nav";
const softScene = (p0: Animated.AnimatedInterpolation<number> | Animated.Value) => { const progress = p0 as Animated.Value; return softSceneOf(progress); };
// the pages are listed top to bottom on a computer, so they move up and down there; side to side on a phone
const moved = (v: Animated.AnimatedAddition | Animated.AnimatedInterpolation<number>) => [{ translateX: v }];
const softSceneOf = (progress: Animated.Value) => ({ sceneStyle: {
  opacity: progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
  transform: [{ translateX: progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-28, 0, 28] }) }],
} });
const off = Animated.subtract(1, pagerOn);
/** One page's place: in the swiped row while a swipe is on, otherwise the soft shift. */
const pagedScene = (p0: Animated.AnimatedInterpolation<number> | Animated.Value, i: number, down?: boolean) => pagedSceneOf(p0 as Animated.Value, i, down);
const pagedSceneOf = (progress: Animated.Value, i: number, down?: boolean) => ({ sceneStyle: {
  // each page is its own layer on the web, so sliding the row moves pictures the browser already has instead of
  // repainting whole pages each frame (the slide between pages was choppy, Dec 22)
  ...(Platform.OS === "web" ? ({ willChange: "transform", backfaceVisibility: "hidden" } as object) : null),
  opacity: Animated.add(progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }), pagerOn).interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }),
  // a computer: the pages don't travel at all. sliding a whole window either way was confusing (up and down didn't match
  // anything you'd done, sideways didn't match the strip), so the one you picked just fades in
  transform: down ? [] : moved(Animated.add(
    Animated.multiply(pagerOn, Animated.multiply(Animated.subtract(i, pagerPos), pagerW)),
    Animated.multiply(off, progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-28, 0, 28] })),
  )),
} });
// On the website, "/" is also the front page. Signed out (and in the prebuilt page every visitor and search engine gets
// first), it's the front page; signed in, the app takes over right after the first draw, under the logo cover.
const hasSession = () => { try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)); } catch { return false; } };
export default function TabsLayout() {
  const [client, setClient] = useState(Platform.OS !== "web");
  useEffect(() => { setClient(true); }, []);
  if (Platform.OS === "web" && (!client || !hasSession())) return <FrontPage />;
  return <AppTabs />;
}
function FrontPage() {
  return <><SiteHead /><SiteHome /></>;
}
function AppTabs() {
  const community = useCommunityMode();
  // an admin switched over to the town community: it takes over the whole app until they switch back
  if (community) return <CommunityApp />;
  return <SchoolTabs />;
}
function SchoolTabs() {
  const c = useColors();
  // friends are who you tap most: have their profiles ready so they open without a wait
  const friendsQ = useFriends();
  useWarmProfiles((friendsQ.data ?? []).slice(0, 60).map((f) => f.id));
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const me = useMe();
  useCampus();   // points "near campus" and the maps at this school as soon as it is known
  const threads = useThreads();
  const [tabName, setTabName] = useState("index");
  // the chats need the room: on social the page bar stays the small pill, also while a chat is open over it
  useEffect(() => { setNavPinned(tabName === "social"); }, [tabName]);
  // the number on social counts conversations with people: a friend or a group chat you're in. busy org channels,
  // your class and your dorm show as unread inside social, but don't light the tab up all day.
  // plus anyone who @mentioned you in an org or anywhere else; ordinary org chatter never adds to it
  const notes = useNotifications();
  const mentions = ((notes.data ?? []) as any[]).filter((n) => n.kind === "mention" && !n.read_at).length;
  const unread = (threads.data ?? []).filter((t) => t.unread && !!t.last && (t.kind === "dm" || t.kind === "group") && !t.org_id && !t.home_id && !t.request).length + mentions;
  // the + rides above the live task bar when one is showing
  const active = useActiveTasks();
  // warm the pages you're most likely to open next (your orgs), so tapping one doesn't start with a loading screen
  const qcWarm = useQueryClient();
  const myOrgsWarm = useMyOrgs();
  useQuery({ queryKey: ["orgShorts"], staleTime: 3600_000, queryFn: async () => { const l = await api.orgShorts(); setShorts(l); return l; } });
  useEffect(() => {
    const t = setTimeout(() => { for (const m of ((myOrgsWarm.data ?? []) as any[]).slice(0, 8)) qcWarm.prefetchQuery({ queryKey: ["org", m.org.id], queryFn: () => api.org(m.org.id), staleTime: 5 * 60_000 }); }, 1500);
    return () => clearTimeout(t);
  }, [myOrgsWarm.data, qcWarm]);
  // a linked phone calendar follows what you've saved, and your busy times are refreshed once per open
  const weekSync = useMyWeek();
  useEffect(() => { if (weekSync.data) syncOut(weekSync.data as api.WeekItem[]).catch(() => {}); }, [weekSync.data]);
  useEffect(() => { if (me.data?.id) calendarLinked().then((on) => { if (on) return importBusy(); }).catch(() => {}); }, [me.data?.id]);
  const liveBar = !!me.data && (active.data ?? []).some((x) => x.status !== "open");
  return (
    <View style={{ flex: 1 }}>
      {me.data?.suspended_at ? (
        <View style={{ paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 16, backgroundColor: c.pink }}>
          <T size={13} weight="black" color={c.pinkInk} center>your account is paused · you can look around but not post</T>
          <T size={12} color={c.pinkInk} center onPress={() => router.push("/support")}>contact support</T>
        </View>
      ) : null}
      <NotifyPromptHost />
      <FriendPicsLoader />
      {/* a feature just unlocked at your school: the full-screen moment, once */}
      <UnlockHost />
      <TownPostHost />
      <CommentsHost />
      <TaskPreviewHost />
      <Tabs
        {...({ detachInactiveScreens: false } as object)}
        screenOptions={{
          headerShown: false,
          tabBarPosition: wide ? "left" : "bottom",
          // every tab is drawn up front on the page colour, so the first visit doesn't flash white
          lazy: false,
          // on a computer each tab keeps to the same centred column
          sceneStyle: { backgroundColor: c.bg, ...column(wide) },
          // switching tabs slides the pages across, in the direction of the tab you picked
          // a short, soft shift toward the tab you picked, not a full-width swoosh
          transitionSpec: { animation: "timing", config: { duration: wide ? 120 : 220, easing: Easing.out(Easing.cubic) } },
          // a tapped tab arrives with a short soft shift
          sceneStyleInterpolator: ({ current }) => softScene(current.progress),
        }}
        tabBar={({ state, navigateToTab }) => { const goTab = (n: string) => { const r = state.routes.find((x) => x.name === n); if (r) navigateToTab(r.key); }; const go = (n: string) => { if (wide && router.canDismiss?.()) router.dismissAll(); const to = state.routes.findIndex((r) => r.name === n); if (to === state.index) { tabReset(); return; } if (to < 0) { goTab(n); return; } if (wide) { goTab(n); return; } pagerGo(to, Dimensions.get("window").width, () => goTab(n)); }; return wide ? <Rail onTab={setTabName} index={state.index} go={go} unread={unread} me={me.data} /> : <Bar onTab={setTabName} index={state.index} go={go} unread={unread} me={me.data} bottom={Math.max(insets.bottom - 16, 12)} />; }}
      >
        {/* while you swipe, each page sits at its place in the row (see pagerPos) and the whole row follows your finger */}
        {TABS.map((t, i) => <Tabs.Screen key={t.name} name={t.name} options={{ sceneStyleInterpolator: ({ current }) => pagedScene(current.progress, i, wide), /* social (a list with the chat beside it) and home (panels beside the feed) get the whole window */ ...(wide && (t.name === "social" || t.name === "index" || t.name === "campus") ? { sceneStyle: { backgroundColor: c.bg } } : null) }} />)}
      </Tabs>
      {/* a friend's invite comes up as its own card wherever you are in the tabs, once */}
      {wide && (tabName === "social" || tabName === "index") ? null : <InvitePrompt />}
      <Pressable accessibilityLabel="Scroll to top" onPress={statusTap} style={{ position: "absolute", top: 0, left: 0, right: 0, height: Math.max(insets.top, 24), zIndex: 40 }} />
      <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, ...(wide ? { left: RAIL } : null), transform: [{ translateY: navGone.interpolate({ inputRange: [0, 1], outputRange: [0, 260] }) }] }}>
        {/* the task you're on sits on the left, level with the + on the right, and tucks down with it */}
        <LiveTaskBar show={tabName === "index" || tabName === "campus"} barBottom={Math.max(insets.bottom - 16, 12)} bottom={Math.max(insets.bottom - 16, 12) + 86} />
        <PostButton tab={tabName} barBottom={Math.max(insets.bottom - 16, 12)} bottom={Math.max(insets.bottom - 16, 12) + 86} />
      </Animated.View>
    </View>
  );
}

/** Loads your own pictures for friends once the tabs are up (you're signed in by then). Draws nothing. */
function FriendPicsLoader() {
  useEffect(() => { loadFriendPics(); }, []);
  return null;
}
