// The page editor's tools. On a computer they're a column of shelves like Canva's (templates, style, text, photos…), each
// opening beside itself; on a phone the same shelves are one list. Also the looks: templates, and everything about one
// that can be changed after it's picked.
import { isDark } from "@/lib/isDark";
import { scrollBox } from "@/lib/scrollDom";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDragDown } from "./gestures";
import { tap } from "@/lib/haptics";
import { alignOf, CoverName, CoverPhoto } from "./Cover";
import { Icon, type IconName } from "./Icon";
import { BlockArt } from "./BlockArt";
import { FxPicker } from "./PhotoFx";
import { PickWord, Row, Segmented, T, Toggle, Sheet } from "./ui";
import { useFace } from "./Vibe";
import type { BlockKind, OrgPage, PageSection } from "@/lib/api";
import { BLOCKS, BOOK_BLOCKS, metaOf } from "@/lib/orgBlocks";
import { LogoCtx, logoStyle } from "@/lib/logoColors";
import { publicUrl } from "@/lib/supabase";
import { ColorWell } from "@/components/ColorWell";
import { fonts, LetterCtx, rad, shadow, useColors } from "@/lib/theme";
import { backOf, BACKS, BODY_FONTS, contrast, EDGES, fitName, fromColor, GROUNDS, PICKS, themeOf, offPhoto, TITLE_FONTS, toneOf, VIBE_GROUPS, VIBE_KEYS, vibeKey, vibeOf, VIBES, type Mood, type PageStyle, type VibeKey, mix, readOn, vibesFor} from "@/lib/vibes";
import { PageTabs } from "@/components/ui";
import { useWide } from "@/lib/wide";
import { Slide } from "@/components/SidePanel";
import { bareTop, type ButtonLook, type Tone } from "@/lib/vibes";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
export type Shelf = "text" | "photos" | "links" | "events" | "people" | "extras";
/** four things, the same on a phone and a computer: what's on the page, its top, how it looks, and adding to it */
export type Tool = "content" | "style" | "add" | "settings";
const SHELVES: { key: Shelf; icon: IconName; label: string; kinds: BlockKind[] }[] = [
  { key: "text", icon: "type", label: "text", kinds: ["text", "faq", "quotes", "stats", "now"] },
  { key: "photos", icon: "camera", label: "photos", kinds: ["photos", "video", "past"] },
  { key: "links", icon: "link", label: "links", kinds: ["buttons", "socials", "listen"] },
  { key: "events", icon: "cal", label: "events", kinds: ["events", "shows", "hours", "meetings", "dates", "prices", "trips", "countdown", "apply"] },
  { key: "people", icon: "people", label: "people", kinds: ["team", "subteams", "join", "reviews", "sponsors"] },
  { key: "extras", icon: "box", label: "extras", kinds: ["pages", "timeline", "plans", "goal", "official", "played", "goodfor"] },
];
export const PHOTO_LAYOUTS: [NonNullable<PageSection["layout"]>, string, [number, number, number, number, number?][]][] = [
  ["mess", "collage", [[6, 4, 88, 44], [6, 54, 50, 42], [60, 54, 34, 42]]], ["full", "edge to edge", [[0, 0, 100, 58], [0, 60, 100, 40]]], ["strip", "film strip", [[-8, 18, 34, 64], [29, 18, 42, 64], [74, 18, 34, 64]]],
  ["tall", "uncropped", [[4, 0, 44, 46], [4, 50, 44, 50], [52, 0, 44, 66], [52, 70, 44, 30]]], ["carousel", "one at a time", [[4, 8, 78, 84], [86, 8, 30, 84]]], ["two", "two across", [[6, 14, 42, 72], [52, 14, 42, 72]]], ["grid", "three across", [[4, 24, 29, 52], [36, 24, 29, 52], [68, 24, 29, 52]]],
  ["steps", "on display", [[10, 14, 24, 34], [40, 4, 24, 34], [70, 18, 22, 32], [4, 56, 28, 36], [37, 48, 28, 40], [70, 58, 26, 36]]],
];
/** a layout drawn as itself */
export function LayoutArt({ k, on, height = 42 }: { k: string; on?: boolean; height?: number }) {
  const c = useColors(), boxes = PHOTO_LAYOUTS.find((x) => x[0] === k)?.[2] ?? [];
  return <View style={{ height, width: "100%", overflow: "hidden" }}>{boxes.map(([l, t, w, h, r], n) => <View key={n} style={{ position: "absolute", left: `${l}%`, top: `${t}%`, width: `${w}%`, height: `${h}%`, borderRadius: 3, borderWidth: 1, borderColor: c.card, backgroundColor: on ? c.ink : c.grey1, transform: r ? [{ rotate: `${r}deg` }] : undefined }} />)}</View>;
}

