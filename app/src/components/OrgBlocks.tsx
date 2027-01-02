// An org's page in the app: its sub-pages and blocks (see lib/orgBlocks.ts for what each block is), and for officers
// the editor, right on the page: tap "edit page", then edit, move or add blocks where they sit, manage the sub-pages,
// and set the look (colour, background, the banner pictures). Every change saves as it's made.
import { CreatorCalendar } from "@/components/CreatorCalendar";
import { dayDefault, type DayState } from "@/lib/api/creators";
import { scrollBox } from "@/lib/scrollDom";
import { NetMark } from "@/components/QuickLinks";
import { TextBar } from "./TextBar";
import { Sideways } from "@/components/Sideways";
import { dragItem, reordered, slotBox } from "@/lib/itemDrag";
import { PersonCtx } from "@/components/PageFaces";
import { SideDrawer } from "@/components/SideDrawer";
import { AddPop, TopBackground, TopLayouts, ContentList, PhoneTray } from "@/components/EditorTools";
import { Shade } from "@/lib/shade";
import { Image, ImageBackground } from "expo-image";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { createContext, createElement, Fragment, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Clip } from "./Clip";
import { LoopClip, PhotoSpread, Plain, RightNow, Sticker, Stickers, Ticker, useFace, useVibe, VibePage } from "./Vibe";
import { openMenu } from "@/lib/rightClick";
import { FxPicker } from "./PhotoFx";
import { atOf, Pix, withAt } from "./Pix";
import { framePhoto } from "@/lib/pickPhoto";
import { pickMedia as anyPhoto } from "@/lib/pickMedia";
import { SideHost, SidePanel } from "./SidePanel";
import { pick, RichBox, runs, useLooks } from "./Runs";
import type { TextLook } from "@/lib/api";
import { fontOf, headLook, isPlain, moveParts, withHead } from "@/lib/textLook";
import { AddList, AimCtx, btnArt, LayoutArt, PHOTO_LAYOUTS, PhotoSpot, StylePanel, StylePicker, Tools, wear, type Tool } from "./EditorTools";
import { isDark } from "@/lib/isDark";
import { mix, backOf, contrast, fitName, grain, hotOf, lean, paintOf, readOn, SHAPES, shapeOf, toneOf, VIBE_KEYS, vibeKey, VIBES, vibeOf, type Tone, type Vibe, type VibeKey } from "@/lib/vibes";
import { StyleSheet, Linking, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { MonthCal } from "@/components/MonthCal";
import { Icon, type IconName } from "./Icon";
import { openPhoto, openVideo } from "./PhotoViewer";
import { Player } from "./Player";
import { Avatar, Button, Field, Row, Segmented, Sheet, T, typeStyle, useToast } from "./ui";
import { OrgHoursSection } from "./OrgHours";
import type { BlockItem, BlockKind, OrgPage, PageSection } from "@/lib/api";
import { findPeople, logOrgClick, orgAlbums, orgCycle, orgHours, profile } from "@/lib/api";
import { RoundSteps, dueLine } from "./Rounds";
import { createPortal, flushSync } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { pickMedia } from "@/lib/pickMedia";
import { BOOK_BLOCKS, metaOf, ONE, ownClip, trackPlayer, accentOf, playerFor, suggestedOrder, countdownTo, daysUntil, socialOf, ACCENTS, BLOCKS, GROUPS, LOOKS, MAX_BLOCKS, MAX_INNER, MAX_TABS, blocksOn, cleanBlock, starterPage, fewOf, maxOf, hasContent, linkFor, navTabs, newBlock, newId, pageOfItem, parentOf, tabsOf, youtubeThumb, shortPh, } from "@/lib/orgBlocks";
import { frost, polished, pol } from "@/lib/frost";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, publicUrl, uploadImage, uploadVideo } from "@/lib/supabase";
import { pickBox, fonts, fx, LetterCtx, rad, useAppColors, useColors } from "@/lib/theme";

/** On a booking page: what fills the blocks that fill themselves (dates, prices, shows, reviews), and ideas for "good for". */
export const BookCtx = createContext<{ slots: Partial<Record<BlockKind, ReactNode>> & { eg?: BlockKind[]; draft?: boolean }; ideas?: string[]; /** they show work rather than sell time */ showsOff?: boolean; /** everyday help: tutoring, hair, moving */ help?: boolean; /** a block that fills itself: where more of it is made */ adds?: Record<string, [string, string]> } | null>(null);
/** What every page has (its top and its about), drawn above the blocks and edited right where it is. */
export type Fixed = ReactNode;
/** On a computer the editor is laid out like Canva: its tools are drawn into the column left of the page. */
/** a page someone has already put something on */
const hasOwn = (p: OrgPage) => !!(p.sections ?? []).length;
/** one of the header's own buttons. with a list it opens that instead of doing something */
export type HeadPic = [string, IconName, () => void, [string, IconName, () => void][]?];
export type Builder = { /** the page's settings, beside the outline and the style */ settings?: ReactNode; /** a phone: the tools are along the bottom, and what they open rises above them */ phone?: boolean; left: HTMLElement | null; /** over the page: what you can change about the block you're on, or the page's pages */ bar: HTMLElement | null; /** what "setup" opens */ basics?: ReactNode; /** goes up each time "effects" on the big photo is pressed */ ask?: number; /** how far the page's edge is outside its column */ gut?: number; /** shown as a phone: its bars are pictures only, so they fit */ slim?: boolean; /** its photo, its clip: on the top itself once it's picked */ pics?: HeadPic[]; /** adding to a block that fills itself: what the button says, and where it's made */ acts?: Partial<Record<BlockKind, [string, () => void]>> };

/** a block that isn't saved yet, with where it goes */
type Placed = PageSection & { _at?: number };

type Ev = { id: string; title: string; starts_at: string; location_name?: string | null; cover_path?: string | null };
const media = (p?: string | null) => (p ? publicUrl("media", p) : null);
/** A picture on a block: an uploaded one, or someone's profile photo ("avatar:<path>"). */
const pic = (p?: string | null) => (!p ? null : p.startsWith("avatar:") ? publicUrl("avatars", p.slice(7)) : media(p));
export type Officer = { id: string; full_name: string; avatar_path: string | null; title: string | null };
const go = (v?: string | null) => { const u = linkFor(v); if (u) Linking.openURL(u).catch(() => {}); };
/** one picture or clip filling its space; a clip shows its first frame with a play mark */
function Pic({ path, style }: { path: string; style?: object }) {
  const uri = media(path)!;
  return ownClip(path) ? <View style={[{ flex: 1 }, style]}><LoopClip uri={uri} /></View> : <Pix path={path} style={[{ flex: 1 }, style]} />;
}
const CREAM = fx.creamWarm, CREAM2 = "rgba(255,253,246,0.82)";

/** The banner at the top of an org: one picture, or a few that slowly cross-fade. */
export function BannerCycle({ paths, fallback }: { paths: string[]; fallback: React.ReactNode }) {
  const [i, setI] = useState(0);
  useEffect(() => { if (paths.length < 2) return; const t = setInterval(() => setI((n) => (n + 1) % paths.length), 5000); return () => clearInterval(t); }, [paths.length]);
  if (!paths.length) return <>{fallback}</>;
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
      {paths.map((p, n) => <Image key={p} source={{ uri: media(p)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: n === i ? 1 : 0 }} contentFit="cover" transition={900} />)}
    </View>
  );
}

/** The page's sub-pages as text tabs with a line under the one you're on (not pills). Used in the page and in the
 *  bar that pins to the top as you scroll. */
