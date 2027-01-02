// The strip down the left of social, like Discord's server list: messages, your class, home, then your orgs.
// Every item squishes when pressed and the little bar on its left grows into place when it's chosen.
// Hold an org: it lifts. Let go and a small menu opens beside it; drag instead and it moves to a new place in the list.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Modal, Platform, Pressable, Share, View, useWindowDimensions } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, T } from "@/components/ui";
import * as api from "@/lib/api";
import { tap, thump } from "@/lib/haptics";
import { WIDE_FROM } from "@/lib/wide";
import { useColors, rad, fx } from "@/lib/theme";

/** On a computer your orgs sit under the pages on the strip: small, in a row each, with the name there to read when the
 *  strip is open. Bigger tiles there competed with the pages. */
export const SlimRail = createContext(false);
const SMALL = 44;
function Tile({ children, name, mark }: { children: ReactNode; name: string; mark?: ReactNode }) {
  if (!useContext(SlimRail)) return <>{children}{mark}</>;
  return <><View style={{ width: SMALL, height: SMALL, flexShrink: 0 }}><View style={{ width: 50, height: 50, transform: [{ scale: SMALL / 50 }], transformOrigin: "0 0" } as object}>{children}</View>{mark}</View><View style={{ width: 150, flexShrink: 0, paddingLeft: 12 }}><T size={14.5} weight="semi" asis lines={1}>{name}</T></View></>;
}
const slimRow = { width: "100%", height: 52, flexShrink: 0, flexDirection: "row", alignItems: "center", paddingLeft: 6, borderRadius: rad.sm } as const;
const STEP = 58;
/** every tile on the strip has the same corner: spaces, orgs, messages and the + */
export const CORNER = 14;
/** a hair smaller on a computer, all of it together. a drag is measured in the rail's own size */
export const RAIL_ZOOM = 0.94;
const shrunk = () => (Platform.OS === "web" && typeof window !== "undefined" && window.innerWidth >= WIDE_FROM ? RAIL_ZOOM : 1);
// no grey tap square, text selection or picture callout while holding an icon on a phone
const NO_TAP = (Platform.OS === "web" ? { WebkitTapHighlightColor: "transparent", WebkitTouchCallout: "none", userSelect: "none", outlineStyle: "none" } : {}) as object;   // one item (50) and the gap (8)
const native = Platform.OS !== "web";
/** A very faint, soft shadow under every tile on the rail, just enough to lift it off the strip. */
export const RAIL_SHADOW = { shadowColor: fx.shadow, shadowOpacity: 0.07, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } } as const;

/** The bar on the left edge: tall for where you are, a dot for unread, nothing otherwise. */
function Pill({ on }: { on: boolean; dot?: boolean }) {
  const c = useColors();
  const h = useRef(new Animated.Value(on ? 44 : 0)).current;
  useEffect(() => { Animated.spring(h, { toValue: on ? 44 : 0, useNativeDriver: false, speed: 18, bounciness: 6 }).start(); }, [on, h]);
  return <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, top: 25, width: 3.5, height: h, transform: [{ translateY: Animated.multiply(h, -0.5) }], borderTopRightRadius: 3, borderBottomRightRadius: 3, backgroundColor: c.ink }} />;
}

function Count({ n, dot }: { n: number; dot?: boolean }) {
  const c = useColors();
  // the dot keeps its small size, but sits where the + on the incoming class sits (same middle) with the same ring
  if (!n && dot) return <View style={{ position: "absolute", right: -2, bottom: -2, width: 14, height: 14, borderRadius: 7, backgroundColor: c.alert, borderWidth: 2, borderColor: c.warm }} />;
  if (!n) return null;
  return <View style={{ position: "absolute", right: -3, bottom: -3, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: c.alert, borderWidth: 2, borderColor: c.warm, alignItems: "center", justifyContent: "center", paddingHorizontal: 2 }}><T size={8.5} weight="black" color={fx.white} style={{ lineHeight: 10 }}>{n > 9 ? "9+" : n}</T></View>;
}

