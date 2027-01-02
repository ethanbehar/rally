// The page editor's tools. On a computer they're a column of shelves like Canva's (templates, style, text, photos…), each
// opening beside itself; on a phone the same shelves are one list. Also the looks: templates, and everything about one
// that can be changed after it's picked.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { createContext, createElement, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { alignOf, CoverName, CoverPhoto } from "./Cover";
import { Icon, type IconName } from "./Icon";
import { BlockArt } from "./BlockArt";
import { FxPicker } from "./PhotoFx";
import { Chip, Row, Segmented, T, Toggle } from "./ui";
import { useFace } from "./Vibe";
import type { BlockKind, OrgPage, PageSection } from "@/lib/api";
import { BLOCKS, BOOK_BLOCKS, metaOf } from "@/lib/orgBlocks";
import { publicUrl } from "@/lib/supabase";
import { fonts, LetterCtx, rad, useColors } from "@/lib/theme";
import { backOf, BACKS, BODY_FONTS, contrast, EDGES, fitName, fromColor, MOODS, PICKS, themeOf, offPhoto, TITLE_FONTS, toneOf, VIBE_GROUPS, VIBE_KEYS, vibeKey, vibeOf, VIBES, type Mood, type PageStyle, type VibeKey } from "@/lib/vibes";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
export type Shelf = "text" | "photos" | "links" | "events" | "people" | "extras";
/** four things, the same on a phone and a computer: what's on the page, its top, how it looks, and adding to it */
export type Tool = "content" | "style" | "add";
const SHELVES: { key: Shelf; icon: IconName; label: string; kinds: BlockKind[] }[] = [
  { key: "text", icon: "type", label: "text", kinds: ["text", "faq", "quotes", "stats", "now", "ticker", "stickers"] },
  { key: "photos", icon: "camera", label: "photos", kinds: ["photos", "video", "past"] },
  { key: "links", icon: "link", label: "links", kinds: ["buttons", "socials", "listen"] },
  { key: "events", icon: "cal", label: "events", kinds: ["events", "shows", "hours", "meetings", "dates", "prices", "trips", "countdown", "apply"] },
  { key: "people", icon: "people", label: "people", kinds: ["team", "subteams", "join", "reviews", "sponsors"] },
  { key: "extras", icon: "box", label: "extras", kinds: ["pages", "timeline", "plans", "goal", "official", "played", "goodfor"] },
];
export const PHOTO_LAYOUTS: [NonNullable<PageSection["layout"]>, string, [number, number, number, number, number?][]][] = [
  ["mess", "messy", [[6, 8, 50, 70, -7], [46, 24, 46, 62, 8], [22, 48, 40, 50, 3]]], ["full", "edge to edge", [[0, 0, 100, 58], [0, 60, 100, 40]]], ["strip", "film strip", [[-8, 18, 34, 64], [29, 18, 42, 64], [74, 18, 34, 64]]],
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
/** a tile's name, only while you point at it */
const NameTag = ({ on, children }: { on: boolean; children: string }) => { const c = useColors(); return on ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingVertical: 3, paddingHorizontal: 4, backgroundColor: c.ink }}><T size={11.5} weight="bold" center lines={1} color={c.bg}>{children}</T></View> : null; };
const fitsOn = (book: boolean) => (k: BlockKind) => !BLOCKS[k].legacy && (book ? BOOK_BLOCKS.includes(k) : !BLOCKS[k].book);
const hoverOf = (st: unknown) => !!(st as { hovered?: boolean }).hovered;
/** the block itself, drawn small. a phone can't point at things, so there its name stays under it */
function Tile({ k, book, here, onPick }: { k: BlockKind; book: boolean; here: string[]; onPick: Pick }) {
  const c = useColors(), m = metaOf(k, book), taken = !!m.once && here.includes(k), aimed = !!useContext(AimCtx), aim = useAim(m.add, () => onPick(k));
  return (
    <Pressable {...(taken ? {} : aim)} accessibilityLabel={`${m.add}: ${m.hint}${taken ? ", already on this page" : ""}`} accessibilityState={{ disabled: taken }} disabled={taken} onPress={() => onPick(k)} style={{ width: "48.5%", gap: 5, opacity: taken ? 0.45 : 1 }}>
      {(st) => <>
        <View style={{ width: "100%", height: 80, borderRadius: rad.md, borderWidth: 1, borderColor: hoverOf(st) || st.pressed ? c.ink : c.div, backgroundColor: c.card, paddingHorizontal: 11, justifyContent: "center", overflow: "hidden" }}><View pointerEvents="none">{<BlockArt k={k} />}</View>{taken ? <View style={{ position: "absolute", top: 6, right: 6 }}><Icon name="check" size={12} color={c.ink} stroke={3} /></View> : null}<NameTag on={aimed && hoverOf(st)}>{m.add}</NameTag></View>
        {aimed ? null : <T size={12.5} weight="semi" center lines={1}>{m.add}</T>}
      </>}
    </Pressable>);
}
function PhotoTile({ k, label, onPick }: { k: NonNullable<PageSection["layout"]>; label: string; onPick: Pick }) {
  const c = useColors(), aimed = !!useContext(AimCtx), aim = useAim(`photos, ${label}`, () => onPick("photos", { layout: k }));
  return (
    <Pressable {...aim} accessibilityLabel={`Photos, ${label}`} onPress={() => onPick("photos", { layout: k })} style={{ width: "31.3%" }}>
      {(st) => <View style={{ height: 74, borderRadius: rad.md, borderWidth: 1, borderColor: hoverOf(st) || st.pressed ? c.ink : c.div, backgroundColor: c.card, padding: 9, justifyContent: "center", overflow: "hidden" }}><LayoutArt k={k} height={54} on={hoverOf(st)} /><NameTag on={aimed && hoverOf(st)}>{label}</NameTag></View>}
    </Pressable>);
}
function TextTile({ label, more, name, onPick }: { label: ReactNode; more?: Partial<PageSection>; name: string; onPick: Pick }) {
  const c = useColors(), aim = useAim(name, () => onPick("text", more));
  return <Pressable {...aim} accessibilityRole="button" onPress={() => onPick("text", more)} style={(st) => ({ borderRadius: rad.md, borderWidth: 1, borderColor: hoverOf(st) || st.pressed ? c.ink : c.div, backgroundColor: c.card, paddingHorizontal: 16, paddingVertical: 13 })}>{label}</Pressable>;
}
const Grid = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: "3%" as unknown as number, rowGap: 14 }}>{children}</View>;
function Find({ q, setQ }: { q: string; setQ: (t: string) => void }) {
  const c = useColors();
  return (
    <View style={{ height: 42, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 12 }}>
      <Icon name="search" size={15} color={c.muted2} />
      <TextInput value={q} onChangeText={setQ} placeholder="find anything to add" placeholderTextColor={c.ph} autoCapitalize="none" accessibilityLabel="Find something to add" style={{ flex: 1, minWidth: 0, height: 40, fontSize: 15, fontFamily: fonts.body, color: c.ink, outlineStyle: "none" } as object} />
      {q ? <Pressable accessibilityLabel="Clear" hitSlop={8} onPress={() => setQ("")}><Icon name="close" size={12} color={c.muted2} /></Pressable> : null}
    </View>);
}
/** What's on one shelf. Text shows what you'd get, photos their layouts; the rest are tiles. */
function ShelfBody({ shelf, book, here, onPick }: { shelf: Shelf; book: boolean; here: string[]; onPick: Pick }) {
  const all = SHELVES.find((s) => s.key === shelf)!.kinds.filter(fitsOn(book)), rest = all.filter((k) => k !== "text" && k !== "photos");
  return (
    <View style={{ gap: 16 }}>
      {shelf === "text" ? <View style={{ gap: 8 }}>
        <TextTile name="huge words" onPick={onPick} more={{ layout: "big", title: "" }} label={<T size={25} weight="display" style={{ lineHeight: 30 }}>huge words</T>} />
        <TextTile name="heading and lines" onPick={onPick} label={<View style={{ gap: 2 }}><T size={17} weight="bold">a heading</T><T size={13.5}>with a few lines under it</T></View>} />
        <TextTile name="a little text" onPick={onPick} more={{ title: "" }} label={<T size={14}>a little text</T>} />
      </View> : null}
      {shelf === "photos" ? <Grid>{PHOTO_LAYOUTS.map(([k, label]) => <PhotoTile key={k} k={k} label={label} onPick={onPick} />)}</Grid> : null}
      {rest.length ? <Grid>{rest.map((k) => <Tile key={k} k={k} book={book} here={here} onPick={onPick} />)}</Grid> : null}
    </View>
  );
}
const hitsFor = (q: string, book: boolean) => (Object.keys(BLOCKS) as BlockKind[]).filter((k) => fitsOn(book)(k) && `${metaOf(k, book).add} ${metaOf(k, book).hint} ${metaOf(k, book).title}`.toLowerCase().includes(q.trim().toLowerCase()));
/** A phone's: every shelf in one list, one open at a time. */
export function AddList({ book, here, onPick }: { book: boolean; here: string[]; onPick: Pick }) {
  const c = useColors(), [q, setQ] = useState(""), [open, setOpen] = useState<Shelf | null>("text");
  if (q.trim()) return <View style={{ gap: 14 }}><Find q={q} setQ={setQ} /><Grid>{hitsFor(q, book).map((k) => <Tile key={k} k={k} book={book} here={here} onPick={onPick} />)}</Grid></View>;
  return (
    <View style={{ gap: 6 }}>
      <Find q={q} setQ={setQ} />
      {SHELVES.filter((s) => s.kinds.some(fitsOn(book))).map((s) => (
        <View key={s.key} style={{ borderBottomWidth: 1, borderBottomColor: c.div }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === s.key }} onPress={() => setOpen(open === s.key ? null : s.key)} style={{ flexDirection: "row", alignItems: "center", gap: 12, height: 50 }}>
            <Icon name={s.icon} size={19} color={c.ink} /><T size={16} weight="bold" style={{ flex: 1 }}>{s.label}</T>
            <View style={{ transform: [{ rotate: open === s.key ? "90deg" : "0deg" }] }}><Icon name="chevron" size={12} color={c.muted2} /></View>
          </Pressable>
          {open === s.key ? <View style={{ paddingBottom: 18 }}><ShelfBody shelf={s.key} book={book} here={here} onPick={onPick} /></View> : null}
        </View>))}
    </View>
  );
}