type Pick = (k: BlockKind, more?: Partial<PageSection>) => void;
/** pointing at a tile shows on the page where it would land; dragging one puts it wherever you let go */
export const AimCtx = createContext<{ hover: (on: boolean) => void; grab: (e: unknown, name: string, drop: () => void) => void } | null>(null);
const useAim = (name: string, go: () => void) => { const aim = useContext(AimCtx); return (aim ? { onHoverIn: () => aim.hover(true), onHoverOut: () => aim.hover(false), onPointerDown: (e: unknown) => aim.grab(e, name, go) } : {}) as object; };
const fitsOn = (book: boolean) => (k: BlockKind) => !BLOCKS[k].legacy && (book ? BOOK_BLOCKS.includes(k) : !BLOCKS[k].book);
const hoverOf = (st: unknown) => !!(st as { hovered?: boolean }).hovered;
/** one thing you can add: a small drawing of it, and its name. they're all this */
type Card = { key: string; name: string; find: string; art: ReactNode; go: () => void; taken?: boolean };
function Tile({ name, find, art, go, taken }: Card) {
  const c = useColors(), aim = useAim(name, go), wide = useWide();
  return (
    <Pressable {...(taken ? {} : aim)} accessibilityLabel={`${name}: ${find}${taken ? ", already on this page" : ""}`} accessibilityState={{ disabled: !!taken }} disabled={taken} onPress={go} style={{ width: wide ? "31.3%" : "48.5%", gap: 6, opacity: taken ? 0.4 : 1 }}>
      {(st) => <>
        <View style={{ width: "100%", height: 72, borderRadius: rad.md, borderWidth: 1, borderColor: hoverOf(st) || st.pressed ? c.ink : c.div, backgroundColor: c.card, paddingHorizontal: 11, justifyContent: "center", overflow: "hidden" }}><View pointerEvents="none">{art}</View>{taken ? <View style={{ position: "absolute", top: 6, right: 6 }}><Icon name="check" size={12} color={c.ink} stroke={3} /></View> : null}</View>
        <T size={14} weight="bold" center lines={1}>{name}</T>
      </>}
    </Pressable>);
}
const Grid = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: "3%" as unknown as number, rowGap: 12 }}>{children}</View>;
/** what else people call it, for the search */
const ALSO: Partial<Record<BlockKind, string>> = { socials: "instagram tiktok discord youtube spotify facebook linkedin email groupme social media", buttons: "link links linktree sign up form website tickets", team: "officers eboard e-board president leaders members people", subteams: "committees divisions teams", faq: "faq q&a questions answers", quotes: "testimonials reviews", stats: "numbers members since", meetings: "when where schedule room practice time", hours: "office hours open", events: "calendar what's on", past: "photos recap history", plans: "dues fees cost price membership", join: "sign up recruit new members", apply: "application recruit tryouts auditions", goal: "donate fundraiser money", sponsors: "logos companies", timeline: "history steps roadmap", official: "constitution bylaws documents advisor", video: "youtube tiktok reel", trips: "travel", pages: "projects programs", now: "status news announcement", stickers: "badges stamps" };
function cardsOf(shelf: Shelf, book: boolean, here: string[], onPick: Pick): Card[] {
  const words = (key: string, name: string, more: Partial<PageSection> | undefined, art: ReactNode): Card => ({ key, name, find: "words text", art, go: () => onPick("text", more) });
  return SHELVES.find((s) => s.key === shelf)!.kinds.filter(fitsOn(book)).flatMap((k): Card[] =>
    k === "text" ? [words("text", "text", undefined, <View style={{ gap: 2 }}><T size={14} weight="bold" lines={1}>a heading</T><T size={11.5} lines={1}>and a few lines</T></View>), words("big", "big words", { layout: "big", title: "" }, <T size={20} weight="display" center lines={1}>big words</T>)]
      : k === "photos" ? [{ key: "photos", name: "photos", find: "photos pictures gallery carousel film strip grid collage videos", art: <LayoutArt k="two" height={52} />, go: () => onPick("photos") }]
        : [{ key: k, name: metaOf(k, book).add, find: `${metaOf(k, book).hint} ${ALSO[k] ?? ""}`, art: <BlockArt k={k} />, go: () => onPick(k), taken: !!metaOf(k, book).once && here.includes(k) }]);
}
/** stays put over the list: type to find one, or press a kind to jump to it */
function AddHead({ q, setQ, book }: { q: string; setQ: (t: string) => void; book: boolean }) {
  const c = useColors(), [at, setAt] = useState<Shelf>("links"), held = useRef(0);
  // the kind that's lit follows the list as it scrolls (not while a press is still carrying it somewhere)
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const see = (e: Event) => {
      const box = e.target as HTMLElement; if (Date.now() < held.current || !box.querySelectorAll) return;
      const all = Array.from(box.querySelectorAll<HTMLElement>("[data-shelf]")); if (!all.length) return;
      const top = box.getBoundingClientRect().top, end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4, now = end ? all[all.length - 1] : [...all].reverse().find((x) => x.getBoundingClientRect().top <= top + 90) ?? all[0];
      setAt(now.dataset.shelf as Shelf);
    };
    document.addEventListener("scroll", see, { capture: true, passive: true }); return () => document.removeEventListener("scroll", see, { capture: true });
  }, []);
  useEffect(() => { if (Platform.OS === "web") { const el = document.querySelector<HTMLElement>(`[data-pickshelf="${at}"]`), row = el?.parentElement?.parentElement; if (el && row) row.scrollTo({ left: el.offsetLeft - row.clientWidth / 2 + el.offsetWidth / 2, behavior: "smooth" }); } }, [at]);
  const jump = (k: Shelf) => { setAt(k); held.current = Date.now() + 700; if (Platform.OS === "web") document.querySelector(`[data-shelf="${k}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" }); };
  return (
    <View style={{ gap: 8, paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: c.div }}>
      <View style={{ height: 38, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 11 }}>
        <Icon name="search" size={15} color={c.muted2} />
        <TextInput value={q} onChangeText={setQ} placeholder="search" placeholderTextColor={c.ph} autoCapitalize="none" accessibilityLabel="Find something to add" style={{ flex: 1, minWidth: 0, height: 36, fontSize: 16, fontFamily: fonts.body, color: c.ink, outlineStyle: "none" } as object} />
        {q ? <Pressable accessibilityLabel="Clear" hitSlop={8} onPress={() => setQ("")}><Icon name="close" size={12} color={c.muted2} /></Pressable> : null}
      </View>
      {q.trim() ? null : <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 12 }}>{ORDER.filter((k) => SHELVES.find((s) => s.key === k)!.kinds.some(fitsOn(book))).map((k) => <View key={k} {...({ dataSet: { pickshelf: k } } as object)}><PickWord label={k} on={at === k} onPress={() => jump(k)} /></View>)}</ScrollView>}
    </View>);
}
const ORDER: Shelf[] = ["links", "text", "photos", "events", "people", "extras"];
export function AddList({ q, book, here, onPick }: { q: string; book: boolean; here: string[]; onPick: Pick }) {
  const c = useColors(), t = q.trim().toLowerCase(), shelves = ORDER.map((k) => [k, cardsOf(k, book, here, onPick)] as const).filter(([, l]) => l.length);
  if (t) { const hit = shelves.flatMap(([k, l]) => l.filter((x) => `${x.name} ${x.find} ${k}`.toLowerCase().includes(t))); return hit.length ? <Grid>{hit.map((x) => <Tile {...x} key={x.key} />)}</Grid> : <T size={14} color={c.muted2} center style={{ paddingVertical: 20 }}>nothing called that</T>; }
  return <View style={{ gap: 22 }}>{shelves.map(([k, l]) => <View key={k} {...({ dataSet: { shelf: k } } as object)} style={{ gap: 10, scrollMarginTop: 14 } as object}><T size={15} weight="bold">{k}</T><Grid>{l.map((x) => <Tile {...x} key={x.key} />)}</Grid></View>)}</View>;
}

/** A phone's tools: one row along the bottom, and what they open rises above it while the page stays in view. */
export function PhoneTray({ head, foot, title, onClose, tools, end, pill, children }: { /** stays over what scrolls */ head?: ReactNode; /** stays over the tools, open or not */ foot?: ReactNode; /** nothing open when it's empty */ title: string; onClose: () => void; tools: ReactNode; /** stays put at the right */ end?: ReactNode; /** which of how many is lit: the white pill slides to it, like the app's own bar */ pill?: [number, number]; children?: ReactNode }) {
  const c = useColors(), insets = useSafeAreaInsets(), drag = useDragDown(onClose), up = useRef(new Animated.Value(title ? 1 : 0)).current, [shown, setShown] = useState(!!title), kept = useRef({ head, title, children });
  const [W, setW] = useState(0), x = useRef(new Animated.Value(pill?.[0] ?? 0)).current, lit = useRef(new Animated.Value(pill && pill[0] >= 0 ? 1 : 0)).current;
  if (title) kept.current = { head, title, children };
  useEffect(() => {
    if (title) { setShown(true); drag.y.setValue(0); Animated.timing(up, { toValue: 1, duration: 320, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: false }).start(); }
    else Animated.timing(up, { toValue: 0, duration: 190, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => setShown(false));
  }, [!!title]);   // eslint-disable-line react-hooks/exhaustive-deps
  const at = pill?.[0] ?? -1, was = useRef(-1);
  useEffect(() => { if (at >= 0) { if (was.current < 0) x.setValue(at); else Animated.timing(x, { toValue: at, duration: 300, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: false }).start(); } Animated.timing(lit, { toValue: at >= 0 ? 1 : 0, duration: 160, useNativeDriver: false }).start(); was.current = at; }, [at]);   // eslint-disable-line react-hooks/exhaustive-deps
  const now = kept.current, cell = pill && W ? (W - 14) / pill[1] : 0, glass = Platform.OS === "web" ? ({ backdropFilter: "blur(18px) saturate(1.5)", WebkitBackdropFilter: "blur(18px) saturate(1.5)" } as object) : null;
  // the same bar and the same popups as the rest of the app, floating over the page
  return (
    <View pointerEvents="box-none" style={{ gap: 8, paddingBottom: Math.max(10, insets.bottom - 8) }}>
      {shown ? <Animated.View ref={drag.card} style={{ marginHorizontal: 8, borderRadius: 28, overflow: "hidden", height: "46vh" as `${number}%`, maxHeight: 430, backgroundColor: c.bg, borderWidth: 1, borderColor: c.edge, shadowColor: "#1B1208", shadowOpacity: 0.2, shadowRadius: 28, shadowOffset: { width: 0, height: 10 }, opacity: up.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: Animated.add(drag.y, up.interpolate({ inputRange: [0, 1], outputRange: [360, 0] })) }] }}>
        <View {...drag.handlers} style={{ paddingTop: 10, paddingHorizontal: 18, paddingBottom: 10, gap: 10 }}>
          <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: c.line }} />
          <T size={22} weight="display">{now.title}</T>
        </View>
        {now.head}<ScrollView onScroll={drag.onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: now.head ? 14 : 2, paddingBottom: 24, gap: 16 }}>{now.children}</ScrollView>
      </Animated.View> : null}
      {foot}
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ marginHorizontal: 14, flexDirection: "row", alignItems: "center", padding: 6, borderRadius: 28, overflow: "hidden", backgroundColor: isDark(c.bg) ? "rgba(48,39,31,0.92)" : "rgba(255,255,255,0.92)", borderWidth: 1, borderColor: c.glassLine, ...shadow.bar, ...glass }}>
        {cell ? <Animated.View pointerEvents="none" style={{ position: "absolute", left: 6, top: 6, bottom: 6, width: cell, borderRadius: rad.xl, backgroundColor: c.card, ...shadow.pill, opacity: lit, transform: [{ translateX: Animated.multiply(x, cell) }] }} /> : null}
        {pill ? <View style={{ flex: 1, flexDirection: "row" }}>{tools}</View> : <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: "center", minHeight: 46 }}>{tools}</ScrollView>}
        {end ? <View style={{ paddingLeft: 6 }}>{end}</View> : null}
      </View>
    </View>);
}
export function Tools({ foot, phone, open, tool, onTool, book, here, onPick, title, onBack, children }: { /** stays put under (or over) what scrolls */ foot?: ReactNode; /** along the bottom of a phone; `open`: its panel is up */ phone?: boolean; open?: boolean; tool: Tool; onTool: (k: Tool) => void; book: boolean; here: string[]; onPick: Pick; /** a block is open: its name, and the way back */ title?: string; onBack: () => void; /** what's open, when it isn't a shelf */ children?: ReactNode }) {
  const c = useColors();
  const RAIL: [Tool, IconName, string][] = [["content", "list", "outline"], ["style", "palette", "style"], ...(phone ? [["add", "plus", "add"] as [Tool, IconName, string]] : [["settings", "gear", "settings"] as [Tool, IconName, string]])];
  const [q, setQ] = useState(""), adding = !title && tool === "add", inside = adding ? <AddList q={q} book={book} here={here} onPick={onPick} /> : children, head = adding ? <AddHead q={q} setQ={setQ} book={book} /> : null;
  if (phone) return (
    <PhoneTray head={head} foot={foot} title={open ? (tool === "content" ? "outline" : tool) : ""} onClose={onBack} pill={[open ? RAIL.findIndex((x) => x[0] === tool) : -1, RAIL.length]} tools={RAIL.map(([k, icon, label]) => { const on = !!open && tool === k; return (
      <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onTool(k)} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 1, height: 48 }}>
        <Icon name={icon} size={21} color={on ? c.tanInk : c.muted2} /><T size={12} weight="bold" color={on ? c.tanInk : c.muted2} style={{ fontFamily: fonts.displayBold, lineHeight: 15 }}>{label}</T>
      </Pressable>); })}>{inside}</PhoneTray>);
  return (
    <View style={{ flex: 1, minHeight: 0, flexDirection: "row" }}>
      <View accessibilityRole="tablist" style={{ width: 62, flexShrink: 0, borderRightWidth: 1, borderRightColor: c.div, paddingTop: 10, gap: 4 }}>
        {RAIL.map(([k, icon, label]) => { const on = tool === k; return (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onTool(k)} style={{ alignItems: "center", gap: 3, paddingVertical: 6 }}>
            {(st) => <><View style={{ width: 36, height: 30, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.edge : hoverOf(st) ? c.soft : "transparent" }}><Icon name={icon} size={17} color={on ? c.ink : c.muted2} /></View><T size={11.5} weight={on ? "bold" : "semi"} color={on ? c.ink : c.muted2}>{label}</T></>}
          </Pressable>); })}
      </View>
      <View {...({ dataSet: { sidespot: "1" } } as object)} style={{ flex: 1, minWidth: 0 }}>
        <ScrollView key={tool} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: 60, gap: 12 }}>{tool === "settings" || tool === "style" ? <T size={20} weight="display">{tool}</T> : null}{inside}</ScrollView>{foot}
      </View>
    </View>
  );
}

// ---------- what's on the page ----------
const ROW = 36;
/** Everything on this page in order, its top first. Press one to go to it; drag its handle to move it. Nothing opens here:
 *  what's in a block is changed on the page. */
/** what sort of thing it is: every link block has the link, every photo one the picture */
const GROUP: Partial<Record<Shelf, IconName>> = { photos: "image", links: "link", text: "type", events: "cal", people: "people", extras: "box" };
const groupIcon = (k: BlockKind, own: IconName): IconName => { const g = SHELVES.find((x) => x.kinds.includes(k))?.key; return (g && GROUP[g]) || own; };
export function ContentList({ list, on, book, topSays, topPic, onTop, onPick, onMove, onAdd }: { topSays: string; topPic?: string | null; onTop: () => void; list: PageSection[]; on?: string; book: boolean; onPick: (b: PageSection) => void; onMove: (id: string, to: number) => void; onAdd: () => void }) {
  const c = useColors(), [drag, setDrag] = useState<{ from: number; dy: number } | null>(null), n = list.length;
  const to = drag ? Math.max(0, Math.min(n - 1, drag.from + Math.round(drag.dy / ROW))) : -1;
  const grab = (from: number) => (e0: unknown) => {
    const e = (e0 as { nativeEvent?: PointerEvent }).nativeEvent ?? (e0 as PointerEvent); if (e.button) return; (e0 as { preventDefault?: () => void }).preventDefault?.();
    const y0 = e.clientY, id = list[from].id; let dy = 0; setDrag({ from, dy: 0 });
    const move = (ev: PointerEvent) => { ev.preventDefault(); dy = ev.clientY - y0; setDrag({ from, dy }); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); const t = Math.max(0, Math.min(n - 1, from + Math.round(dy / ROW))); setDrag(null); if (t !== from) onMove(id, t); };
    window.addEventListener("pointermove", move, { passive: false }); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  const row = (key: string, name: string, icon: IconName, sel: boolean, go: () => void, handle?: ReactNode) => (
    <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: sel }} onPress={go} style={(st) => ({ height: ROW - 2, flexDirection: "row", alignItems: "center", gap: 11, paddingLeft: 12, borderRadius: rad.md, backgroundColor: sel ? c.edge : hoverOf(st) || st.pressed ? c.soft : "transparent" })}>
      <Icon name={icon} size={16} color={sel ? c.ink : c.muted2} /><T size={14} weight={sel ? "bold" : "semi"} asis lines={1} style={{ flex: 1 }}>{name}</T>{handle}
    </Pressable>);
  return (
    <View>
      {/* the header is its own thing: its picture and the name, over everything else */}
      <Pressable accessibilityRole="button" accessibilityLabel="Work on the header" accessibilityState={{ selected: on === "top" }} onPress={onTop} style={(st) => ({ height: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 8, borderRadius: rad.md, backgroundColor: on === "top" ? c.edge : hoverOf(st) || st.pressed ? c.soft : c.card, borderWidth: 1, borderColor: on === "top" ? c.edge : c.div })}>
        <View style={{ width: 36, height: 36, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>{topPic && !/\.(mp4|mov|webm)$/i.test(topPic) ? <Image source={{ uri: publicUrl("media", topPic)! }} style={{ width: 36, height: 36 }} contentFit="cover" /> : <Icon name="image" size={20} color={c.muted2} />}</View>
        <T size={15} weight="display" asis lines={1} style={{ flex: 1 }}>{topSays || "header"}</T>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onAdd} style={({ pressed }) => ({ height: 32, marginTop: 8, marginBottom: 8, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 })}><Icon name="plus" size={12} color={c.bg} stroke={2.8} /><T size={13.5} weight="bold" color={c.bg}>add</T></Pressable>
      {list.map((b, i) => {
        const m = metaOf(b.kind, book), name = ((b.kind !== "quotes" && b.title) || m.add).replace(/\s+/g, " ").trim(), me = drag?.from === i, off = !drag || me ? 0 : i > drag.from && i <= to ? -ROW : i < drag.from && i >= to ? ROW : 0;
        return (
          <View key={b.id} {...({ dataSet: { card: b.id } } as object)} style={{ height: ROW, zIndex: me ? 5 : 0, borderRadius: rad.sm, transform: [{ translateY: me ? drag!.dy : off }], ...(me ? { backgroundColor: c.card, boxShadow: "0 8px 20px rgba(27,18,8,0.2)" } : { transitionProperty: "transform", transitionDuration: drag ? "150ms" : "0ms" }) } as object}>
            {row(b.id, name, groupIcon(b.kind, m.icon as IconName), on === b.id, () => onPick(b), n > 1 ? <View accessibilityLabel={`Move ${name}`} onPointerDown={grab(i) as never} style={{ width: 32, height: "100%", alignItems: "center", justifyContent: "center", gap: 3, cursor: "grab", touchAction: "none" } as object}>{[0, 1].map((r) => <View key={r} style={{ width: 12, height: 1.5, borderRadius: 1, backgroundColor: c.muted }} />)}</View> : null)}
          </View>);
      })}
    </View>);
}
/** Everything there is to put on a page, in a popup. */
export function AddPop({ open, onClose, book, here, onPick }: { open: boolean; onClose: () => void; book: boolean; here: string[]; onPick: Pick }) {
  const [q, setQ] = useState("");
  useEffect(() => { if (open) setQ(""); }, [open]);
  return <Sheet open={open} onClose={onClose} title="add to the page" head={<View style={{ marginHorizontal: -20, paddingTop: 12 }}><AddHead q={q} setQ={setQ} book={book} /></View>}><View style={{ gap: 14, paddingTop: 14 }}><AddList q={q} book={book} here={here} onPick={(k, more) => { onClose(); onPick(k, more); }} /></View></Sheet>;
}
// ---------- its top ----------
type Spot = NonNullable<PageStyle["spot"]>;
/** how the top can be laid out. each is drawn small: a photo, and where the name goes [left, top, width, height] */
const TOPS: [Spot, string, [number, number, number, number, number?][], [number, number, number]][] = [
  ["low", "background", [[0, 0, 100, 100]], [16, 70, 68]], ["long", "long photo", [[0, 0, 100, 52]], [8, 66, 56]], ["reel", "carousel", [[0, 0, 100, 100], [38, 88, 6, 5, 2], [47, 88, 6, 5, 2], [56, 88, 6, 5, 2]], [16, 66, 68]],
  ["row", "a few small", [[6, 58, 20, 34, 3], [29, 58, 20, 34, 3], [52, 58, 20, 34, 3], [75, 58, 20, 34, 3]], [20, 26, 60]], ["scatter", "placed about", [[6, 10, 28, 30, 4], [66, 8, 28, 30, 4], [8, 62, 28, 30, 4], [64, 60, 28, 30, 4]], [24, 44, 52]], ["peek", "sticking up", [[14, 60, 24, 60, 4], [62, 60, 24, 60, 4], [37, 50, 26, 60, 4]], [20, 22, 60]],
  ["split", "side by side", [[52, 10, 40, 80, 6]], [8, 40, 38]], ["pair", "two photos", [[8, 40, 40, 50, 4], [52, 40, 40, 50, 4]], [8, 14, 72]], ["card", "framed", [[12, 12, 76, 50, 6]], [20, 72, 60]], ["badge", "round photo", [[34, 14, 32, 42, 99]], [26, 74, 48]],
  ["logo", "just the logo", [[38, 18, 24, 32, 8]], [24, 66, 52]], ["plain", "just the name", [], [18, 44, 64]], ["plainleft", "name at the left", [], [10, 62, 60]],
];
/** what's behind the page and the color that stands out on it, and a texture over that */
function TopColors({ page, onSave }: { page: OrgPage; onSave: (p: OrgPage) => void }) {
  const c = useColors(), v = vibeOf(page); if (!v) return null;
  const t = toneOf(v, page.tone), now = v.back ?? "plain";
  return <View style={{ gap: 16 }}><ColorFirst page={page} onSave={onSave} />
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{BACKS.filter(([k]) => ["plain", "grain", "kraft", "dots", "grid", "lines", "glow", "stars"].includes(k)).map(([k, label]) => <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: now === k }} accessibilityLabel={label} onPress={() => onSave({ ...page, style: { ...(page.style ?? {}), back: k } })} style={{ width: "22.5%", gap: 4 }}><View style={{ height: 44, borderRadius: rad.sm, borderWidth: 2, borderColor: now === k ? c.ink : c.div, backgroundColor: t.paper, ...(Platform.OS === "web" ? backOf({ ...v, back: k }, t) : null) } as object} /><T size={12} center lines={1}>{label}</T></Pressable>)}</View></View>;
}
/** everything behind the words: the color and texture of the page, and the effects on its photo, in one place */
export function TopBackground({ page, photo, onSave }: { page: OrgPage; photo?: string | null; onSave: (p: OrgPage) => void }) {
  const c = useColors(), v = vibeOf(page); if (!v) return null; const t = toneOf(v, page.tone);
  return <View style={{ gap: 20 }}><TopColors page={page} onSave={onSave} /><View style={{ gap: 12, paddingTop: 18, borderTopWidth: 1, borderTopColor: c.div }}><T size={15} weight="bold">on the photo</T><FxPicker fx={v.fx} by={v.fxBy} src={page.banner_path ?? photo} hot={t.hot} paper={t.paper} onChange={(fx, fxBy) => onSave({ ...page, style: { ...(page.style ?? {}), fx, fxBy } })} /></View></View>;
}
export function TopLayouts({ page, onSave }: { page: OrgPage; onSave: (p: OrgPage) => void }) {
  const c = useColors(), v = vibeOf(page); if (!v) return null;
  const overIt = (k: Spot) => !offPhoto({ spot: k });
  const draw = ([k, label, pics, [x, y, w]]: (typeof TOPS)[number]) => { const on = v.spot === k; return (
    <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => { const { align: _side, ...rest } = page.style ?? {}; onSave({ ...page, style: { ...rest, spot: k } }); }} style={{ width: "31.3%", gap: 6 }}>
      <View style={{ height: 78, borderRadius: rad.md, borderWidth: 2, borderColor: on ? c.ink : c.div, backgroundColor: c.card, overflow: "hidden" }}>
        {pics.map(([a, b, pw, ph, r], n) => <View key={n} style={{ position: "absolute", left: `${a}%`, top: `${b}%`, width: `${pw}%`, height: `${ph}%`, ...(r === 99 ? { left: "50%", width: 36, height: 36, marginLeft: -18 } : null), borderRadius: r ?? 0, backgroundColor: c.grey1 }} />)}
        <View style={{ position: "absolute", left: `${x}%`, top: `${y}%`, width: `${w}%`, height: 8, borderRadius: 3, backgroundColor: overIt(k) ? "#FFFDF6" : c.ink }} />
      </View>
      <T size={12.5} weight={on ? "bold" : "semi"} center lines={1}>{label}</T>
    </Pressable>); };
  return <View style={{ gap: 20 }}><View style={{ gap: 10 }}><T size={13.5} weight="bold" color={c.muted2}>with photos</T><Grid>{TOPS.filter(([k]) => !bareTop({ spot: k })).map(draw)}</Grid></View><View style={{ gap: 10 }}><T size={13.5} weight="bold" color={c.muted2}>without</T><Grid>{TOPS.filter(([k]) => bareTop({ spot: k })).map(draw)}</Grid></View></View>;
}

// ---------- the look ----------
/** Picking a template sets everything about the look at once, in the colours they picked if they did. What's on the page
 *  stays exactly as it was. */
export const wear = (page: OrgPage, key: VibeKey | null, style?: PageStyle): OrgPage => {
  if (style) return { ...page, vibe: key ?? undefined, tone: 0, style };
  const th = themeOf(page.style), p: OrgPage = { ...page, vibe: key ?? undefined, tone: 0, style: key && th ? fromColor(th[0], th[1], key) : undefined };
  return p;
};
/** The first choice: what's behind everything, and the one colour that stands out on it. */
function ColorFirst({ page, onSave }: { page: OrgPage; onSave: (p: OrgPage) => void }) {
  const c = useColors(), th = themeOf(page.style), k = vibeKey(page), v = vibeOf(page), t = v ? toneOf(v, page.tone) : null, [which, setWhich] = useState<"background" | "accent" | "second">("accent");
  const old = th && !th[1].startsWith("#") ? fromColor(th[0], th[1], k ?? VIBE_KEYS[0]) : null, bg = old?.paper ?? th?.[0] ?? t?.paper ?? "#FAF4EA", hit = old ? th![0] : th?.[1] ?? t?.hot ?? "#C8102E";
  const set = (b: string, a: string) => { const m = a as Mood; onSave({ ...page, tone: 0, style: k ? { ...page.style, fromLogo: undefined, tintBy: undefined, tint: undefined, ...fromColor(b, m, k) } : { theme: `${b}:${m}` } }); };
  const off = () => { const { fromLogo: _l, second: _s, theme: _t, paper: _a, ink: _b, hot: _c, name: _d, tint: _e, ...keep } = page.style ?? {}; onSave({ ...page, style: Object.keys(keep).length ? keep : undefined }); };
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase(), bases = useRef<Record<string, string>>({});
  const shades = (x: string) => [mix(x, "#FFFFFF", 0.82), mix(x, "#FFFFFF", 0.6), mix(x, "#FFFFFF", 0.35), x, mix(x, "#000000", 0.25), mix(x, "#000000", 0.5), mix(x, "#000000", 0.72)];
  const row = (label: string, now: string, list: string[], go: (x: string) => void, picked: boolean) => { const base = bases.current[label] && shades(bases.current[label]).some((x) => same(x, now)) ? bases.current[label] : now, near = shades(base), own = !list.some((x) => same(x, now)) && !near.some((x) => same(x, now)), ring = (on: boolean) => ({ padding: 2, borderRadius: 16, borderWidth: 2, borderColor: on ? c.ink : "transparent" }), dot = { width: 24, height: 24, borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: c.edge } as const; return (
    <View key={label} style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginHorizontal: -3 }}>
        {list.map((x) => <Pressable key={x} accessibilityRole="radio" accessibilityState={{ checked: same(x, now) }} accessibilityLabel={`${label} ${x}`} onPress={() => { if (picked && same(x, now)) { if (label === "second color") onSave({ ...page, style: { ...page.style, second: undefined } }); else off(); return; } bases.current[label] = x; go(x); }} style={ring(picked && same(x, now))}><View style={[dot, { backgroundColor: x }]} /></Pressable>)}
        {Platform.OS === "web" ? <View style={ring(picked && own)}><View style={[dot, picked && own ? { backgroundColor: now } : ({ backgroundImage: "conic-gradient(#E4572E,#E9A21F,#5B9A3A,#1C7C8C,#2F6BD8,#8A3FD4,#D63384,#E4572E)" } as object)]}>{<ColorWell value={now} label={`Any ${label} color`} onChange={(x) => { bases.current[label] = x; go(x); }} />}</View></View> : null}
      </View>
      {/* lighter and darker ones of the one you picked */}
      {picked ? <View accessibilityLabel={`Shades of the ${label}`} style={{ flexDirection: "row", height: 26, borderRadius: rad.sm, overflow: "hidden", borderWidth: 1, borderColor: c.edge }}>{near.map((x, n) => <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: same(x, now) }} accessibilityLabel={`${label} shade ${n + 1}`} onPress={() => { bases.current[label] = base; go(x); }} style={{ flex: 1, backgroundColor: x, alignItems: "center", justifyContent: "center" }}>{same(x, now) ? <Icon name="check" size={12} color={readOn(x)} stroke={3} /> : null}</Pressable>)}</View> : null}</View>); };
  if (!v) return null;   // the theme comes first, then its colors
  const ground = which === "background";
  return <View style={{ gap: 9 }}>
    <PageTabs size={13} height={28} options={[["accent", "accent"], ["second", "second"], ["background", "background"]] as const} value={which} onChange={setWhich} />
    {which === "second" ? row("second color", page.style?.second ?? hit, ["#15110F", "#C8102E", "#E4572E", "#E9A21F", "#1F7A4D", "#2F6BD8", "#6B3FD4"], (x) => onSave({ ...page, style: { ...page.style, second: x, fromLogo: undefined } }), !!page.style?.second)
      : row(which, ground ? bg : hit, ground ? ["#FFFFFF", "#FAF4EA", "#15110F", "#C8102E", "#E9A21F", "#1F7A4D", "#2F6BD8"] : ["#C8102E", "#E4572E", "#E9A21F", "#1F7A4D", "#2F6BD8", "#6B3FD4", "#D63384"], (x) => (ground ? set(x, hit) : set(bg, x)), !!th)}
  </View>;
}
/** The templates, each shown with your own name and photo. */
export function StylePicker({ who = "club", page, name, photo, onPick }: { who?: "club" | "creator" | "services"; page: OrgPage; name: string; photo?: string | null; onPick: (key: VibeKey | null, style?: PageStyle) => void }) {
  const c = useColors(), now = vibeKey(page), th = themeOf(page.style), own = useContext(LogoCtx), [W, setW] = useState(0), [kind, setKind] = useState("all"), [mood, setMood] = useState<"" | "light" | "bold" | "dark">("");
  // light, bold or dark turns every one of them over, in the accent they picked or each one's own
  const hue = th ? (th[1].startsWith("#") ? th[1] : th[0]) : own?.[0] ?? null, flip = (key: VibeKey, m = mood) => m ? fromColor(hue ?? toneOf(VIBES[key], 0).hot, m, key) : !th && own ? logoStyle(own, key) : undefined;
  useFace(...VIBE_KEYS.map((k) => VIBES[k].font));
  const tile = (key: VibeKey | null) => {
    const on = now === key, base = key ? VIBES[key] : null, p2 = { ...page, vibe: key ?? undefined, tone: 0, style: key ? flip(key) ?? (th ? fromColor(th[0], th[1], key) : undefined) : undefined, cover_clip: undefined }, x = base ? vibeOf(p2) : null, t = x ? toneOf(x, 0) : null, src = page.banner_path ?? photo;
    const nm = (most: number, al: "left" | "center" | "right") => <CoverName page={p2} name={name} px={fitName(name, x!, W - (x!.frame ? 74 : 30), most)} align={al} />;
    return (
      <Pressable key={key ?? "rally"} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={x?.name ?? "rally"} onPress={() => onPick(key, key ? flip(key) : undefined)} style={{ width: "48.5%", gap: 5 }}>
        <View style={{ height: 168, borderRadius: rad.md, overflow: "hidden", borderWidth: 2, borderColor: on ? c.ink : c.div, backgroundColor: t?.paper ?? c.soft, ...(x && t && Platform.OS === "web" ? backOf(x, t) : null) } as object}>
          {!W ? null : !x || !t ? <><View style={{ height: 74 }}>{src ? <Image source={{ uri: publicUrl("media", src)! }} style={{ flex: 1 }} contentFit="cover" /> : <View style={{ flex: 1, backgroundColor: c.tan }} />}</View><View style={{ padding: 10, gap: 6 }}><T size={15} weight="display" asis lines={2}>{name}</T>{[1, 0.7].map((k) => <View key={k} style={{ height: 16, width: `${k * 100}%`, borderRadius: 5, backgroundColor: c.card }} />)}</View></>
            : x.spot === "sleeve" ? <View style={{ flex: 1, padding: 11, gap: 9 }}>{nm(13, "center")}<View style={{ width: 86, height: 86 }}><CoverPhoto page={p2} photo={photo} /></View><View style={{ position: "absolute", right: 10, bottom: 14, width: 66, height: 42, backgroundColor: t.hot }} /></View>
            : x.spot === "badge" ? <View style={{ flex: 1, padding: 12, gap: 9, alignItems: "center", justifyContent: "center" }}><View style={{ width: 66, height: 66, borderRadius: 33, overflow: "hidden", borderWidth: 2, borderColor: t.card }}><CoverPhoto page={p2} photo={photo} /></View>{nm(22, "center")}<View style={{ width: "62%", height: 15, borderRadius: Math.min(8, x.round ?? 2), backgroundColor: x.button === "solid" ? t.hot : "transparent", borderWidth: 1, borderColor: t.hot }} /></View>
            : x.spot === "flyer" ? <View style={{ flex: 1, padding: 10, gap: 6 }}>{nm(34, "center")}<View style={{ flex: 1, overflow: "hidden", borderWidth: t.rim ? 4 : 0, borderColor: t.rim }}><CoverPhoto page={p2} photo={photo} /></View><View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", height: 16 }}><View style={{ gap: 3 }}>{[46, 30].map((k) => <View key={k} style={{ width: k, height: 3, backgroundColor: t.ink }} />)}</View><View style={{ width: 38, height: 14, borderWidth: 1, borderColor: t.hot, backgroundColor: x.button === "solid" ? t.hot : "transparent" }} /></View></View>
            : x.spot === "scatter" ? <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>{[[8, 8, 44, 40], [56, 16, 34, 34], [10, 66, 36, 30], [54, 64, 40, 36]].map(([l, tp, a, b], n) => <View key={n} style={{ position: "absolute", left: `${l}%`, top: `${tp}%`, width: `${a}%`, height: b, overflow: "hidden", borderWidth: 3, borderTopWidth: x.scatter === "window" ? 8 : 3, borderBottomWidth: x.scatter === "print" ? 7 : 3, borderColor: x.scatter === "window" ? "#E4E3E8" : "#FFFEFA", borderRadius: 3, transform: x.scatter === "print" ? [{ rotate: `${[-5, 4, 3, -4][n]}deg` }] : undefined }}><CoverPhoto page={p2} photo={photo} /></View>)}<View style={{ paddingHorizontal: 6 }}>{nm(22, "center")}</View></View>
            : x.spot === "pair" ? <View style={{ flex: 1 }}><View style={{ padding: 11, paddingBottom: 9 }}>{nm(32, "left")}</View><View style={{ flex: 1, flexDirection: "row", gap: 4 }}>{[0, 1].map((n) => <View key={n} style={{ flex: 1, overflow: "hidden" }}><CoverPhoto page={p2} photo={photo} /></View>)}</View></View>
            : x.spot === "split" ? <View style={{ flex: 1 }}><View style={{ padding: 11, paddingBottom: 9, gap: 8 }}>{nm(24, "left")}<View style={{ width: 48, height: 14, borderRadius: Math.min(7, x.round ?? 2), borderWidth: 1, borderColor: t.hot, backgroundColor: x.button === "solid" ? t.hot : "transparent" }} /></View><View style={{ flex: 1 }}><CoverPhoto page={p2} photo={photo} /></View></View>
            : x.spot === "card" ? <View style={{ flex: 1, padding: 11, gap: 8 }}><View style={{ flex: 1, borderRadius: Math.min(10, x.round ?? 2), overflow: "hidden" }}><CoverPhoto page={p2} photo={photo} /></View>{nm(24, "center")}</View>
            : <><CoverPhoto page={p2} photo={photo} /><View style={{ flex: 1, padding: x.frame ? 22 : 12, justifyContent: x.spot === "top" || x.spot === "left" || x.spot === "side" ? "flex-start" : x.spot === "middle" ? "center" : "flex-end", paddingBottom: x.edge ? 32 : 12 }}>{nm(40, alignOf(x))}</View></>}
        </View>
        <T size={13} weight={on ? "bold" : "semi"} center>{x?.name ?? "rally"}</T>
      </Pressable>
    );
  };
  const list = vibesFor(who, kind);
  const turn = (m: "light" | "bold" | "dark", bg: string) => <Pressable key={m} accessibilityRole="switch" accessibilityState={{ checked: mood === m }} accessibilityLabel={`${m} versions`} {...({ title: m } as object)} onPress={() => { const n = mood === m ? "" : m; setMood(n); if (now && n) onPick(now, flip(now, n)); }} style={{ padding: 3, borderRadius: 14, borderWidth: 2, borderColor: mood === m ? c.ink : "transparent" }}><View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: c.grey1, backgroundColor: bg }} /></Pressable>;
  return (
    <View style={{ gap: 12 }}>
      <Row gap={6}><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1, marginLeft: -8 }} contentContainerStyle={{ gap: 0 }}>{["all", ...VIBE_GROUPS.map((g) => g[0])].map((k) => <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)} style={{ height: 30, paddingHorizontal: 7, justifyContent: "center" }}><T size={14} weight={kind === k ? "bold" : "semi"} color={kind === k ? c.ink : c.muted2}>{k}</T></Pressable>)}</ScrollView>
        <Row gap={0}>{turn("light", "#FFFFFF")}{turn("bold", hue ?? "#C8102E")}{turn("dark", "#15110F")}</Row></Row>
      <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width * 0.485))} accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 }}>{[...list, ...(kind === "all" ? [null] : [])].map(tile)}</View>
    </View>);
}

/** A colour, its name, and the computer's own colour picker behind the swatch. */
function Swatch({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string | null }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: value, borderWidth: 1, borderColor: "rgba(78,68,64,0.2)", overflow: "hidden" }}>
        <ColorWell value={value} label={label} onChange={onChange} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}><T size={14.5} weight="bold">{label}</T>{hint ? <T size={12.5} color={c.roseInk}>{hint}</T> : null}</View>
      <TextInput key={value} defaultValue={value.toLowerCase()} accessibilityLabel={`${label}, as a code`} autoCapitalize="none" maxLength={7} onEndEditing={(e) => { const v = e.nativeEvent.text.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) onChange(v.startsWith("#") ? v : `#${v}`); }} style={{ width: 84, height: 34, borderRadius: rad.sm, paddingHorizontal: 9, fontSize: 13, fontFamily: fonts.body, color: c.muted2, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, outlineStyle: "none" } as object} />
    </View>);
}
const BTN = { solid: "filled", line: "outline", soft: "soft", hard: "shadow" } as const;
/** a button the way the page draws it */
export const btnArt = (k: ButtonLook, t: Tone) => (k === "line" ? { borderWidth: 1.5, borderColor: t.ink } : k === "soft" ? { backgroundColor: mix(t.paper, t.ink, 0.1) } : { backgroundColor: t.hot, ...(k === "hard" ? { borderWidth: 1.5, borderColor: t.ink, boxShadow: `3px 3px 0 ${t.ink}` } : null) });
/** Colours, lettering and the page itself. The template filled these in; anything changed here stays changed. */
export function StylePanel({ who, page, name, photo, start, top, onSave, onPick, about, onHeader }: { /** whose page it is, which decides the themes shown first */ who?: "club" | "creator" | "services"; photo?: string | null; /** open on this part */ start?: "templates" | "colors" | "fonts" | "page" | "shapes"; /** the page's top rather than its look: how it's laid out, its photo, and `about` */ top?: boolean; /** what the page is: its kind, handle, small picture */ about?: ReactNode; /** to the page's header, on a phone (a computer has it in the outline) */ onHeader?: () => void; page: OrgPage; name: string; onSave: (p: OrgPage) => void; onPick: (key: VibeKey | null, style?: PageStyle) => void }) {
  const c = useColors(), v = vibeOf(page), /* one font shows until it's pressed, then all of them */ [allFonts, setAllFonts] = useState(false), [part, setPart] = useState<"" | "templates" | "colors" | "fonts" | "page" | "shapes">(start ?? (!top && !v ? "templates" : ""));
  const [which, setWhich] = useState<"title" | "words">("title");
  useFace(...(part === "fonts" ? [...TITLE_FONTS.map((f) => f.letters.display), ...BODY_FONTS.map((f) => f.body ?? "")] : [""]));
  const OWN: Record<string, (keyof PageStyle)[]> = { colors: ["theme", "paper", "ink", "hot", "name"], fonts: ["font", "body", "upper", "size", "say"], page: ["back", "fx", "fxBy", "tint", "tintBy", "edge"], shapes: ["round", "button", "btnRound"] };
  const mine = (OWN[part] ?? []).filter((k) => page.style?.[k] !== undefined), reset = () => { const st = { ...page.style }; for (const k of mine) delete st[k]; onSave({ ...page, ...(part === "colors" ? { tone: 0 } : null), style: Object.keys(st).length ? st : undefined }); };
  const bar = <Row gap={8} style={{ justifyContent: "space-between" }}><Pressable accessibilityRole="button" accessibilityLabel={`Back to ${top ? "top" : "style"}`} hitSlop={6} onPress={() => setPart("")} style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", minHeight: 30 }}><Icon name="back" size={15} color={c.muted2} /><T size={15.5} weight="bold">{{ templates: "theme", colors: "colors", fonts: "fonts", page: "background", shapes: "corners and buttons", "": "" }[part]}</T></Pressable>{mine.length ? <Pressable accessibilityRole="button" accessibilityLabel="Reset to the template" hitSlop={8} onPress={reset} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 30, paddingHorizontal: 9, borderRadius: rad.sm, backgroundColor: hoverOf(st) || st.pressed ? c.edge : "transparent" })}><Icon name="undo" size={14} color={c.ink} /><T size={13.5} weight="bold">reset</T></Pressable> : null}</Row>;
  // the front of it: each thing you can change, drawn as it is now
  const open = (key: typeof part, label: string, now: string, thumb: ReactNode) => (
    <Pressable key={key} accessibilityRole="button" onPress={() => setPart(key)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 46, paddingHorizontal: 7, borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, backgroundColor: hoverOf(st) ? c.press : c.card })}>
      <View style={{ width: 30, height: 30, borderRadius: rad.sm, overflow: "hidden", borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center", backgroundColor: c.bg }}>{thumb}</View>
      <T size={14} weight="bold" style={{ flex: 1 }}>{label}</T><T size={13} color={c.muted2} lines={1} style={{ maxWidth: 120 }}>{now}</T><Icon name="chevron" size={12} color={c.muted} />
    </Pressable>);
  if (!part) {
    const t = v ? toneOf(v, page.tone) : null, st = page.style ?? {}, key = vibeKey(page);
    const fx = v && t ? open("page", "background", v.fx?.length ? "effects on" : "", <View style={{ width: 46, height: 46, backgroundColor: t.paper, ...(Platform.OS === "web" ? backOf(v, t) : null) } as object} />) : null;
    if (top) return <View style={{ gap: 22 }}>
      {v ? <View style={{ gap: 12 }}><T size={14} weight="bold" color={c.muted2}>layout</T><TopLayouts page={page} onSave={onSave} /></View> : <T size={14.5} color={c.muted2} style={{ lineHeight: 21 }}>pick a theme in style to choose how the top is laid out.</T>}
      {fx}
      {about ? <View style={{ gap: 14, borderTopWidth: 1, borderTopColor: c.div, paddingTop: 20 }}>{about}</View> : null}
    </View>;
    return <View style={{ gap: 10 }}>
      {open("templates", "theme", key ? VIBES[key].name : "rally's own", <Icon name="layers" size={18} color={c.ink} />)}
      {onHeader ? <Pressable accessibilityRole="button" onPress={onHeader} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 46, paddingHorizontal: 7, borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, backgroundColor: hoverOf(st) ? c.press : c.card })}><View style={{ width: 30, height: 30, borderRadius: rad.sm, borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center", backgroundColor: c.bg }}><Icon name="image" size={16} color={c.ink} /></View><T size={14} weight="bold" style={{ flex: 1 }}>header</T><Icon name="chevron" size={12} color={c.muted} /></Pressable> : null}
      {v && t ? <>
        {open("colors", "colors", themeOf(st) || st.paper || st.ink || st.hot ? "yours" : VIBES[key!].name, <View style={{ flexDirection: "row", width: 46, height: 46 }}>{[t.paper, t.hot, t.ink].map((h, n) => <View key={n} style={{ flex: 1, backgroundColor: h }} />)}</View>)}
        {open("fonts", "fonts", TITLE_FONTS.find((f) => (st.font ? f.key === st.font : f.letters.display === v.font))?.name ?? "", <LetterCtx.Provider value={{ ...v.letters, size: 1 }}><T size={20} weight="display" asis>Aa</T></LetterCtx.Provider>)}
        {open("page", "background", BACKS.find(([k]) => k === (v.back ?? "plain"))?.[1] ?? "", <View style={{ width: 46, height: 46, backgroundColor: t.paper, ...(Platform.OS === "web" ? backOf(v, t) : null) } as object} />)}
        {open("shapes", "corners and buttons", "", <View style={{ width: 22, height: 14, borderRadius: Math.min(7, v.round ?? 2), ...btnArt(v.button, t) } as object} />)}
      </> : null}
    </View>;
  }
  if (part === "templates") return <View style={{ gap: 18 }}>{bar}<ColorFirst page={page} onSave={onSave} /><View style={{ gap: 10 }}><StylePicker who={who} page={page} name={name} photo={photo} onPick={onPick} /></View></View>;
  if (!v) return <View style={{ gap: 14 }}>{bar}<T size={14.5} color={c.muted2} style={{ lineHeight: 21 }}>this page uses rally's own look. pick a theme first, then change its colors, fonts and background here.</T><Pressable accessibilityRole="button" onPress={() => setPart("templates")} style={{ height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: c.ink }}><T size={15} weight="bold" color={c.bg}>see the templates</T></Pressable></View>;
  const s = page.style ?? {}, t = toneOf(v, page.tone), base = VIBES[vibeKey(page)!], set = (x: PageStyle) => onSave({ ...page, style: { ...s, ...x } });
  const hard = contrast(t.paper, t.ink) < 4.5 ? "hard to read on that background" : null;
  const tick = <Icon name="check" size={15} color={c.ink} stroke={2.6} />;
  const line = (label: string, kids: ReactNode) => <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46 }}><T size={14.5} weight="bold" style={{ flex: 1 }}>{label}</T>{kids}</View>;
  const fontRow = (key: string, label: string, on: boolean, face: ReactNode, go: () => void) => (
    <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={allFonts ? label : `${label}, change the font`} onPress={allFonts ? (on ? () => setAllFonts(false) : go) : () => setAllFonts(true)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 50, marginHorizontal: -8, paddingHorizontal: 10, borderRadius: rad.md, backgroundColor: on ? c.soft : hoverOf(st) ? c.press : "transparent" })}>
      <View style={{ flex: 1, minWidth: 0, height: 40, overflow: "hidden", justifyContent: "center" }}>{face}</View><T size={12.5} color={c.muted2}>{label}</T>{!allFonts ? <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={11} color={c.muted2} stroke={2.6} /></View> : on ? tick : null}
    </Pressable>);
  const titleNow = s.font ?? TITLE_FONTS.find((f) => f.letters.display === base.font)?.key, wordsNow = s.body ?? BODY_FONTS.find((f) => f.body === base.letters.body)?.key ?? "figtree";
  return (
    <View style={{ gap: 14 }}>
      {bar}
      {part === "colors" ? <>
        <View style={{ gap: 10 }}>
          <T size={15} weight="bold">ready-made</T>
          <Row gap={8} style={{ flexWrap: "wrap" }}>{base.tones.map((x, n) => { const on = (page.tone ?? 0) % base.tones.length === n && !s.paper && !s.ink && !s.hot && !s.name; return (
            <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Colors ${n + 1}`} onPress={() => { const { theme: _t, paper: _a, ink: _b, hot: _c, name: _d, tint: _e, ...keep } = s; onSave({ ...page, tone: n, style: Object.keys(keep).length ? keep : undefined }); }} style={{ width: 58, height: 38, borderRadius: rad.sm, borderWidth: 2, borderColor: on ? c.ink : c.div, overflow: "hidden", flexDirection: "row" }}>
              {[x.paper, x.ink, x.hot].map((h, k) => <View key={k} style={{ flex: k ? 1 : 2, backgroundColor: h }} />)}
            </Pressable>); })}</Row>
        </View>
        <View>
          <T size={15} weight="bold" style={{ marginBottom: 4 }}>your own</T>
          <Swatch label="background" value={t.paper} onChange={(x) => set({ paper: x })} />
          <Swatch label="words" value={t.ink} hint={hard} onChange={(x) => set({ ink: x })} />
          <Swatch label="buttons" value={t.hot} onChange={(x) => set({ hot: x })} />
          <Swatch label="title" value={t.name} onChange={(x) => set({ name: x })} />
        </View>
      </> : part === "shapes" ? <>
        <Slide label="corners" value={v.round ?? 2} min={0} max={36} say={(n) => (n < 1 ? "square" : `${n}`)} onChange={(n) => set({ round: n, btnRound: undefined })} />
        <View style={{ gap: 10, paddingTop: 8 }}><T size={15} weight="bold">buttons</T>
          <Grid>{(["solid", "line", "soft", "hard"] as const).map((k) => { const on = v.button === k; return (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${BTN[k]} buttons`} onPress={() => set({ button: k })} style={{ width: "48%", gap: 5 }}><View style={{ height: 68, borderRadius: rad.md, borderWidth: 2, borderColor: on ? c.ink : c.div, backgroundColor: t.paper, alignItems: "center", justifyContent: "center" }}><View style={{ height: 32, paddingHorizontal: 18, justifyContent: "center", borderRadius: Math.min(16, v.round ?? 2), ...btnArt(k, t) } as object}><T size={13} weight="bold" color={k === "line" || k === "soft" ? t.ink : t.onHot}>join</T></View></View><T size={12.5} weight={on ? "bold" : "semi"} center>{BTN[k]}</T></Pressable>); })}</Grid></View>
      </> : part === "fonts" ? <>
        <Segmented look="row" options={[["title", "title"], ["words", "text"]]} value={which} onChange={(x) => { setAllFonts(false); setWhich(x); }} />
        {which === "title" ? <>
          {line("capitals", <Toggle value={!!v.letters.upper} onValueChange={(x) => set({ upper: x })} accessibilityLabel="Title in capitals" />)}
          {line("size", <Segmented look="row" options={[["0.75", "S"], ["1", "M"], ["1.25", "L"], ["1.5", "XL"]]} value={String(s.size ?? 1)} onChange={(x) => set({ size: Number(x) })} />)}
          {line("tagline in script", <Toggle value={!!v.say} onValueChange={(x) => set({ say: x ? "script" : "plain" })} accessibilityLabel="The one line in a script" />)}
          <View style={{ gap: 2 }}>{(allFonts ? TITLE_FONTS : TITLE_FONTS.filter((f) => f.key === titleNow)).map((f) => fontRow(f.key, f.name, titleNow === f.key, <LetterCtx.Provider value={{ ...f.letters, size: 1, upper: v.letters.upper }}><T size={Math.round(19 * f.letters.size)} weight="display" asis lines={1}>{name}</T></LetterCtx.Provider>, () => set({ font: f.key })))}</View>
        </> : <View style={{ gap: 2 }}>{(allFonts ? BODY_FONTS : BODY_FONTS.filter((f) => f.key === wordsNow)).map((f) => fontRow(f.key, f.name, wordsNow === f.key, <LetterCtx.Provider value={{ display: fonts.display, size: 1, line: 1.2, track: 0, body: f.body ?? fonts.body, bold: f.bold ?? fonts.bodyBold }}><T size={16} asis lines={1}>come say hi on friday</T></LetterCtx.Provider>, () => set({ body: f.key })))}</View>}
      </> : <>
        <Grid>{BACKS.map(([k, label]) => { const on = (v.back ?? "plain") === k; return (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => set({ back: k })} style={{ width: "31.3%", gap: 5 }}><View style={{ height: 62, borderRadius: rad.md, borderWidth: 2, borderColor: on ? c.ink : c.div, backgroundColor: t.paper, ...(Platform.OS === "web" ? backOf({ ...v, back: k }, t) : null) } as object} /><T size={12.5} weight="semi" center>{label}</T></Pressable>); })}</Grid>
        <Swatch label="color" value={t.paper} onChange={(x) => set({ paper: x })} />
        <View style={{ gap: 14, paddingTop: 18, borderTopWidth: 1, borderTopColor: c.div }}><T size={15} weight="bold">on the photo</T>
        <FxPicker fx={v.fx} by={v.fxBy} src={page.banner_path ?? photo} hot={t.hot} paper={t.paper} onChange={(fx, fxBy) => set({ fx, fxBy })} />
        <View>
          <Swatch label="tint" value={t.wash?.[0] ?? "#1e1611"} onChange={(x) => set({ tint: x, tintBy: t.wash?.[1] || 0.4 })} />
          {t.wash ? <View style={{ paddingLeft: 46 }}><Segmented look="row" options={[["0", "none"], ["0.3", "a little"], ["0.6", "more"], ["0.9", "a lot"]]} value={String([0, 0.3, 0.6, 0.9].reduce((a, b) => (Math.abs(b - t.wash![1]) < Math.abs(a - t.wash![1]) ? b : a)))} onChange={(x) => set({ tintBy: Number(x) })} /></View> : null}
        </View>
        {offPhoto(v) || v.spot === "side" ? null : <Segmented look="row" options={EDGES} value={v.edge ?? "straight"} onChange={(x) => set({ edge: x })} />}
        </View>
      </>}
    </View>
  );
}
/** a soft stand-in for a photo nobody's added yet, in the page's own colours */
export function PhotoSpot({ colors, style, onPress }: { colors: [string, string]; style?: object; onPress?: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Add a photo here" onPress={onPress} style={[{ overflow: "hidden", alignItems: "center", justifyContent: "center" }, style]}><LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={FILL} /><View style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(30,20,15,0.42)" }}><Icon name="image" size={21} color="#FFF8EC" /></View></Pressable>;
}