export function PageTabs({ tabs, tab, onTab, accent, inset = 16 }: { tabs: { id: string; title: string }[]; tab: string; onTab: (id: string) => void; accent: string; inset?: number }) {
  const c = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -inset }} contentContainerStyle={{ paddingHorizontal: inset, gap: 22 }}>
      {tabs.map((t) => {
        const on = t.id === tab;
        return (
          <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onTab(t.id)} hitSlop={{ top: 6, bottom: 6 }} style={{ paddingVertical: 8 }}>
            {on ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 2, height: 2.5, backgroundColor: accent }} /> : null}
            <T size={15} weight={on ? "black" : "bold"} color={on ? c.ink : c.muted2}>{t.title}</T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function OrgPageBlocks({ rev, settle, org, page, events, editable, onSave, onJoin, startEditing, officers = [], fixed, onEdit, builder, basics }: { /** goes up when the page was put back to an earlier version: whatever block was open closes */ rev?: number; /** finishes what's being typed, before an undo */ settle?: { current: () => void };
  /** settings that aren't on the page itself (a phone keeps them behind one button) */ basics?: ReactNode;
  /** the parts that are always there, drawn first */ fixed?: (editing: boolean) => Fixed; builder?: Builder; /** "edit page" opens the full-screen editor instead of editing in place */ onEdit?: () => void;
  org: { id: string; name: string }; page: OrgPage; events: Ev[]; editable: boolean;
  onSave: (next: OrgPage) => Promise<void>; onJoin?: () => void; startEditing?: boolean;
  /** the people who run the club, for the team block (it starts with them) */ officers?: Officer[];
}) {
  const c = useAppColors();
  const toast = useToast();
  const [draft, setDraft] = useState<OrgPage>(page);
  // the newest version, even between two changes made in the same breath; a reload never lands on top of one still saving
  const newest = useRef(page), saving = useRef(0);
  useEffect(() => { if (saving.current) return; newest.current = page; setDraft(page); }, [page]);
  const tabs = navTabs(draft), allTabs = tabsOf(draft);
  const [ownTab, setOwnTab] = useState(tabs[0].id);
  const [undoOrder, setUndoOrder] = useState<PageSection[] | null>(null);
  const [orderOpen, setOrderOpen] = useState(false);
  const tab = ownTab, setTab = setOwnTab;
  // for everyone looking: a section's own page, or all of something long, comes in from the side
  const [drawer, setDrawer] = useState<{ page?: string; all?: string } | null>(null);
  useEffect(() => { if (!allTabs.some((t) => t.id === tab)) setTab(tabs[0].id); }, [allTabs.map((t) => t.id).join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  const inner = allTabs.find((t) => t.id === tab && t.inner) ?? null;
  const [editing, setEditing] = useState(!!startEditing && editable);
  const bookIn = useContext(BookCtx), book = !!bookIn, slotsIn = bookIn?.slots;
  const [edit, setEdit] = useState<PageSection | null>(null);
  const [adding, setAdding] = useState<number | null>(null);   // insert position among this page's blocks
  const [lookOpen, setLookOpen] = useState(false);
  const vibe = vibeOf(draft), paint = paintOf(draft);
  const coverPhoto = (draft.sections ?? []).find((x) => x.kind === "photos")?.items?.find((x) => x.img && !ownClip(x.img))?.img ?? null;   // until there's a big photo of its own
  const accent = hotOf(draft) ?? accentOf(draft.accent);

  const save = async (next: OrgPage) => {
    const was = newest.current; newest.current = next; setDraft(next); saving.current++;
    try { await onSave(next); } catch (e) { newest.current = was; setDraft(was); toast(friendlyError(e)); } finally { saving.current--; }
  };
  const all = draft.sections ?? [];
  const here = blocksOn(draft, tab);
  // a past-events block with nothing to show yet stays hidden from visitors
  const albums = useQuery({ queryKey: ["orgAlbums", org.id], queryFn: () => orgAlbums(org.id), enabled: here.some((b) => b.kind === "past") });
  const cyc = useQuery({ queryKey: ["orgCycle", org.id], queryFn: () => orgCycle(org.id), enabled: here.some((b) => b.kind === "apply") });
  // one that fills itself and hasn't: there, to be filled, while you edit, and gone everywhere else
  const hrs = useQuery({ queryKey: ["orgHours", org.id], queryFn: () => orgHours(org.id), enabled: !book && here.some((b) => b.kind === "hours") });
  const bare = (b: PageSection) => b.kind === "events" ? !events.length : b.kind === "hours" ? !!hrs.data && !hrs.data.length : b.kind === "past" ? !b.items?.length && !!albums.data && !albums.data.some((a) => a.photos.length) : b.kind === "dates" ? !!slotsIn?.draft && !b.items?.length : !!slotsIn?.eg?.includes(b.kind) && !b.items?.length;
  const shown = editing ? here : here.filter((b) => hasContent(b) && !bare(b) && (b.kind !== "past" || !!b.items?.length || (albums.data ?? []).some((a) => a.photos.length)) && (b.kind !== "apply" || editable || !!cyc.data));
  const putBlock = (b: PageSection, at?: number) => {
    const draft = newest.current, all = draft.sections ?? [];
    let clean = cleanBlock(b);
    let tabsNext = draft.tabs, sectionsNow = all;
    if (clean.kind === "pages") {
      // each card is its own page: new cards get one, renamed cards rename theirs, removed cards take theirs with them
      const was = all.find((x) => x.id === b.id);
      const gone = new Set((was?.items ?? []).map(pageOfItem).filter(Boolean) as string[]);
      const items = (clean.items ?? []).map((i) => { const id = pageOfItem(i) ?? newId(); gone.delete(id); return { ...i, url: `page:${id}` }; });
      clean = { ...clean, items };
      const base = tabsOf(draft).filter((t) => !gone.has(t.id));
      const mine = items.map((i) => ({ id: pageOfItem(i)!, title: i.a || "untitled", inner: true }));
      tabsNext = [...base.filter((t) => !mine.some((m) => m.id === t.id)), ...mine].slice(0, MAX_TABS + MAX_INNER);
      sectionsNow = all.filter((x) => !(x.tab && gone.has(x.tab)));
    }
    const d2 = { ...draft, tabs: tabsNext };
    if (sectionsNow.some((x) => x.id === b.id)) return save({ ...d2, sections: sectionsNow.map((x) => (x.id === b.id ? clean : x)) });
    // a new block goes in where its + was: after the block before it on this page
    const before = at != null && at > 0 ? here[at - 1] : null;
    const idx = before ? sectionsNow.findIndex((x) => x.id === before.id) + 1 : at === 0 && here[0] ? sectionsNow.findIndex((x) => x.id === here[0].id) : sectionsNow.length;
    const next = [...sectionsNow]; next.splice(idx, 0, clean);
    return save({ ...d2, sections: next });
  };
  // ----- changing a block: it shows on the page as you type, and saves itself a moment after you stop -----
  const pending = useRef<{ b: PageSection; t: ReturnType<typeof setTimeout> | null } | null>(null);
  const putRef = useRef(putBlock); putRef.current = putBlock;
  const flush = () => { const w = pending.current; if (!w) return; pending.current = null; if (w.t) clearTimeout(w.t); const at = (w.b as Placed)._at, clean = { ...w.b } as Placed; delete clean._at; void putRef.current(clean, at); };
  const flushRef = useRef(flush); flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);
  const move = (b: PageSection, d: number) => {
    flushRef.current();
    const draft = newest.current, all = draft.sections ?? [], here = blocksOn(draft, tab);
    const i = here.findIndex((x) => x.id === b.id), j = i + d;
    if (j < 0 || j >= here.length) return;
    const a = all.findIndex((x) => x.id === b.id), z = all.findIndex((x) => x.id === here[j].id);
    const next = [...all]; [next[a], next[z]] = [next[z], next[a]];
    save({ ...draft, sections: next });
  };

  const bg = draft.bg?.kind ?? "plain";
  const change = (b: PageSection) => {
    setEdit(b);
    if (pending.current?.t) clearTimeout(pending.current.t);
    // a card in "sections" makes a page of its own when it saves, so those wait until you're done
    pending.current = { b, t: b.kind === "pages" ? null : setTimeout(() => flushRef.current(), 900) };
  };
  const copyBlock = (b: PageSection) => {
    flushRef.current();
    const cur = newest.current, all = cur.sections ?? [], n = all.findIndex((x) => x.id === b.id); if (n < 0 || all.length >= MAX_BLOCKS) return;
    const twin = { ...all[n], id: newId(), items: all[n].items?.map((x) => ({ ...x })) };
    void save({ ...cur, sections: [...all.slice(0, n + 1), twin, ...all.slice(n + 1)] }); setEdit(twin);
  };
  // drag a block by its grip, or (with a mouse) by any part of it: it comes along with the pointer and the others make room
  const dragged = useRef(false), point = useRef<{ x: number; y: number } | null>(null);
  const grab = (b: PageSection, loose?: boolean) => (e: { preventDefault?: () => void; stopPropagation?: () => void; clientX?: number; clientY?: number; pointerType?: string; button?: number; nativeEvent?: { clientX: number; clientY: number; pointerType?: string; button?: number } }) => {
    if (typeof document === "undefined") return;
    const ev0 = e.nativeEvent ?? (e as { clientX: number; clientY: number; pointerType?: string; button?: number }), x0 = ev0.clientX, y0 = ev0.clientY; dragged.current = false; point.current = { x: x0, y: y0 };
    if (ev0.button || (loose && ev0.pointerType !== "mouse")) return;
    if (!loose) { e.preventDefault?.(); e.stopPropagation?.(); }
    let go: null | { els: HTMLElement[]; r: { top: number; h: number }[]; from: number; to: number; gap: number; box: HTMLElement | null; s0: number; y: number; raf: number } = null;
    let slot: HTMLElement | null = null;
    // how far it goes from where it was to where it will land
    const rest = (r: { h: number }[], from: number, to: number, gap: number) => (to > from ? r.slice(from + 1, to + 1).reduce((t, x) => t + x.h + gap, 0) : -r.slice(to, from).reduce((t, x) => t + x.h + gap, 0));
    const begin = () => {
      flushRef.current();
      const els = Array.from(document.querySelectorAll<HTMLElement>("[data-bid]")).filter((x) => here.some((y) => y.id === x.dataset.bid)), from = els.findIndex((x) => x.dataset.bid === b.id); if (from < 0 || els.length < 2) return;
      let box: HTMLElement | null = els[0].parentElement; while (box && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      const r = els.map((x) => { const t = x.getBoundingClientRect(); return { top: t.top, h: t.height }; }), gap = els.length > 1 ? Math.max(0, r[1].top - r[0].top - r[0].h) : 0;
      dragged.current = true; go = { els, r, from, to: from, gap, box, s0: box?.scrollTop ?? 0, y: y0, raf: 0 };
      els.forEach((x, n) => { x.style.transition = n === from ? "box-shadow 140ms" : "transform 170ms cubic-bezier(.2,.8,.3,1)"; x.style.willChange = "transform"; });
      const me = els[from]; me.style.zIndex = "30"; me.style.opacity = "0.94"; me.style.boxShadow = "0 18px 44px rgba(40,24,14,.26)"; me.style.pointerEvents = "none"; document.body.style.cursor = "grabbing"; document.body.style.userSelect = "none";
      slot = slotBox(me, paint?.ink ?? c.ink); slot.style.borderRadius = "10px"; slot.style.zIndex = "1"; me.parentElement!.appendChild(slot); place();
      const tick = () => { if (!go) return; const top = go.box?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight }, push = go.y < top.top + 90 ? -1 : go.y > top.bottom - 90 ? 1 : 0; if (push) { go.box?.scrollBy(0, push * 11); place(); } go.raf = requestAnimationFrame(tick); };
      go.raf = requestAnimationFrame(tick);
    };
    const place = () => {
      if (!go) return; const { els, r, from, gap } = go, dy = go.y - y0 + ((go.box?.scrollTop ?? 0) - go.s0), me = r[from], top = me.top + dy, end = top + me.h;
      let to = from; for (let n = from + 1; n < r.length; n++) if (end > r[n].top + r[n].h / 2) to = n; for (let n = from - 1; n >= 0; n--) if (top < r[n].top + r[n].h / 2) to = n;
      go.to = to; els[from].style.transform = `translateY(${dy}px)`;
      if (slot) Object.assign(slot.style, { left: `${els[from].offsetLeft}px`, width: `${els[from].offsetWidth}px`, height: `${me.h}px`, top: `${els[from].offsetTop + rest(r, from, to, gap)}px` });
      els.forEach((x, n) => { if (n !== from) x.style.transform = n > from && n <= to ? `translateY(${-(me.h + gap)}px)` : n < from && n >= to ? `translateY(${me.h + gap}px)` : ""; });
    };
    const move = (ev: PointerEvent) => { if (!go) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < (loose ? 7 : 3)) return; begin(); if (!go) return; } go.y = ev.clientY; ev.preventDefault(); place(); };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      if (!go) return; const { els, r, from, to, gap, raf } = go; cancelAnimationFrame(raf); go = null;
      // it settles into its new place, and only then is the page really in that order
      const me = els[from]; if (slot) slot.style.opacity = "0";
      me.style.transition = "transform 170ms cubic-bezier(.2,.8,.3,1), box-shadow 170ms"; me.style.transform = `translateY(${rest(r, from, to, gap)}px)`; me.style.boxShadow = "none"; document.body.style.cursor = ""; document.body.style.userSelect = "";
      setTimeout(() => {
        slot?.remove(); flushSync(() => { if (to !== from) {
          const d = newest.current, on = blocksOn(d, tab), it = on.find((x) => x.id === b.id);
          if (it) { const order = on.filter((x) => x.id !== b.id); order.splice(to, 0, it); let n = 0; void save({ ...d, sections: (d.sections ?? []).map((x) => (on.some((y) => y.id === x.id) ? order[n++] : x)) }); }
        } });
        els.forEach((x) => { x.style.transition = "none"; x.style.transform = x.style.willChange = x.style.zIndex = x.style.opacity = x.style.boxShadow = x.style.pointerEvents = ""; }); requestAnimationFrame(() => els.forEach((x) => { x.style.transition = ""; }));
      }, 175);
    };
    window.addEventListener("pointermove", move, { passive: false }); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  const [head, setHead] = useState(false), [pic, setPic] = useState<number | null>(null), [fxOpen, setFxOpen] = useState(false), [near, setNear] = useState<number | null>(null), [popIn, setPopIn] = useState(false), [addPop, setAddPop] = useState(false), added = useRef(false);
  const [side, setSide] = useState<Tool>(vibeOf(page) || hasOwn(page) ? "content" : "style");   // what the left column shows on a computer
  const phone = !!builder?.phone, [tray, setTray] = useState(() => !(vibeOf(page) || hasOwn(page)));   // on a phone: what a tool opened
  const [topOn, setTopOn] = useState(false), [part, setPart] = useState<"templates" | "colors" | "fonts" | "page" | undefined>(), [partN, setPartN] = useState(0);
  const pickBlock = (b: PageSection) => { flush(); setTopOn(false); if (!phone) setSide("content"); setHeld(null); setTray(false); added.current = false; setHead(!!b.title || (!builder && !hasContent(b))); setEdit({ ...b, items: b.items?.length ? [...b.items] : slotsIn?.eg?.includes(b.kind) ? [{ a: "" }] : BLOCKS[b.kind].fields && !BLOCKS[b.kind].auto && b.kind !== "photos" ? (b.kind === "team" && officers.length ? officers.map(officerItem) : [{ a: "" }]) : b.items }); };
  const closeBlock = () => { flush(); setEdit(null); };
  if (settle) settle.current = closeBlock;
  useEffect(() => { if (rev) { pending.current = null; setEdit(null); } }, [rev]);   // eslint-disable-line react-hooks/exhaustive-deps
  const start = (kind: BlockKind, at: number, more?: Partial<PageSection>) => {
    flush();
    const b = newBlock(kind, tabs.length > 1 || inner ? tab : undefined);
    if (book) b.title = metaOf(kind, true).title;
    Object.assign(b, more);
    if (BLOCKS[kind].fields && kind !== "photos") b.items = [{ a: "" }];   // the first row is already there to type in
    setTopOn(false); if (!phone) setSide("content");
    added.current = true; setHead(!b.look && b.layout !== "big" && !(more && "title" in more)); point.current = null;
    if (BLOCKS[kind].auto) { b.items = undefined; setEdit(null); void putBlock(b, at); } else setEdit({ ...b, _at: at } as Placed);
  };
  // a block that was just added or picked is brought into view
  const editId = edit?.id;
  useEffect(() => {
    if (!editId || typeof document === "undefined") return;
    // a new one is brought into view. one you clicked stays exactly where it is, with the cursor where you clicked
    const isNew = added.current, at = point.current; added.current = false; point.current = null;
    const t = setTimeout(() => {
      const on = document.querySelector<HTMLElement>("[data-blk=on]"); if (!on) return;
      if (isNew || !builder) on.scrollIntoView({ block: builder ? "center" : "start", behavior: "smooth" });
      const boxes = Array.from(on.querySelectorAll<HTMLTextAreaElement>("[data-words]")); if ((!builder && !isNew) || builder?.phone) return;
      // a card made of rows (socials, buttons): straight into its first one
      if (!boxes.length) { if (isNew) on.querySelector<HTMLElement>("textarea,input:not([type=file])")?.focus({ preventScroll: true }); return; }
      const hit = at ? boxes.find((x) => { const r = x.getBoundingClientRect(); return at.x >= r.left - 4 && at.x <= r.right + 4 && at.y >= r.top - 3 && at.y <= r.bottom + 3; }) : isNew ? boxes[0] : undefined;
      if (hit) { hit.focus({ preventScroll: true }); if (hit.isContentEditable) { const n = hit.textContent?.length ?? 0; pick(hit, n, n); } else { const n = hit.value.length; hit.setSelectionRange(n, n); } }
    }, isNew ? 120 : 0);
    return () => clearTimeout(t);
  }, [editId]);   // eslint-disable-line react-hooks/exhaustive-deps
  const remove = (b: PageSection) => {
    if (pending.current?.t) clearTimeout(pending.current.t); pending.current = null; setEdit(null);
    if (!all.some((x) => x.id === b.id)) return;
    const was = newest.current;
    void save({ ...was, sections: (was.sections ?? []).filter((x) => x.id !== b.id) });
    toast("block removed", { label: "undo", onPress: () => { void save({ ...newest.current, sections: was.sections, tabs: was.tabs }); } });
  };
  const live: PageSection[] = !editing || !edit ? shown : shown.some((x) => x.id === edit.id) ? shown.map((x) => (x.id === edit.id ? edit : x))
    : (() => { const l = [...shown]; l.splice(Math.min((edit as Placed)._at ?? l.length, l.length), 0, edit); return l; })();
  const asked = useRef(0), [trying, setTrying] = useState<OrgPage | null>(null);
  useEffect(() => { if (builder?.ask) { asked.current = builder.ask; closeBlock(); setSide("style"); setTopOn(true); setTray(true); } }, [builder?.ask]);   // eslint-disable-line react-hooks/exhaustive-deps
  const form = edit ? <BlockForm key={edit.id} slim={!!builder} officers={officers} block={edit} tabs={inner ? [...tabs, inner] : tabs} accent={accent} onChange={change} onDone={closeBlock} /> : null;
  const [moreOpen, setMoreOpen] = useState(false), [basicsOpen, setBasicsOpen] = useState(false);
  const editRef = useRef(edit); editRef.current = edit;
  useEffect(() => { setNear(null); setPopIn(false); }, [edit?.id]);
  useEffect(() => { setPic(null); setFxOpen(false); setMoreOpen(!!builder?.phone && !!edit && !hasContent(edit) && ["video", "goodfor", "sponsors", "pages", "listen", "team", "stickers"].includes(edit.kind)); }, [edit?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  // a click on the empty space round the page lets go of the block. that's all it does: it never adds one as well
  const letGo = useRef(false);
  useEffect(() => {
    if (!builder || !editing || typeof document === "undefined") return;
    const off = (e: PointerEvent) => { const t = e.target as HTMLElement; letGo.current = !!keys.current.copy() || !!document.querySelector("[data-canvas][data-texting]"); if (!t.closest?.("[data-canvas]") || t.closest("[data-toolpill]")) return;
      const at = t.closest<HTMLElement>("[data-bid]");
      // its top opens its card in content. a block that works as it is (a calendar, a booking) is picked as you press it
      if (at) { keys.current.press(at.dataset.bid!); return; } keys.current.close(); setTopOn(!!t.closest("[data-top]")); if (t.closest("[data-top]") && !builder.phone) setSide("content"); };
    document.addEventListener("pointerdown", off); return () => document.removeEventListener("pointerdown", off);
  }, [editing, !!builder]);
  // in the card that's open, its things can be dragged into another order, and its edges drag the card itself
  const grabRef = useRef(grab); grabRef.current = grab;
  useEffect(() => {
    if (!builder || !editing || !editId || typeof document === "undefined") return;
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement, card = t.closest?.<HTMLElement>("[data-blk=on]"), b = editRef.current; if (!card || !b || t.closest("[data-toolpill],[data-gap]")) return; dragged.current = false;
      if (dragItem(e, card, paint?.ink ?? c.ink, { begun: () => { dragged.current = true; setNear(null); setPic(null); }, drop: (order) => { const x = editRef.current; if (x?.items) flushSync(() => change({ ...x, items: reordered(x.items!, order) })); } })) return;
      if (!t.closest("[contenteditable=true],textarea,input,[role=button],[role=link]")) grabRef.current(b, true)(e as never);
    };
    document.addEventListener("pointerdown", down); return () => document.removeEventListener("pointerdown", down);
  }, [!!builder, editing, editId]);   // eslint-disable-line react-hooks/exhaustive-deps
  // where the next card goes: where you pressed +, else under the one you're on, else the gap nearest the middle of the
  // screen, so the line that shows it is always somewhere you can see
  const [aim, setAim] = useState<number | null>(null), [held, setHeld] = useState<number | null>(null), [ghost, setGhost] = useState<{ x: number; y: number; name: string } | null>(null), dropAt = useRef<number | null>(null);
  const gaps = () => Array.from(document.querySelectorAll<HTMLElement>("[data-bid]")).filter((x) => here.some((y) => y.id === x.dataset.bid)).map((x) => x.getBoundingClientRect());
  const gapAt = (y: number) => gaps().filter((r) => y > r.top + r.height / 2).length;
  const landing = () => { if (dropAt.current !== null) return dropAt.current; if (held !== null) return Math.min(held, here.length); const n = edit ? here.findIndex((x) => x.id === edit.id) : -1; if (n >= 0) return n + 1; const box = typeof document === "undefined" ? null : document.querySelector("[data-canvas]")?.getBoundingClientRect(); return box ? gapAt(box.top + box.height * 0.55) : here.length; };
  const place = (kind: BlockKind, more?: Partial<PageSection>) => { setTray(false); if (dragged.current && dropAt.current === null) return; const at = landing(); dropAt.current = null; setAim(null); setHeld(null); start(kind, at, more); };
  const openAdd = () => { if (phone) { setSide("add"); setTray(true); } else setAddPop(true); };
  const aiming = {
    hover: (on: boolean) => {
      const n = on ? landing() : null; setAim(n); if (n === null) return;
      // the top of a page is one tall photo: bring the spot into view if it's hiding under it
      const el = document.querySelector("[data-canvas]"), box = el?.getBoundingClientRect(), r = gaps(), y = r[n]?.top ?? r[r.length - 1]?.bottom; if (!el || !box || y === undefined) return;
      if (y > box.bottom - 90) el.scrollBy({ top: y - box.bottom + 190, behavior: "smooth" }); else if (y < box.top + 70) el.scrollBy({ top: y - box.top - 150, behavior: "smooth" });
    },
    grab: (e0: unknown, name: string, drop: () => void) => {
      const e = (e0 as { nativeEvent?: PointerEvent }).nativeEvent ?? (e0 as PointerEvent); dragged.current = false; if (e.button || e.pointerType !== "mouse") return;
      const x0 = e.clientX, y0 = e.clientY; let on = false, at: number | null = null;
      const move = (ev: PointerEvent) => {
        if (!on) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return; on = true; dragged.current = true; document.body.style.userSelect = "none"; document.body.style.cursor = "grabbing"; }
        ev.preventDefault(); setGhost({ x: ev.clientX, y: ev.clientY, name });
        const el = document.querySelector("[data-canvas]"), box = el?.getBoundingClientRect(), over = !!box && ev.clientX > box.left && ev.clientX < box.right && ev.clientY > box.top;
        if (over && box) { if (ev.clientY > box.bottom - 80) el!.scrollBy(0, 12); else if (ev.clientY < box.top + 90) el!.scrollBy(0, -12); }
        at = over ? gapAt(ev.clientY) : null; setAim(at);
      };
      const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); if (!on) return; document.body.style.userSelect = ""; document.body.style.cursor = ""; setGhost(null); setAim(null); if (at !== null) { dropAt.current = at; drop(); } setTimeout(() => { dragged.current = false; }, 50); };
      window.addEventListener("pointermove", move, { passive: false }); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    },
  };
  const fill = async (x: PageSection) => {
    const list = await pickMedia((BLOCKS[x.kind].max ?? 30)); if (!list.length) return; toast("uploading…");
    for (const a of list) { try { const path = a.video ? await uploadVideo(a.uri, "org-page", a.mime) : await uploadImage("media", a.uri, "org-page"); const cur = editRef.current; if (cur?.id === x.id) change({ ...cur, items: [...(cur.items ?? []), { a: "", img: path }] }); } catch (e) { toast(friendlyError(e)); } }
  };
  /** the shape a picture is shown in right now, so moving it is done in the same one */
  const shapeAt = (sel: string, other: number) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && r.width > 20 && r.height > 20 ? r.width / r.height : other; };
  const setImg = (id: string, n: number, img: string) => { const cur = editRef.current; if (cur?.id === id) change({ ...cur, items: (cur.items ?? []).map((x, m) => (m === n ? { ...x, img } : x)) }); };
  const reframe = async (n: number, path?: string) => { const on = editRef.current, img = path ?? on?.items?.[n]?.img; if (!on || !img || Platform.OS !== "web") return; const at = await framePhoto(media(withAt(img, null))!, shapeAt(`[data-blk=on] [data-shot="${n}"]`, 1.33), atOf(img)); if (at) setImg(on.id, n, withAt(img, at)); };
  const swap = async (n: number) => { const on = editRef.current?.id; if (!on) return; const [a] = (await anyPhoto(1)).filter((x) => !x.video); if (!a) return; try { const path = await uploadImage("media", a.uri, "org-page"); setImg(on, n, path); setTimeout(() => { void reframe(n, path); }, 120); } catch (e) { toast(friendlyError(e)); } };
  const moveTo = (id: string, to: number) => {
    flush(); const d = newest.current, on = blocksOn(d, tab), it = on.find((x) => x.id === id); if (!it) return;
    const order = on.filter((x) => x.id !== id); order.splice(to, 0, it); let n = 0;
    void save({ ...d, sections: (d.sections ?? []).map((x) => (on.some((y) => y.id === x.id) ? order[n++] : x)) });
  };
  // a theme you press goes on the page so you can see it, and another one takes its place. it's yours once you say so; until then the old
  // look is kept to put back (Jan 2)
  const tryOn = (k: Parameters<typeof wear>[1], st?: Parameters<typeof wear>[2]) => { if (!trying) setTrying(newest.current); void save(wear(newest.current, k, st)); const el = document.querySelector("[data-canvas]"); if (el) scrollBox(el, 0, true); };
  // what the left side (or a phone's tray) has open
  const styles = (top: boolean) => <StylePanel who={book ? (bookIn?.help ? "services" : "creator") : "club"} key={(top ? "top" : "style" + partN) + builder!.ask} top={top} start={top ? (builder!.ask && asked.current === builder!.ask ? "page" : undefined) : part} photo={coverPhoto} page={draft} name={org.name} onSave={save} onPick={tryOn} about={top && phone ? builder!.basics : undefined} onHeader={phone && !top ? () => setTopOn(true) : undefined} />;
  const tryBar = trying ? <View style={{ flexDirection: "row", gap: 8, padding: 8, ...(phone ? { marginHorizontal: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge } : { padding: 12, borderTopWidth: 1, borderTopColor: c.div }) }}>
    <Button small kind="soft" label="put it back" style={{ flex: 1 }} onPress={() => { const was = trying; setTrying(null); void save({ ...newest.current, vibe: was.vibe, style: was.style, tone: was.tone }); }} />
    <Button small label="use this theme" style={{ flex: 1.3 }} onPress={() => { setTrying(null); setTray(false); setPart(undefined); setPartN((n) => n + 1); }} /></View> : null;
  const panel = !builder ? null : side === "content" ? <ContentList list={live} on={edit?.id ?? (topOn ? "top" : undefined)} book={book} topSays={org.name} topPic={draft.banner_path ?? coverPhoto}
      onTop={() => { closeBlock(); setTopOn(true); const el = document.querySelector("[data-canvas]"); if (el) scrollBox(el, 0, true); }}
      onPick={(b) => { pickBlock(b); added.current = true; }} onMove={moveTo} onAdd={() => { closeBlock(); setHeld(here.length); openAdd(); }} />
    : side === "settings" ? builder.settings : side === "add" ? null : styles(phone && topOn);
  const line = aim ?? held;
  // the end of the page: an empty card to fill, with the things people add most
  const addEnd = editing && all.length < MAX_BLOCKS ? <Plain><AddCard ink={paint?.ink} onMore={() => { if (letGo.current) { closeBlock(); return; } closeBlock(); if (builder) { setHeld(here.length); openAdd(); } else setAdding(shown.length); }} /></Plain> : null;
  // ctrl+c, x, v and d on a block, delete, and pasting a picture or words straight onto the page
  const keys = useRef<{ copy: () => PageSection | null; cut: () => void; paste: (b: PageSection) => void; words: (t: string) => void; pics: (f: File[]) => Promise<void>; twin: () => void; gone: () => void; close: () => void; press: (id: string) => void }>(null as never);
  const fresh = (b: PageSection): PageSection => ({ ...b, id: newId(), tab: tabs.length > 1 || inner ? tab : undefined });
  const spot = () => { const n = edit ? shown.findIndex((x) => x.id === edit.id) : -1; return n < 0 ? shown.length : n + 1; };
  keys.current = {
    copy: () => edit, cut: () => { if (edit) remove(edit); }, gone: () => { if (edit) remove(edit); }, twin: () => { if (edit) copyBlock(edit); }, close: closeBlock, press: (id) => { const b = live.find((x) => x.id === id); if (b && book && BLOCKS[b.kind].auto && edit?.id !== id) pickBlock(b); },
    paste: (b) => { const at = spot(), meta = metaOf(b.kind, book); closeBlock(); if (!BLOCKS[b.kind] || (book ? !BOOK_BLOCKS.includes(b.kind) : BLOCKS[b.kind].book)) { toast("that block doesn't go on this kind of page"); return; } if (meta.once && here.some((x) => x.kind === b.kind)) { toast("this page already has one of those"); return; } void putBlock(fresh(b), at); },
    words: (t) => { const at = spot(); closeBlock(); void putBlock({ ...newBlock("text", tabs.length > 1 || inner ? tab : undefined), title: "", body: t.slice(0, maxOf("text", "body")) }, at); },
    pics: async (files) => {
      const open = edit?.kind === "photos" ? edit : null, at = spot(); closeBlock(); toast("adding your picture…");
      try {
        const items = []; for (const f of files.slice(0, 10)) { const u = URL.createObjectURL(f); try { items.push({ a: "", img: await uploadImage("media", u, "org-page") }); } finally { URL.revokeObjectURL(u); } }
        const had = open && (newest.current.sections ?? []).find((x) => x.id === open.id);
        if (had) await putBlock({ ...had, items: [...(had.items ?? []), ...items].slice(0, 30) }); else await putBlock({ ...newBlock("photos", tabs.length > 1 || inner ? tab : undefined), title: "", layout: items.length > 1 ? "two" : "full", items }, at);
      } catch (e) { toast(friendlyError(e)); }
    },
  };
  useEffect(() => {
    if (!editing || typeof document === "undefined" || !builder) return;
    const MARK = "rally-block:", typing = () => { const t = document.activeElement as HTMLInputElement | null; return t && (/^(INPUT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable) ? t : null; };
    // words picked out in a box, or on the page, are copied as words
    const some = () => { const t = typing(); return t && !t.isContentEditable ? t.selectionStart !== t.selectionEnd : !!String(document.getSelection() ?? "").trim(); };
    const copy = (e: ClipboardEvent) => { const b = keys.current.copy(); if (!b || some()) return; e.preventDefault(); e.clipboardData?.setData("text/plain", MARK + JSON.stringify(b)); if (e.type === "cut") keys.current.cut(); else toast("copied. paste it anywhere, even on another page"); };
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/")); if (files.length) { e.preventDefault(); void keys.current.pics(files); return; }
      const t = e.clipboardData?.getData("text/plain") ?? "";
      if (t.startsWith(MARK)) { e.preventDefault(); try { const b = JSON.parse(t.slice(MARK.length)) as PageSection; if (b && typeof b.kind === "string") keys.current.paste(b); } catch { /* not one of ours */ } return; }
      if (!typing() && t.trim()) { e.preventDefault(); keys.current.words(t.trim()); }
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopImmediatePropagation();   /* lets go of the block; it never leaves the editor */ (document.activeElement as HTMLElement | null)?.blur?.(); keys.current.close(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d" && keys.current.copy()) { e.preventDefault(); keys.current.twin(); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && !typing() && keys.current.copy()) { e.preventDefault(); keys.current.gone(); }
    };
    document.addEventListener("copy", copy); document.addEventListener("cut", copy); document.addEventListener("paste", paste); document.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("copy", copy); document.removeEventListener("cut", copy); document.removeEventListener("paste", paste); document.removeEventListener("keydown", key, true); };
  }, [editing, !!builder]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SideHost.Provider value={builder && !phone ? (builder.left as HTMLElement | null) ?? null : null}><VibePage page={draft} id={org.id} style={{ gap: vibe ? vibe.gap : editing ? 14 : 24, marginHorizontal: -16, paddingHorizontal: 16, paddingVertical: vibe ? 18 : bg === "plain" ? 0 : 16, overflow: builder ? "visible" : "hidden" }}>
      {/* the page's background: a soft wash of the club's colour, or a photo seen faintly through the cream */}
      {!vibe && bg === "wash" ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: accent, opacity: 0.1 }} /> : null}
      {!vibe && bg === "photo" && draft.bg?.path ? (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
          <Image source={{ uri: media(draft.bg.path)! }} style={{ flex: 1, opacity: 0.22 }} contentFit="cover" blurRadius={2} />
        </View>
      ) : null}

      {editable && !builder && (editing || startEditing) ? (
        <Plain><Row gap={8}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: editing }} onPress={() => (onEdit ? onEdit() : setEditing(!editing))} style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, ...pol(c, editing ? c.ink : pressed ? c.press : c.soft)})}>
            <Icon name={fixed && editing ? "eye" : editing ? "check" : "edit"} size={16} color={editing ? c.bg : c.ink} /><T size={15} weight="bold" color={editing ? c.bg : c.ink}>{fixed ? (editing ? "preview" : "keep editing") : editing ? "done editing" : "edit page"}</T>
          </Pressable>
          {editing ? [["palette", "style", () => setLookOpen(true)] as const, ...(fixed ? [["tune", "", () => setBasicsOpen(true)] as const] : [])].map(([icon, label, go]) => (
            <Pressable key={icon} accessibilityRole="button" accessibilityLabel={label || "Page settings"} onPress={go} style={({ pressed }) => ({ height: 44, paddingHorizontal: 14, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 7, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}><Icon name={icon} size={17} color={c.ink} />{label ? <T size={15} weight="bold">{label}</T> : null}</Pressable>
          )) : null}
        </Row></Plain>
      ) : null}

      {/* what every page has, edited in place: no frame round it, and nothing to move. it stays as you go from page to page */}
      {!inner && fixed ? builder && !phone && editing ? <View>{fixed(editing)}{topOn ? <Plain><TopTools slim={!!builder.slim} gut={builder.gut ?? 0} pics={builder.pics ?? []} page={draft} photo={coverPhoto} onSave={(p) => { void save(p); }} /></Plain> : null}</View> : fixed(editing) : null}
      {/* inside a section's own page (an activity, a project): the way back, and its name */}
      {inner ? (
        <View style={{ gap: 6 }}>
          <Pressable accessibilityRole="button" onPress={() => setTab(parentOf(draft, inner.id))} hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
            <Icon name="back" size={14} color={accent} /><T size={13.5} weight="bold" color={accent}>{allTabs.find((t) => t.id === parentOf(draft, inner.id))?.title ?? "back"}</T>
          </Pressable>
          <T size={26} weight="display" asis>{inner.title}</T>
        </View>
      ) : null}
      {/* editing the landing page: a slim note that there's a suggested order (what visitors look for first). "see it"
          shows the whole order with what moves; X hides it for good */}
      {editing && !vibe && !book && !inner && tab === tabs[0].id && !draft.order_tip_off && (undoOrder || here.some((b, i) => suggestedOrder(here)[i]?.id !== b.id)) ? (
        <View style={{ borderRadius: rad.lg, padding: 12, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.butter }}>
          <View style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.butterInk, alignItems: "center", justifyContent: "center" }}><Icon name="star" size={16} color={c.butter} /></View>
          <View style={{ flex: 1 }}>
            <T size={14.5} weight="black">{undoOrder ? "reordered" : "a suggested order"}</T>
            <T size={12.5} color={c.muted2}>{undoOrder ? "what visitors look for first is at the top" : "what visitors look for first, at the top"}</T>
          </View>
          {undoOrder ? <Button small kind="soft" label="undo" onPress={() => { save({ ...draft, sections: undoOrder }); setUndoOrder(null); }} />
            : <Button small label="see it" onPress={() => setOrderOpen(true)} />}
          <Pressable accessibilityRole="button" accessibilityLabel="Don't suggest an order" hitSlop={10} onPress={() => { setUndoOrder(null); save({ ...draft, order_tip_off: true }); }}><Icon name="close" size={16} color={c.muted2} /></Pressable>
        </View>
      ) : null}
      <OrderSheet open={orderOpen} now={here} onClose={() => setOrderOpen(false)} onUse={() => {
        const order = suggestedOrder(here); const slots = all.map((x, k) => (here.some((h) => h.id === x.id) ? k : -1)).filter((k) => k >= 0);
        const next = [...all]; slots.forEach((k, n) => { next[k] = order[n]; });
        setUndoOrder(all); setOrderOpen(false); save({ ...draft, sections: next });
      }} />

      {live.map((b, i) => {
        const on = edit?.id === b.id, auto = !!BLOCKS[b.kind].auto;
        const name = metaOf(b.kind, book).add + (b.title && b.title !== metaOf(b.kind, book).add ? ` · ${b.title}` : "");
        const open = () => { if (!on && !dragged.current) pickBlock(b); };
        const grip = Platform.OS === "web" && live.length > 1 && here.some((x) => x.id === b.id) ? <View accessibilityLabel={`Drag ${name}`} onPointerDown={grab(b) as never} style={{ width: 36, height: 38, alignItems: "center", justifyContent: "center", gap: 4, cursor: "grab", touchAction: "none" } as object}>{[0, 1].map((r) => <View key={r} style={{ width: 15, height: 2, borderRadius: 1, backgroundColor: builder && !phone && edit?.id !== b.id ? "#FFF8EA" : c.ink }} />)}</View> : null;
        const another = () => { const n = (b.items ?? []).length; change({ ...b, items: [...(b.items ?? []), { a: "" }] }); setNear(n); setTimeout(() => { const all = document.querySelectorAll<HTMLElement>(`[data-blk=on] [data-words][data-nth="${n}"]`); const el = all[0] ?? null; el?.focus({ preventScroll: true }); }, 60); };
        const view = <BlockView b={b} officers={officers} accent={accent} events={events} orgName={org.name} orgId={org.id} canEdit={editable} onJoin={onJoin} empty={editing && !on && b.kind !== "dates" && (!hasContent(b) || bare(b))} go={pickBlock} act={builder?.acts?.[b.kind]?.[0]} onOpenPage={(id) => (editing ? setTab(id) : setDrawer({ page: id }))} onAll={() => setDrawer({ all: b.id })} />;
        return (
          <View key={b.id} {...({ dataSet: editing ? { bid: b.id, sec: b.id } : { sec: b.id }, ...(editing && builder ? { onContext: (x: number, y: number) => { if (!on) pickBlock(b); openMenu(x, y, [
            { label: "add something under it", icon: "plus", go: () => { closeBlock(); setHeld(i + 1); openAdd(); } },
            ...(BLOCKS[b.kind].once ? [] : [{ label: "duplicate", icon: "layers" as IconName, go: () => copyBlock(b) }]),
            { label: "move up", icon: "up", go: () => move(b, -1), off: !i }, { label: "move down", icon: "down", go: () => move(b, 1), off: i === live.length - 1 },
            { label: "delete", icon: "trash", go: () => remove(b), danger: true }]); } } : {}) } as object)} style={{ gap: 12, zIndex: on ? 5 : 0, borderRadius: rad.md }}>
            {builder && editing && line !== null && (line === i || (line >= live.length && i === live.length - 1)) ? <Plain><View pointerEvents="none" style={{ position: "absolute", left: -8, right: -8, height: 24, zIndex: 20, flexDirection: "row", alignItems: "center", ...(line === i ? { top: -12 - Math.round((vibe?.gap ?? 14) / 2) } : { bottom: -12 - Math.round((vibe?.gap ?? 14) / 2) }) }}><View style={{ flex: 1, height: 2, borderRadius: 1, backgroundColor: paint?.ink ?? c.ink, opacity: 0.35 }} /></View></Plain> : null}
            {builder && !phone && editing && i > 0 && line !== i ? <Plain><View {...({ dataSet: { gap: "1" } } as object)} style={{ position: "absolute", left: 0, right: 0, top: -11 - Math.round((vibe?.gap ?? 14) / 2), height: 22, zIndex: 8, alignItems: "center", justifyContent: "center" }}><Pressable accessibilityRole="button" accessibilityLabel="Add something here" onPress={() => { if (letGo.current) return; closeBlock(); setHeld(i); openAdd(); }} style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: c.ink }}><Icon name="plus" size={12} color={c.bg} stroke={3} /></Pressable></View></Plain> : null}
            {/* the page you're changing is the page people see: no labels or boxes round anything. tap a part and its
                words become typeable right there, with one small strip under it */}
            {!editing ? view : (
              <View {...({ dataSet: { blk: on ? "on" : "1" } } as object)} style={{ marginHorizontal: -14, paddingHorizontal: 14, paddingVertical: 12, marginVertical: -4, borderRadius: 10 }}>
                {on ? <InlineCtx.Provider value={{ b, set: change, head, near, onNear: setNear, swap: (n) => { if (!dragged.current) setPic(pic === n ? null : n); }, picked: pic, shot: (n) => { void swap(n); }, rich: !!builder && !phone && Platform.OS === "web", lean: !!builder && !phone && hasContent(b), add: () => { void fill(b); }, more: b.kind === "team" && (b.items ?? []).length < (metaOf(b.kind, book).max ?? 20) ? another : undefined }}>{view}</InlineCtx.Provider> : view}
                {on && builder ? <InBlock near={near} set={change} block={b} book={book} phone={phone} act={builder.acts?.[b.kind]} onPhotos={() => { void fill(b); }} onAdd={another} onDetails={() => setPopIn(true)} /> : null}
                {on && builder && !phone ? <Plain><BlockTools block={b} set={change} tabs={inner ? [...tabs, inner] : tabs} accent={accent} head={head} onHead={() => setHead(true)} pic={pic} onPic={setPic} onSwap={(n) => { void swap(n); }} onMovePic={(n) => { void reframe(n); }} fx={fxOpen} onFx={() => setFxOpen(!fxOpen)} fxPanel={b.kind === "photos" && (b.items ?? []).some((i) => i.img) ? <FxPicker fx={b.fx ?? vibe?.blockFx} by={b.fxBy ?? vibe?.fxBy ?? 0.6} src={(b.items ?? []).find((i) => i.img && !ownClip(i.img))?.img} hot={accent} paper={paint?.bg ?? c.bg} onChange={(f, n) => change({ ...b, fx: f, fxBy: n })} /> : undefined} onUp={i > 0 ? () => move(b, -1) : undefined} onDown={i < live.length - 1 ? () => move(b, 1) : undefined} onCopy={BLOCKS[b.kind].once ? undefined : () => copyBlock(b)} onRemove={() => remove(b)} /></Plain> : null}
                {on || (auto && book) ? null : <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${name}`} onPress={open} {...({ onPointerDown: grab(b, true) } as object)} style={{ cursor: "pointer", position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 5 }} />}
                {/* on the card's top edge, so it's never over what's in it */}
              </View>
            )}
            {on && editing && !builder ? <Plain><Strip block={b} set={change} grip={grip} onRemove={() => remove(b)} onDone={closeBlock} more={moreOpen} onMore={builder ? undefined : () => setMoreOpen(!moreOpen)} />{!builder && moreOpen ? <View style={{ borderRadius: rad.md, backgroundColor: c.bg, padding: 14 }}>{form}</View> : null}</Plain> : null}
          </View>
        );
      })}
      {editing && !live.length && !inner && tab === tabs[0].id ? <Plain><QuickStart bare={!!builder} book={!!book} name={org.name} photo={coverPhoto} page={draft} onStyle={save} onAdd={(list) => { const d = newest.current; void save({ ...d, sections: [...(d.sections ?? []), ...list.map((x) => ({ ...x, tab: tabs.length > 1 ? tab : undefined }))] }); }} /></Plain> : editing && !live.length ? <T size={13} color={paint?.ink ?? c.muted2} center>nothing on this page yet</T> : null}
      {addEnd}
      {/* a computer's two sides: blocks to add on the left, whatever is picked on the right */}
      {builder?.left && phone ? createPortal(<Plain><AimCtx.Provider value={aiming}>{(() => {
        const at = edit ? live.findIndex((x) => x.id === edit.id) : -1, open = edit ? (fxOpen ? "photo effects" : moreOpen ? "more" : "") : "";
        return edit ? <PhoneTray title={open} onClose={() => { setFxOpen(false); setMoreOpen(false); }} tools={<>
          <Under flat block={edit} set={change} book={book} head={head} onHead={() => setHead(true)} pic={pic} onPic={setPic} onSwap={(n) => { void swap(n); }} onPhotos={() => { void fill(edit); }} fx={fxOpen} onFx={() => { setMoreOpen(false); setFxOpen(!fxOpen); }} more={moreOpen} onMore={() => { setFxOpen(false); setMoreOpen(!moreOpen); }}>{null}</Under>
          <BlockPill flat grip={null} onUp={at > 0 ? () => move(edit, -1) : undefined} onDown={at < live.length - 1 ? () => move(edit, 1) : undefined} onCopy={BLOCKS[edit.kind].once ? undefined : () => copyBlock(edit)} onRemove={() => remove(edit)} />
          <BlockBar flat key={edit.id} block={edit} set={change} tabs={inner ? [...tabs, inner] : tabs} accent={accent} /></>} end={<Pressable accessibilityRole="button" accessibilityLabel="Done with this" onPress={closeBlock} style={{ width: 46, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: c.ink }}><Icon name="check" size={18} color={c.bg} stroke={2.6} /></Pressable>}>
          {fxOpen ? <FxPicker fx={edit.fx ?? vibe?.blockFx} by={edit.fxBy ?? vibe?.fxBy ?? 0.6} src={(edit.items ?? []).find((i) => i.img && !ownClip(i.img))?.img} hot={accent} paper={paint?.bg ?? c.bg} onChange={(f, n) => change({ ...edit, fx: f, fxBy: n })} /> : moreOpen ? form : null}
        </PhoneTray> : <Tools phone foot={tryBar} open={tray} tool={side} onTool={(k) => { const wasTop = topOn; setTopOn(false); if (tray && side === k && !(k === "style" && wasTop)) { setTray(false); return; } setSide(k); setTray(true); }} book={book} here={live.map((x) => x.kind)} onPick={place} onBack={() => setTray(false)}>
          {panel}
        </Tools>;
      })()}</AimCtx.Provider></Plain>, builder.left) : builder?.left ? createPortal(
        <Plain><Shade depth="panel"><AimCtx.Provider value={aiming}><Tools foot={tryBar} tool={side} onTool={(k) => { if (k !== "content") { closeBlock(); setTopOn(false); } setPart(undefined); setPartN((n) => n + 1); setSide(k); }} book={book} here={live.map((x) => x.kind)} onPick={place} onBack={() => {}}>
          {panel}
        </Tools></AimCtx.Provider></Shade></Plain>, builder.left) : null}
      {ghost && typeof document !== "undefined" ? createPortal(<Plain><View pointerEvents="none" style={{ position: "fixed" as "absolute", left: ghost.x + 10, top: ghost.y + 8, zIndex: 999, height: 34, paddingHorizontal: 13, borderRadius: rad.md, justifyContent: "center", backgroundColor: c.ink, shadowColor: "#1B1208", shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }}><T size={13.5} weight="bold" color={c.bg}>{ghost.name}</T></View></Plain>, document.body) : null}
      {builder && !phone ? <Plain>
        <TextBar onStyle={() => { setPart("fonts"); setPartN((n) => n + 1); setSide("style"); }} inks={paint ? [paint.ink, accent, paint.bg, ...(draft.style?.name ? [draft.style.name] : [])] : [c.ink, accent]} look={(id) => { const [x, role, n] = id.split("/"); if (!role) return headLook(newest.current.style, id); const b = edit?.id === x ? edit : (newest.current.sections ?? []).find((y) => y.id === x); return b ? lookAt(b, role as Role, n ? Number(n) : undefined) ?? {} : {}; }}
          onChange={(id, x) => { const [bid, role, n] = id.split("/"), d = newest.current; if (!role) { void save({ ...d, style: withHead(d.style, id, x) }); return; } if (edit?.id === bid) change(giveLook(edit, role as Role, n ? Number(n) : undefined, x)); }} />
        <AddPop open={addPop} onClose={() => setAddPop(false)} book={book} here={live.map((x) => x.kind)} onPick={place} />
        <Sheet open={popIn && !!edit} onClose={() => setPopIn(false)} title={edit ? metaOf(edit.kind, book).add : ""}>{form}</Sheet>
      </Plain> : null}
      {drawer && !editing ? (() => {
        const b = drawer.all ? all.find((x) => x.id === drawer.all) : undefined, card = drawer.page ? all.flatMap((x) => (x.kind === "pages" ? x.items ?? [] : [])).find((i) => pageOfItem(i) === drawer.page) : undefined;
        const look = (x: PageSection, whole?: boolean) => <BlockView key={x.id} whole={whole} b={whole ? { ...x, title: "", body: undefined, look: x.look === "photo" ? "plain" : x.look } : x} officers={officers} accent={accent} events={events} orgName={org.name} orgId={org.id} canEdit={false} onJoin={onJoin} onOpenPage={(id) => setDrawer({ page: id })} onAll={() => setDrawer({ all: x.id })} />;
        return <SideDrawer wear={vibe ? { dataSet: { vibe: vibeKey(draft) }, style: { "--vr": `${vibe.round ?? 2}px`, "--vb": `${vibe.btnRound ?? vibe.round ?? 2}px` } } : undefined} key={drawer.page ?? drawer.all} title={b ? b.title || metaOf(b.kind, book).add : card?.a ?? allTabs.find((t) => t.id === drawer.page)?.title ?? ""} onClose={() => setDrawer(null)}>
          {b ? look(b, true) : <>{card?.img ? <View style={{ height: 220, borderRadius: rad.lg, overflow: "hidden" }}><Pic path={card.img} /></View> : null}{card?.b ? <T size={16} asis style={{ lineHeight: 24 }}>{card.b}</T> : null}{blocksOn(draft, drawer.page!).filter((x) => hasContent(x) && !bare(x)).map((x) => look(x))}</>}
        </SideDrawer>;
      })() : null}

      <Plain>
      <AddSheet open={adding !== null} here={here.map((x) => x.kind)} onClose={() => setAdding(null)} onPick={(kind, more) => { const at = adding; setAdding(null); start(kind, at ?? here.length, more); }} />
      <Sheet open={basicsOpen} onClose={() => setBasicsOpen(false)} title="this page">{basics}</Sheet>
      <LookSheet name={org.name} photo={coverPhoto} open={lookOpen} onClose={() => setLookOpen(false)} page={draft} onSave={save} />
      </Plain>
    </VibePage></SideHost.Provider>
  );
}

const fade = (h: string, o: number) => `${h}${Math.round(o * 255).toString(16).padStart(2, "0")}`;
/** The block being changed: its words turn into boxes you type in, looking exactly the same. */
const InlineCtx = createContext<{ b: PageSection; set: (b: PageSection) => void; /** tap a picture to swap it */ swap?: (n: number) => void; /** an empty photo spot: pick some */ add?: () => void; /** one more of them, for a card with an empty one at its end */ more?: () => void; /** pick the picture for one of its things */ shot?: (n: number) => void; /** its heading has a box of its own */ head?: boolean; /** the picture that's picked */ picked?: number | null; /** only what's on the page has a box: the optional parts it leaves out are in its card, so nothing moves */ lean?: boolean; /** the one you're typing in: its empty parts show too */ near?: number | null; onNear?: (n: number) => void; /** boxes that show a look on part of the words (a computer) */ rich?: boolean } | null>(null);
/** the block whose words are being drawn, for the looks given to them */
const FmtCtx = createContext<PageSection | null>(null);
type At = [number, "a" | "b" | "c" | "url"] | "title" | "body" | "by";
type Role = "title" | "body" | "by" | "a" | "b" | "c";
/** how one line of a block looks: its own, or what all of its kind were given before each had its own */
const lookAt = (b: PageSection, role: Role, n?: number): TextLook | undefined => (n !== undefined && b.items?.[n]?.fmt?.[role as "a"]) || b.fmt?.[role];
const giveLook = (b: PageSection, role: Role, n: number | undefined, x: TextLook): PageSection => { const fmt = isPlain(x) ? undefined : x; return n === undefined ? { ...b, fmt: { ...b.fmt, [role]: fmt } } : { ...b, items: (b.items ?? []).map((i, m) => (m === n ? { ...i, fmt: { ...i.fmt, [role]: fmt ?? (b.fmt?.[role] ? {} : undefined) } } : i)) }; };
/** Words on a block. `at` says which of its fields they are, so they can be typed over right there. */
function W({ at, ph, children, ...p }: Parameters<typeof T>[0] & { at: At; ph?: string }) {
  const ed = useContext(InlineCtx), c = useColors(), own0 = useContext(LetterCtx), sec = useContext(FmtCtx), role = typeof at === "string" ? at : at[1], nth = typeof at === "string" ? undefined : at[0], f = role === "url" || !sec ? undefined : lookAt(ed?.b.id === sec.id ? ed.b : sec, role, nth), face = fontOf(f?.font);
  useLooks(f);
  const own = own0 && (f?.upper !== undefined || face) ? { ...own0, ...(face ? { display: face.family, ...(face.letters ?? {}), size: own0.size } : null), ...(f?.upper !== undefined ? { upper: f.upper } : null) } : own0;
  if (f) { const px = Math.round((p.size ?? 15) * (f.size ?? 1)), lh = (StyleSheet.flatten(p.style) as { lineHeight?: number } | undefined)?.lineHeight; p = { ...p, size: px, color: f.color ?? p.color, center: f.align ? false : p.center, style: [p.style, { ...(face ? { fontFamily: face.family } : null), ...(f.align ? { textAlign: f.align, alignSelf: "stretch" } : null), ...(lh && f.size ? { lineHeight: Math.round(lh * f.size) } : null), ...(f.upper ? { textTransform: "uppercase" } : null) }] as never }; }
  if (!ed) { const kids = typeof children === "string" ? runs(children, f) : children; return own !== own0 ? <LetterCtx.Provider value={own}><T {...p}>{kids}</T></LetterCtx.Provider> : <T {...p}>{kids}</T>; }
  const value = typeof at === "string" ? (ed.b[at] ?? "") : (ed.b.items?.[at[0]]?.[at[1]] ?? "");
  const set = (v: string) => { const b = typeof at === "string" ? { ...ed.b, [at]: v } : { ...ed.b, items: (ed.b.items ?? []).map((x, n) => (n === at[0] ? { ...x, [at[1]]: v } : x)) }; ed.set(f?.parts?.length ? giveLook(b, role as Role, nth, { ...f, parts: moveParts(value, v, f.parts) }) : b); };
  const url = typeof at !== "string" && at[1] === "url";
  const mine = typeof at !== "string" ? at[0] : -1;
  if (ed.lean && !value && ed.near !== mine && at !== "title" && !(typeof at !== "string" && at[1] === "a")) return null;
  const max = maxOf(ed.b.kind, role, ed.b.layout), style = [typeStyle(c, own, { ...p, asis: true }, p.style), { minWidth: 40, ...(value ? null : { minHeight: 24 }), padding: 0, width: "100%" }];
  if (ed.rich && !url) return <RichBox data={{ words: "1", fmt: `${ed.b.id}/${role}${nth === undefined ? "" : `/${nth}`}`, ...(nth !== undefined && role === "a" ? { nth: String(nth) } : {}) }} value={value} look={f} onChange={set} onFocus={() => ed.onNear?.(mine)} max={max} oneLine={at === "title"} ph={ph} label={ph ?? "words"} style={style as never} />;
  return <TextInput {...({ dataSet: { grow: "1", words: "1", ...(nth !== undefined && role === "a" ? { nth: String(nth) } : {}) } } as object)} value={value} onChangeText={set} onFocus={() => ed.onNear?.(mine)} multiline scrollEnabled={false} placeholder={ph} placeholderTextColor={c.ph} accessibilityLabel={ph ?? "words"} autoCapitalize={url ? "none" : undefined} autoCorrect={!url}
    maxLength={max} style={style as never} />;
}

/** an empty block is one button */
const EMPTY: Partial<Record<BlockKind, string>> = { photos: "add photos", text: "add text", note: "add a note", video: "add a video", goodfor: "add what you're good for", now: "add a line", hours: "add weekly hours", events: "add an event", past: "add a past event", apply: "set up applications", countdown: "add a countdown" };
/** One block, as everyone sees it. */
const BARE = new Set(["photos", "video", "team", "pages", "past", "sponsors", "buttons", "socials", "contact", "meetings", "spaces", "events", "subteams", "list", "trips", "plans", "official", "listen", "played", "goodfor", "shows", "dates", "prices"]);

/** What a pasted link should say. */
const linkName = (v: string) => { const net = socialOf(v); return net === "website" ? v.trim().replace(/^https?:\/\/(www\.)?/i, "").split("/")[0] : net === "groupme" ? "join the groupme" : net === "discord" ? "join the discord" : net; };
/** An empty page: photos, a link, a look. That's a whole page; everything else is optional. */
function QuickStart({ bare, book, page, name, photo, onAdd, onStyle }: { /** the templates are already beside it */ bare?: boolean; name: string; photo?: string | null; book: boolean; page: OrgPage; onAdd: (b: PageSection[]) => void; onStyle: (p: OrgPage) => void }) {
  const c = useColors(), shownKind = !!useContext(BookCtx)?.showsOff;   // a dj or a band shows their work; dates are theirs to add
  const [links, setLinks] = useState<string[]>([""]);
  const box = useRef<PageSection>({ ...newBlock("photos"), title: "", items: [] });
  const [, redraw] = useState(0);
  const { busy, sent, pickMany } = useUploads(box, (f) => { box.current = f(box.current); redraw((n) => n + 1); }, 30);
  const pics = box.current.items ?? [], good = links.map((x) => x.trim()).filter((x) => linkFor(x));
  const step = (title: string, body: ReactNode) => <View style={{ gap: 9 }}><T size={18} weight="display">{title}</T>{body}</View>;
  return (
    <View style={{ gap: 22, padding: 16, borderRadius: rad.lg, backgroundColor: c.bg }}>
      {book ? null : step("a whole page to fill in", <><T size={14.5} color={c.muted2}>what you do, when you meet, what it costs, who runs it, the questions people ask. skip any of it.</T><Button label="start with that" onPress={() => onAdd(starterPage())} /></>)}
      {book ? null : <T size={14} color={c.muted2}>or keep it small:</T>}
      {step("a few photos", <>
        {pics.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{pics.map((i, n) => <Pressable key={n} accessibilityLabel={`Take photo ${n + 1} off`} onPress={() => { box.current = { ...box.current, items: pics.filter((_, m) => m !== n) }; redraw((x) => x + 1); }} style={{ width: 64, height: 64, borderRadius: rad.sm, overflow: "hidden" }}><Pic path={i.img!} /></Pressable>)}</View> : null}
        <Button kind="soft" icon="camera" label={busy ? `uploading ${sent}` : pics.length ? "add more" : "choose photos and videos"} disabled={busy} onPress={() => { void pickMany(); }} />
      </>)}
      {step("your links", links.map((v, n) => <Field key={n} value={v} onChangeText={(t) => setLinks((l) => { const x = l.map((y, m) => (m === n ? t : y)); return t.trim() && n === l.length - 1 && l.length < 6 ? [...x, ""] : x; })} placeholder={n ? "another (optional)" : "instagram, groupme, a sign-up form"} autoCapitalize="none" autoCorrect={false} />))}
      {bare ? null : step("a style", <StylePicker page={page} name={name} photo={photo} onPick={(k) => onStyle({ ...page, vibe: k ?? undefined, tone: 0, style: undefined })} />)}
      <Button label="make my page" disabled={busy || (!pics.length && !good.length)} onPress={() => onAdd([...(good.length ? [{ ...newBlock("buttons"), items: good.map((x) => ({ a: linkName(x), b: x })) }] : []), ...(pics.length ? [box.current] : []), ...(book && !shownKind ? [newBlock("dates")] : [])])} />
    </View>
  );
}

/** The next thing on, always near the top whatever the page looks like. */
export function TopFacts({ events }: { events: Ev[] }) {
  const c = useColors();
  const next = [...events].filter((e) => new Date(e.starts_at).getTime() > Date.now() - 36e5).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  if (!next) return null;
  const cell = (icon: IconName, title: string, sub: string | null, go: () => void) => (
    <Pressable key={title} accessibilityRole="link" onPress={go} style={(st) => ({ flex: 1, minWidth: 150, minHeight: 56, padding: 11, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: st.pressed ? c.press : c.card })}>
      <Icon name={icon} size={17} color={c.ink} /><View style={{ flex: 1, minWidth: 0 }}><T size={14.5} weight="bold" asis lines={2}>{title}</T>{sub ? <T size={12.5} color={c.muted2} asis lines={1}>{sub}</T> : null}</View>
    </Pressable>);
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
    {next ? cell("cal", next.title, new Date(next.starts_at).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", ""), () => router.push(`/event/${next.id}` as never)) : null}
  </View>;
}

/** The suggested order, all of it: each block where it would go, with how far it moves (up in pink, down in grey),
 *  or the order you have now, to compare. Use it, or close. */
function OrderSheet({ open, now, onClose, onUse }: { open: boolean; now: PageSection[]; onClose: () => void; onUse: () => void }) {
  const c = useColors();
  const [view, setView] = useState<"new" | "now">("new");
  const next = suggestedOrder(now);
  const list = view === "new" ? next : now;
  const name = (b: PageSection) => b.title || BLOCKS[b.kind].add;
  return (
    <Sheet open={open} onClose={onClose} title="a suggested order" sub="people look for how to join and your links first, then what's coming up, then what you're about">
      <Segmented options={[["new", "suggested"], ["now", "what you have"]]} value={view} onChange={setView} />
      <View style={{ borderRadius: rad.lg, backgroundColor: c.card, overflow: "hidden" }}>
        {list.map((b, i) => {
          const was = now.findIndex((x) => x.id === b.id), moved = view === "new" ? was - i : 0;
          return (
            <Row key={b.id} gap={10} style={{ paddingHorizontal: 12, minHeight: 50, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: moved > 0 ? c.pinkLight : "transparent" }}>
              <T size={13} weight="black" color={c.muted2} style={{ width: 18 }}>{i + 1}</T>
              <Icon name={BLOCKS[b.kind].icon} size={15} color={c.muted2} />
              <T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{name(b)}</T>
              {moved ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 3, height: 24, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: moved > 0 ? c.pink : c.soft }}>
                  <View style={{ transform: [{ rotate: moved > 0 ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={10} color={moved > 0 ? c.pinkInk : c.muted2} stroke={3} /></View>
                  <T size={12} weight="black" color={moved > 0 ? c.pinkInk : c.muted2}>{Math.abs(moved)}</T>
                </View>
              ) : view === "new" ? <T size={12} color={c.faint}>same</T> : null}
            </Row>
          );
        })}
      </View>
      <Row gap={10}>
        <Button kind="soft" label="keep mine" style={{ flex: 1 }} onPress={onClose} />
        <Button label="use this order" style={{ flex: 1.4 }} onPress={onUse} />
      </Row>
    </Sheet>
  );
}

function BlockView({ b, accent, events, orgName, orgId, canEdit, onJoin, empty, go, act, onOpenPage, onAll, whole, officers = [] }: { /** "see all": the rest of it, from the side */ onAll?: () => void; /** it is all of it */ whole?: boolean; /** press the empty one */ go?: (b: PageSection) => void; /** what adding to it is called, when it fills itself */ act?: string; officers?: Officer[]; b: PageSection; accent: string; events: Ev[]; orgName: string; orgId: string; canEdit: boolean; onJoin?: () => void; empty?: boolean; onOpenPage?: (id: string) => void }) {
  const c = useColors();
  const me = useVibe();
  const look = b.look ?? "plain";
  const onColor = look === "color" || look === "board" || (look === "photo" && !!b.img), fill = me?.page.style?.second && /^#[0-9a-f]{6}$/i.test(me.page.style.second) ? me.page.style.second : accent, pale = look !== "photo" && !isDark(fill);
  const ink = onColor ? (pale ? "#1E1611" : CREAM) : c.ink, sub = onColor ? (pale ? "rgba(30,22,17,0.78)" : CREAM2) : c.muted2;
  const typed = (b.items ?? []).filter((i) => (i.a.trim() || i.img) && (b.kind !== "faq" || !!i.b?.trim()));
  // a team block nobody has filled in yet shows the officers, with their profile photos
  const ed = useContext(InlineCtx);
  const every = ed ? (b.items ?? []) : b.kind === "team" && !typed.length ? officers.map(officerItem) : typed;
  // a long one shows its first few, and the rest come in from the side. while it's being changed it's all there
  const few = ed || whole || !onAll ? 0 : fewOf(b.kind, every.length), items = few ? every.slice(0, few) : every;
  const [more, setMore] = useState(false), long = !ed && b.layout !== "big" && !more && (b.body?.length ?? 0) > 520, body = long ? b.body!.slice(0, b.body!.lastIndexOf(" ", 380)) + "…" : b.body;
  const [w, setW] = useState(0);
  const pad = look === "plain" ? 0 : 16;
  // an empty one sits on the page the way a full one does: on the page's own card, or a shade of it when it's already in one
  const boxed = onColor || (me ? !BARE.has(b.kind) && !["bare", "line"].includes(me.v.words) : !BARE.has(b.kind)) || look === "card";
  const inner = (
    <FmtCtx.Provider value={b}><View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 10 }}>
      {b.kind !== "quotes" && (ed ? ed.head : b.title) && (b.title || ed) && !(ed && ["ticker", "stickers", "zz"].includes(b.kind)) ? <W at="title" ph="heading" size={me ? (w > 560 ? 30 : 24) : 19} weight="display" asis color={ink}>{b.title}</W> : null}
      {(b.body?.trim() || (ed && BLOCKS[b.kind].body && ["text", "join"].includes(b.kind))) && b.kind !== "note" && !(b.kind === "text" && b.by) ? (b.layout === "big" ? <W at="body" ph="text" size={me ? 28 : 34} weight="display" asis color={ink} style={me ? undefined : { lineHeight: 39 }}>{b.body}</W> : <><W at="body" ph="text" size={me ? 16.5 : 15} asis color={ink} style={{ lineHeight: me ? 26 : 22, maxWidth: me ? 680 : undefined }}>{body}</W>{long ? <Pressable accessibilityRole="button" onPress={() => setMore(true)} hitSlop={8} style={{ alignSelf: "flex-start" }}><T size={15} weight="bold" color={ink} style={{ textDecorationLine: "underline" }}>read more</T></Pressable> : null}</>) : null}
      {empty ? <Pressable accessibilityRole="button" onPress={() => go?.(b)} style={(st) => ({ minHeight: 76, borderRadius: rad.lg, flexDirection: "row", gap: 12, alignItems: "center", paddingHorizontal: 18, ...(boxed ? { backgroundColor: ink + (st.pressed || (st as { hovered?: boolean }).hovered ? "14" : "0B") } : { backgroundColor: c.card, borderWidth: 1, borderColor: fade(c.ink, 0.07), shadowColor: "#1B1208", shadowOpacity: isDark(c.bg) ? 0.2 : 0.06, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } }) })}><View {...({ dataSet: { round: "1" } } as object)} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: accent }}><Icon name="plus" size={16} color={isDark(accent) ? CREAM : "#1E1611"} stroke={2.6} /></View><T size={16} weight="bold" color={ink}>{EMPTY[b.kind] ?? `add ${/^[aeiou]/.test(act ?? ONE[b.kind] ?? "one") ? "an" : "a"} ${act ?? ONE[b.kind] ?? "one"}`}</T></Pressable> : b.kind === "hours" ? <OrgHoursSection orgId={orgId} canEdit={canEdit} label="" onColor={onColor} /> : b.kind === "past" ? <PastEvents orgId={orgId} ink={ink} sub={sub} items={items} /> : b.kind === "apply" ? <ApplyBlock orgId={orgId} canEdit={canEdit} ink={ink} sub={sub} accent={accent} onColor={onColor} onJoin={onJoin} />
        : <Kind officers={officers} blank={!!empty || (!!ed && !items.some((i) => i.img))} b={b} items={items} ink={ink} sub={sub} accent={accent} fill={fill} onColor={onColor} events={events} orgName={orgName} orgId={orgId} onJoin={onJoin} w={w} wrap={whole} onOpenPage={onOpenPage} />}
      {few ? <Pressable accessibilityRole="button" onPress={onAll} hitSlop={6} style={({ pressed }) => ({ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, minHeight: 36, opacity: pressed ? 0.6 : 1 })}><T size={15} weight="bold" color={ink}>see all {every.length}</T><Icon name="chevron" size={11} color={ink} stroke={2.6} /></Pressable> : null}
    </View></FmtCtx.Provider>
  );
  if (b.kind === "ticker" || b.kind === "stickers") return inner;
  if (me && (look === "plain" || look === "card")) {
    // the vibe decides how a block sits. pictures and lists already stand on their own
    const words = !BARE.has(b.kind) || look === "card", how = b.kind === "quotes" && look === "plain" ? "bare" : look === "card" && (me.v.words === "bare" || me.v.words === "line") ? "card" : me.v.words;
    const d = { dataSet: { in: "1", ...(how === "bare" || how === "line" ? {} : { face: "1" }), ...(how === "paper" || how === "box" ? { snap: "1" } : {}) } } as object;
    if (!words) return <View {...({ dataSet: { in: "1" } } as object)}>{inner}</View>;
    if (how === "paper") return (
      <View {...d} style={{ backgroundColor: c.card, borderRadius: 3, padding: 18, paddingTop: 20, transform: [{ rotate: `${lean(b.id + me.seed, 1, 0.9)}deg` }], shadowColor: "#2b1c10", shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } }}>
        <View pointerEvents="none" style={{ position: "absolute", top: -9, left: "42%", width: 64, height: 20, backgroundColor: me.hot, opacity: 0.3, transform: [{ rotate: `${lean(b.id + me.seed, 2, 5)}deg` }] }} />{inner}
      </View>);
    if (how === "box") return <View {...d} style={{ backgroundColor: c.card, padding: 16, ...(me.v.photo === "ink" ? { borderWidth: 3, borderColor: c.ink, shadowColor: c.ink, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 5, height: 5 } } : null) }}>{inner}</View>;
    if (how === "card") return <View {...d} style={{ backgroundColor: c.card, padding: w > 560 ? 30 : 20, borderWidth: 1, borderColor: fade(c.ink, 0.07), shadowColor: "#1B1208", shadowOpacity: isDark(c.bg) ? 0.2 : 0.06, shadowRadius: 22, shadowOffset: { width: 0, height: 8 } }}>{inner}</View>;
    if (how === "line") return <View {...d} style={{ paddingTop: 18 }}><View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: me.v.photo === "strip" ? 2 : 1, backgroundColor: c.ink }} />{inner}</View>;
    return <View {...d}>{inner}</View>;
  }
  // plain blocks that are mostly words (text, questions, steps, facts, quotes…) sit on their own card so each reads as
  // its own section; blocks that are already cards or pictures (links, events, photos, the team) stand on their own
  if (look === "plain" && !BARE.has(b.kind)) return <View {...({ dataSet: { face: "1" } } as object)} style={{ borderRadius: rad.lg, padding: 16, backgroundColor: c.card }}>{inner}</View>;
  if (look === "card") return <View {...({ dataSet: { face: "1" } } as object)} style={[{ borderRadius: rad.lg, padding: pad }, frost(c.card)]}>{inner}</View>;
  // graph paper and dotted paper, and a piece of poster board taped to the page
  if (look === "grid" || look === "dots") return <View {...({ dataSet: { in: "1", face: "1" } } as object)} style={{ borderRadius: rad.lg, padding: 20, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, ...(Platform.OS === "web" ? backOf({ back: look } as Vibe, { paper: c.card, ink: c.ink, hot: accent } as Tone) : null) } as object}>{inner}</View>;
  if (look === "board") return (
    <View {...({ dataSet: { in: "1", face: "1" } } as object)} style={{ marginVertical: 10, padding: 24, paddingTop: 30, backgroundColor: fill, borderRadius: 3, transform: [{ rotate: `${lean(b.id, 1, 1.1)}deg` }], shadowColor: "#1B1208", shadowOpacity: 0.22, shadowRadius: 14, shadowOffset: { width: 0, height: 7 } }}>
      {Platform.OS === "web" ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundImage: grain(0.22) } as object} /> : null}
      {[["left", -13, -38], ["right", -13, 38]].map(([side, off, turn]) => <View key={side} pointerEvents="none" style={{ position: "absolute", top: 2, [side as "left"]: off as number, width: 62, height: 20, backgroundColor: "rgba(255,246,214,0.82)", transform: [{ rotate: `${turn}deg` }], shadowColor: "#1B1208", shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }} />)}
      {inner}
    </View>);
  // bands run edge to edge, so a long page breaks into parts instead of being one stack of cards
  const BLEED = { marginHorizontal: -16, paddingHorizontal: 20, paddingVertical: 28 } as const;
  if (look === "tint") return <View {...({ dataSet: { face: "1" } } as object)} style={[BLEED, { overflow: "hidden" }]}><View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: accent, opacity: 0.09 }} />{inner}</View>;
  // filled in: on a page with a look it's a card like the others. a plain page's runs edge to edge
  if (look === "color") return me ? <View {...({ dataSet: { in: "1", face: "1" } } as object)} style={{ backgroundColor: fill, padding: w > 560 ? 30 : 20, borderRadius: rad.lg }}>{inner}</View> : <View style={[BLEED, { backgroundColor: fill }]}>{inner}</View>;
  if (look === "photo" && b.img) return (
    <ImageBackground source={{ uri: media(b.img)! }} contentFit="cover" style={{ marginHorizontal: -16, overflow: "hidden" }}>
      <View style={{ paddingHorizontal: 20, paddingVertical: 44, backgroundColor: "rgba(24,16,12,0.48)" }}>{inner}</View>
    </ImageBackground>
  );
  return inner;
}

/** A row you can tap, or (while you're typing in it) just a row: a switched-off button would switch off the boxes inside. */
const Tap = ({ off, label, go, look, children, btn }: { /** drawn as one of the page's buttons */ btn?: boolean; off: boolean; label: string; go?: () => void; look: (pressed: boolean) => object; children: ReactNode }) => (off ? <View {...(btn ? ({ dataSet: { btn: "1" } } as object) : {})} style={look(false)}>{children}</View> : <Pressable {...(btn ? ({ dataSet: { btn: "1" } } as object) : {})} accessibilityRole="link" accessibilityLabel={label} onPress={go} style={({ pressed }) => look(pressed)}>{children}</Pressable>);
type ListRow = { icon?: IconName; thumb?: React.ReactNode; lead?: boolean; over?: string; title: string; sub?: string; tag?: string; onPress?: () => void; trail?: "chevron" | "external"; /** which fields its words are, while the block is being changed */ edit?: ["a" | "b" | "c", string][] };
/** An event with no photo: its date, in the page colour. */

function Kind({ officers, fill, b, items, ink, sub, accent, onColor, events, orgName, orgId, onJoin, w, onOpenPage, blank, wrap }: { /** all of it, in rows */ wrap?: boolean; /** what's behind a filled-in card */ fill: string; officers: Officer[]; /** being edited with nothing in it */ blank?: boolean; b: PageSection; items: BlockItem[]; ink: string; sub: string; accent: string; onColor: boolean; events: Ev[]; orgName: string; orgId: string; onJoin?: () => void; w: number; onOpenPage?: (id: string) => void }) {
  // a tap on one of the page's links: officers see which ones get tapped (org tools › page)
  const book = useContext(BookCtx), openOne = useContext(PersonCtx);
  const me = useVibe();
  const tap = (label: string, link?: string | null) => { if (!book) logOrgClick(orgId, label); go(link); };
  const c = useColors();
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const ed = useContext(InlineCtx);
  const tile = onColor ? "rgba(255,253,246,0.16)" : c.soft;
  const strong = !onColor ? accent : fill !== accent && contrast(accent, fill) >= 3 ? accent : CREAM, onStrong = onColor && strong === CREAM ? fill : isDark(strong) ? CREAM : "#1E1611", onStrong2 = onColor ? sub : isDark(accent) ? CREAM2 : "rgba(30,22,17,0.72)";
  // one look for everything that's a list of things to tap or read (links, socials, contact, times and places,
  // coming up, teams, the official stuff): a card of rows, an icon square on the left, hairlines between
  const rows = (list: ListRow[]) => (
    <View style={{ borderRadius: rad.lg, backgroundColor: onColor ? tile : c.card, overflow: "hidden" }}>
      {list.map((r, n) => (
        <Tap key={n} off={!r.onPress || !!ed} label={r.title} go={r.onPress}
          look={(pressed) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingHorizontal: 12, paddingVertical: 10,
            backgroundColor: pressed && r.onPress ? (onColor ? "rgba(255,253,246,0.1)" : c.press) : "transparent",
            })}>
          {n ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 12, right: 12, height: 1, backgroundColor: onColor ? "rgba(255,253,246,0.18)" : c.div }} /> : null}
          {r.thumb ?? (r.icon ? (
            <View style={{ width: 40, height: 40, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: r.lead ? strong : onColor ? "rgba(255,253,246,0.14)" : c.soft }}>
              <Icon name={r.icon} size={17} color={r.lead ? (onStrong) : strong} />
            </View>) : null)}
          <View style={{ flex: 1, gap: 2 }}>
            {r.over && !(ed && r.edit) ? <T size={12} weight="bold" asis color={sub}>{r.over}</T> : null}
            {ed && r.edit ? <><W at={[n, r.edit[0][0]]} ph={r.edit[0][1]} size={15.5} weight="bold" asis color={ink}>{""}</W>{r.edit.length > 1 ? <View style={r.tag ? { gap: 2 } : { flexDirection: "row", flexWrap: "wrap", columnGap: 12 }}>{r.edit.slice(1).map(([f, hint]) => <View key={f} style={{ flexShrink: 1, minWidth: ed.near === n ? 90 : 0 }}><W at={[n, f]} ph={hint} size={13} weight="body" asis color={sub} style={{ lineHeight: 18 }}>{""}</W></View>)}</View> : null}</> : <T size={15.5} weight="bold" asis lines={2} color={ink}>{r.title}</T>}
            {r.sub && !(ed && r.edit) ? <T size={13} asis lines={3} color={sub} style={{ lineHeight: 18 }}>{r.sub}</T> : null}
            {r.tag && !(ed && r.edit) ? <T size={12.5} weight="bold" asis color={strong}>{r.tag}</T> : null}
          </View>
          {ed && r.edit ? <Pressable accessibilityLabel="Remove this one" hitSlop={8} onPress={() => ed.set({ ...ed.b, items: (ed.b.items ?? []).filter((_, m) => m !== n) })} style={{ width: 30, height: 30, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={13} color={sub} /></Pressable> : r.trail ? <Icon name={r.trail} size={r.trail === "external" ? 14 : 12} color={sub} /> : null}
        </Tap>
      ))}
    </View>
  );
  const ph = (n: number) => shortPh(b.kind, n);
  const big = w > 560 ? 36 : 26;   // a quote on a page with a look
  switch (b.kind) {
    // ----- booking pages -----
    case "dates": return book?.slots.draft || (!book?.slots.dates && items.length) ? <DraftDates b={b} set={ed ? ed.set : undefined} /> : <>{book?.slots.dates ?? null}</>;
    case "prices": case "shows": case "reviews": {
      const slot = book?.slots[b.kind], eg = book?.slots.eg?.includes(b.kind);
      return <View style={{ gap: 10 }}>{slot && !(eg && items.length) ? slot : null}
        {items.length ? b.kind === "reviews" ? items.map((i, n) => (
          <View key={n} style={{ gap: 3, paddingTop: n ? 10 : 0, borderTopWidth: n ? 1 : 0, borderTopColor: onColor ? "rgba(255,253,246,0.2)" : c.div }}>
            <W at={[n, "a"]} ph={ph(0)} size={16} asis color={ink} style={{ lineHeight: 23 }}>{i.a}</W>
            <Row gap={6} style={{ alignItems: "flex-start" }}>{i.b || ed ? <View style={{ flexShrink: 1, flexGrow: ed ? 1 : 0 }}><W at={[n, "b"]} ph={ph(1)} size={14} weight="bold" asis color={strong}>{i.b}</W></View> : null}{i.c || ed ? <View style={{ flexShrink: 1, flexGrow: ed ? 1 : 0 }}><W at={[n, "c"]} ph={ph(2)} size={14} asis color={sub}>{ed ? i.c : `on ${i.c}`}</W></View> : null}</Row>
          </View>)) : rows(items.map((i) => ({ icon: b.kind === "shows" ? "cal" : "clock", edit: [["a", ph(0)], ["b", ph(1)], ["c", ph(2)]], title: i.a, sub: [i.b, i.c].filter(Boolean).join(" · ") || undefined }))) : null}</View>;
    }
    case "listen": return (
      <View style={{ gap: 12 }}>
        {items.map((i, n) => {
          const pl = trackPlayer(i.b);
          return pl ? (
            <View key={n} style={{ gap: 6 }}>
              <W at={[n, "a"]} ph={ph(0)} size={14.5} weight="bold" asis lines={1} color={ink}>{i.a}</W>
              <View style={{ height: pl.height, borderRadius: rad.md, overflow: "hidden" }}><Player src={pl.src} width={w || 300} height={pl.height} /></View>
            </View>
          ) : <View key={n}>{rows([{ icon: "music", title: i.a, onPress: () => tap(i.a, i.b), trail: "external" }])}</View>;
        })}
      </View>
    );
    case "ticker": case "stickers": case "now": if (ed) return <View style={{ gap: 8 }}>{b.kind === "now" ? null : b.kind === "ticker" ? <Ticker items={items.map((i) => i.a)} seed={b.id} /> : <Stickers items={items.filter((i) => i.a.trim())} seed={`${b.id}${me?.seed ?? ""}`} />}{rows(items.map(() => ({ title: "", edit: b.kind === "now" ? [["a", "currently"], ["b", ph(1)]] : [["a", ph(0)]] })))}</View>;
      return b.kind === "ticker" ? <Ticker items={items.map((i) => i.a)} seed={b.id} /> : b.kind === "stickers" ? <Stickers items={items} seed={`${b.id}${me?.seed ?? ""}`} /> : <RightNow items={items} />;
    case "played": return rows(items.map((i) => ({ edit: [["a", ph(0)], ["b", ph(1)]], icon: "pin", title: i.a, sub: i.b })));
    case "goodfor": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {items.map((i, n) => <View key={n} style={{ height: 36, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center", backgroundColor: onColor ? tile : c.card }}><W at={[n, "a"]} ph={ph(0)} size={14.5} weight="bold" asis color={ink}>{i.a}</W></View>)}
      </View>
    );
    case "text": if (!b.by) return null;   // text with a "from" is a note in someone's own words
    // fallthrough
    case "note": return (
      <View style={{ gap: 8 }}>
        <T size={34} weight="display" color={strong} style={{ lineHeight: 30, marginBottom: -10 }}>“</T>
        <W at="body" size={16} asis color={ink} style={{ lineHeight: 23 }}>{b.body}</W>
        {b.by ? <W at="by" size={13} weight="bold" color={sub} asis>{b.by}</W> : null}
      </View>
    );
    case "join": return (
      <View style={{ gap: 10 }}>
        {items.map((i, n) => (
          <Row key={n} gap={12} style={{ alignItems: "flex-start" }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: strong, alignItems: "center", justifyContent: "center" }}><T size={13} weight="black" color={onStrong}>{n + 1}</T></View>
            <View style={{ flex: 1, paddingTop: 3 }}><W at={[n, "a"]} ph={ph(0)} size={15} weight="bold" asis color={ink}>{i.a}</W>{i.b || ed ? <W at={[n, "b"]} ph={ph(1)} size={13.5} asis color={sub}>{i.b}</W> : null}</View>
          </Row>
        ))}
        {onJoin ? <Pressable accessibilityRole="button" onPress={onJoin} style={({ pressed }) => ({ height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: strong, opacity: pressed ? 0.8 : 1 })}><T size={15} weight="bold" color={onStrong}>join {orgName}</T></Pressable> : null}
      </View>
    );
    case "faq": return <View>{items.map((i, n) => (
      <Pressable key={n} accessibilityRole="button" accessibilityState={{ expanded: !!open[n] || ed?.near === n }} onPress={() => (ed ? ed.onNear?.(ed.near === n ? -1 : n) : setOpen({ ...open, [n]: !open[n] }))} style={{ paddingVertical: 11, borderTopWidth: n ? 1 : 0, borderTopColor: onColor ? "rgba(255,253,246,0.2)" : c.div, gap: 6 }}>
        <Row gap={8}><W at={[n, "a"]} ph={ph(0)} size={me ? 17 : 15} weight="bold" asis color={ink} style={{ flex: 1 }}>{i.a}</W><View style={{ transform: [{ rotate: open[n] || ed?.near === n ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={11} color={sub} /></View></Row>
        {(open[n] || ed?.near === n) && (i.b || ed) ? <W at={[n, "b"]} ph={ph(1)} size={14.5} asis color={sub} style={{ lineHeight: 21 }}>{i.b}</W> : null}
      </Pressable>
    ))}</View>;
    case "list": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map((i, n) => (
          <View key={n} style={{ flexGrow: 1, flexBasis: i.b || i.img ? "100%" : "45%", borderRadius: rad.md, backgroundColor: onColor ? tile : c.card, overflow: "hidden" }}>
            {i.img ? <Pix path={i.img} style={{ height: 130 }} /> : null}
            <View style={{ padding: 12, gap: 3 }}><W at={[n, "a"]} ph={ph(0)} size={15} weight="bold" asis color={ink}>{i.a}</W>{i.b || ed ? <W at={[n, "b"]} ph={ph(1)} size={13.5} asis color={sub} style={{ lineHeight: 19 }}>{i.b}</W> : null}</View>
          </View>
        ))}
      </View>
    );
    case "meetings": case "spaces": return rows(items.map((i) => ({ icon: b.kind === "meetings" ? "clock" : "pin", edit: [["a", ph(0)], ["b", ph(1)], ["c", ph(2)]], title: i.a, sub: [i.b, i.c].filter(Boolean).join(" · ") || undefined })));
    case "contact": return rows(items.map((i) => ({ edit: [["a", ph(0)], ["b", ph(1)]], icon: /@/.test(i.b ?? i.a) && !/^https?:/.test(i.b ?? "") ? "mail" : "link", over: i.a, title: i.b || i.a, onPress: () => tap(i.a, i.b || i.a), trail: "external" })));
    // a few facts in a quiet line, not a dashboard: the number, what it counts, thin rules between
    case "stats": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: me ? 18 : 10 }}>
        {items.map((i, n) => (
          <View key={n} style={{ ...(me ? { flexGrow: 1, flexBasis: 120 } : null), paddingRight: 14, marginRight: 14, borderRightWidth: n < items.length - 1 ? 1 : 0, borderRightColor: onColor ? "rgba(255,253,246,0.3)" : c.div }}>
            <W at={[n, "a"]} ph={ph(0)} size={me ? (w > 560 ? 46 : 32) : 20} weight={me ? "display" : "bold"} asis color={me && !onColor ? accent : ink} lines={1}>{i.a}</W>
            <W at={[n, "b"]} ph={ph(1)} size={me ? 14.5 : 12.5} asis color={sub}>{i.b}</W>
          </View>
        ))}
      </View>
    );
    case "timeline": return (
      <View>{items.map((i, n) => (
        <Row key={n} gap={12} style={{ alignItems: "stretch" }}>
          <View style={{ width: 14, alignItems: "center" }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, marginTop: 5, backgroundColor: strong }} />
            {n < items.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: onColor ? "rgba(255,253,246,0.35)" : c.div }} /> : null}
          </View>
          <View style={{ flex: 1, paddingBottom: 16 }}><W at={[n, "a"]} ph={ph(0)} size={me ? 17 : 13} weight="black" asis color={strong}>{i.a}</W><W at={[n, "b"]} ph={ph(1)} size={me ? 15.5 : 15} asis color={ink} style={{ lineHeight: 21 }}>{i.b}</W></View>
        </Row>
      ))}</View>
    );
    // one row you move along: tall photos with who they are written over the bottom, so you'd know them walking into the room
    case "team": {
      const cw = w > 560 ? 188 : 152, tall = Math.round(cw * 1.32), box = { width: cw, height: tall, borderRadius: rad.lg, overflow: "hidden" } as const;
      const shade = { textShadowColor: "rgba(10,8,6,0.5)", textShadowRadius: 8 } as const;
      const cards = items.map((i, n) => { const src = pic(i.img), person = (
        <View {...({ dataSet: { in: "1", nth: String(n) } } as object)} style={[box, { backgroundColor: src ? "#2B211B" : onColor ? "rgba(20,14,10,0.34)" : mix(accent, "#14100D", 0.45) }]}>
          {src ? <Pix path={i.img ?? src} uri={src} style={{ position: "absolute", top: 0, left: 0, width: cw, height: tall }} /> : <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: tall * 0.68, alignItems: "center", justifyContent: "center" }}>{i.a.trim() ? <Avatar name={i.a} size={68} /> : <Icon name="person" size={40} color="rgba(255,253,246,0.5)" />}</View>}
          <LinearGradient pointerEvents="none" colors={["rgba(18,12,8,0)", "rgba(18,12,8,0.3)", "rgba(18,12,8,0.84)"]} locations={[0.35, 0.6, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ position: "absolute", left: 12, right: 12, bottom: 11, gap: 1 }}>
            <W at={[n, "a"]} ph={ph(0)} size={16.5} weight="bold" asis lines={2} color="#FFFDF6" style={{ lineHeight: 20, ...shade }}>{i.a}</W>
            {i.b || ed ? <W at={[n, "b"]} ph={ph(1)} size={13} weight="bold" asis lines={1} color="rgba(255,253,246,0.92)" style={shade}>{i.b}</W> : null}
            {i.c || ed ? <W at={[n, "c"]} ph={ph(2)} size={12} asis lines={2} color="rgba(255,253,246,0.78)" style={{ lineHeight: 16, ...shade }}>{i.c}</W> : null}
          </View>
          {ed && ed.near === n ? <><NameHits q={i.uid ? null : i.a} officers={officers} here={items.map((x) => x.uid).filter(Boolean) as string[]} onPick={(x) => ed.set({ ...ed.b, items: (ed.b.items ?? []).map((y, m) => (m === n ? { ...x, b: y.b || x.b } : y)) })} />
            <Row gap={6} style={{ position: "absolute", top: 8, right: 8 }}>{([["Change the picture", "camera", () => ed.shot?.(n)], ["Remove this one", "close", () => ed.set({ ...ed.b, items: (ed.b.items ?? []).filter((_, m) => m !== n) })]] as [string, IconName, () => void][]).map(([l, ic, go]) => <Pressable key={l} accessibilityRole="button" accessibilityLabel={l} {...({ dataSet: { round: "1" } } as object)} onPress={go} style={({ pressed }) => ({ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(20,14,10,0.62)", opacity: pressed ? 0.7 : 1 })}><Icon name={ic} size={13} color="#FFFDF6" stroke={2.4} /></Pressable>)}</Row></> : null}
        </View>);
        return ed || !(i.uid || i.c || i.url) ? <Fragment key={n}>{person}</Fragment> : <Pressable key={n} accessibilityRole="button" accessibilityLabel={i.a} onPress={() => (openOne ? openOne({ id: i.uid, full_name: i.a, role: i.b, blurb: i.c, contact: i.url, img: src }) : i.uid ? router.push(`/u/${i.uid}` as never) : undefined)} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>{person}</Pressable>; });
      // one more: the same card, empty
      const more = ed?.more ? <Pressable key="more" accessibilityRole="button" accessibilityLabel="Add a person" {...({ dataSet: { in: "1" } } as object)} onPress={ed.more} style={(st) => [box, { borderWidth: 1.5, borderStyle: "dashed", borderColor: fade(ink, 0.35), alignItems: "center", justifyContent: "center", backgroundColor: fade(ink, (st as { hovered?: boolean }).hovered || st.pressed ? 0.08 : 0) }]}><Icon name="plus" size={24} color={fade(ink, 0.6)} /></Pressable> : null;
      if (wrap) return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>{cards}</View>;
      return <Sideways contentContainerStyle={{ gap: 12 }} end={!!more && ed?.near === items.length - 1}>{cards}{more}</Sideways>;
    }
    case "quotes": {
      const one = (i: BlockItem, n: number, width: number | `${number}%`) => (
        <View key={n} style={{ width, gap: 6, paddingHorizontal: items.length > 1 ? 46 : 0 }}>
          {ed ? <W at={[n, "a"]} ph={ph(0)} size={me ? big : 18} weight={me ? "display" : "semi"} center={!!me} asis color={ink} style={me ? undefined : { lineHeight: 25 }}>{i.a}</W> : <T size={me ? big : 18} weight={me ? "display" : "semi"} center={!!me} asis color={ink} style={me ? undefined : { lineHeight: 25 }}>“{i.a}”</T>}
          {i.b || ed ? <W at={[n, "b"]} ph={ph(1)} size={me ? 15 : 13} weight="bold" center={!!me} asis color={me && !onColor ? accent : sub}>{i.b}</W> : null}
        </View>);
      if (items.length < 2) return <View style={{ gap: 26, paddingVertical: me ? 12 : 0 }}>{items.map((i, n) => one(i, n, "100%"))}</View>;
      return <View style={{ paddingVertical: me ? 12 : 0 }}><Sideways paged bare n={items.length} color={ink} show={ed?.near}>{items.map((i, n) => one(i, n, w || 300))}</Sideways></View>;
    }
    case "sponsors": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map((i, n) => (
          <Pressable key={n} accessibilityLabel={i.a} disabled={!i.b} onPress={() => tap(i.a, i.b)} style={{ width: "31%", flexGrow: 1, height: 70, borderRadius: rad.md, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", padding: 10 }}>
            {i.img ? <Image source={{ uri: media(i.img)! }} style={{ width: "100%", height: "100%" }} contentFit="contain" /> : <W at={[n, "a"]} ph={ph(0)} size={13} weight="bold" center asis color={fx.inkDeep}>{i.a}</W>}
          </Pressable>
        ))}
      </View>
    );
    case "photos": {
      const pics = items.filter((i) => i.img);
      // a page with a vibe, or one of the looser layouts: drawn by Vibe.tsx
      if (pics.length && (me || b.fx?.length || ["mess", "strip", "full", "tall", "steps"].includes(b.layout ?? "")) && (!b.frame || b.fx?.length)) return <PhotoSpread b={b} pics={pics} w={w} open={(n) => (ed?.swap ? ed.swap((b.items ?? []).indexOf(pics[n])) : openPhoto(pics.map((x) => media(x.img)!), n))} />;
      const uris = pics.map((x) => media(x.img)!), cols = b.layout === "grid" ? 3 : b.layout === "two" ? 2 : 1, gap = b.frame ? 10 : cols === 3 ? 4 : 6;
      // medium and small sit in rows; so does large once it has a frame (a card with its caption under it)
      if (cols > 1 || b.frame) {
        const cw = Math.floor(((w || 300) - gap * (cols - 1)) / cols), print = b.frame === "print";
        return (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
            {pics.map((i, n) => (
              <Pressable key={n} accessibilityLabel={i.a || `Photo ${n + 1}`} onPress={() => (ed?.swap ? ed.swap((b.items ?? []).indexOf(i)) : openPhoto(uris, n))}
                style={{ width: cw, ...(b.frame ? { padding: cols === 3 ? 5 : 8, paddingBottom: print ? (cols === 3 ? 16 : 26) : cols === 3 ? 5 : 8, gap: 7, backgroundColor: "#FFFDF8", borderRadius: print ? 4 : rad.md, shadowColor: fx.shadow, shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, transform: print ? [{ rotate: `${[-1.6, 1.2, -0.7, 1.8][n % 4]}deg` }] : undefined } : null) }}>
                <View style={{ height: cols === 1 ? Math.round(cw * 0.66) : cw - (b.frame ? (cols === 3 ? 10 : 16) : 0), borderRadius: print ? 2 : b.frame ? rad.sm : cols === 3 ? 6 : rad.md, overflow: "hidden" }} {...({ dataSet: { shot: String((b.items ?? []).indexOf(i)) } } as object)}><Pic path={i.img!} /></View>
                {b.frame && i.a ? <T size={cols === 3 ? 11.5 : 13.5} weight="bold" asis lines={2} color={fx.ink} style={{ paddingHorizontal: 3 }}>{i.a}</T> : null}
              </Pressable>
            ))}
          </View>
        );
      }
      return (
        <View style={{ gap: 8 }}>
          <Sideways paged n={pics.length} color={ink} style={{ borderRadius: rad.lg }}>
            {pics.map((i, n) => (
              <Pressable key={n} accessibilityLabel={i.a || `Photo ${n + 1}`} onPress={() => (ed?.swap ? ed.swap((b.items ?? []).indexOf(i)) : openPhoto(pics.map((x) => media(x.img)!), n))} style={{ width: w || 300, height: Math.round((w || 300) * 0.72) }}>
                <Pic path={i.img!} />
                {i.a ? <View style={[{ position: "absolute", left: 10, right: 10, bottom: 10, borderRadius: rad.md, paddingVertical: 8, paddingHorizontal: 12 }, frost(c.card)]}><T size={13.5} weight="bold" asis lines={2}>{i.a}</T></View> : null}
              </Pressable>
            ))}
          </Sideways>
        </View>
      );
    }
    case "video": {
      if (ownClip(b.url)) return me ? <PhotoSpread b={{ ...b, layout: "full" }} pics={[{ a: "", img: b.url! }]} w={w} open={() => openPhoto([media(b.url)!], 0)} /> : <Clip uri={media(b.url)!} />;
      const thumb = youtubeThumb(b.url);
      // wide videos (youtube, vimeo, loom) play right where they are; tall ones (tiktok, reels) still open full screen
      const wide = !!b.url && /youtu|vimeo|loom/.test(b.url) && !/shorts\//.test(b.url);
      const vh = Math.round((w || 300) * 0.56);
      if (playing && wide && playerFor(b.url)) return <View style={{ height: vh, borderRadius: rad.lg, overflow: "hidden", backgroundColor: "#000" }}><Player src={playerFor(b.url)!} width={w || 300} height={vh} /></View>;
      return (
        <Pressable accessibilityRole="button" accessibilityLabel="Play the video" onPress={() => (wide && playerFor(b.url) ? setPlaying(true) : openVideo(b.url))} style={{ height: Math.round((w || 300) * 0.56), borderRadius: rad.lg, overflow: "hidden", ...pol(c, onColor ? tile : c.soft), alignItems: "center", justifyContent: "center" }}>
          {thumb ? <Image source={{ uri: thumb }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
          <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: "rgba(24,16,12,0.55)", alignItems: "center", justifyContent: "center" }}><View style={{ marginLeft: 4, width: 0, height: 0, borderTopWidth: 11, borderBottomWidth: 11, borderLeftWidth: 18, borderTopColor: "transparent", borderBottomColor: "transparent", borderLeftColor: CREAM }} /></View>
        </Pressable>
      );
    }
    // links: the first one stands out (a filled square), the rest are plain rows
    // with a theme on, they're drawn the way its buttons are
    case "buttons": if (me) { const t = { paper: c.bg, ink, hot: onColor ? CREAM : accent, onHot: readOn(onColor ? CREAM : accent) } as Tone; return (
      <View style={{ gap: 10 }}>{items.map((i, n) => { const art = btnArt(me.v.button, t), word = me.v.button === "line" || me.v.button === "soft" ? ink : t.onHot; return (
        <View key={n} style={{ gap: 4 }}>
          <Tap off={!!ed} label={i.a} go={() => tap(i.a, i.b)} btn look={(pressed) => ({ borderRadius: rad.md, ...art, opacity: pressed ? 0.85 : 1 })}><View style={{ minHeight: 44, paddingHorizontal: 18, paddingVertical: 9, justifyContent: "center" }}><W at={[n, "a"]} ph={ph(0)} size={15} weight="bold" asis center color={word} style={{ textAlign: "center" }}>{i.a}</W></View></Tap>
        </View>); })}</View>); }
      return rows(items.map((i, n) => ({ edit: [["a", ph(0)], ["b", ph(1)]], icon: "link", lead: n === 0, title: i.a, onPress: () => tap(i.a, i.b), trail: "external" })));
    // the club's calendar: a month with a dot on each day something's on
    case "events": return <MonthCal events={events} onColor={!!onColor} />;
    // sections that each open their own page (activities, projects, teams): cards, two across
    case "pages": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map((i, n) => (
          <Pressable key={n} accessibilityRole="link" accessibilityLabel={i.a} onPress={() => { const id = pageOfItem(i); if (id) onOpenPage?.(id); }}
            style={({ pressed }) => ({ width: items.length === 1 ? "100%" : "48.6%", flexGrow: 1, borderRadius: rad.md, overflow: "hidden", backgroundColor: onColor ? tile : c.card, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
            {i.img ? <Pix path={i.img} style={{ height: 110 }} /> : <View style={{ height: 6, backgroundColor: strong }} />}
            <View style={{ padding: 11, gap: 2 }}>
              <Row gap={6}><W at={[n, "a"]} ph={ph(0)} size={15} weight="bold" asis lines={2} color={ink} style={{ flex: 1 }}>{i.a}</W><Icon name="chevron" size={11} color={sub} /></Row>
              {i.b || ed ? <W at={[n, "b"]} ph={ph(1)} size={12.5} asis lines={3} color={sub}>{i.b}</W> : null}
            </View>
          </Pressable>
        ))}
      </View>
    );
    case "trips": return <View style={{ gap: 10 }}>{items.map((i, n) => (
      <View key={n} style={{ borderRadius: rad.md, overflow: "hidden", backgroundColor: onColor ? tile : c.card, flexDirection: "row" }}>
        {i.img ? <Pix path={i.img} style={{ width: 96 }} /> : null}
        <View style={{ flex: 1, padding: 12, gap: 4 }}>
          {i.b || ed ? <View style={{ alignSelf: "flex-start", paddingHorizontal: 8, height: 22, borderRadius: 11, justifyContent: "center", backgroundColor: strong }}><W at={[n, "b"]} ph={ph(1)} size={11.5} weight="black" color={onStrong} asis>{i.b}</W></View> : null}
          <W at={[n, "a"]} ph={ph(0)} size={16} weight="bold" asis color={ink}>{i.a}</W>
          {i.c || ed ? <W at={[n, "c"]} ph={ph(2)} size={13} asis color={sub}>{i.c}</W> : null}
          {i.url ? <Pressable accessibilityRole="link" onPress={() => tap(`sign up · ${i.a}`, i.url)} style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: 4, height: 32, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center", backgroundColor: onColor ? CREAM : accent, opacity: pressed ? 0.8 : 1 })}><T size={13} weight="bold" color={onStrong}>sign up</T></Pressable> : null}
        </View>
      </View>
    ))}</View>;
    case "plans": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map((i, n) => (
          <View key={n} style={{ flexGrow: 1, flexBasis: items.length > 2 ? "30%" : "45%", padding: 14, gap: 4, borderRadius: rad.md, backgroundColor: onColor ? tile : n === 0 ? accent : c.soft }}>
            <W at={[n, "a"]} ph={ph(0)} size={13} weight="bold" asis color={n === 0 && !onColor ? onStrong2 : sub}>{i.a}</W>
            <W at={[n, "b"]} ph={ph(1)} size={26} weight="display" asis color={n === 0 && !onColor ? onStrong : ink}>{i.b}</W>
            {i.c || ed ? <W at={[n, "c"]} ph={ph(2)} size={12.5} asis color={n === 0 && !onColor ? onStrong2 : sub}>{i.c}</W> : null}
          </View>
        ))}
      </View>
    );
    // the club's other places (instagram, discord, a website…): one row each, named by where it goes
    case "socials": {
      const to = (i: BlockItem) => i.a.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), how = b.layout;
      // while it's being changed it looks the same, and pressing one opens its link under the card
      if (how === "icons") return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginLeft: -8 }}>{items.map((i, n) => <Pressable key={n} {...({ dataSet: { nth: String(n) } } as object)} accessibilityRole="link" accessibilityLabel={socialOf(i.a)} onPress={() => (ed ? ed.onNear?.(n) : tap(socialOf(i.a), i.a))} style={({ pressed }) => ({ width: 46, height: 46, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}><NetMark net={socialOf(i.a)} size={26} color={strong} /></Pressable>)}</View>;
      if (how === "small") return <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 22, rowGap: 2 }}>{items.map((i, n) => <Pressable key={n} {...({ dataSet: { nth: String(n) } } as object)} accessibilityRole="link" onPress={() => (ed ? ed.onNear?.(n) : tap(socialOf(i.a), i.a))} style={({ pressed }) => ({ minHeight: 40, flexDirection: "row", alignItems: "center", gap: 8, opacity: pressed ? 0.6 : 1 })}><NetMark net={socialOf(i.a)} size={17} color={strong} /><T size={15} weight="bold" color={ink}>{socialOf(i.a)}</T></Pressable>)}</View>;
      if (how === "big") return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{items.map((i, n) => <Pressable key={n} {...({ dataSet: { nth: String(n) } } as object)} accessibilityRole="link" accessibilityLabel={socialOf(i.a)} onPress={() => (ed ? ed.onNear?.(n) : tap(socialOf(i.a), i.a))} style={({ pressed }) => ({ flexGrow: 1, flexBasis: w > 620 ? "30%" : "45%", height: 124, padding: 16, borderRadius: rad.lg, justifyContent: "space-between", backgroundColor: onColor ? tile : c.card, opacity: pressed ? 0.8 : 1 })}><NetMark net={socialOf(i.a)} size={30} color={strong} /><View><T size={16} weight="bold" color={ink}>{socialOf(i.a)}</T><T size={12.5} asis lines={1} color={sub}>{to(i)}</T></View></Pressable>)}</View>;
      return rows(items.map((i) => { const net = socialOf(i.a); return { edit: [["a", ph(0)]], thumb: <View style={{ width: 40, height: 40, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: onColor ? "rgba(255,253,246,0.14)" : c.soft }}><NetMark net={net} color={strong} /></View>, title: net, sub: i.a.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""), onPress: () => tap(net, i.a), trail: "external" }; }));
    }
    case "subteams": return rows(items.map((i) => ({ edit: [["a", ph(0)], ["b", ph(1)], ["c", ph(2)]], icon: "people", title: i.a, sub: i.b, tag: i.c, ...(pageOfItem(i) ? { onPress: () => onOpenPage?.(pageOfItem(i)!), trail: "chevron" as const } : {}) })));
    case "official": return (
      <View style={{ gap: 10 }}>
        {items.length ? rows(items.map((i) => { const link = /^https?:|@|^mailto:/.test(i.b ?? ""); return { edit: [["a", ph(0)], ["b", ph(1)]], icon: /advis|contact|email/i.test(i.a) ? "people" : /constitution|bylaw|minute|doc/i.test(i.a) ? "folder" : "shield", over: i.a, title: i.b || "", ...(link ? { onPress: () => tap(i.a, i.b), trail: "external" as const } : {}) }; })) : null}
      </View>
    );
    case "goal": return (
      <View style={{ gap: 14 }}>
        {items.map((i, n) => {
          const have = Number(String(i.b ?? "").replace(/[^0-9.]/g, "")) || 0, need = Number(String(i.c ?? "").replace(/[^0-9.]/g, "")) || 0;
          const pct = need ? Math.min(1, have / need) : 0;
          if (ed) return (
            <View key={n} style={{ gap: 8 }}>
              {([["b", "raised so far", "$"], ["c", "the goal", "of $"], ["a", "what it's for", "for"]] as const).map(([k, hint, lead]) => <Row key={k} gap={8} style={{ alignItems: "flex-end" }}><T size={k === "b" ? 24 : 15} weight={k === "b" ? "display" : "regular"} asis color={k === "b" ? ink : sub}>{lead}</T><View style={{ flex: 1 }}><W at={[n, k]} ph={hint} size={k === "b" ? 24 : 15} weight={k === "b" ? "display" : "regular"} asis color={k === "b" ? ink : sub} /></View></Row>)}
              <View style={{ height: 10, borderRadius: 5, backgroundColor: onColor ? "rgba(255,253,246,0.2)" : c.soft, overflow: "hidden" }}><View style={{ height: 10, borderRadius: 5, width: `${Math.max(pct * 100, 2)}%`, backgroundColor: strong }} /></View>
            </View>);
          const money = (x: number) => "$" + x.toLocaleString("en", { maximumFractionDigits: 0 });
          return (
            <View key={n} style={{ gap: 8 }}>
              <Row gap={8} style={{ alignItems: "flex-end" }}>
                <View style={{ flex: 1 }}><T size={24} weight="display" asis color={ink}>{money(have)}</T><T size={13} asis color={sub}>of {money(need)} · {i.a}</T></View>
                <T size={15} weight="black" color={strong}>{Math.round(pct * 100)}%</T>
              </Row>
              <View style={{ height: 10, borderRadius: 5, backgroundColor: onColor ? "rgba(255,253,246,0.2)" : c.soft, overflow: "hidden" }}><View style={{ height: 10, borderRadius: 5, width: `${Math.max(pct * 100, 2)}%`, backgroundColor: strong }} /></View>
              {i.url ? <Pressable accessibilityRole="link" onPress={() => tap(`give · ${i.a}`, i.url)} style={({ pressed }) => ({ height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: strong, opacity: pressed ? 0.8 : 1 })}><T size={14.5} weight="bold" color={onStrong}>chip in</T></Pressable> : null}
            </View>
          );
        })}
      </View>
    );
    case "countdown": {
      const i = items[0]; const d = countdownTo(i?.b);
      if (!ed && (!i || !d)) return null;
      const n = d ? daysUntil(d) : 0;
      // typed on the card: what it is, and its day from a calendar. the number keeps up
      if (ed) { const day = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : ""; return (
        <Row gap={14}>
          <View style={{ minWidth: 76, paddingHorizontal: 12, paddingVertical: 10, borderRadius: rad.md, alignItems: "center", backgroundColor: onColor ? tile : accent }}><T size={30} weight="display" color={onColor ? CREAM : onStrong} lines={1}>{!d ? "?" : n <= 0 ? "now" : n}</T>{d && n > 0 ? <T size={11.5} weight="bold" color={onColor ? CREAM2 : onStrong2}>{n === 1 ? "day" : "days"}</T> : null}</View>
          <View style={{ flex: 1, gap: 4 }}>
            <W at={[0, "a"]} ph="until what" size={17} weight="bold" asis color={ink} />
            {Platform.OS === "web" ? createElement("input", { type: "date", value: day, "aria-label": "The day", onChange: (e: { target: { value: string } }) => ed.set({ ...ed.b, items: [{ ...(ed.b.items?.[0] ?? { a: "" }), b: e.target.value }] }), style: { alignSelf: "flex-start", border: "none", outline: "none", padding: 0, background: "transparent", color: sub, colorScheme: isDark(ink) ? "light" : "dark", fontFamily: fonts.body, fontSize: 14, cursor: "pointer" } }) : <W at={[0, "b"]} ph="when, like apr 18" size={13} color={sub} />}
          </View>
        </Row>); }
      if (!i || !d) return null;
      return (
        <Row gap={14}>
          <View style={{ minWidth: 76, paddingHorizontal: 12, paddingVertical: 10, borderRadius: rad.md, alignItems: "center", backgroundColor: onColor ? tile : accent }}>
            <T size={30} weight="display" color={onColor ? CREAM : onStrong} lines={1}>{n <= 0 ? "now" : n}</T>
            {n > 0 ? <T size={11.5} weight="bold" color={onColor ? CREAM2 : onStrong2}>{n === 1 ? "day" : "days"}</T> : null}
          </View>
          <View style={{ flex: 1 }}>
            <T size={17} weight="bold" asis color={ink}>{n <= 0 ? `${i.a} is today` : `until ${i.a}`}</T>
            <T size={13} color={sub}>{d.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }).toLowerCase()}</T>
          </View>
        </Row>
      );
    }
    default: return null;
  }
}

/** Applications: open or closed, the deadline, the rounds, and the button (or where you are, if you've applied).
 *  With no cycle running it says how to join instead. Officers get a way into the applications board. */
function ApplyBlock({ orgId, canEdit, ink, sub, accent, onColor, onJoin }: { orgId: string; canEdit: boolean; ink: string; sub: string; accent: string; onColor: boolean; onJoin?: () => void }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["orgCycle", orgId], queryFn: () => orgCycle(orgId) });
  const cy = q.data;
  const strong = onColor ? CREAM : accent, onStrong = onColor ? accent : isDark(accent) ? CREAM : "#1E1611";
  const btn = (label: string, go: () => void, soft?: boolean) => (
    <Pressable accessibilityRole="button" onPress={go} style={({ pressed }) => ({ height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, soft ? (onColor ? "rgba(255,253,246,0.16)" : c.soft) : strong), opacity: pressed ? 0.8 : 1 })}>
      <T size={15} weight="bold" color={soft ? ink : onStrong}>{label}</T>
    </Pressable>
  );
  if (!cy) return (
    <View style={{ gap: 10 }}>
      <Row gap={8}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.muted }} /><T size={14} weight="bold" color={sub}>not taking applications right now</T></Row>
      {canEdit ? btn("start an application round", () => router.push(`/org/apps/${orgId}` as never)) : onJoin ? btn("join", onJoin, true) : null}
    </View>
  );
  const open = cy.state === "open";
  const mine = cy.mine && cy.mine.status !== "withdrawn" ? cy.mine : null;
  return (
    <View style={{ gap: 12 }}>
      <Row gap={8}>
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: open ? c.rose : c.muted }} />
        <T size={14} weight="black" color={open ? strong : sub}>{open ? "applications open" : dueLine(cy)}{open && cy.closes_at ? ` · ${dueLine(cy)}` : ""}</T>
      </Row>
      <View style={{ gap: 4 }}>
        <T size={20} weight="display" asis color={ink}>{cy.title}</T>
        {cy.about ? <T size={14} asis lines={3} color={sub} style={{ lineHeight: 20 }}>{cy.about}</T> : null}
      </View>
      {cy.rounds.length > 1 ? <RoundSteps rounds={cy.rounds} at={mine ? mine.round : -1} done={mine?.status === "accepted"} /> : null}
      {mine ? btn(mine.status === "accepted" ? "you're in" : mine.status === "declined" ? "see the update" : "your application", () => router.push(`/apply/${cy.id}` as never), true)
        : open ? btn("apply", () => router.push(`/apply/${cy.id}` as never)) : null}
      {canEdit ? <Pressable accessibilityRole="link" onPress={() => router.push(`/org/apps/${orgId}` as never)} style={{ alignSelf: "center", padding: 6 }}><T size={13.5} weight="bold" color={strong}>{cy.applicants ?? 0} applied · open the board</T></Pressable> : null}
    </View>
  );
}

/** The club's past events that have an album: a row of photo tiles, newest first, each opening the recap. */
function PastEvents({ orgId, ink, sub, items }: { orgId: string; ink: string; sub: string; /** ones typed in by hand, from before rally or anywhere else */ items: BlockItem[] }) {
  const c = useColors(), ed = useContext(InlineCtx);
  const q = useQuery({ queryKey: ["orgAlbums", orgId], queryFn: () => orgAlbums(orgId), enabled: !!orgId });
  const list = (q.data ?? []).filter((a) => a.photos.length).slice(0, 12);
  if (!list.length && !items.length) return null;
  const size = { width: 190, height: 210, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft } as const;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
      {items.map((i, n) => (
        <View key={"own" + n} style={{ width: 190, gap: 6 }}>
          <Pressable accessibilityRole={ed ? "button" : "image"} accessibilityLabel={ed ? (i.img ? "Change this picture" : "Add a picture") : i.a} disabled={!ed} onPress={() => (i.img ? ed?.swap?.(n) : ed?.shot?.(n))} {...({ dataSet: { shot: String(n) } } as object)} style={{ ...size, alignItems: "center", justifyContent: "center" }}>
            {i.img ? <Pix path={i.img} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /> : ed ? <View style={{ alignItems: "center", gap: 6 }}><Icon name="image" size={24} color={ink} /><T size={13.5} weight="bold" color={ink}>photo</T></View> : <Icon name="cal" size={26} color={sub} />}
            {ed ? <Pressable accessibilityLabel="Take this one off" hitSlop={6} onPress={() => ed.set({ ...ed.b, items: (ed.b.items ?? []).filter((_, m) => m !== n) })} style={{ position: "absolute", top: 8, right: 8, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(24,16,12,0.6)" }}><Icon name="close" size={11} color={CREAM} /></Pressable> : null}
          </Pressable>
          <W at={[n, "a"]} ph="what it was" size={15} weight="bold" asis color={ink}>{i.a}</W>
          {i.b || ed ? <W at={[n, "b"]} ph="when" size={13} asis color={sub}>{i.b ?? ""}</W> : null}
        </View>))}
      {list.map((a) => (
        <Pressable key={a.event_id} accessibilityLabel={a.title} disabled={!!ed} onPress={() => router.push(`/recap/${a.event_id}` as never)} style={({ pressed }) => ({ width: 190, gap: 6, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
          <View style={size}>
            <Image source={{ uri: media(a.photos[0])! }} style={{ flex: 1 }} contentFit="cover" />
            <View style={{ position: "absolute", right: 8, top: 8, paddingHorizontal: 7, height: 20, borderRadius: 10, justifyContent: "center", backgroundColor: "rgba(24,16,12,0.55)" }}><T size={11} weight="bold" color={CREAM}>{a.photos.length}</T></View>
          </View>
          <T size={15} weight="bold" asis lines={1} color={ink}>{a.title}</T>
          <T size={13} color={sub}>{new Date(a.starts_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}</T>
        </Pressable>
      ))}
    </ScrollView>
  );
}


// ---------------- editing ----------------


function AddSheet({ open, onClose, onPick, here }: { open: boolean; onClose: () => void; onPick: (k: BlockKind, more?: Partial<PageSection>) => void; here: string[] }) {
  const book = !!useContext(BookCtx);
  return <Sheet open={open} onClose={onClose} title="add"><AddList q="" book={book} onPick={onPick} here={here} /></Sheet>;
}

/** Putting pictures and clips on a block, from the page itself or from its settings. */
function useUploads(now: { current: PageSection }, setB: (f: (x: PageSection) => PageSection) => void, max: number) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");   // "2 of 5" while uploading
  const upload = async (aspect: [number, number]) => {
    const uri = await pickPhoto(aspect); if (!uri) return null;
    setBusy(true);
    try { return await uploadImage("media", uri, "org-page"); } catch (e) { toast(friendlyError(e)); return null; } finally { setBusy(false); }
  };
  // as many as you like in one go, photos and clips together. one that fails is skipped, the rest still go in
  const pickMany = async () => {
    const list = await pickMedia(max - (now.current.items ?? []).length), missed: string[] = [];
    if (!list.length) return;
    setBusy(true);
    for (let k = 0; k < list.length; k++) {
      const a = list[k]; setSent(`${k + 1} of ${list.length}`);
      try {
        const path = a.video ? await uploadVideo(a.uri, "org-page", a.mime) : await uploadImage("media", a.uri, "org-page");
        setB((x) => (x ? { ...x, items: [...(x.items ?? []), { a: "", img: path }] } : x));
      } catch (e) { missed.push(friendlyError(e)); }
    }
    setBusy(false); setSent("");
    if (missed.length) toast(`${missed.length} didn't upload · ${missed[0]}`);
  };
  return { busy, setBusy, sent, upload, pickMany };
}

/** Under the block you're changing: the one or two things it needs, and nothing else. */
function Strip({ block, set, grip, onRemove, onDone, more, onMore }: { block: PageSection; set: (b: PageSection) => void; grip: ReactNode; onRemove: () => void; onDone: () => void; /** its other settings are open (a phone; on a computer they're always on the right) */ more?: boolean; onMore?: () => void }) {
  const c = useColors(), book = !!useContext(BookCtx), m = metaOf(block.kind, book), items = block.items ?? [];
  const now = useRef(block); now.current = block;
  const { busy, sent, pickMany } = useUploads(now, (f) => { const n = f(now.current); now.current = n; set(n); }, m.max ?? 30);
  const btn = (label: string, icon: IconName | null, go: () => void, on?: boolean) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={go} style={(st) => ({ height: 38, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: on ? c.soft : st.pressed || (st as { hovered?: boolean }).hovered ? c.press : "transparent" })}>
      {icon ? <Icon name={icon} size={15} color={c.ink} /> : null}<T size={14} weight="bold">{label}</T>
    </Pressable>
  );
  const only = (label: string, icon: IconName, go: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={go} style={({ pressed }) => ({ width: 36, height: 38, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : "transparent" })}><Icon name={icon} size={16} color={c.ink} /></Pressable>;
  return (
    <View style={{ borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, padding: 4, shadowColor: fx.shadow, shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } }}>
      {block.kind === "photos" && items.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, padding: 4 }}>
          {PHOTO_LAYOUTS.map(([k, label]) => { const on = (block.layout ?? "carousel") === k; return (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => set({ ...block, layout: k, frame: undefined })} style={{ width: 52, height: 42, padding: 5, borderRadius: rad.sm, backgroundColor: on ? c.soft : "transparent" }}>
              <LayoutArt k={k} on={on} height={32} />
            </Pressable>); })}
        </ScrollView>
      ) : null}
      <Row gap={0} style={{ flexWrap: "wrap" }}>
        {block.kind === "photos" ? btn(busy ? `uploading ${sent}` : "add photos", "camera", () => { if (!busy) void pickMany(); }) : m.fields && items.length < (m.max ?? 20) ? btn("another", "plus", () => set({ ...block, items: [...items, { a: "" }] })) : null}
        {block.kind === "text" && !block.by ? btn(block.layout === "big" ? "smaller" : "huge", null, () => set({ ...block, layout: block.layout === "big" ? undefined : "big" })) : null}
        {onMore ? btn("more", null, onMore, more) : null}
        <View style={{ flex: 1 }} />
        {grip}{only("Remove this", "trash", onRemove)}{only("Done", "check", onDone)}
      </Row>
    </View>
  );
}