/** An event on now (filled) or starting within the hour (outlined): a small calendar on the org's corner. */
function LiveMark({ now }: { now: boolean }) {
  const c = useColors();
  return (
    <View accessibilityLabel={now ? "Event happening now" : "Event starting soon"} style={{ position: "absolute", right: -5, top: -5, width: 20, height: 20, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: c.warm, backgroundColor: now ? c.rose : c.bg }}>
      <Icon name="cal" size={10} color={now ? fx.cream : c.roseInk} stroke={2.6} />
    </View>
  );
}

/** One plain item (messages, class, home). */
export function RailItem({ on, n, onPress, onHold, label, children, round }: { on: boolean; n: number; onPress: () => void; onHold?: () => void; label: string; children: ReactNode; round?: boolean }) {
  const slim = useContext(SlimRail), c = useColors();
  const s = useRef(new Animated.Value(1)).current;
  const to = (v: number, b = 0) => Animated.spring(s, { toValue: v, useNativeDriver: native, speed: 40, bounciness: b }).start();
  // a tap can arrive as the touch ending or as the press after it; either opens it, once
  const t = useRef({ x: 0, y: 0, at: 0, far: false, held: false, last: 0 });
  const pt = (e: any) => { const q = e.nativeEvent.touches?.[0] ?? e.nativeEvent.changedTouches?.[0] ?? e.nativeEvent; return { x: (q?.pageX ?? 0) as number, y: (q?.pageY ?? 0) as number }; };
  const fire = () => { const now = Date.now(); if (now - t.current.last < 700) return; t.current.last = now; tap(); onPress(); };
  return (
    // the squish starts the instant a finger lands (touch), not when the press is recognized
    <Pressable accessibilityLabel={label} accessibilityState={{ selected: on }}
      onTouchStart={(e) => { const q = pt(e); t.current = { ...t.current, x: q.x, y: q.y, at: Date.now(), far: false, held: false }; to(0.86); }}
      onTouchMove={(e) => { const q = pt(e); if (Math.abs(q.x - t.current.x) > 10 || Math.abs(q.y - t.current.y) > 10) t.current.far = true; }}
      onTouchEnd={() => { to(1, 14); if (!t.current.far && !t.current.held && Date.now() - t.current.at < 310) fire(); }}
      onTouchCancel={() => to(1)} onPressIn={() => to(0.86)} onPressOut={() => to(1, 14)} onPress={() => { if (t.current.held) return; fire(); }}
      onLongPress={onHold ? () => { t.current.held = true; thump(); onHold(); } : undefined} delayLongPress={200} style={(st) => [slim ? { ...slimRow, backgroundColor: on || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" } : { width: 64, height: 50, alignItems: "center", justifyContent: "center" }, NO_TAP]}>
      {slim ? null : <Pill on={on} dot={!!n} />}
      <Animated.View style={slim ? { flexDirection: "row", alignItems: "center" } : { width: 50, height: 50, transform: [{ scale: s }] }}>
        <Tile name={/^(Messages|Your|Where|Add|Class)\b/.test(label) ? label.toLowerCase() : label} mark={<Count n={n} />}><View style={{ width: 50, height: 50, borderRadius: round ? 25 : CORNER, ...RAIL_SHADOW }}>{children}</View></Tile>
      </Animated.View>
    </Pressable>
  );
}

type O = { id: string; name: string; logo_path: string | null; color: string };
const KEY = "rally.orgOrder";

/** Your orgs in the order you've put them in (new ones go to the end). */
export function useOrgOrder<T extends { org: O }>(list: T[]): [T[], (ids: string[]) => void] {
  const [order, setOrder] = useState<string[]>([]);
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => { if (v) setOrder(JSON.parse(v)); }).catch(() => {}); }, []);
  const save = (ids: string[]) => { setOrder(ids); AsyncStorage.setItem(KEY, JSON.stringify(ids)).catch(() => {}); };
  const at = (id: string) => { const i = order.indexOf(id); return i < 0 ? 1e6 : i; };
  const sorted = list.map((m, i) => ({ m, i })).sort((a, b) => at(a.m.org.id) - at(b.m.org.id) || a.i - b.i).map((x) => x.m);
  return [sorted, save];
}