/** A phone's tools: one row along the bottom, and what they open rises above it while the page stays in view. */
export function PhoneTray({ title, onClose, tools, end, children }: { /** nothing open when it's empty */ title: string; onClose: () => void; tools: ReactNode; /** stays put at the right */ end?: ReactNode; children?: ReactNode }) {
  const c = useColors();
  return (
    <View>
      {title ? <View style={{ height: "44vh" as `${number}%`, maxHeight: 420, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: c.bg, shadowColor: "#1B1208", shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: -4 } }}>
        <View style={{ flexDirection: "row", alignItems: "center", height: 50, paddingLeft: 18, paddingRight: 8 }}><T size={18} weight="display" style={{ flex: 1 }}>{title}</T><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={16} color={c.muted2} /></Pressable></View>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, paddingTop: 2, paddingBottom: 24, gap: 16 }}>{children}</ScrollView>
      </View> : null}
      <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.div }}>
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: "center", minHeight: 62, paddingHorizontal: 8 }}>{tools}</ScrollView>
        {end ? <View style={{ paddingHorizontal: 8 }}>{end}</View> : null}
      </View>
    </View>);
}
export function Tools({ quick, phone, open, tool, onTool, book, here, onPick, title, onBack, children }: { /** links, added by the place they go to: first in "add" */ quick?: ReactNode; /** along the bottom of a phone; `open`: its panel is up */ phone?: boolean; open?: boolean; tool: Tool; onTool: (k: Tool) => void; book: boolean; here: string[]; onPick: Pick; /** a block is open: its name, and the way back */ title?: string; onBack: () => void; /** what's open, when it isn't a shelf */ children?: ReactNode }) {
  const c = useColors();
  const RAIL: [Tool, IconName, string][] = [["content", "list", "content"], ["style", "palette", "style"], ["add", "plus", "add"]];
  const inside = !title && tool === "add" ? <>{quick}<AddList book={book} here={here} onPick={onPick} /></> : children;
  if (phone) return (
    <PhoneTray title={open ? tool : ""} onClose={onBack} tools={RAIL.map(([k, icon, label]) => { const on = !!open && tool === k; return (
      <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onTool(k)} style={{ flexGrow: 1, width: 84, alignItems: "center", justifyContent: "center", gap: 4, height: 58 }}>
        <Icon name={icon} size={22} color={on ? c.ink : c.muted2} /><T size={12.5} weight={on ? "black" : "semi"} color={on ? c.ink : c.muted2}>{label}</T>
      </Pressable>); })}>{inside}</PhoneTray>);
  return (
    <View style={{ flex: 1, minHeight: 0, flexDirection: "row" }}>
      <ScrollView showsVerticalScrollIndicator={false} style={{ width: 82, flexGrow: 0, flexShrink: 0, borderRightWidth: 1, borderRightColor: c.div }} contentContainerStyle={{ paddingVertical: 8, gap: 1 }}>
        {RAIL.map(([k, icon, label]) => { const on = tool === k; return (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onTool(k)} style={{ alignItems: "center", gap: 3, paddingVertical: 6 }}>
            {(st) => <><View style={{ width: 40, height: 34, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.ink : hoverOf(st) ? c.edge : "transparent" }}><Icon name={icon} size={19} color={on ? c.bg : c.muted} /></View><T size={12} weight={on ? "black" : "semi"} color={on ? c.ink : c.muted2}>{label}</T></>}
          </Pressable>); })}
      </ScrollView>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 70, gap: 18 }}>
        {title ? <Pressable accessibilityRole="button" accessibilityLabel="Back to the tools" onPress={onBack} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28 }}><T size={18} weight="display" style={{ flex: 1 }}>{title}</T><Icon name="close" size={15} color={c.muted2} /></Pressable>
          : <T size={20} weight="display">{tool}</T>}
        {inside}
      </ScrollView>
    </View>
  );
}