/** One line of a compact form: no box of its own, just a hairline over it. */
function Line({ value, onChangeText, placeholder, multiline, label: _l, first, ...p }: { value?: string; onChangeText?: (t: string) => void; placeholder?: string; multiline?: boolean; label?: string; first?: boolean } & Record<string, unknown>) {
  const c = useColors();
  return <TextInput {...(p as object)} {...({ dataSet: { grow: "1" } } as object)} value={value} onChangeText={(t) => onChangeText?.(multiline ? t : t.replace(/\n/g, " "))} multiline scrollEnabled={false} placeholder={placeholder} placeholderTextColor={c.ph} accessibilityLabel={placeholder} style={{ minHeight: multiline ? 62 : 38, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14.5, lineHeight: 20, fontFamily: fonts.body, color: c.ink, borderTopWidth: first ? 0 : 1, borderTopColor: c.div, outlineStyle: "none" } as object} />;
}
function BlockForm({ slim, block, tabs, accent, onChange, onDone, officers = [] }: { /** a computer's panel: only what goes in the block. how it looks is in the bar over the page */ slim?: boolean; officers?: Officer[]; block: PageSection; tabs: { id: string; title: string }[]; accent: string; onChange: (b: PageSection) => void; onDone: () => void }) {
  const book = useContext(BookCtx), me = useVibe();
  const c = useColors(), F = (slim ? Line : Field) as typeof Field, group = { borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" } as const;
  const toast = useToast();
  // what's typed lives in the page (so it shows there as you go); this just hands each change up
  const now = useRef(block); now.current = block;
  const setB = (v: PageSection | null | ((x: PageSection) => PageSection | null)) => { const n = typeof v === "function" ? v(now.current) : v; if (n) { now.current = n; onChange(n); } };
  const b = block;
  const m = metaOf(b.kind, !!book);
  const items = b.items ?? [];
  const setItem = (i: number, patch: Partial<BlockItem>) => setB({ ...b, items: items.map((x, n) => (n === i ? { ...x, ...patch } : x)) });
  const { busy, setBusy, sent, upload, pickMany } = useUploads(now, setB, m.max ?? 30);
  const aspect: [number, number] = m.itemImg === "face" ? [1, 1] : m.itemImg === "logo" ? [3, 2] : [4, 3];
  const head = b.kind === "quotes" ? null : <F label="heading" {...(slim ? { first: true } : null)} value={b.title} onChangeText={(v) => setB({ ...b, title: v.slice(0, maxOf(b.kind, "title")) })} placeholder={slim ? (m.title ? `heading (${m.title})` : "heading (optional)") : m.title || "no heading"} />;
  const more = <>{m.body ? <F label={b.kind === "text" || b.kind === "note" ? "text" : "a line above (optional)"} value={b.body ?? ""} onChangeText={(v) => setB({ ...b, body: v.slice(0, maxOf(b.kind, "body", b.layout)) })} multiline placeholder={m.body} /> : null}{b.kind === "note" || b.kind === "text" ? <F label={b.kind === "text" ? "from (optional · makes it a note from them)" : "from"} value={b.by ?? ""} onChangeText={(v) => setB({ ...b, by: v.slice(0, 60) })} placeholder="your name and role" autoCapitalize="words" /> : null}{b.kind === "video" ? <F label="the link" value={ownClip(b.url) ? "" : b.url ?? ""} onChangeText={(v) => setB({ ...b, url: v.slice(0, 300) })} placeholder="https://youtube.com/…" autoCapitalize="none" autoCorrect={false} /> : null}</>;
  const all = !slim || ONLY_MORE.has(b.kind), words = slim ? (b.kind === "video" ? more : null) : head;
  return (
    <View style={{ gap: 12 }}>
      {slim ? (words ? <View style={group}>{words}</View> : null) : words}
      {b.kind === "photos" && !slim && items.some((i) => i.img) ? <View style={{ gap: 10 }}>
        <T size={12.5} weight="black" color={c.muted2}>on top of the photos</T>
        <FxPicker fx={b.fx ?? me?.v.blockFx} by={b.fxBy ?? 0.6} src={items.find((i) => i.img && !ownClip(i.img))?.img} hot={accent} paper={c.bg} onChange={(fx, fxBy) => setB({ ...b, fx, fxBy })} />
      </View> : null}
      {b.kind === "photos" && !slim ? (
        <View style={{ gap: 6 }}>
          <T size={12.5} weight="black" color={c.muted2}>layout</T>
          {/* each choice is a small drawing of itself */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {PHOTO_LAYOUTS.map(([k, label]) => {
              const on = (b.layout ?? "carousel") === k;
              return (
                <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => setB({ ...b, layout: k, frame: undefined })} style={{ width: "31%", padding: 8, gap: 6, borderRadius: rad.md, borderWidth: 1.5, borderColor: on ? c.ink : c.div, backgroundColor: c.card }}>
                  <LayoutArt k={k} on={on} />
                  <T size={12.5} weight="bold" center>{label}</T>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      {b.kind === "text" && !b.by && !slim ? <Segmented options={[["normal", "normal words"], ["big", "huge words"]]} value={b.layout === "big" ? "big" : "normal"} onChange={(v) => setB({ ...b, layout: v === "big" ? "big" : undefined })} /> : null}
      {tabs.length > 1 && !slim ? (
        <View style={{ gap: 6 }}>
          <T size={12.5} weight="black" color={c.muted2}>on the page</T>
          <Segmented options={tabs.map((t) => [t.id, t.title] as [string, string])} value={tabs.some((t) => t.id === b.tab) ? b.tab! : tabs[0].id} onChange={(v) => setB({ ...b, tab: v })} />
        </View>
      ) : null}
      {slim ? null : more}
      {b.kind === "video" ? (
        <Row gap={8}>
          <Button small kind="soft" icon="camera" label={ownClip(b.url) ? "change the clip" : "or upload a clip"} loading={busy} onPress={async () => {
            const [clip] = await pickMedia(1, "video");
            if (!clip) return;
            setBusy(true);
            try { setB({ ...b, url: await uploadVideo(clip.uri, "org-video", clip.mime) }); toast("clip added · save to keep it"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
          }} />
        </Row>
      ) : null}
      {b.kind === "goodfor" && book?.ideas?.length ? (
        <Row gap={6} style={{ flexWrap: "wrap" }}>
          {book.ideas.map((d) => {
            const on = items.some((i) => i.a === d);
            return <Pressable key={d} accessibilityState={{ selected: on }} onPress={() => setB({ ...b, items: on ? items.filter((i) => i.a !== d) : [...items.filter((i) => i.a.trim()), { a: d }] })} style={{ height: 36, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", ...pickBox(c, on) }}><T size={14} weight="bold" color={on ? c.ink : c.muted2}>{d}</T></Pressable>;
          })}
        </Row>
      ) : null}
      {m.auto && !slim ? <T size={13.5} color={c.muted2}>{m.hint}</T> : null}
      {book?.adds?.[b.kind] ? <Button small kind="soft" icon="plus" label={book.adds[b.kind][0]} onPress={() => router.push(book.adds![b.kind][1] as never)} /> : null}
      {b.kind === "pages" ? <T size={12.5} color={c.muted2}>each one gets its own page: tap it on your page to fill it in (photos, who leads it, when it meets, trips…). removing one removes its page.</T> : null}
      {b.kind === "team" ? (() => {
        // starts with the officers (their profile photos, their titles); add anyone else by hand, a committee, a lead
        const missing = officers.filter((o) => !items.some((it) => it.uid === o.id));
        return (
          <View style={{ gap: 4 }}>
            {missing.length ? <Button small kind="soft" icon="people" label={items.length ? `add the ${missing.length} other officer${missing.length === 1 ? "" : "s"}` : `start with your ${missing.length} officer${missing.length === 1 ? "" : "s"}`} onPress={() => setB({ ...b, items: [...items, ...missing.map(officerItem)] })} /> : null}
            <T size={12} color={c.muted2}>everyone starts with their profile photo. tap a photo to use a different one. add committee members or anyone else below.</T>
          </View>
        );
      })() : null}
      {/* rows */}
      {m.fields || m.itemImg ? items.map((it, i) => (
        <View key={i} style={slim ? group : { gap: 6, padding: 10, borderRadius: rad.md, backgroundColor: c.soft }}>
          <Row gap={slim ? 0 : 8} style={{ alignItems: "flex-start", ...(slim && m.itemImg ? { paddingLeft: 10, paddingTop: 10, paddingBottom: 10 } : null) }}>
            {m.itemImg ? (
              <Pressable accessibilityLabel={it.img ? "Change the picture" : "Add a picture"} onPress={async () => { const p = await upload(aspect); if (p) setItem(i, { img: p }); }} style={{ width: 56, height: 56, borderRadius: m.itemImg === "face" ? 28 : rad.sm, overflow: "hidden", backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}>
                {it.img && ownClip(it.img) ? <Pic path={it.img} style={{ width: 56, height: 56 }} /> : it.img ? <Image source={{ uri: pic(it.img)! }} style={{ width: 56, height: 56 }} contentFit={m.itemImg === "logo" ? "contain" : "cover"} /> : <Icon name="camera" size={17} color={c.muted2} />}
              </Pressable>
            ) : null}
            <View style={{ flex: 1, gap: slim ? 0 : 6 }}>
              {!all ? <View style={{ minHeight: 38, paddingHorizontal: 12, justifyContent: "center" }}><T size={15} weight="bold" asis lines={1}>{it.a || m.add}</T></View> : m.fields ? <F {...(slim ? { first: true } : null)} value={it.a} onChangeText={(v) => setItem(i, { a: v.slice(0, 200) })} placeholder={m.fields[0]} multiline={b.kind === "quotes"} /> : null}
              {(all && m.fields?.[1]) || b.kind === "sponsors" ? <F value={it.b ?? ""} onChangeText={(v) => setItem(i, { b: v.slice(0, maxOf(b.kind, "b")) })} placeholder={m.fields![1]} multiline={b.kind === "faq" || b.kind === "list" || b.kind === "timeline"} autoCapitalize={b.kind === "listen" || b.kind === "contact" || b.kind === "buttons" || b.kind === "sponsors" ? "none" : undefined} /> : null}
              {all && m.fields?.[2] ? <F value={it.c ?? ""} onChangeText={(v) => setItem(i, { c: v.slice(0, maxOf(b.kind, "c")) })} placeholder={m.fields[2]} /> : null}
              {b.kind === "stickers" ? <Row gap={4}>{SHAPES.map((k) => { const on = shapeOf(it.url, i) === k; return <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={k} onPress={() => setItem(i, { url: `shape:${k}` })} style={{ flex: 1, height: 42, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.card : "transparent" }}><Sticker text="" shape={k} fill={on ? accent : c.grey1} ink={c.card} size={28} /></Pressable>; })}</Row> : null}
              {m.itemUrl ? <F value={it.url ?? ""} onChangeText={(v) => setItem(i, { url: v.slice(0, 300) })} placeholder={m.itemUrl} autoCapitalize="none" autoCorrect={false} /> : null}
              {b.kind === "trips" || b.kind === "team" ? <F value={it.url ?? ""} onChangeText={(v) => setItem(i, { url: v.slice(0, 300) })} placeholder={b.kind === "trips" ? "sign-up link (optional)" : "email or link (optional)"} autoCapitalize="none" autoCorrect={false} /> : null}
            </View>
            <Pressable accessibilityLabel="Remove" hitSlop={8} onPress={() => setB({ ...b, items: items.filter((_, n) => n !== i) })} style={{ width: 28, height: 40, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={13} color={c.muted} /></Pressable>
          </Row>
        </View>
      )) : null}
      {(m.fields || m.itemImg) && items.length < (m.max ?? 20) ? (
        <Button small={slim || b.kind !== "photos"} kind="soft" icon={b.kind === "photos" ? "image" : "plus"} label={b.kind === "photos" ? (busy ? `uploading ${sent}…` : items.length ? "add more photos or videos" : "choose photos and videos") : "add another"} loading={busy && b.kind !== "photos"} disabled={busy}
          onPress={async () => { if (b.kind === "photos") await pickMany(); else setB({ ...b, items: [...items, { a: "" }] }); }} />
      ) : null}
      {slim ? null : <>
      {/* how the block sits on the page */}
      <View style={{ gap: 6 }}>
        <T size={12.5} weight="black" color={c.muted2}>background</T>
        <Segmented options={LOOKS} value={b.look ?? "plain"} onChange={async (v) => { if (v === "photo" && !b.img) { const p = await upload([4, 3]); if (!p) return; setB({ ...b, look: v, img: p }); } else setB({ ...b, look: v }); }} />
        {b.look === "photo" && b.img ? <T size={12.5} weight="bold" color={c.muted2} onPress={async () => { const p = await upload([4, 3]); if (p) setB({ ...b, img: p }); }}>change the background photo</T> : null}
        {b.look === "color" ? <Row gap={6}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: accent }} /><T size={12} color={c.muted2}>your page colour · change it under "look"</T></Row> : null}
      </View>
      <Button label="done" disabled={busy} onPress={onDone} />
      </>}
    </View>
  );
}

const FLOAT = (c: ReturnType<typeof useColors>) => ({ flexDirection: "row", alignItems: "center", borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, shadowColor: fx.shadow, shadowOpacity: 0.13, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } }) as const;
const barBtn = (c: ReturnType<typeof useColors>, on?: boolean) => (st: unknown) => ({ minWidth: 30, height: 30, paddingHorizontal: 7, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: on ? c.soft : (st as { hovered?: boolean }).hovered ? c.press : "transparent" }) as const;
const tallBtn = (c: ReturnType<typeof useColors>, on?: boolean) => (st: unknown) => ({ ...barBtn(c, on)(st), minWidth: 44, height: 44, paddingHorizontal: 11 }) as const;   // a thumb, not a mouse
/** Right over the block you're on: move it, copy it, take it off. */
function BlockPill({ flat, dock, grip, onUp, onDown, onCopy, onRemove }: { /** in a phone's row of tools */ flat?: boolean; /** in the bar over the page */ dock?: boolean; grip: ReactNode; onUp?: () => void; onDown?: () => void; onCopy?: () => void; onRemove: () => void }) {
  const c = useColors(), b = (label: string, icon: IconName, go?: () => void) => go ? <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={go} style={(flat ? tallBtn : barBtn)(c)}><Icon name={icon} size={flat ? 18 : 16} color={c.ink} /></Pressable> : null;
  return <View style={flat || dock ? { flexDirection: "row" } : [FLOAT(c), { paddingHorizontal: 3, height: 42 }]}>{grip}{b("Move up", "up", onUp)}{b("Move down", "down", onDown)}{b("Make a copy", "copy", onCopy)}{b("Take it off the page", "trash", onRemove)}</View>;
}
const SOCIAL_LOOKS: ["list" | "small" | "icons" | "big", string][] = [["list", "list"], ["small", "small"], ["icons", "icons"], ["big", "large"]];
/** Over the page while a block is picked: how it looks. What's in it is typed on the page or in the panel. */
function BlockBar({ wrap, flat, dock, block: b, set, tabs, accent }: { /** onto as many lines as it takes */ wrap?: boolean; flat?: boolean; /** in the bar over the page */ dock?: boolean; block: PageSection; set: (b: PageSection) => void; tabs: { id: string; title: string }[]; accent: string }) {
  const c = useColors(), now = useRef(b); now.current = b;
  const { busy, sent, upload, pickMany } = useUploads(now, (f) => { const n = f(now.current); now.current = n; set(n); }, BLOCKS[b.kind].max ?? 30);
  const [menu, setMenu] = useState(false), rule = <View style={{ width: 1, height: 22, marginHorizontal: 4, backgroundColor: c.div }} />;
  const look = b.look ?? "plain", at = tabs.find((t) => t.id === b.tab) ?? tabs[0];
  const fillOf: Record<string, object> = { plain: { backgroundColor: c.card }, card: { backgroundColor: c.card, borderWidth: 2, borderColor: c.grey1 }, tint: { backgroundColor: accent, opacity: 0.3 }, color: { backgroundColor: accent }, board: { backgroundColor: accent, borderRadius: 2, top: 3, bottom: 3, left: 2, right: 2, transform: [{ rotate: "-7deg" }] }, grid: { backgroundColor: c.card, ...(Platform.OS === "web" ? { backgroundImage: `linear-gradient(${c.muted2} 1px, transparent 1px), linear-gradient(90deg, ${c.muted2} 1px, transparent 1px)`, backgroundSize: "6px 6px" } : null) }, dots: { backgroundColor: c.card, ...(Platform.OS === "web" ? { backgroundImage: `radial-gradient(${c.ink} 1px, transparent 1.3px)`, backgroundSize: "5px 5px" } : null) } };
  return (
    <View style={flat || dock ? { flexDirection: "row", flexWrap: wrap ? "wrap" : "nowrap", alignItems: "center", zIndex: 5 } : [FLOAT(c), { paddingHorizontal: 6, height: 46, maxWidth: "100%" }]}>
      {b.kind === "photos" ? <>
        {flat || dock ? null : <Pressable accessibilityRole="button" onPress={() => { if (!busy) void pickMany(); }} style={(flat ? tallBtn : barBtn)(c)}><Icon name="camera" size={16} color={c.ink} /><T size={13.5} weight="bold">{busy ? `uploading ${sent}` : "add photos"}</T></Pressable>}{rule}
        {PHOTO_LAYOUTS.map(([k, label]) => { const on = (b.layout ?? "carousel") === k; return <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => set({ ...b, layout: k, frame: undefined })} style={(st) => ({ ...(flat ? tallBtn : barBtn)(c, on)(st), width: 42, paddingHorizontal: 6 })}><LayoutArt k={k} on={on} height={24} /></Pressable>; })}{rule}
      </> : null}
      {b.kind === "text" && !b.by ? <>{([["normal", 14], ["big", 20]] as const).map(([k, size]) => { const on = (b.layout === "big" ? "big" : "normal") === k; return <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={k === "big" ? "Huge words" : "Normal words"} onPress={() => set({ ...b, layout: k === "big" ? "big" : undefined })} style={(flat ? tallBtn : barBtn)(c, on)}><T size={size} weight="bold" asis style={{ lineHeight: 24 }}>Aa</T></Pressable>; })}{rule}</> : null}
      {b.kind === "socials" ? <>{SOCIAL_LOOKS.map(([k, label]) => { const on = (b.layout ?? "list") === k; return <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => set({ ...b, layout: k === "list" ? undefined : k })} style={(flat ? tallBtn : barBtn)(c, on)}><T size={13.5} weight="bold">{label}</T></Pressable>; })}{rule}</> : null}
      {/* what's behind it, as little swatches */}
      {LOOKS.map(([k, label]) => { const on = look === k; return (
        <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Background: ${label}`} onPress={async () => { if (k === "photo" && !b.img) { const p = await upload([4, 3]); if (p) set({ ...now.current, look: k, img: p }); } else set({ ...b, look: k }); }} style={(flat ? tallBtn : barBtn)(c, on)}>
          {k === "photo" ? <Icon name="image" size={17} color={c.ink} /> : <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: c.grey1, overflow: "hidden", alignItems: "center", justifyContent: "center" }}><View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: 10, ...fillOf[k] }} />{k === "plain" ? <View style={{ width: 1.5, height: 24, backgroundColor: c.alert, transform: [{ rotate: "45deg" }] }} /> : null}</View>}
        </Pressable>); })}
      {tabs.length > 1 ? <>{rule}<Pressable accessibilityRole="button" accessibilityLabel={`On the page ${at.title}. Move it to another`} onPress={() => { if (flat) set({ ...b, tab: tabs[(tabs.indexOf(at) + 1) % tabs.length].id }); else setMenu(!menu); }} style={(flat ? tallBtn : barBtn)(c, menu)}><T size={13.5} weight="bold">on {at.title}</T><View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} /></View></Pressable></> : null}
      {menu ? <View style={[FLOAT(c), { position: "absolute", top: 50, right: 0, flexDirection: "column", alignItems: "stretch", padding: 5, minWidth: 150, zIndex: 20 }]}>{tabs.map((t) => <Pressable key={t.id} accessibilityRole="button" onPress={() => { setMenu(false); set({ ...b, tab: t.id }); }} style={(flat ? tallBtn : barBtn)(c, t.id === at.id)}><T size={14} weight="bold" style={{ flex: 1 }}>{t.title}</T></Pressable>)}</View> : null}
    </View>
  );
}
/** Right under the block you're on: one more of whatever it holds, and the few things that can't be typed on it. */
function Under({ flat, dock, block: b, set, book, head, onHead, pic, onPic, onSwap, onPhotos, fx, onFx, more, onMore, children }: { flat?: boolean; /** in the bar over the page */ dock?: boolean; block: PageSection; set: (b: PageSection) => void; book: boolean; head: boolean; onHead: () => void; /** a picture that's picked */ pic: number | null; onPic: (n: number | null) => void; onSwap: (n: number) => void; onPhotos: () => void; fx: boolean; onFx: () => void; more: boolean; /** none on a computer: it's in the block's card */ onMore?: () => void; children: ReactNode }) {
  const c = useColors(), m = metaOf(b.kind, book), items = b.items ?? [], photos = b.kind === "photos", it = pic === null ? undefined : items[pic];
  const btn = (label: string, icon: IconName | null, go: () => void, on?: boolean) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={go} style={(flat ? tallBtn : barBtn)(c, on)}>{icon ? <Icon name={icon} size={14} color={c.ink} stroke={2.3} /> : null}<T size={13.5} weight="bold">{label}</T></Pressable>;
  const extra = !photos && (m.itemImg || m.itemUrl || ["video", "pages", "team", "goodfor", "stickers", "trips", "listen", "buttons", "socials", "note"].includes(b.kind) || (b.kind === "text"));
  const list = it ? [btn("change photo", "image", () => onSwap(pic!)), btn("take it out", "trash", () => { set({ ...b, items: items.filter((_, n) => n !== pic) }); onPic(null); })]
    : [photos ? btn("add photos", "plus", onPhotos) : m.fields && items.length < (m.max ?? 20) ? btn("another", "plus", () => set({ ...b, items: [...items, { a: "" }] })) : null, photos && items.some((i) => i.img) ? btn("effects", "palette", onFx, fx) : null, !head && b.kind !== "quotes" ? btn("heading", "type", onHead) : null, extra && onMore ? btn(b.kind === "text" ? "from someone" : b.kind === "video" ? "the video" : "links and details", "tune", onMore, more) : null];
  if (!list.some(Boolean)) return null;
  return (
    <View style={flat || dock ? undefined : { alignItems: "center", gap: 8 }}>
      <View style={flat || dock ? { flexDirection: "row", alignItems: "center" } : [FLOAT(c), { paddingHorizontal: 5, height: 44, gap: 2 }]}>
        {list}
        {it ? <TextInput key={pic} value={it.a} onChangeText={(t) => set({ ...b, items: items.map((x, n) => (n === pic ? { ...x, a: t.slice(0, maxOf(b.kind, "a")) } : x)) })} placeholder="caption (optional)" placeholderTextColor={c.ph} accessibilityLabel="Caption" style={{ width: 170, height: 32, marginLeft: 4, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: c.soft, fontSize: flat ? 16 : 13.5, fontFamily: fonts.body, color: c.ink, outlineStyle: "none" } as object} /> : null}
      </View>
      {more && !it && !flat ? <View style={{ width: "100%", maxWidth: 440, borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, backgroundColor: c.bg, padding: 12, shadowColor: fx ? undefined : "#1B1208", shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }}>{children}</View> : null}
    </View>);
}
/** A small bar that rides the top edge of what's picked, and stays in view while you scroll down a tall one. */
function ToolPill({ out, tall, children, panel }: { /** what it opened can be long: it scrolls inside */ tall?: boolean; /** the header: on the page's own edge, this far outside the column */ out?: number; children: ReactNode; /** what one of its buttons opened */ panel?: ReactNode }) {
  const c = useColors(), me = useRef<HTMLElement | null>(null), [clear, setClear] = useState(8);
  // under the buttons that float along the top of the page, never behind them
  useEffect(() => { setClear(8 + (Number(me.current?.closest<HTMLElement>("[data-canvas]")?.dataset.clear) || 0)); });
  return <View ref={me as never} {...({ dataSet: { toolpill: "1" } } as object)} pointerEvents="box-none" style={{ position: "absolute", top: out !== undefined ? -42 : -19, bottom: 0, left: 0, right: out !== undefined ? -out : 0, zIndex: 30, alignItems: "flex-end" }}><View style={{ position: "sticky", top: clear, marginRight: 12, alignItems: "flex-end" } as object}>
    <View style={[FLOAT(c), { height: 36, paddingHorizontal: 3 }]}>{children}</View>
    {panel ? <View {...({ dataSet: { rise: "1" } } as object)} style={[FLOAT(c), { position: "absolute", top: 41, right: 0, width: tall ? 320 : 268, flexDirection: "column", alignItems: "stretch", padding: tall ? 0 : 8, gap: 2 }]}>{tall ? <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 440 }} contentContainerStyle={{ padding: 12 }}>{panel}</ScrollView> : panel}</View> : null}
  </View></View>;
}
/** the same on the page's top: its photo, its clip, how it's laid out and what's over the photo */
function TopTools({ slim, gut, pics, page, photo, onSave }: { slim: boolean; gut: number; pics: HeadPic[]; page: OrgPage; photo?: string | null; onSave: (p: OrgPage) => void }) {
  const c = useColors(), [open, setOpen] = useState<string>(""), look = !!vibeOf(page), menu = pics.find((x) => x[1] === open)?.[3];
  const btn = (label: string, icon: IconName, go: () => void, on?: boolean) => <Pressable key={icon} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: !!on }} onPress={go} style={barBtn(c, on)}><Icon name={icon} size={16} color={c.ink} />{slim ? null : <T size={13.5} weight="bold">{label}</T>}</Pressable>;
  const fill = look ? toneOf(vibeOf(page)!, page.tone).paper : c.card;
  const inside = open === "background" ? <TopBackground page={page} photo={photo} onSave={onSave} /> : open === "layout" ? <TopLayouts page={page} onSave={onSave} /> : null;
  return <><ToolPill out={gut} panel={menu ? menu.map(([l, i, g]) => <Pressable key={l} accessibilityRole="menuitem" onPress={() => { setOpen(""); g(); }} style={(st) => ({ ...barBtn(c)(st), height: 38, justifyContent: "flex-start", gap: 10 })}><Icon name={i} size={15} color={c.ink} /><T size={14} weight="bold">{l}</T></Pressable>) : null}>{pics.map(([l, i, g, m]) => btn(l, i, m ? () => setOpen(open === i ? "" : i) : g, open === i))}{look ? <>{btn("layout", "layers", () => setOpen(open === "layout" ? "" : "layout"), open === "layout")}<Pressable accessibilityRole="button" accessibilityLabel="Background" accessibilityState={{ expanded: open === "background" }} onPress={() => setOpen(open === "background" ? "" : "background")} style={barBtn(c, open === "background")}><View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: c.grey1, backgroundColor: fill }} />{slim ? null : <T size={13.5} weight="bold">background</T>}</Pressable></> : null}</ToolPill>{inside ? <SidePanel title={open === "background" ? "background" : "layout"} onClose={() => setOpen("")}>{inside}</SidePanel> : null}</>;
}
/** On the block you're on: its look behind one dot, up, down, and off the page. */
function BlockTools({ block: b, set, tabs, accent, head, onHead, pic, onPic, onSwap, onMovePic, fxPanel, fx, onFx, onUp, onDown, onCopy, onRemove }: { block: PageSection; set: (b: PageSection) => void; tabs: { id: string; title: string }[]; accent: string; head: boolean; onHead: () => void; pic: number | null; onPic: (n: number | null) => void; onSwap: (n: number) => void; /** move it in its frame */ onMovePic: (n: number) => void; /** the photo effects, when this block has photos */ fxPanel?: ReactNode; fx: boolean; onFx: () => void; onUp?: () => void; onDown?: () => void; onCopy?: () => void; onRemove: () => void }) {
  const c = useColors(), [look, setLook] = useState(false), items = b.items ?? [], it = pic === null ? undefined : items[pic];
  const ico = (label: string, icon: IconName, go?: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={!go} onPress={go} style={(st) => ({ ...barBtn(c)(st), opacity: go ? 1 : 0.3 })}><Icon name={icon} size={16} color={c.ink} /></Pressable>;
  const line = (label: string, icon: IconName, go: () => void, on?: boolean) => <Pressable key={label} accessibilityRole="button" onPress={() => { setLook(false); go(); }} style={(st) => ({ ...barBtn(c, on)(st), justifyContent: "flex-start", gap: 10 })}><Icon name={icon} size={15} color={c.ink} /><T size={14} weight="bold">{label}</T></Pressable>;
  if (it) return <ToolPill>{ico("Change this picture", "image", () => onSwap(pic!))}{it.img && !ownClip(it.img) ? ico("Move or zoom it", "crop", () => onMovePic(pic!)) : null}<TextInput key={pic} value={it.a} onChangeText={(t) => set({ ...b, items: items.map((x, n) => (n === pic ? { ...x, a: t.slice(0, maxOf(b.kind, "a")) } : x)) })} placeholder="caption" placeholderTextColor={c.ph} accessibilityLabel="Caption" style={{ width: 170, height: 32, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: c.soft, fontSize: 13.5, fontFamily: fonts.body, color: c.ink, outlineStyle: "none" } as object} />{ico("Take this picture out", "trash", () => { set({ ...b, items: items.filter((_, n) => n !== pic) }); onPic(null); })}</ToolPill>;
  const dot = b.look === "color" || b.look === "board" || b.look === "tint" ? accent : c.card;
  return (
    <>{fx ? <SidePanel title="photo effects" onClose={onFx}>{fxPanel}</SidePanel> : null}<ToolPill panel={fx ? null : look ? <><View style={{ paddingBottom: 4 }}><BlockBar wrap dock block={b} set={set} tabs={tabs} accent={accent} /></View>
      {b.kind === "text" && !b.by ? line("say who it's from", "person", () => set({ ...b, by: "your name" })) : null}</> : null}>
      <Pressable accessibilityRole="button" accessibilityLabel="How it looks" accessibilityState={{ expanded: look }} onPress={() => { if (fx) onFx(); setLook(!look || fx); }} style={barBtn(c, look && !fx)}><View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: c.grey1, backgroundColor: dot }} /></Pressable>
      {!head && b.kind !== "quotes" ? ico("Add a heading", "type", onHead) : null}{fxPanel ? <Pressable accessibilityRole="button" accessibilityLabel="Photo effects" accessibilityState={{ expanded: fx }} onPress={() => { setLook(false); onFx(); }} style={barBtn(c, fx)}><Icon name="palette" size={16} color={c.ink} /></Pressable> : null}{onCopy ? ico("Make a copy", "copy", onCopy) : null}{ico("Move up", "up", onUp)}{ico("Move down", "down", onDown)}{ico("Take it off the page", "trash", onRemove)}
    </ToolPill></>);
}
/** the kinds with something that isn't on the page (a link, a picture, a sticker's shape): that part opens in a popup */
const HAS_MORE = new Set<BlockKind>(["listen", "socials", "video", "trips", "sponsors", "pages", "list", "goal", "countdown", "stickers", "goodfor"]), ONLY_MORE = new Set<BlockKind>(["listen", "socials", "video", "goal", "countdown"]);
/** At the end of what's in the block: one more of it. */
function InBlock({ near, set, block: b, book, phone, act, onPhotos, onAdd, onDetails }: { near: number | null; set: (b: PageSection) => void; block: PageSection; book: boolean; phone: boolean; /** it fills itself: where more is made */ act?: [string, () => void]; onPhotos: () => void; onAdd: () => void; onDetails: () => void }) {
  const c = useColors(), m = metaOf(b.kind, book), full = (b.items ?? []).length >= (m.max ?? 20);
  const btn = (label: string, icon: IconName, go: () => void) => <Pressable key={label} accessibilityRole="button" onPress={go} style={(st) => ({ height: 36, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.ink + "1A" : "transparent" })}><Icon name={icon} size={13} color={c.ink} stroke={2.5} /><T size={14} weight="bold" color={c.ink}>{label}</T></Pressable>;
  // social links shown as marks have no words to type in, so the one you press has its link here
  const key = b.kind === "buttons" ? "b" as const : "a" as const, link = (b.kind === "buttons" || (b.kind === "socials" && b.layout)) && near !== null ? b.items?.[near] : undefined, kinds = (b.items ?? []);
  const linkBox = link ? <><TextInput key={near} autoFocus={key === "a" && !link.a} value={link[key] ?? ""} onChangeText={(t) => set({ ...b, items: kinds.map((x, n) => (n === near ? { ...x, [key]: t } : x)) })} placeholder={key === "a" ? "@name or a link" : "where it goes: a link"} placeholderTextColor={c.ph} accessibilityLabel="Its link" autoCapitalize="none" autoCorrect={false} style={{ width: 220, height: 36, paddingHorizontal: 10, fontSize: 15, borderRadius: rad.sm, fontFamily: fonts.body, color: c.ink, backgroundColor: c.ink + "10", outlineStyle: "none" } as object} />
    <Pressable accessibilityRole="button" accessibilityLabel="Remove this one" onPress={() => set({ ...b, items: kinds.filter((_, n) => n !== near) })} style={{ width: 34, height: 36, alignItems: "center", justifyContent: "center" }}><Icon name="trash" size={14} color={c.ink} /></Pressable></> : null;
  const more = HAS_MORE.has(b.kind) && !phone, only = ONLY_MORE.has(b.kind) && !phone && b.kind !== "socials", list = [
    act ? btn(act[0], "plus", act[1]) : null,
    b.kind === "photos" ? btn("photos or videos", "plus", onPhotos) : null,
    b.kind === "video" && !phone ? btn(b.url ? "change the video" : "add a video", "plus", onDetails) : null,
    m.fields && b.kind !== "photos" && b.kind !== "team" && !full && !(act && ["shows", "prices"].includes(b.kind)) ? btn(ONE[b.kind] ?? "another", "plus", only ? onDetails : onAdd) : null,
    more && !only && b.items?.length ? btn(b.kind === "stickers" ? "shapes" : b.kind === "pages" || b.kind === "list" ? "pictures and links" : b.kind === "goodfor" ? "ideas" : "links and pictures", "tune", onDetails) : null].filter(Boolean);
  // it hangs under the card instead of being part of it, so picking a card never moves the page
  return list.length ? <View {...({ dataSet: { toolpill: "1" } } as object)} style={{ position: "absolute", top: "100%", left: 14, marginTop: -4, zIndex: 9, flexDirection: "row", gap: 4, padding: 4, borderRadius: rad.md, backgroundColor: c.card, boxShadow: "0 4px 16px rgba(20,12,8,0.22)" } as object}>{linkBox}{list}</View> : null;
}
/** Typing a name on the team: people on rally by that name, under it. Press one and their card fills itself in (photo, name, year,
 *  major), all of it yours to change. Before you've typed anything it's the club's own officers. Being on the page doesn't let them edit it. */
function NameHits({ q, officers, here, onPick }: { /** null: they're already somebody */ q: string | null; officers: Officer[]; here: string[]; onPick: (i: BlockItem) => void }) {
  const c = useColors(), t = (q ?? "").trim(), toast = useToast(), spot = useRef<HTMLElement | null>(null), [at, setAt] = useState<{ x: number; y: number } | null>(null), [shut, setShut] = useState(""), found = useQuery({ queryKey: ["findPeople", t], queryFn: () => findPeople(t), enabled: q !== null && t.length > 1 });
  const list = q === null || (shut && shut === t) ? [] : (t.length > 1 ? found.data ?? [] : t ? [] : officers).filter((p) => !here.includes(p.id)).slice(0, 5), some = list.length;
  useEffect(() => {
    if (!some || typeof document === "undefined") return;
    const put = () => { const r = spot.current?.getBoundingClientRect(); if (r) setAt({ x: Math.max(8, Math.min(r.left, window.innerWidth - 268)), y: r.bottom + 6 + some * 46 > window.innerHeight ? Math.max(8, r.top - 14 - some * 46) : r.bottom + 6 }); };
    put(); window.addEventListener("scroll", put, true); window.addEventListener("resize", put); return () => { window.removeEventListener("scroll", put, true); window.removeEventListener("resize", put); };
  }, [some]);
  const pick = async (id: string, role?: string | null) => { try {
    const p = await profile(id) as { full_name: string; avatar_path: string | null; class_year: number | null; major: string | null };
    if (p.full_name === "Rally member") { toast("they keep their name private. ask them first"); return; }
    const face = p.avatar_path ? `avatar:${p.avatar_path}` : undefined; setShut(p.full_name);
    onPick({ a: p.full_name, b: role ?? "", c: [p.class_year ? `class of ${p.class_year}` : "", p.major ?? ""].filter(Boolean).join("\n"), img: face, face, uid: id });
  } catch (e) { toast(friendlyError(e)); } };
  return <View ref={spot as never} pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>{some && at && Platform.OS === "web" ? createPortal(<Plain>
    <View {...({ dataSet: { toolpill: "1", sidepanel: "1", rise: "1" }, onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object)} style={{ position: "fixed", left: at.x, top: at.y, width: 260, padding: 5, zIndex: 9999, borderRadius: rad.md, backgroundColor: c.card, boxShadow: "0 10px 30px rgba(20,12,8,0.28)" } as object}>
      {list.map((p) => { const role = (p as Officer).title; return (
        <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Add ${p.full_name}`} onPress={() => { void pick(p.id, role); }} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 44, paddingHorizontal: 9, borderRadius: rad.sm, backgroundColor: (st as { hovered?: boolean }).hovered || st.pressed ? c.ink + "12" : "transparent" })}>
          <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={28} /><T size={14.5} weight="bold" asis lines={1} color={c.ink} style={{ flex: 1 }}>{p.full_name}</T>{role ? <T size={13} color={c.muted2} lines={1}>{role}</T> : null}
        </Pressable>); })}
    </View></Plain>, document.body) : null}</View>;
}
/** the dates on a page that isn't anyone's yet. they go with it when it's claimed */
function DraftDates({ b, set }: { b: PageSection; set?: (b: PageSection) => void }) {
  const c = useColors(), days = Object.fromEntries((b.items ?? []).map((i) => [i.a, i.b as DayState]));
  return <View style={{ padding: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}><CreatorCalendar days={days} weekdaysOpen={false} onDay={set ? (day, now) => { const next = now === "open" ? "booked" : now === "booked" ? "off" : "open"; const today = new Date().toISOString().slice(0, 10), rest = (b.items ?? []).filter((i) => i.a !== day && i.a >= today); set({ ...b, items: next === dayDefault(day, false) ? rest : [...rest, { a: day, b: next }].slice(-30) }); } : undefined} /></View>;
}
/** An empty card at the end of the page, asking for something. */
function AddCard({ ink, onMore }: { /** the page's own word colour, so it shows on a dark one */ ink?: string; onMore: () => void }) {
  const c = useColors(), line = ink ?? c.ink;
  return <Pressable accessibilityRole="button" onPress={onMore} style={(st) => ({ height: 56, borderRadius: rad.lg, flexDirection: "row", gap: 9, alignItems: "center", justifyContent: "center", backgroundColor: line + ((st as { hovered?: boolean }).hovered || st.pressed ? "14" : "08") })}><Icon name="plus" size={15} color={line} stroke={2.5} /><T size={15} weight="bold" color={line}>add something here</T></Pressable>;
}


function LookSheet({ open, onClose, page, name, photo, onSave }: { name: string; photo?: string | null; open: boolean; onClose: () => void; page: OrgPage; onSave: (p: OrgPage) => Promise<void> }) {
  const c = useColors();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const banners = [page.banner_path, ...(page.banners ?? [])].filter(Boolean) as string[];
  const up = async (aspect: [number, number]) => { const uri = await pickPhoto(aspect); if (!uri) return null; setBusy(true); try { return await uploadImage("media", uri, "org-page"); } catch (e) { toast(friendlyError(e)); return null; } finally { setBusy(false); } };
  const setBanners = (l: string[]) => onSave({ ...page, banner_path: l[0] ?? (null), banners: l.slice(1) });
  const bg = page.bg?.kind ?? "plain";
  return (
    <Sheet open={open} onClose={onClose} title="style">
      <StylePanel page={page} name={name} photo={photo} onSave={(p) => { void onSave(p); }} onPick={(k, st) => { void onSave(wear(page, k, st)); }} />
      {vibeOf(page) ? null : <>
      <T size={12.5} weight="black" color={c.muted2}>your colour</T>
      <Row gap={8} style={{ flexWrap: "wrap" }}>
        {ACCENTS.map((hex) => <Pressable key={hex} accessibilityLabel={`Colour ${hex}`} accessibilityState={{ selected: (page.accent ?? ACCENTS[0]) === hex }} onPress={() => onSave({ ...page, accent: hex })} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: hex, borderWidth: 3, borderColor: (page.accent ?? ACCENTS[0]) === hex ? c.ink : "transparent" }} />)}
      </Row>
      </>}
      <T size={12.5} weight="black" color={c.muted2}>banner pictures</T>
      <T size={12} color={c.muted2}>add a few and the top of your page slowly cycles through them</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {banners.map((p, i) => (
          <View key={p} style={{ width: 120, height: 68, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft }}>
            <Image source={{ uri: media(p)! }} style={{ flex: 1 }} contentFit="cover" />
            <Pressable hitSlop={8} accessibilityLabel="Remove this banner" onPress={() => setBanners(banners.filter((_, n) => n !== i))} style={{ position: "absolute", top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(24,16,12,0.55)", alignItems: "center", justifyContent: "center" }}><Icon name="close" size={10} color={CREAM} stroke={3} /></Pressable>
          </View>
        ))}
        {banners.length < 6 ? <Pressable accessibilityLabel="Add a banner picture" disabled={busy} onPress={async () => { const p = await up([16, 9]); if (p) setBanners([...banners, p]); }} style={{ width: 120, height: 68, borderRadius: rad.sm, ...polished(c), alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={16} color={c.muted2} /></Pressable> : null}
      </ScrollView>
      {vibeOf(page) ? null : <>
      <T size={12.5} weight="black" color={c.muted2}>behind your blocks</T>
      <Segmented options={[["plain", "plain"], ["wash", "your colour, softly"], ["photo", "a photo"]]} value={bg} onChange={async (v) => {
        if (v === "photo") { const p = page.bg?.path ?? (await up([3, 4])); if (p) onSave({ ...page, bg: { kind: "photo", path: p } }); }
        else onSave({ ...page, bg: { kind: v } });
      }} />
      {bg === "photo" ? <T size={12.5} weight="bold" color={c.muted2} onPress={async () => { const p = await up([3, 4]); if (p) onSave({ ...page, bg: { kind: "photo", path: p } }); }}>change the photo</T> : null}
      </>}
      <Button label="done" onPress={onClose} />
    </Sheet>
  );
}

function officerItem(o: Officer): BlockItem {
  return { a: o.full_name, b: o.title ?? "officer", img: o.avatar_path ? `avatar:${o.avatar_path}` : undefined, uid: o.id };
}