export function RailOrgs({ orgs, active, unread, dot, onOpen, onLock, onOrder, onRead, refCode, live }: {
  /** an event of theirs is on now ("now") or starts within the hour ("soon") */
  live?: (id: string) => "now" | "soon" | null;
  orgs: O[];
  active: string | null;
  /** the number on an org: only @mentions of you */
  unread: (id: string) => number;
  /** the little bar: something new since you last opened it */
  dot: (id: string) => boolean;
  onOpen: (id: string) => void;
  /** the strip mustn't scroll while an org is being held */
  onLock: (on: boolean) => void;
  onOrder: (ids: string[]) => void;
  onRead: (id: string) => void;
  refCode?: string | null;
}) {
  const [lifted, setLifted] = useState<string | null>(null);
  const [target, setTarget] = useState(-1);
  const dragY = useRef(new Animated.Value(0)).current;
  const [menu, setMenu] = useState<{ org: O; x: number; y: number; h: number } | null>(null);
  // the org whose menu is showing, kept while it closes, so its rows go away all together with it
  const lastMenu = useRef<typeof menu>(null); if (menu) lastMenu.current = menu;
  const from = lifted ? orgs.findIndex((o) => o.id === lifted) : -1;
  const shiftOf = (i: number) => {
    if (from < 0 || target < 0 || i === from) return 0;
    if (from < target && i > from && i <= target) return -STEP;
    if (from > target && i < from && i >= target) return STEP;
    return 0;
  };
  const lift = useRef(0);
  const [epoch, setEpoch] = useState(0);
  // letting go: the org glides into its new slot first, and only then does the list take the new order, in the
  // same frame that the org and its neighbours drop their offsets. nothing jumps, then jumps back.
  const drop = (moved: boolean) => {
    const ids = orgs.map((o) => o.id);
    const reorder = moved && from >= 0 && target >= 0 && target !== from;
    if (reorder) { const [x] = ids.splice(from, 1); ids.splice(target, 0, x); }
    const mine = ++lift.current;   // an org picked up again before this settles keeps its lift
    Animated.spring(dragY, { toValue: reorder ? (target - from) * STEP : 0, useNativeDriver: false, speed: 30, bounciness: 0, overshootClamping: true }).start(() => {
      if (lift.current !== mine) return;
      if (reorder) { onOrder(ids); tap(); }
      setLifted(null); setTarget(-1); setEpoch((n) => n + 1);
    });
    onLock(false);
  };
  return (
    <>
      {orgs.map((o, i) => (
        <OrgItem key={o.id} org={o} sub={!!(o as { parent_id?: string | null }).parent_id && i > 0 && orgs[i - 1] && ((o as { parent_id?: string | null }).parent_id === orgs[i - 1].id || (o as { parent_id?: string | null }).parent_id === (orgs[i - 1] as { parent_id?: string | null }).parent_id)} on={active === o.id} n={unread(o.id)} dot={dot(o.id)} live={live?.(o.id) ?? null} shift={shiftOf(i)} lifted={lifted === o.id} dragY={dragY} epoch={epoch}
          onOpen={() => onOpen(o.id)}
          onHold={() => { lift.current++; dragY.stopAnimation(); dragY.setValue(0); setLifted(o.id); setTarget(i); onLock(true); }}
          onDrag={(dy) => { dragY.setValue(dy); const t = Math.max(0, Math.min(orgs.length - 1, i + Math.round(dy / STEP))); if (t !== target) { setTarget(t); tap(); } }}
          onDrop={drop}
          onMenu={(r) => { drop(false); setMenu({ org: o, ...r }); }}
          onMenuClose={() => setMenu(null)} />
      ))}
      <OrgMenu menu={menu} n={lastMenu.current ? unread(lastMenu.current.org.id) : 0} fresh={lastMenu.current ? dot(lastMenu.current.org.id) : false} onClose={() => { setMenu(null); drop(false); }} onOpen={onOpen} onRead={onRead} refCode={refCode}
        onTop={(id) => { onOrder([id, ...orgs.map((x) => x.id).filter((x) => x !== id)]); }} />
    </>
  );
}