// ---------- what's on the page ----------
const ROW = 66;
/** Everything on this page in order, its top first. Press one and it opens right there; drag its handle to move it. What you
 *  press on the page itself opens here too. */
export function ContentList({ list, on, book, top, topSays, topPic, form, onTop, onAddAt, onPick, onMove, onAdd }: { /** what the top's card has in it */ top: ReactNode; topSays: string; topPic?: string | null; /** what the open card has in it */ form?: ReactNode; onTop: () => void; /** something new between two of them */ onAddAt: (i: number) => void; list: PageSection[]; on?: string; book: boolean; onPick: (b: PageSection) => void; onMove: (id: string, to: number) => void; onAdd: () => void }) {
  const c = useColors(), [drag, setDrag] = useState<{ from: number; dy: number } | null>(null), n = list.length;
  const to = drag ? Math.max(0, Math.min(n - 1, drag.from + Math.round(drag.dy / (ROW + 8)))) : -1;
  const grab = (from: number) => (e0: unknown) => {
    const e = (e0 as { nativeEvent?: PointerEvent }).nativeEvent ?? (e0 as PointerEvent); if (e.button) return; (e0 as { preventDefault?: () => void }).preventDefault?.();
    const y0 = e.clientY, id = list[from].id; let dy = 0; 
    // an open card above folds up as you start: the list moves with it, so the one you're holding stays under the pointer
    const at = on === "top" ? -1 : list.findIndex((x) => x.id === on), openEl = at >= 0 && at < from ? here()?.querySelector<HTMLElement>(`[data-card="${on}"]`) : null, fold = openEl ? openEl.offsetHeight - ROW : 0;
    let sc = fold > 0 ? openEl!.parentElement : null; while (sc && !(sc.scrollHeight > sc.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    setDrag({ from, dy: 0 }); if (sc) { const box = sc, y = sc.scrollTop - fold; requestAnimationFrame(() => { box.scrollTop = Math.max(0, y); }); }
   
    const move = (ev: PointerEvent) => { ev.preventDefault(); dy = ev.clientY - y0; setDrag({ from, dy }); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); const t = Math.max(0, Math.min(n - 1, from + Math.round(dy / (ROW + 8)))); setDrag(null); if (t !== from) onMove(id, t); };
    window.addEventListener("pointermove", move, { passive: false }); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  const box = useRef<unknown>(null), here = () => box.current as unknown as HTMLElement | null;
  useEffect(() => { if (!on || Platform.OS !== "web") return; const t = setTimeout(() => {
    // bring the open card to where you can see it, moving only this list
    const el = here()?.querySelector<HTMLElement>(`[data-card="${on}"]`); let p = el?.parentElement ?? null; while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; if (!el || !p) return;
    const r = el.getBoundingClientRect(), b = p.getBoundingClientRect(); if (r.top < b.top + 8 || r.bottom > b.bottom - 8) p.scrollTo({ top: p.scrollTop + r.top - b.top - 12, behavior: "smooth" }); }, 30); return () => clearTimeout(t); }, [on]);
  const card = (open: boolean) => ({ borderRadius: rad.md, borderWidth: 1.5, borderColor: open ? c.ink : c.edge, backgroundColor: c.card }) as const;
  const face = (title: string, sub: string, pic: string | null | undefined, icon: IconName, open: boolean, go: () => void, label: string) => (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={label} onPress={go} style={{ flex: 1, minWidth: 0, height: "100%", flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 11, paddingRight: 4 }}>
      <View style={{ width: 42, height: 42, borderRadius: rad.sm, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}>{pic && !/\.(mp4|mov|webm)$/i.test(pic) ? <Image source={{ uri: publicUrl("media", pic)! }} style={{ width: 42, height: 42 }} contentFit="cover" /> : <Icon name={icon} size={18} color={c.ink} />}</View>
      <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis lines={1}>{title}</T><T size={12.5} color={c.muted2} asis lines={1}>{sub}</T></View>
      <View style={{ width: 22, alignItems: "center", transform: [{ rotate: open ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={11} color={c.muted2} stroke={2.4} /></View>
    </Pressable>);
  // between two cards, as the mouse goes over it
  const gap = (i: number, end?: boolean) => drag ? null : <Pressable {...({ dataSet: { gap: "1" } } as object)} accessibilityRole="button" accessibilityLabel={end ? "Add something at the end" : "Add something here"} onPress={() => onAddAt(i)} style={{ position: "absolute", left: 0, right: 0, [end ? "bottom" : "top"]: -18, height: 26, zIndex: 8, flexDirection: "row", alignItems: "center" }}><View style={{ flex: 1, height: 2, borderRadius: 1, backgroundColor: c.ink, opacity: 0.25 }} /><View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.ink }}><Icon name="plus" size={12} color={c.bg} stroke={3} /></View><View style={{ flex: 1, height: 2, borderRadius: 1, backgroundColor: c.ink, opacity: 0.25 }} /></Pressable>;
  const inside = { padding: 12, paddingTop: 14, gap: 14, borderTopWidth: 1, borderTopColor: c.div } as const;
  return (
    <View ref={box as never} style={{ gap: 14 }}>
      <Pressable accessibilityRole="button" onPress={onAdd} style={({ pressed }) => ({ height: 46, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 })}><Icon name="plus" size={15} color={c.bg} stroke={2.8} /><T size={15.5} weight="bold" color={c.bg}>add</T></Pressable>
      <View style={{ gap: 8 }}>
        <View {...({ dataSet: { card: "top" } } as object)} style={card(on === "top")}>
          <View style={{ height: ROW - 3 }}>{face(topSays || "top", topSays ? "top" : "", topPic, "image", on === "top", onTop, "Work on the top")}</View>
          {on === "top" ? <View style={inside}>{top}</View> : null}
        </View>
        {list.map((b, i) => {
          const m = metaOf(b.kind, book), items = (b.items ?? []).filter((x) => x.a || x.img), says = (b.title || (b.kind === "photos" ? "" : b.body || items[0]?.a) || "").replace(/\s+/g, " ").trim(), many = items.length > 1 ? `${items.length} ${b.kind === "photos" ? "photos" : "things"}` : "";
          const me = drag?.from === i, off = !drag || me ? 0 : i > drag.from && i <= to ? -(ROW + 8) : i < drag.from && i >= to ? ROW + 8 : 0;
          return (
            <View key={b.id} {...({ dataSet: { card: b.id } } as object)} style={{ ...card(on === b.id), zIndex: me ? 5 : 0, transform: [{ translateY: me ? drag!.dy : off }], ...(me ? { shadowColor: "#1B1208", shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } } : { transitionProperty: "transform", transitionDuration: drag ? "150ms" : "0ms" }) } as object}>
              {gap(i)}{i === n - 1 ? gap(n, true) : null}
              <View style={{ height: ROW - 3, flexDirection: "row", alignItems: "center" }}>
                {face(says || m.add, [says ? m.add : "", many].filter(Boolean).join(" · "), b.kind === "photos" ? items[0]?.img : null, m.icon as IconName, on === b.id, () => onPick(b), `Work on ${says || m.add}`)}
                {n > 1 ? <View accessibilityLabel={`Move ${says || m.add}`} onPointerDown={grab(i) as never} style={{ width: 40, height: "100%", alignItems: "center", justifyContent: "center", gap: 4, cursor: "grab", touchAction: "none" } as object}>{[0, 1].map((r) => <View key={r} style={{ width: 16, height: 2, borderRadius: 1, backgroundColor: c.muted }} />)}</View> : null}
              </View>
              {/* put away while something's being dragged, so every card is the same height */}
              {on === b.id && form && !drag ? <View style={inside}>{form}</View> : null}
            </View>);
        })}
      </View>
      {n ? null : <T size={14.5} color={c.muted2} center style={{ paddingVertical: 8 }}>nothing on this page yet</T>}
    </View>);
}

// ---------- its top ----------
type Spot = NonNullable<PageStyle["spot"]>;
/** how the top can be laid out. each is drawn small: a photo, and where the name goes [left, top, width, height] */
const TOPS: [Spot, string, [number, number, number, number, number?][], [number, number, number]][] = [
  ["badge", "round photo", [[34, 14, 32, 42, 50]], [26, 68, 48]], ["low", "full photo", [[0, 0, 100, 100]], [16, 70, 68]], ["middle", "name in the middle", [[0, 0, 100, 100]], [16, 42, 68]],
  ["card", "framed photo", [[12, 12, 76, 50, 6]], [20, 72, 60]], ["flyer", "flyer", [[18, 34, 64, 42, 4]], [10, 12, 80]], ["split", "side by side", [[52, 10, 40, 80, 6]], [8, 40, 38]],
  ["scatter", "scattered", [[6, 10, 28, 30, 4], [66, 8, 28, 30, 4], [8, 62, 28, 30, 4], [64, 60, 28, 30, 4]], [24, 44, 52]], ["pair", "two photos", [[8, 40, 40, 50, 4], [52, 40, 40, 50, 4]], [8, 14, 72]], ["top", "name on top", [[0, 0, 100, 100]], [12, 12, 76]],
];
function TopLayouts({ page, onSave }: { page: OrgPage; onSave: (p: OrgPage) => void }) {
  const c = useColors(), v = vibeOf(page); if (!v) return null;
  const overIt = (k: Spot) => !offPhoto({ spot: k });
  return <Grid>{TOPS.map(([k, label, pics, [x, y, w]]) => { const on = v.spot === k; return (
    <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => onSave({ ...page, style: { ...(page.style ?? {}), spot: k } })} style={{ width: "31.3%", gap: 6 }}>
      <View style={{ height: 78, borderRadius: rad.md, borderWidth: 2, borderColor: on ? c.ink : c.div, backgroundColor: c.card, overflow: "hidden" }}>
        {pics.map(([a, b, pw, ph, r], n) => <View key={n} style={{ position: "absolute", left: `${a}%`, top: `${b}%`, width: `${pw}%`, height: `${ph}%`, borderRadius: r ?? 0, backgroundColor: c.grey1 }} />)}
        <View style={{ position: "absolute", left: `${x}%`, top: `${y}%`, width: `${w}%`, height: 8, borderRadius: 3, backgroundColor: overIt(k) ? "#FFFDF6" : c.ink }} />
      </View>
      <T size={12.5} weight={on ? "bold" : "semi"} center lines={1}>{label}</T>
    </Pressable>); })}</Grid>;
}

// ---------- the look ----------
/** photo layouts that suit each template, for the empty spots it starts with */
const SPOTS: Partial<Record<VibeKey, NonNullable<PageSection["layout"]>>> = { desktop: "two", kraft: "mess", hello: "grid", seventies: "mess", reel: "strip", flyer: "full", postcard: "two", ink: "two", studio: "tall", broadcast: "grid", midnight: "two", lodge: "strip", supper: "grid", clubhouse: "grid", afterglow: "two", summit: "mess", roadtrip: "strip", typed: "strip", magazine: "tall", sunrise: "two", arcade: "grid", varsity: "full", poster: "full", velvet: "full", haze: "two", quiet: "tall", garden: "two" };
/** Picking a template sets everything about the look at once, in the colour they picked first if they did, and leaves
 *  photo spots to fill if the page has none. */
export const wear = (page: OrgPage, key: VibeKey | null, id: () => string): OrgPage => {
  const th = themeOf(page.style), p: OrgPage = { ...page, vibe: key ?? undefined, tone: 0, style: key && th ? fromColor(th[0], th[1], key) : undefined };
  if (!key || (page.sections ?? []).some((s) => s.kind === "photos")) return p;
  return { ...p, sections: [...(page.sections ?? []), { id: id(), kind: "photos", title: "", look: "plain", layout: SPOTS[key] ?? "mess", items: [] }] };
};
/** The first choice: one colour, and whether the page is light, full of it, or dark. */
function ColorFirst({ page, onSave }: { page: OrgPage; onSave: (p: OrgPage) => void }) {
  const c = useColors(), th = themeOf(page.style), own = th && !PICKS.includes(th[0]);
  const set = (x: string, mood: Mood) => { const k = vibeKey(page); onSave({ ...page, tone: 0, style: k ? { ...page.style, tintBy: undefined, tint: undefined, ...fromColor(x, mood, k) } : { theme: `${x}:${mood}` } }); };
  const off = () => { const { theme: _t, paper: _a, ink: _b, hot: _c, name: _d, tint: _e, ...keep } = page.style ?? {}; onSave({ ...page, style: Object.keys(keep).length ? keep : undefined }); };
  const dot = { width: 32, height: 32, borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center" } as const, ring = (on: boolean) => ({ padding: 2, borderRadius: 20, borderWidth: 2, borderColor: on ? c.ink : "transparent" });
  return (
    <View style={{ gap: 10 }}>
      <T size={14.5} weight="bold">pick a color</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, marginLeft: -4 }}>
        {PICKS.map((x) => <Pressable key={x} accessibilityRole="radio" accessibilityState={{ checked: th?.[0] === x }} accessibilityLabel={`Color ${x}`} onPress={() => set(x, th?.[1] ?? "light")} style={ring(th?.[0] === x)}><View style={[dot, { backgroundColor: x }]} /></Pressable>)}
        <View style={ring(!!own)}><View style={[dot, own ? { backgroundColor: th![0] } : Platform.OS === "web" ? ({ backgroundImage: "conic-gradient(#E4572E,#E9A21F,#5B9A3A,#1C7C8C,#2F6BD8,#8A3FD4,#D63384,#E4572E)" } as object) : { backgroundColor: c.soft }]}>{Platform.OS === "web" ? createElement("input", { type: "color", value: (th?.[0] ?? "#c8102e").toLowerCase(), "aria-label": "Any color", onChange: (e: { target: { value: string } }) => set(e.target.value, th?.[1] ?? "light"), style: { position: "absolute", inset: -8, width: 60, height: 60, opacity: 0, cursor: "pointer" } }) : null}</View></View>
      </View>
      {th ? <Row gap={10} style={{ justifyContent: "space-between" }}><Segmented options={MOODS} value={th[1]} onChange={(m) => set(th[0], m)} /><T size={13} weight="bold" color={c.roseInk} onPress={off}>clear</T></Row> : null}
    </View>);
}
/** The templates, each shown with your own name and photo. */
export function StylePicker({ page, name, photo, onPick }: { page: OrgPage; name: string; photo?: string | null; onPick: (key: VibeKey | null) => void }) {
  const c = useColors(), now = vibeKey(page), th = themeOf(page.style), [W, setW] = useState(0), [kind, setKind] = useState("all");
  useFace(...VIBE_KEYS.map((k) => VIBES[k].font));
  const tile = (key: VibeKey | null) => {
    const on = now === key, base = key ? VIBES[key] : null, p2 = { ...page, vibe: key ?? undefined, tone: 0, style: key && th ? fromColor(th[0], th[1], key) : undefined, cover_clip: undefined }, x = base ? vibeOf(p2) : null, t = x ? toneOf(x, 0) : null, src = page.banner_path ?? photo;
    const nm = (most: number, al: "left" | "center" | "right") => <CoverName page={p2} name={name} px={fitName(name, x!, W - (x!.frame ? 74 : 30), most)} align={al} />;
    return (
      <Pressable key={key ?? "rally"} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={x?.name ?? "rally"} onPress={() => onPick(key)} style={{ width: "48.5%", gap: 5 }}>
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
  const list = VIBE_GROUPS.find((g) => g[0] === kind)?.[1];
  return (
    <View style={{ gap: 14 }}>
      <Row gap={6} style={{ flexWrap: "wrap" }}>{["all", ...VIBE_GROUPS.map((g) => g[0])].map((k) => <Chip key={k} label={k} on={kind === k} onPress={() => setKind(k)} />)}</Row>
      <View onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width * 0.485))} accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 }}>{[...(list ?? VIBE_KEYS), ...(list ? [] : [null])].map(tile)}</View>
    </View>);
}

/** A colour, its name, and the computer's own colour picker behind the swatch. */
function Swatch({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string | null }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: value, borderWidth: 1, borderColor: "rgba(78,68,64,0.2)", overflow: "hidden" }}>
        {Platform.OS === "web" ? createElement("input", { type: "color", value: value.toLowerCase(), "aria-label": label, onChange: (e: { target: { value: string } }) => onChange(e.target.value), style: { position: "absolute", inset: -8, width: 60, height: 60, opacity: 0, cursor: "pointer" } }) : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}><T size={14.5} weight="bold">{label}</T>{hint ? <T size={12.5} color={c.roseInk}>{hint}</T> : null}</View>
      <TextInput key={value} defaultValue={value.toLowerCase()} accessibilityLabel={`${label}, as a code`} autoCapitalize="none" maxLength={7} onEndEditing={(e) => { const v = e.nativeEvent.text.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) onChange(v.startsWith("#") ? v : `#${v}`); }} style={{ width: 84, height: 34, borderRadius: rad.sm, paddingHorizontal: 9, fontSize: 13, fontFamily: fonts.body, color: c.muted2, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, outlineStyle: "none" } as object} />
    </View>);
}
/** Colours, lettering and the page itself. The template filled these in; anything changed here stays changed. */
export function StylePanel({ page, name, photo, start, top, onSave, onPick, about }: { photo?: string | null; /** open on this part */ start?: "photo" | "templates" | "colors" | "fonts" | "page"; /** the page's top rather than its look: how it's laid out, its photo, and `about` */ top?: boolean; /** what the page is: its kind, handle, small picture */ about?: ReactNode; page: OrgPage; name: string; onSave: (p: OrgPage) => void; onPick: (key: VibeKey | null) => void }) {
  const c = useColors(), v = vibeOf(page), [part, setPart] = useState<"" | "templates" | "colors" | "fonts" | "page" | "photo">(start ?? (!top && !v ? "templates" : ""));
  const [which, setWhich] = useState<"title" | "words">("title");
  useFace(...(part === "fonts" ? [...TITLE_FONTS.map((f) => f.letters.display), ...BODY_FONTS.map((f) => f.body ?? "")] : [""]));
  const bar = <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${top ? "top" : "style"}`} hitSlop={6} onPress={() => setPart("")} style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", minHeight: 30 }}><Icon name="back" size={15} color={c.muted2} /><T size={15.5} weight="bold">{{ templates: "template", colors: "colors", fonts: "fonts", page: "background", photo: "photo effects", "": "" }[part]}</T></Pressable>;
  // the front of it: each thing you can change, drawn as it is now
  const open = (key: typeof part, label: string, now: string, thumb: ReactNode) => (
    <Pressable key={key} accessibilityRole="button" onPress={() => setPart(key)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 14, height: 68, paddingHorizontal: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, backgroundColor: hoverOf(st) ? c.press : c.card })}>
      <View style={{ width: 46, height: 46, borderRadius: rad.sm, overflow: "hidden", borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center", backgroundColor: c.bg }}>{thumb}</View>
      <T size={15.5} weight="bold" style={{ flex: 1 }}>{label}</T><T size={13.5} color={c.muted2} lines={1} style={{ maxWidth: 120 }}>{now}</T><Icon name="chevron" size={12} color={c.muted} />
    </Pressable>);
  if (!part) {
    const t = v ? toneOf(v, page.tone) : null, st = page.style ?? {}, key = vibeKey(page);
    const fx = v && t ? open("photo", "photo effects", v.fx?.length ? v.fx.length + " on" : "none", <Icon name="star" size={18} color={c.ink} />) : null;
    if (top) return <View style={{ gap: 22 }}>
      {v ? <View style={{ gap: 12 }}><T size={14} weight="bold" color={c.muted2}>layout</T><TopLayouts page={page} onSave={onSave} /></View> : <T size={14.5} color={c.muted2} style={{ lineHeight: 21 }}>pick a template in style to choose how the top is laid out.</T>}
      {fx}
      {about ? <View style={{ gap: 14, borderTopWidth: 1, borderTopColor: c.div, paddingTop: 20 }}>{about}</View> : null}
    </View>;
    return <View style={{ gap: 10 }}>
      {open("templates", "template", key ? VIBES[key].name : "rally's own", <View style={{ width: 46, height: 46, backgroundColor: t?.paper ?? c.soft, alignItems: "center", justifyContent: "center" }}>{v ? <LetterCtx.Provider value={{ ...v.letters, size: 1 }}><T size={20} weight="display" asis color={t!.hot}>Aa</T></LetterCtx.Provider> : null}</View>)}
      {v && t ? <>
        <T size={14} weight="bold" color={c.muted2} style={{ paddingTop: 12, paddingLeft: 2 }}>make it yours</T>
        {open("colors", "colors", "", <View style={{ flexDirection: "row", width: 46, height: 46 }}>{[t.paper, t.hot, t.ink].map((h, n) => <View key={n} style={{ flex: 1, backgroundColor: h }} />)}</View>)}
        {open("fonts", "fonts", TITLE_FONTS.find((f) => (st.font ? f.key === st.font : f.letters.display === v.font))?.name ?? "", <LetterCtx.Provider value={{ ...v.letters, size: 1 }}><T size={20} weight="display" asis>Aa</T></LetterCtx.Provider>)}
        {open("page", "background", BACKS.find(([k]) => k === (v.back ?? "plain"))?.[1] ?? "", <View style={{ width: 46, height: 46, backgroundColor: t.paper, ...(Platform.OS === "web" ? backOf(v, t) : null) } as object} />)}
        {fx}
      </> : null}
    </View>;
  }
  if (part === "templates") return <View style={{ gap: 18 }}>{bar}<ColorFirst page={page} onSave={onSave} /><View style={{ gap: 10 }}><T size={14.5} weight="bold">then a template</T><StylePicker page={page} name={name} photo={photo} onPick={onPick} /></View></View>;
  if (!v) return <View style={{ gap: 14 }}>{bar}<T size={14.5} color={c.muted2} style={{ lineHeight: 21 }}>this page uses rally's own look. pick a template first, then change its colors, fonts and background here.</T><Pressable accessibilityRole="button" onPress={() => setPart("templates")} style={{ height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: c.ink }}><T size={15} weight="bold" color={c.bg}>see the templates</T></Pressable></View>;
  const s = page.style ?? {}, t = toneOf(v, page.tone), base = VIBES[vibeKey(page)!], set = (x: PageStyle) => onSave({ ...page, style: { ...s, ...x } });
  const hard = contrast(t.paper, t.ink) < 4.5 ? "hard to read on that background" : null;
  const tick = <Icon name="check" size={15} color={c.ink} stroke={2.6} />;
  const line = (label: string, kids: ReactNode) => <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46 }}><T size={14.5} weight="bold" style={{ flex: 1 }}>{label}</T>{kids}</View>;
  const fontRow = (key: string, label: string, on: boolean, face: ReactNode, go: () => void) => (
    <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={go} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 50, marginHorizontal: -8, paddingHorizontal: 10, borderRadius: rad.md, backgroundColor: on ? c.soft : hoverOf(st) ? c.press : "transparent" })}>
      <View style={{ flex: 1, minWidth: 0, height: 40, overflow: "hidden", justifyContent: "center" }}>{face}</View><T size={12.5} color={c.muted2}>{label}</T>{on ? tick : null}
    </Pressable>);
  const titleNow = s.font ?? TITLE_FONTS.find((f) => f.letters.display === base.font)?.key, wordsNow = s.body ?? BODY_FONTS.find((f) => f.body === base.letters.body)?.key ?? "figtree";
  const changed = Object.keys(s).length > 0;
  return (
    <View style={{ gap: 14 }}>
      {bar}
      {part === "colors" ? <>
        <View style={{ gap: 8 }}>
          <T size={13} weight="bold" color={c.muted2}>ready-made</T>
          <Row gap={8} style={{ flexWrap: "wrap" }}>{base.tones.map((x, n) => { const on = (page.tone ?? 0) % base.tones.length === n && !s.paper && !s.ink && !s.hot && !s.name; return (
            <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Colors ${n + 1}`} onPress={() => { const { theme: _t, paper: _a, ink: _b, hot: _c, name: _d, tint: _e, ...keep } = s; onSave({ ...page, tone: n, style: Object.keys(keep).length ? keep : undefined }); }} style={{ width: 58, height: 38, borderRadius: rad.sm, borderWidth: 2, borderColor: on ? c.ink : c.div, overflow: "hidden", flexDirection: "row" }}>
              {[x.paper, x.ink, x.hot].map((h, k) => <View key={k} style={{ flex: k ? 1 : 2, backgroundColor: h }} />)}
            </Pressable>); })}</Row>
        </View>
        <View>
          <Swatch label="background" value={t.paper} onChange={(x) => set({ paper: x })} />
          <Swatch label="words" value={t.ink} hint={hard} onChange={(x) => set({ ink: x })} />
          <Swatch label="buttons" value={t.hot} onChange={(x) => set({ hot: x })} />
          <Swatch label="title" value={t.name} onChange={(x) => set({ name: x })} />
        </View>
      </> : part === "photo" ? <>
        <T size={13} weight="bold" color={c.muted2}>on top of the big photo</T>
        <FxPicker fx={v.fx} by={v.fxBy} src={page.banner_path ?? photo} hot={t.hot} paper={t.paper} onChange={(fx, fxBy) => set({ fx, fxBy })} />
        <View>
          <Swatch label="tint" value={t.wash?.[0] ?? "#1e1611"} onChange={(x) => set({ tint: x, tintBy: t.wash?.[1] || 0.4 })} />
          {t.wash ? <View style={{ paddingLeft: 46 }}><Segmented options={[["0", "none"], ["0.3", "a little"], ["0.6", "more"], ["0.9", "a lot"]]} value={String([0, 0.3, 0.6, 0.9].reduce((a, b) => (Math.abs(b - t.wash![1]) < Math.abs(a - t.wash![1]) ? b : a)))} onChange={(x) => set({ tintBy: Number(x) })} /></View> : null}
        </View>
        {offPhoto(v) || v.spot === "side" ? null : <><T size={13} weight="bold" color={c.muted2}>how it ends</T><Segmented options={EDGES} value={v.edge ?? "straight"} onChange={(x) => set({ edge: x })} /></>}
      </> : part === "fonts" ? <>
        <Segmented options={[["title", "title"], ["words", "everything else"]]} value={which} onChange={setWhich} />
        {which === "title" ? <>
          {line("capitals", <Toggle value={!!v.letters.upper} onValueChange={(x) => set({ upper: x })} accessibilityLabel="Title in capitals" />)}
          {line("size", <Segmented options={[["0.75", "S"], ["1", "M"], ["1.25", "L"], ["1.5", "XL"]]} value={String(s.size ?? 1)} onChange={(x) => set({ size: Number(x) })} />)}
          {line("one line in script", <Toggle value={!!v.say} onValueChange={(x) => set({ say: x ? "script" : "plain" })} accessibilityLabel="The one line in a script" />)}
          <View style={{ gap: 2 }}>{TITLE_FONTS.map((f) => fontRow(f.key, f.name, titleNow === f.key, <LetterCtx.Provider value={{ ...f.letters, size: 1, upper: v.letters.upper }}><T size={Math.round(19 * f.letters.size)} weight="display" asis lines={1}>{name}</T></LetterCtx.Provider>, () => set({ font: f.key })))}</View>
        </> : <View style={{ gap: 2 }}>{BODY_FONTS.map((f) => fontRow(f.key, f.name, wordsNow === f.key, <LetterCtx.Provider value={{ display: fonts.display, size: 1, line: 1.2, track: 0, body: f.body ?? fonts.body, bold: f.bold ?? fonts.bodyBold }}><T size={16} asis lines={1}>come say hi on friday</T></LetterCtx.Provider>, () => set({ body: f.key })))}</View>}
      </> : <>
        <T size={13} weight="bold" color={c.muted2}>background</T>
        <Grid>{BACKS.map(([k, label]) => { const on = (v.back ?? "plain") === k; return (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => set({ back: k })} style={{ width: "31.3%", gap: 5 }}><View style={{ height: 62, borderRadius: rad.md, borderWidth: 2, borderColor: on ? c.ink : c.div, backgroundColor: t.paper, ...(Platform.OS === "web" ? backOf({ ...v, back: k }, t) : null) } as object} /><T size={12.5} weight="semi" center>{label}</T></Pressable>); })}</Grid>
        {line("corners", <Segmented options={[["2", "square"], ["12", "soft"], ["24", "round"]]} value={String([2, 12, 24].reduce((a, b) => (Math.abs(b - (v.round ?? 2)) < Math.abs(a - (v.round ?? 2)) ? b : a)))} onChange={(x) => set({ round: Number(x) })} />)}
        {line("buttons", <Segmented options={[["solid", "filled"], ["line", "outline"]]} value={v.button} onChange={(x) => set({ button: x as "solid" | "line" })} />)}
      </>}
      {changed ? <T size={13.5} weight="bold" color={c.roseInk} onPress={() => onSave({ ...page, style: undefined })}>back to how "{base.name}" comes</T> : null}
    </View>
  );
}
/** a soft stand-in for a photo nobody's added yet, in the page's own colours */
export function PhotoSpot({ colors, style, onPress }: { colors: [string, string]; style?: object; onPress?: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Add a photo here" onPress={onPress} style={[{ overflow: "hidden", alignItems: "center", justifyContent: "center" }, style]}><LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={FILL} /><View style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(30,20,15,0.42)" }}><Icon name="image" size={21} color="#FFF8EC" /></View></Pressable>;
}