function OrgItem({ org, sub, on, n, dot, live, shift, lifted, dragY, epoch, onOpen, onHold, onDrag, onDrop, onMenu, onMenuClose }: {
  org: O; /** a committee sitting under its parent: joined to the tile above by a short line */ sub?: boolean; on: boolean; n: number; dot: boolean; live: "now" | "soon" | null; shift: number; lifted: boolean; dragY: Animated.Value; epoch: number;
  onOpen: () => void; onHold: () => void; onDrag: (dy: number) => void; onDrop: (moved: boolean) => void; onMenu: (r: { x: number; y: number; h: number }) => void; onMenuClose: () => void;
}) {
  const c = useColors(), slim = useContext(SlimRail);
  const box = useRef<import("react").ComponentRef<typeof View>>(null);
  const s = useRef(new Animated.Value(1)).current;
  const sh = useRef(new Animated.Value(0)).current;
  // picked up to move, the org looks exactly as it did. it just follows the finger
  useEffect(() => { Animated.spring(sh, { toValue: shift, useNativeDriver: false, speed: 26, bounciness: 4 }).start(); }, [shift, sh]);
  // a drop just landed and the list is in its new order: everyone is already where they belong, so offsets go to
  // zero before the frame is painted rather than springing back
  useLayoutEffect(() => { if (epoch) { sh.stopAnimation(); sh.setValue(0); dragY.setValue(0); } }, [epoch]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { Animated.spring(s, { toValue: 1, useNativeDriver: false, speed: 30, bounciness: 10 }).start(); }, [lifted, s]);
  // hold: the org lifts (you can drag it to move it); keep holding still a moment longer and its menu opens right
  // there, under your finger, without having to let go. moving after that closes the menu and carries on the drag.
  const g = useRef({ y0: 0, x0: 0, timer: 0 as any, menuTimer: 0 as any, held: false, moved: false, touch: false, used: false, menu: false, far: false, dragging: false });
  const py = (e: any) => ((e.nativeEvent.touches?.[0]?.pageY ?? e.nativeEvent.changedTouches?.[0]?.pageY ?? e.nativeEvent.pageY ?? 0) as number) / shrunk();
  const px = (e: any) => (e.nativeEvent.touches?.[0]?.pageX ?? e.nativeEvent.changedTouches?.[0]?.pageX ?? e.nativeEvent.pageX ?? 0) as number;
  const where = () => box.current?.measureInWindow((x, y, w, h) => onMenu({ x: x + w, y, h }));
  const reset = () => { clearTimeout(g.current.timer); clearTimeout(g.current.menuTimer); g.current.held = false; g.current.moved = false; };
  // a tap opens the org. it can arrive as the touch ending or as the press that follows (some phones drop one
  // or the other when a finger wobbles), so both lead here and the second within a moment is ignored
  const opened = useRef(0);
  // a mouse just drags it. a press that never moved is still a click
  const mouse = (e: { nativeEvent?: PointerEvent }) => {
    const ev = e.nativeEvent; if (!ev || ev.pointerType !== "mouse" || ev.button) return; const y0 = ev.clientY, k = shrunk(); let on = false;
    const move = (m: PointerEvent) => { const dy = (m.clientY - y0) / k; if (!on) { if (Math.abs(dy) < 6) return; on = true; g.current.used = true; g.current.dragging = true; document.body.style.cursor = "grabbing"; onHold(); } m.preventDefault(); dragTo.current(dy); };
    const still = (d: Event) => d.preventDefault(), up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); window.removeEventListener("dragstart", still); document.body.style.cursor = ""; if (on) { dropIt.current(true); setTimeout(() => { g.current.used = false; g.current.dragging = false; }, 60); } };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up); window.addEventListener("dragstart", still);
  };
  const dragTo = useRef(onDrag), dropIt = useRef(onDrop); dragTo.current = onDrag; dropIt.current = onDrop;
  const fire = () => { const now = Date.now(); if (now - opened.current < 700) return; opened.current = now; tap(); onOpen(); };
  return (
    <Animated.View style={{ zIndex: lifted ? 10 : 0, transform: [{ translateY: lifted ? dragY : sh }] }}
      onTouchStart={(e) => {
        g.current = { y0: py(e), x0: px(e), timer: 0, menuTimer: 0, held: false, moved: false, touch: true, used: false, menu: false, far: false, dragging: false };
        Animated.spring(s, { toValue: 0.9, useNativeDriver: false, speed: 40, bounciness: 0 }).start();
        g.current.timer = setTimeout(() => {
          g.current.held = true; g.current.used = true; tap(); onHold();
          g.current.menuTimer = setTimeout(() => { if (!g.current.moved && g.current.held) { g.current.menu = true; where(); } }, 230);
        }, 320);
      }}
      onTouchMove={(e) => {
        const dy = py(e) - g.current.y0;
        if (Math.abs(dy) > 10 || Math.abs(px(e) - g.current.x0) > 10) g.current.far = true;
        if (!g.current.held) { if (Math.abs(dy) > 8) { clearTimeout(g.current.timer); Animated.spring(s, { toValue: 1, useNativeDriver: false, speed: 40, bounciness: 8 }).start(); } return; }
        // held: this finger is moving the org, not the page or the card behind it
        e.stopPropagation();
        if (Math.abs(dy) > 6 && !g.current.moved) {
          g.current.moved = true; clearTimeout(g.current.menuTimer);
          // the menu had opened: the finger is moving the org after all, so close it and pick the org back up
          if (g.current.menu) { g.current.menu = false; onMenuClose(); onHold(); }
        }
        if (g.current.moved) onDrag(dy);
      }}
      onTouchEnd={(e) => {
        const { held, moved, menu, far } = g.current; reset();
        // held: no tap follows from this finger (lifting it over the menu's backdrop would otherwise close the menu)
        if (held) { e.stopPropagation(); (e).preventDefault?.(); if (moved) onDrop(true); else if (!menu) where(); }
        else {
          Animated.spring(s, { toValue: 1, useNativeDriver: false, speed: 40, bounciness: 12 }).start();
          // a plain tap opens the org from here: the press shrinks the icon, and a finger lifting near its edge
          // would land outside it and the tap would be lost
          if (!far) fire();
        }
      }}
      onTouchCancel={() => { const { held } = g.current; reset(); if (held) onDrop(false); else s.setValue(1); }}>
      {sub && !lifted && !slim ? <View pointerEvents="none" style={{ position: "absolute", top: -9, alignSelf: "center", left: "50%", marginLeft: -1, width: 2, height: 10, borderRadius: 1, backgroundColor: "rgba(78,68,64,0.22)" }} /> : null}
      <Pressable ref={box} accessibilityLabel={org.name} accessibilityHint="hold for options, or hold and drag to move" accessibilityState={{ selected: on }}
        onPress={() => { if (g.current.used) return; fire(); }}
        // a mouse (no touch): holding the button opens the menu
        onLongPress={() => { if (!g.current.touch && !g.current.dragging) where(); }}
        {...({ onPointerDown: mouse } as object)}
        onHoverIn={() => { g.current.touch = false; }}
        style={(st) => [slim ? { ...slimRow, backgroundColor: on || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" } : { width: 64, height: 50, alignItems: "center", justifyContent: "center" }, NO_TAP]}>
        {lifted || slim ? null : <Pill on={on} dot={dot || !!n} />}
        <Animated.View style={slim ? { flexDirection: "row", alignItems: "center" } : { width: 50, height: 50, transform: [{ scale: s }] }}>
          <Tile name={org.name} mark={<Count n={n} dot={dot} />}>
          {/* a rounded square, the way orgs look everywhere else in rally (people are the round ones) */}
          <View style={{ width: 50, height: 50, borderRadius: CORNER, backgroundColor: c.warm, ...RAIL_SHADOW }}>
            <View style={{ width: 50, height: 50, borderRadius: CORNER, overflow: "hidden" }}><Avatar name={org.name} path={org.logo_path} id={org.id} size={50} bg={org.color} square /></View>
          </View>
          {/* an event on now, or starting within the hour: a little calendar at the top corner */}
          {live ? <LiveMark now={live === "now"} /> : null}
          </Tile>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/** The little menu that opens beside a held org. */
function OrgMenu({ menu, n, fresh, onClose, onOpen, onRead, onTop, refCode }: { menu: { org: O; x: number; y: number; h: number } | null; n: number; fresh: boolean; onClose: () => void; onOpen: (id: string) => void; onRead: (id: string) => void; onTop: (id: string) => void; refCode?: string | null }) {
  const c = useColors();
  const { height: H } = useWindowDimensions();
  const up = useRef(new Animated.Value(0)).current;
  const [kept, setKept] = useState(menu);
  const pressedIn = useRef(false);
  useEffect(() => {
    if (menu) { pressedIn.current = false; setKept(menu); up.setValue(0); Animated.spring(up, { toValue: 1, useNativeDriver: false, speed: 22, bounciness: 7 }).start(); }
    else Animated.timing(up, { toValue: 0, duration: 140, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => setKept(null));
  }, [menu, up]);
  if (!kept) return null;
  const o = kept.org;
  const items: [string, IconName, () => void][] = [
    ["open the org page", "layers", () => router.push(`/org/${o.id}`)],
    ...(n || fresh ? [["mark as read", "check", () => onRead(o.id)] as [string, IconName, () => void]] : []),
    ["invite people", "addfriend", () => { Share.share({ message: `join ${o.name} on rally · ${api.shareLink("o", o, refCode ?? undefined)}` }).catch(() => {}); }],
    ["move to the top", "expand", () => onTop(o.id)],
  ];
  const MENU_H = 50 + items.length * 44;
  const top = Math.max(12, Math.min(kept.y - 6, H - MENU_H - 24));
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      {/* closes on a fresh tap only: lifting the finger that opened the menu lands a tap here too, which mustn't count */}
      <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(20,14,10,0.18)", opacity: up }}><Pressable accessibilityLabel="Close" onPressIn={() => { pressedIn.current = true; }} onPress={() => { if (pressedIn.current) onClose(); pressedIn.current = false; }}
        // a finger landing anywhere off the menu (the org's own icon included) and lifting closes it, whether or not the press comes through
        onTouchStart={() => { pressedIn.current = true; }} onTouchEnd={() => { if (pressedIn.current) { pressedIn.current = false; onClose(); } }} style={{ flex: 1 }} /></Animated.View>
      <Animated.View style={{ position: "absolute", left: kept.x + 6, top, width: 226, borderRadius: rad.lg, backgroundColor: c.card, paddingVertical: 6, shadowColor: fx.shadow, shadowOpacity: 0.22, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, opacity: up, transform: [{ translateX: up.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }, { scale: up.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }}>
        <Pressable onPress={() => { onClose(); onOpen(o.id); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: c.div, marginBottom: 4 }}>
          <Avatar name={o.name} path={o.logo_path} id={o.id} size={26} bg={o.color} square />
          <T size={14} weight="bold" asis lines={1} style={{ flex: 1, minWidth: 0 }}>{o.name}</T>
        </Pressable>
        {items.map(([label, icon, run]) => (
          <Pressable key={label} onPress={() => { onClose(); setTimeout(run, 80); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 44, paddingHorizontal: 14, backgroundColor: pressed ? c.press : "transparent" })}>
            <Icon name={icon} size={16} color={c.ink} />
            <T size={14.5} weight="bold">{label}</T>
          </Pressable>
        ))}
      </Animated.View>
    </Modal>
  );
}
