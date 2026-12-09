// An org's page in the app: its sub-pages and blocks (see lib/orgBlocks.ts for what each block is), and for officers
// the editor, right on the page: tap "edit page", then edit, move or add blocks where they sit, manage the sub-pages,
// and set the look (colour, background, the banner pictures). Every change saves as it's made.
import { Image, ImageBackground } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, View } from "react-native";
import { Icon } from "./Icon";
import { GradTile, type Hue } from "./GradTile";
import { openPhoto, openVideo } from "./PhotoViewer";
import { Avatar, Button, Field, Row, Segmented, Sheet, T, useToast } from "./ui";
import { OrgHoursSection } from "./OrgHours";
import type { BlockItem, OrgPage, PageSection } from "@/lib/api";
import { logOrgClick, orgAlbums } from "@/lib/api";
import { useQuery } from "@tanstack/react-query";
import { countdownTo, daysUntil, socialOf, ACCENTS, BLOCKS, GROUPS, LOOKS, MAX_BLOCKS, MAX_INNER, MAX_TABS, blocksOn, cleanBlock, hasContent, linkFor, navTabs, newBlock, newId, pageOfItem, parentOf, tabsOf, youtubeThumb } from "@/lib/orgBlocks";
import { frost } from "@/lib/frost";
import { when } from "@/lib/format";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fx, rad, useColors } from "@/lib/theme";

type Ev = { id: string; title: string; starts_at: string; location_name?: string | null; cover_path?: string | null };
const media = (p?: string | null) => (p ? publicUrl("media", p) : null);
const go = (v?: string | null) => { const u = linkFor(v); if (u) Linking.openURL(u).catch(() => {}); };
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

export function OrgPageBlocks({ org, page, events, editable, onSave, onJoin, startEditing }: {
  org: { id: string; name: string }; page: OrgPage; events: Ev[]; editable: boolean;
  onSave: (next: OrgPage) => Promise<void>; onJoin?: () => void; startEditing?: boolean;
}) {
  const c = useColors();
  const toast = useToast();
  const [draft, setDraft] = useState<OrgPage>(page);
  useEffect(() => setDraft(page), [page]);
  const tabs = navTabs(draft), allTabs = tabsOf(draft);
  const [tab, setTab] = useState(tabs[0].id);
  useEffect(() => { if (!allTabs.some((t) => t.id === tab)) setTab(tabs[0].id); }, [allTabs.map((t) => t.id).join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  const inner = allTabs.find((t) => t.id === tab && t.inner) ?? null;
  const [editing, setEditing] = useState(!!startEditing && editable);
  const [edit, setEdit] = useState<PageSection | null>(null);
  const [adding, setAdding] = useState<number | null>(null);   // insert position among this page's blocks
  const [tabsOpen, setTabsOpen] = useState(false);
  const [lookOpen, setLookOpen] = useState(false);
  const accent = draft.accent || ACCENTS[0];

  const save = async (next: OrgPage) => {
    const was = draft; setDraft(next);
    try { await onSave(next); } catch (e) { setDraft(was); toast(friendlyError(e)); }
  };
  const all = draft.sections ?? [];
  const here = blocksOn(draft, tab);
  // a past-events block with nothing to show yet stays hidden from visitors
  const albums = useQuery({ queryKey: ["orgAlbums", org.id], queryFn: () => orgAlbums(org.id), enabled: here.some((b) => b.kind === "past") });
  const shown = editing ? here : here.filter((b) => hasContent(b) && (b.kind !== "past" || (albums.data ?? []).some((a) => a.photos.length)));
  const putBlock = (b: PageSection, at?: number) => {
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
  const move = (b: PageSection, d: number) => {
    const i = here.findIndex((x) => x.id === b.id), j = i + d;
    if (j < 0 || j >= here.length) return;
    const a = all.findIndex((x) => x.id === b.id), z = all.findIndex((x) => x.id === here[j].id);
    const next = [...all]; [next[a], next[z]] = [next[z], next[a]];
    save({ ...draft, sections: next });
  };

  const bg = draft.bg?.kind ?? "plain";
  // adding: one big button at the end of the page, and a small + between blocks to put one in a particular spot
  const plus = (at: number) => editing && all.length < MAX_BLOCKS && at < shown.length ? (
    <View style={{ height: 26, justifyContent: "center", alignItems: "center", marginVertical: -6 }}>
      <View style={{ position: "absolute", left: 30, right: 30, height: 1, backgroundColor: c.div }} />
      <Pressable accessibilityLabel="Add a block here" hitSlop={8} onPress={() => setAdding(at)} style={({ pressed }) => ({ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft, borderWidth: 1, borderColor: c.edge })}>
        <Icon name="plus" size={12} color={c.ink} stroke={2.6} />
      </Pressable>
    </View>
  ) : null;
  const addEnd = editing && all.length < MAX_BLOCKS ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Add a block" onPress={() => setAdding(shown.length)}
      style={({ pressed }) => ({ minHeight: 64, borderRadius: rad.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.ink, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: pressed ? c.press : c.card })}>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={15} color={c.bg} stroke={2.6} /></View>
      <View><T size={15.5} weight="bold">add a block</T><T size={12} color={c.muted2}>links, photos, the team, trips, hours…</T></View>
    </Pressable>
  ) : null;

  return (
    <View style={{ gap: 14, marginHorizontal: -16, paddingHorizontal: 16, paddingVertical: bg === "plain" ? 0 : 16, overflow: "hidden" }}>
      {/* the page's background: a soft wash of the club's colour, or a photo seen faintly through the cream */}
      {bg === "wash" ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: accent, opacity: 0.1 }} /> : null}
      {bg === "photo" && draft.bg?.path ? (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
          <Image source={{ uri: media(draft.bg.path)! }} style={{ flex: 1, opacity: 0.22 }} contentFit="cover" blurRadius={2} />
        </View>
      ) : null}

      {editable ? (
        <Row gap={8}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: editing }} onPress={() => setEditing(!editing)} style={({ pressed }) => ({ flex: 1, height: 40, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: editing ? c.ink : pressed ? c.press : c.soft })}>
            <Icon name={editing ? "check" : "edit"} size={14} color={editing ? c.bg : c.ink} /><T size={13.5} weight="bold" color={editing ? c.bg : c.ink}>{editing ? "done editing" : "edit page"}</T>
          </Pressable>
          {editing ? <>
            <Pressable accessibilityRole="button" onPress={() => setTabsOpen(true)} style={({ pressed }) => ({ height: 40, paddingHorizontal: 13, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: pressed ? c.press : c.soft })}><Icon name="layers" size={14} color={c.ink} /><T size={13} weight="bold">pages</T></Pressable>
            <Pressable accessibilityRole="button" onPress={() => setLookOpen(true)} style={({ pressed }) => ({ height: 40, paddingHorizontal: 13, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: pressed ? c.press : c.soft })}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: accent }} /><T size={13} weight="bold">look</T></Pressable>
          </> : null}
        </Row>
      ) : null}

      {/* inside a section's own page (an activity, a project): the way back, and its name */}
      {inner ? (
        <View style={{ gap: 6 }}>
          <Pressable accessibilityRole="button" onPress={() => setTab(parentOf(draft, inner.id))} hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }}>
            <Icon name="back" size={14} color={accent} /><T size={13.5} weight="bold" color={accent}>{allTabs.find((t) => t.id === parentOf(draft, inner.id))?.title ?? "back"}</T>
          </Pressable>
          <T size={26} weight="display" asis>{inner.title}</T>
        </View>
      ) : null}
      {/* sub-pages: only when there's more than one */}
      {tabs.length > 1 && !inner ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
          {tabs.map((t) => {
            const on = t.id === tab;
            return (
              <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setTab(t.id)} style={({ pressed }) => ({ height: 36, paddingHorizontal: 15, borderRadius: 18, justifyContent: "center", backgroundColor: on ? accent : pressed ? c.press : c.soft })}>
                <T size={13.5} weight="bold" color={on ? CREAM : c.ink}>{t.title}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {plus(0)}
      {shown.map((b, i) => (
        <View key={b.id} style={{ gap: 14 }}>
          {/* editing: a slim bar above each block (what it is, move, edit) so nothing covers the block itself, and a
              dashed outline so you can see where each block starts and ends */}
          <View style={editing ? { borderRadius: rad.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.edge, padding: 8, gap: 8 } : undefined}>
            {editing ? (
              <Row gap={6}>
                <Icon name={BLOCKS[b.kind].icon} size={13} color={c.muted2} />
                <T size={12.5} weight="bold" color={c.muted2} lines={1} style={{ flex: 1 }}>{BLOCKS[b.kind].add}{b.title ? ` · ${b.title}` : ""}</T>
                {[["up", -90, i === 0, () => move(b, -1)], ["down", 90, i === shown.length - 1, () => move(b, 1)]].map(([k, rot, off, fn]: any) => (
                  <Pressable key={k} accessibilityLabel={k === "up" ? "Move up" : "Move down"} disabled={off} onPress={fn} hitSlop={4}
                    style={({ pressed }) => ({ width: 32, height: 30, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft, opacity: off ? 0.35 : 1 })}>
                    <View style={{ transform: [{ rotate: `${rot}deg` }] }}><Icon name="arrow" size={12} color={c.ink} stroke={2.4} /></View>
                  </Pressable>
                ))}
                <Pressable accessibilityLabel={`Edit ${b.title || BLOCKS[b.kind].add}`} onPress={() => setEdit({ ...b, items: b.items ? [...b.items] : b.items })}
                  style={({ pressed }) => ({ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: pressed ? fx.inkDeep : c.ink })}>
                  <Icon name="edit" size={12} color={c.bg} /><T size={12.5} weight="bold" color={c.bg}>edit</T>
                </Pressable>
              </Row>
            ) : null}
            <BlockView b={b} accent={accent} events={events} orgName={org.name} orgId={org.id} canEdit={editable} onJoin={onJoin} empty={editing && !hasContent(b)} onOpenPage={setTab} />
          </View>
          {plus(i + 1)}
        </View>
      ))}
      {editing && !shown.length ? <T size={13} color={c.muted2} center>this page is empty · add a block to start</T> : null}
      {addEnd}

      <AddSheet open={adding !== null} here={here.map((x) => x.kind)} onClose={() => setAdding(null)} onPick={(kind) => { const at = adding; setAdding(null); const b = newBlock(kind, tabs.length > 1 || inner ? tab : undefined); if (BLOCKS[kind].auto) putBlock(b, at ?? undefined); else setEdit({ ...b, _at: at } as any); }} />
      <BlockSheet block={edit} tabs={inner ? [...tabs, inner] : tabs} accent={accent} onClose={() => setEdit(null)}
        onSave={(b) => { const at = (b as any)._at; delete (b as any)._at; setEdit(null); putBlock(b, at); }}
        onRemove={(b) => { setEdit(null); save({ ...draft, sections: all.filter((x) => x.id !== b.id) }); }} />
      <TabsSheet open={tabsOpen} onClose={() => setTabsOpen(false)} page={draft} onSave={save} />
      <LookSheet open={lookOpen} onClose={() => setLookOpen(false)} page={draft} onSave={save} />
    </View>
  );
}

/** One block, as everyone sees it. */
function BlockView({ b, accent, events, orgName, orgId, canEdit, onJoin, empty, onOpenPage }: { b: PageSection; accent: string; events: Ev[]; orgName: string; orgId: string; canEdit: boolean; onJoin?: () => void; empty?: boolean; onOpenPage?: (id: string) => void }) {
  const c = useColors();
  const look = b.look ?? "plain";
  const onColor = look === "color" || (look === "photo" && !!b.img);
  const ink = onColor ? CREAM : c.ink, sub = onColor ? CREAM2 : c.muted2;
  const items = (b.items ?? []).filter((i) => i.a.trim() || i.img);
  const [w, setW] = useState(0);
  const pad = look === "plain" ? 0 : 16;
  const inner = (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 10 }}>
      {b.title ? <T size={19} weight="display" asis color={ink}>{b.title}</T> : null}
      {empty ? <T size={13} color={sub}>{BLOCKS[b.kind].hint} · tap the pencil to fill it in</T> : null}
      {b.body?.trim() && b.kind !== "note" && !(b.kind === "text" && b.by) ? <T size={15} asis color={ink} style={{ lineHeight: 22 }}>{b.body}</T> : null}
      {b.kind === "hours" ? <OrgHoursSection orgId={orgId} canEdit={canEdit} label="" onColor={onColor} /> : b.kind === "past" ? <PastEvents orgId={orgId} ink={ink} sub={sub} /> : <Kind b={b} items={items} ink={ink} sub={sub} accent={accent} onColor={onColor} events={events} orgName={orgName} orgId={orgId} onJoin={onJoin} w={w} onOpenPage={onOpenPage} />}
    </View>
  );
  if (look === "card") return <View style={[{ borderRadius: rad.lg, padding: pad }, frost(c.card) as any]}>{inner}</View>;
  if (look === "color") return <View style={{ borderRadius: rad.lg, padding: pad, backgroundColor: accent }}>{inner}</View>;
  if (look === "photo" && b.img) return (
    <ImageBackground source={{ uri: media(b.img)! }} contentFit="cover" style={{ borderRadius: rad.lg, overflow: "hidden" }}>
      <View style={{ padding: pad, paddingVertical: 26, backgroundColor: "rgba(24,16,12,0.48)" }}>{inner}</View>
    </ImageBackground>
  );
  return inner;
}

function Kind({ b, items, ink, sub, accent, onColor, events, orgName, orgId, onJoin, w, onOpenPage }: { b: PageSection; items: BlockItem[]; ink: string; sub: string; accent: string; onColor: boolean; events: Ev[]; orgName: string; orgId: string; onJoin?: () => void; w: number; onOpenPage?: (id: string) => void }) {
  // a tap on one of the page's links: officers see which ones get tapped (org tools › page)
  const tap = (label: string, link?: string | null) => { logOrgClick(orgId, label); go(link); };
  const c = useColors();
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [at, setAt] = useState(0);
  const tile = onColor ? "rgba(255,253,246,0.16)" : c.soft;
  const strong = onColor ? CREAM : accent;
  switch (b.kind) {
    case "text": if (!b.by) return null;   // text with a "from" is a note in someone's own words
    // fallthrough
    case "note": return (
      <View style={{ gap: 8 }}>
        <T size={34} weight="display" color={strong} style={{ lineHeight: 30, marginBottom: -10 }}>“</T>
        <T size={16} asis color={ink} style={{ lineHeight: 23 }}>{b.body}</T>
        {b.by ? <T size={13} weight="bold" color={sub} asis>{b.by}</T> : null}
      </View>
    );
    case "join": return (
      <View style={{ gap: 10 }}>
        {items.map((i, n) => (
          <Row key={n} gap={12} style={{ alignItems: "flex-start" }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: strong, alignItems: "center", justifyContent: "center" }}><T size={13} weight="black" color={onColor ? accent : CREAM}>{n + 1}</T></View>
            <View style={{ flex: 1, paddingTop: 3 }}><T size={15} weight="bold" asis color={ink}>{i.a}</T>{i.b ? <T size={13.5} asis color={sub}>{i.b}</T> : null}</View>
          </Row>
        ))}
        {onJoin ? <Pressable accessibilityRole="button" onPress={onJoin} style={({ pressed }) => ({ height: 46, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: onColor ? CREAM : accent, opacity: pressed ? 0.88 : 1 })}><T size={15} weight="bold" color={onColor ? accent : CREAM}>join {orgName}</T></Pressable> : null}
      </View>
    );
    case "faq": return <View>{items.map((i, n) => (
      <Pressable key={n} accessibilityRole="button" accessibilityState={{ expanded: !!open[n] }} onPress={() => setOpen({ ...open, [n]: !open[n] })} style={{ paddingVertical: 11, borderTopWidth: n ? 1 : 0, borderTopColor: onColor ? "rgba(255,253,246,0.2)" : c.div, gap: 6 }}>
        <Row gap={8}><T size={15} weight="bold" asis color={ink} style={{ flex: 1 }}>{i.a}</T><View style={{ transform: [{ rotate: open[n] ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={11} color={sub} /></View></Row>
        {open[n] && i.b ? <T size={14.5} asis color={sub} style={{ lineHeight: 21 }}>{i.b}</T> : null}
      </Pressable>
    ))}</View>;
    case "list": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map((i, n) => (
          <View key={n} style={{ flexGrow: 1, flexBasis: i.b || i.img ? "100%" : "45%", borderRadius: rad.md, backgroundColor: onColor ? tile : c.card, overflow: "hidden" }}>
            {i.img ? <Image source={{ uri: media(i.img)! }} style={{ height: 130 }} contentFit="cover" /> : null}
            <View style={{ padding: 12, gap: 3 }}><T size={15} weight="bold" asis color={ink}>{i.a}</T>{i.b ? <T size={13.5} asis color={sub} style={{ lineHeight: 19 }}>{i.b}</T> : null}</View>
          </View>
        ))}
      </View>
    );
    case "meetings": case "spaces": return <View style={{ gap: 6 }}>{items.map((i, n) => (
      <Row key={n} gap={10} style={{ alignItems: "flex-start", paddingVertical: 4 }}>
        <View style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: tile, alignItems: "center", justifyContent: "center" }}><Icon name={b.kind === "meetings" ? "clock" : "pin"} size={15} color={strong} /></View>
        <View style={{ flex: 1 }}><T size={15} weight="bold" asis color={ink}>{i.a}</T>{[i.b, i.c].filter(Boolean).length ? <T size={13.5} asis color={sub}>{[i.b, i.c].filter(Boolean).join(" · ")}</T> : null}</View>
      </Row>
    ))}</View>;
    case "contact": return <View style={{ gap: 6 }}>{items.map((i, n) => (
      <Pressable key={n} accessibilityRole="link" onPress={() => tap(i.a, i.b || i.a)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : onColor ? tile : c.card })}>
        <T size={13} weight="bold" asis color={sub}>{i.a}</T><T size={14.5} weight="bold" asis lines={1} color={ink} style={{ flex: 1, textAlign: "right" }}>{i.b}</T><Icon name="external" size={13} color={sub} />
      </Pressable>
    ))}</View>;
    // a few facts in a quiet line, not a dashboard: the number, what it counts, thin rules between
    case "stats": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 10 }}>
        {items.map((i, n) => (
          <View key={n} style={{ paddingRight: 14, marginRight: 14, borderRightWidth: n < items.length - 1 ? 1 : 0, borderRightColor: onColor ? "rgba(255,253,246,0.3)" : c.div }}>
            <T size={20} weight="bold" asis color={ink} lines={1}>{i.a}</T>
            <T size={12.5} asis color={sub}>{i.b}</T>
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
          <View style={{ flex: 1, paddingBottom: 16 }}><T size={13} weight="black" asis color={strong}>{i.a}</T><T size={15} asis color={ink} style={{ lineHeight: 21 }}>{i.b}</T></View>
        </Row>
      ))}</View>
    );
    case "team": return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {items.map((i, n) => (
          <View key={n} style={{ width: 132, padding: 12, gap: 6, borderRadius: rad.md, backgroundColor: onColor ? tile : c.card, alignItems: "center" }}>
            {i.img?.startsWith("avatar:") ? <Avatar name={i.a} path={i.img.slice(7)} size={76} /> : i.img ? <Image source={{ uri: media(i.img)! }} style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: c.soft }} contentFit="cover" /> : <Avatar name={i.a} size={76} />}
            <T size={14.5} weight="bold" asis center lines={2} color={ink}>{i.a}</T>
            {i.b ? <T size={12.5} weight="bold" asis center lines={2} color={strong}>{i.b}</T> : null}
            {i.c ? <T size={12.5} asis center lines={4} color={sub}>{i.c}</T> : null}
          </View>
        ))}
      </ScrollView>
    );
    case "quotes": return (
      <View style={{ gap: 8 }}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={(e) => w && setAt(Math.round(e.nativeEvent.contentOffset.x / w))} scrollEventThrottle={32}>
          {items.map((i, n) => (
            <View key={n} style={{ width: w || 300, gap: 6, paddingRight: 4 }}>
              <T size={18} weight="semi" asis color={ink} style={{ lineHeight: 25 }}>“{i.a}”</T>
              {i.b ? <T size={13} weight="bold" asis color={sub}>{i.b}</T> : null}
            </View>
          ))}
        </ScrollView>
        {items.length > 1 ? <Dots n={items.length} at={at} color={ink} /> : null}
      </View>
    );
    case "sponsors": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map((i, n) => (
          <Pressable key={n} accessibilityLabel={i.a} disabled={!i.b} onPress={() => tap(i.a, i.b)} style={{ width: "31%", flexGrow: 1, height: 70, borderRadius: rad.md, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", padding: 10 }}>
            {i.img ? <Image source={{ uri: media(i.img)! }} style={{ width: "100%", height: "100%" }} contentFit="contain" /> : <T size={13} weight="bold" center asis color={fx.inkDeep}>{i.a}</T>}
          </Pressable>
        ))}
      </View>
    );
    case "photos": {
      const pics = items.filter((i) => i.img);
      if (b.layout === "grid") return (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, borderRadius: rad.md, overflow: "hidden" }}>
          {pics.map((i, n) => <Pressable key={n} accessibilityLabel={i.a || `Photo ${n + 1}`} onPress={() => openPhoto(pics.map((x) => media(x.img)!), n)} style={{ width: w ? (w - 8) / 3 : 100, height: w ? (w - 8) / 3 : 100 }}><Image source={{ uri: media(i.img)! }} style={{ flex: 1 }} contentFit="cover" /></Pressable>)}
        </View>
      );
      return (
        <View style={{ gap: 8 }}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={(e) => w && setAt(Math.round(e.nativeEvent.contentOffset.x / w))} scrollEventThrottle={32} style={{ borderRadius: rad.lg }}>
            {pics.map((i, n) => (
              <Pressable key={n} accessibilityLabel={i.a || `Photo ${n + 1}`} onPress={() => openPhoto(pics.map((x) => media(x.img)!), n)} style={{ width: w || 300, height: Math.round((w || 300) * 0.72) }}>
                <Image source={{ uri: media(i.img)! }} style={{ flex: 1 }} contentFit="cover" />
                {i.a ? <View style={[{ position: "absolute", left: 10, right: 10, bottom: 10, borderRadius: rad.md, paddingVertical: 8, paddingHorizontal: 12 }, frost(c.card) as any]}><T size={13.5} weight="bold" asis lines={2}>{i.a}</T></View> : null}
              </Pressable>
            ))}
          </ScrollView>
          {pics.length > 1 ? <Dots n={pics.length} at={at} color={ink} /> : null}
        </View>
      );
    }
    case "video": {
      const thumb = youtubeThumb(b.url);
      return (
        <Pressable accessibilityRole="button" accessibilityLabel="Play the video" onPress={() => openVideo(b.url)} style={{ height: Math.round((w || 300) * 0.56), borderRadius: rad.lg, overflow: "hidden", backgroundColor: onColor ? tile : c.soft, alignItems: "center", justifyContent: "center" }}>
          {thumb ? <Image source={{ uri: thumb }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
          <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: "rgba(24,16,12,0.55)", alignItems: "center", justifyContent: "center" }}><View style={{ marginLeft: 4, width: 0, height: 0, borderTopWidth: 11, borderBottomWidth: 11, borderLeftWidth: 18, borderTopColor: "transparent", borderBottomColor: "transparent", borderLeftColor: CREAM }} /></View>
        </Pressable>
      );
    }
    case "buttons": return <View style={{ gap: 8 }}>{items.map((i, n) => (
      <Pressable key={n} accessibilityRole="link" onPress={() => tap(i.a, i.b)} style={({ pressed }) => ({ height: 48, borderRadius: rad.md, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, opacity: pressed ? 0.88 : 1,
        backgroundColor: n === 0 ? (onColor ? CREAM : accent) : onColor ? tile : c.soft })}>
        <T size={15} weight="bold" asis color={n === 0 ? (onColor ? accent : CREAM) : ink}>{i.a}</T>
      </Pressable>
    ))}</View>;
    case "events": {
      const up = events.filter((e) => new Date(e.starts_at).getTime() > Date.now() - 3 * 36e5).slice(0, 6);
      if (!up.length) return <T size={14} color={sub}>nothing on the calendar right now</T>;
      return <View style={{ gap: 8 }}>{up.map((e) => (
        <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 8, borderRadius: rad.md, backgroundColor: pressed ? c.press : onColor ? tile : c.card })}>
          <View style={{ width: 54, height: 54, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft }}>{e.cover_path ? <Image source={{ uri: media(e.cover_path)! }} style={{ flex: 1 }} contentFit="cover" /> : <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: accent }}><Icon name="cal" size={18} color={CREAM} /></View>}</View>
          <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1} color={ink}>{e.title}</T><T size={12.5} asis lines={1} color={sub}>{when(e.starts_at)}{e.location_name ? " · " + e.location_name : ""}</T></View>
          <Icon name="chevron" size={12} color={sub} />
        </Pressable>
      ))}</View>;
    }
    // sections that each open their own page (activities, projects, teams): cards, two across
    case "pages": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map((i, n) => (
          <Pressable key={n} accessibilityRole="link" accessibilityLabel={i.a} onPress={() => { const id = pageOfItem(i); if (id) onOpenPage?.(id); }}
            style={({ pressed }) => ({ width: items.length === 1 ? "100%" : "48.6%", flexGrow: 1, borderRadius: rad.md, overflow: "hidden", backgroundColor: onColor ? tile : c.card, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            {i.img ? <Image source={{ uri: media(i.img)! }} style={{ height: 110 }} contentFit="cover" /> : <View style={{ height: 6, backgroundColor: strong }} />}
            <View style={{ padding: 11, gap: 2 }}>
              <Row gap={6}><T size={15} weight="bold" asis lines={2} color={ink} style={{ flex: 1 }}>{i.a}</T><Icon name="chevron" size={11} color={sub} /></Row>
              {i.b ? <T size={12.5} asis lines={3} color={sub}>{i.b}</T> : null}
            </View>
          </Pressable>
        ))}
      </View>
    );
    case "trips": return <View style={{ gap: 10 }}>{items.map((i, n) => (
      <View key={n} style={{ borderRadius: rad.md, overflow: "hidden", backgroundColor: onColor ? tile : c.card, flexDirection: "row" }}>
        {i.img ? <Image source={{ uri: media(i.img)! }} style={{ width: 96 }} contentFit="cover" /> : null}
        <View style={{ flex: 1, padding: 12, gap: 4 }}>
          {i.b ? <View style={{ alignSelf: "flex-start", paddingHorizontal: 8, height: 22, borderRadius: 11, justifyContent: "center", backgroundColor: strong }}><T size={11.5} weight="black" color={onColor ? accent : CREAM} asis>{i.b}</T></View> : null}
          <T size={16} weight="bold" asis color={ink}>{i.a}</T>
          {i.c ? <T size={13} asis color={sub}>{i.c}</T> : null}
          {i.url ? <Pressable accessibilityRole="link" onPress={() => tap(`sign up · ${i.a}`, i.url)} style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: 4, height: 32, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center", backgroundColor: onColor ? CREAM : accent, opacity: pressed ? 0.85 : 1 })}><T size={13} weight="bold" color={onColor ? accent : CREAM}>sign up</T></Pressable> : null}
        </View>
      </View>
    ))}</View>;
    case "plans": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map((i, n) => (
          <View key={n} style={{ flexGrow: 1, flexBasis: items.length > 2 ? "30%" : "45%", padding: 14, gap: 4, borderRadius: rad.md, backgroundColor: onColor ? tile : n === 0 ? accent : c.soft }}>
            <T size={13} weight="bold" asis color={n === 0 && !onColor ? CREAM2 : sub}>{i.a}</T>
            <T size={26} weight="display" asis color={n === 0 && !onColor ? CREAM : ink}>{i.b}</T>
            {i.c ? <T size={12.5} asis color={n === 0 && !onColor ? CREAM2 : sub}>{i.c}</T> : null}
          </View>
        ))}
      </View>
    );
    // one row of the club's other places (instagram, discord, a website…), each a small labelled chip
    case "socials": return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {items.map((i, n) => { const net = socialOf(i.a); return (
          <Pressable key={n} accessibilityRole="link" accessibilityLabel={net} onPress={() => tap(net, i.a)} style={({ pressed }) => ({ height: 38, paddingHorizontal: 14, borderRadius: 19, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: pressed ? c.press : onColor ? tile : c.card })}>
            <Icon name={net === "email" ? "mail" : net === "website" ? "globe" : "link"} size={13} color={strong} />
            <T size={13.5} weight="bold" color={ink}>{net}</T>
          </Pressable>
        ); })}
      </View>
    );
    case "countdown": {
      const i = items[0]; const d = countdownTo(i?.b);
      if (!i || !d) return null;
      const n = daysUntil(d);
      return (
        <Row gap={14}>
          <View style={{ minWidth: 76, paddingHorizontal: 12, paddingVertical: 10, borderRadius: rad.md, alignItems: "center", backgroundColor: onColor ? tile : accent }}>
            <T size={30} weight="display" color={CREAM} lines={1}>{n <= 0 ? "now" : n}</T>
            {n > 0 ? <T size={11.5} weight="bold" color={CREAM2}>{n === 1 ? "day" : "days"}</T> : null}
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

/** The club's past events that have an album: a row of photo tiles, newest first, each opening the recap. */
function PastEvents({ orgId, ink, sub }: { orgId: string; ink: string; sub: string }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["orgAlbums", orgId], queryFn: () => orgAlbums(orgId) });
  const list = (q.data ?? []).filter((a) => a.photos.length).slice(0, 12);
  if (!list.length) return <T size={14} color={sub}>after your events, everyone's photos land here</T>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
      {list.map((a) => (
        <Pressable key={a.event_id} accessibilityLabel={a.title} onPress={() => router.push(`/recap/${a.event_id}` as never)} style={({ pressed }) => ({ width: 150, gap: 6, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
          <View style={{ width: 150, height: 170, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft }}>
            <Image source={{ uri: media(a.photos[0])! }} style={{ flex: 1 }} contentFit="cover" />
            <View style={{ position: "absolute", right: 8, top: 8, paddingHorizontal: 7, height: 20, borderRadius: 10, justifyContent: "center", backgroundColor: "rgba(24,16,12,0.55)" }}><T size={11} weight="bold" color={CREAM}>{a.photos.length}</T></View>
          </View>
          <T size={14} weight="bold" asis lines={1} color={ink}>{a.title}</T>
          <T size={12} color={sub}>{new Date(a.starts_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}</T>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function Dots({ n, at, color }: { n: number; at: number; color: string }) {
  return <Row gap={5} style={{ justifyContent: "center" }}>{Array.from({ length: n }, (_, i) => <View key={i} style={{ width: i === at ? 16 : 6, height: 6, borderRadius: 3, backgroundColor: color, opacity: i === at ? 0.9 : 0.3 }} />)}</Row>;
}

// ---------------- editing ----------------

const POPULAR: (keyof typeof BLOCKS)[] = ["buttons", "text", "photos", "events", "team", "join"];
const GROUP_HUE: Record<string, Hue> = { top: "pink", about: "butter", when: "blue", people: "tan", pictures: "pink" };

/** Choosing a block: the six most used up top, then every block in its group, as tiles you can scan at a glance. */
function AddSheet({ open, onClose, onPick, here }: { open: boolean; onClose: () => void; onPick: (k: keyof typeof BLOCKS) => void; /** kinds already on this page */ here: string[] }) {
  const c = useColors();
  const tile = (k: keyof typeof BLOCKS) => { const taken = !!BLOCKS[k].once && here.includes(k); return (
    <Pressable key={k} accessibilityLabel={`${BLOCKS[k].add}: ${BLOCKS[k].hint}`} accessibilityState={{ disabled: taken }} disabled={taken} onPress={() => onPick(k)}
      style={({ pressed }) => ({ width: "31.6%", paddingVertical: 12, paddingHorizontal: 6, borderRadius: rad.md, alignItems: "center", gap: 7, opacity: taken ? 0.45 : 1, backgroundColor: pressed ? c.press : c.card, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
      <GradTile hue={GROUP_HUE[BLOCKS[k].group]} size={44} radius={rad.md} icon={BLOCKS[k].icon} iconSize={19} iconColor={c.card} />
      <T size={13} weight="bold" center lines={2} style={{ lineHeight: 16 }}>{BLOCKS[k].add}</T>
      {taken ? <T size={11} color={c.muted2}>on this page</T> : null}
    </Pressable>
  ); };
  return (
    <Sheet open={open} onClose={onClose} title="add a block" sub="tap one to fill it in. you can move it anywhere after.">
      <View style={{ gap: 8 }}>
        <T size={12.5} weight="black" color={c.muted2}>most used</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{POPULAR.map(tile)}</View>
      </View>
      {GROUPS.map(([g, label]) => {
        const ks = (Object.keys(BLOCKS) as (keyof typeof BLOCKS)[]).filter((k) => BLOCKS[k].group === g && !BLOCKS[k].legacy && !POPULAR.includes(k));
        return ks.length ? (
          <View key={g} style={{ gap: 8 }}>
            <T size={12.5} weight="black" color={c.muted2}>{label}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{ks.map(tile)}</View>
          </View>
        ) : null;
      })}
    </Sheet>
  );
}

function BlockSheet({ block, tabs, accent, onClose, onSave, onRemove }: { block: PageSection | null; tabs: { id: string; title: string }[]; accent: string; onClose: () => void; onSave: (b: PageSection) => void; onRemove: (b: PageSection) => void }) {
  const c = useColors();
  const toast = useToast();
  const [b, setB] = useState<PageSection | null>(block);
  const [busy, setBusy] = useState(false);
  const keep = useRef(block?.id);
  useEffect(() => { setB(block); keep.current = block?.id; }, [block]);
  if (!block || !b) return <Sheet open={false} onClose={onClose} title=""><View /></Sheet>;
  const m = BLOCKS[b.kind];
  const items = b.items ?? [];
  const setItem = (i: number, patch: Partial<BlockItem>) => setB({ ...b, items: items.map((x, n) => (n === i ? { ...x, ...patch } : x)) });
  const upload = async (aspect: [number, number]) => {
    const uri = await pickPhoto(aspect); if (!uri) return null;
    setBusy(true);
    try { return await uploadImage("media", uri, "org-page"); } catch (e) { toast(friendlyError(e)); return null; } finally { setBusy(false); }
  };
  const aspect: [number, number] = m.itemImg === "face" ? [1, 1] : m.itemImg === "logo" ? [3, 2] : [4, 3];
  const isNew = !!(block as any)._at || (block as any)._at === 0;
  return (
    <Sheet open onClose={onClose} title={`${isNew ? "new" : "edit"} · ${m.add}`}>
      <Field label="heading" value={b.title} onChangeText={(v) => setB({ ...b, title: v.slice(0, 60) })} placeholder={m.title || "no heading"} />
      {/* how the block sits on the page */}
      <View style={{ gap: 6 }}>
        <T size={12.5} weight="black" color={c.muted2}>how it sits</T>
        <Segmented options={LOOKS} value={b.look ?? "plain"} onChange={async (v) => { if (v === "photo" && !b.img) { const p = await upload([4, 3]); if (!p) return; setB({ ...b, look: v, img: p }); } else setB({ ...b, look: v }); }} />
        {b.look === "photo" && b.img ? <T size={12.5} weight="bold" color={c.muted2} onPress={async () => { const p = await upload([4, 3]); if (p) setB({ ...b, img: p }); }}>change the background photo</T> : null}
        {b.look === "color" ? <Row gap={6}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: accent }} /><T size={12} color={c.muted2}>your page colour · change it under "look"</T></Row> : null}
      </View>
      {b.kind === "photos" ? <Segmented options={[["carousel", "carousel"], ["grid", "grid"]]} value={b.layout ?? "carousel"} onChange={(v) => setB({ ...b, layout: v })} /> : null}
      {tabs.length > 1 ? (
        <View style={{ gap: 6 }}>
          <T size={12.5} weight="black" color={c.muted2}>on the page</T>
          <Segmented options={tabs.map((t) => [t.id, t.title] as [string, string])} value={tabs.some((t) => t.id === b.tab) ? b.tab! : tabs[0].id} onChange={(v) => setB({ ...b, tab: v })} />
        </View>
      ) : null}
      {m.body ? <Field label={b.kind === "text" || b.kind === "note" ? "text" : "a line above (optional)"} value={b.body ?? ""} onChangeText={(v) => setB({ ...b, body: v.slice(0, 2000) })} multiline placeholder={m.body} /> : null}
      {b.kind === "note" || b.kind === "text" ? <Field label={b.kind === "text" ? "from (optional · makes it a note from them)" : "from"} value={b.by ?? ""} onChangeText={(v) => setB({ ...b, by: v.slice(0, 60) })} placeholder="your name and role" autoCapitalize="words" /> : null}
      {b.kind === "video" ? <Field label="the link" value={b.url ?? ""} onChangeText={(v) => setB({ ...b, url: v.slice(0, 300) })} placeholder="https://youtube.com/…" autoCapitalize="none" autoCorrect={false} /> : null}
      {m.auto ? <T size={13} color={c.muted2}>this fills itself with your upcoming events. nothing to type.</T> : null}
      {b.kind === "pages" ? <T size={12.5} color={c.muted2}>each one gets its own page: tap it on your page to fill it in (photos, who leads it, when it meets, trips…). removing one removes its page.</T> : null}
      {/* rows */}
      {m.fields || m.itemImg ? items.map((it, i) => (
        <View key={i} style={{ gap: 6, padding: 10, borderRadius: rad.md, backgroundColor: c.soft }}>
          <Row gap={8} style={{ alignItems: "flex-start" }}>
            {m.itemImg ? (
              <Pressable accessibilityLabel={it.img ? "Change the picture" : "Add a picture"} onPress={async () => { const p = await upload(aspect); if (p) setItem(i, { img: p }); }} style={{ width: 56, height: 56, borderRadius: m.itemImg === "face" ? 28 : rad.sm, overflow: "hidden", backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}>
                {it.img ? <Image source={{ uri: media(it.img)! }} style={{ width: 56, height: 56 }} contentFit={m.itemImg === "logo" ? "contain" : "cover"} /> : <Icon name="camera" size={17} color={c.muted2} />}
              </Pressable>
            ) : null}
            <View style={{ flex: 1, gap: 6 }}>
              {m.fields ? <Field value={it.a} onChangeText={(v) => setItem(i, { a: v.slice(0, 200) })} placeholder={m.fields[0]} multiline={b.kind === "quotes"} /> : null}
              {m.fields?.[1] ? <Field value={it.b ?? ""} onChangeText={(v) => setItem(i, { b: v.slice(0, 500) })} placeholder={m.fields[1]} multiline={b.kind === "faq" || b.kind === "list" || b.kind === "timeline"} autoCapitalize={b.kind === "contact" || b.kind === "buttons" || b.kind === "sponsors" ? "none" : undefined} /> : null}
              {m.fields?.[2] ? <Field value={it.c ?? ""} onChangeText={(v) => setItem(i, { c: v.slice(0, 200) })} placeholder={m.fields[2]} /> : null}
              {b.kind === "trips" || b.kind === "team" ? <Field value={it.url ?? ""} onChangeText={(v) => setItem(i, { url: v.slice(0, 300) })} placeholder={b.kind === "trips" ? "sign-up link (optional)" : "email or link (optional)"} autoCapitalize="none" autoCorrect={false} /> : null}
            </View>
            <Pressable accessibilityLabel="Remove" hitSlop={8} onPress={() => setB({ ...b, items: items.filter((_, n) => n !== i) })} style={{ width: 28, height: 40, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={13} color={c.muted} /></Pressable>
          </Row>
        </View>
      )) : null}
      {(m.fields || m.itemImg) && items.length < (m.max ?? 20) ? (
        <Button small kind="soft" icon="plus" label={b.kind === "photos" ? "add a photo" : "add another"} loading={busy}
          onPress={async () => { if (b.kind === "photos") { const p = await upload([4, 3]); if (p) setB({ ...b, items: [...items, { a: "", img: p }] }); } else setB({ ...b, items: [...items, { a: "" }] }); }} />
      ) : null}
      <Row gap={8}>
        {!isNew ? <Button kind="outline" label="remove block" style={{ flex: 1 }} onPress={() => onRemove(b)} /> : null}
        <Button label="save" style={{ flex: 2 }} disabled={busy} onPress={() => onSave(b)} />
      </Row>
    </Sheet>
  );
}

function TabsSheet({ open, onClose, page, onSave }: { open: boolean; onClose: () => void; page: OrgPage; onSave: (p: OrgPage) => Promise<void> }) {
  const c = useColors();
  const [list, setList] = useState(navTabs(page));
  useEffect(() => { if (open) setList(navTabs(page)); }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const done = async () => {
    const tabs = list.map((t) => ({ ...t, title: t.title.trim().slice(0, 20) || "page" }));
    // blocks on a removed page move to the first one
    const innerTabs = tabsOf(page).filter((t) => t.inner);
    const ids = new Set([...tabs, ...innerTabs].map((t) => t.id));
    const sections = (page.sections ?? []).map((s) => (s.tab && !ids.has(s.tab) ? { ...s, tab: tabs[0].id } : s));
    await onSave({ ...page, tabs: tabs.length > 1 || innerTabs.length || tabs[0].title !== "home" ? [...tabs, ...innerTabs] : undefined, sections });
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="pages" sub="split a big page into a few (about, join, the team, photos…). the first is where people land.">
      {list.map((t, i) => (
        <Row key={t.id} gap={6}>
          <View style={{ flex: 1 }}><Field value={t.title} onChangeText={(v) => setList(list.map((x) => (x.id === t.id ? { ...x, title: v } : x)))} placeholder="page name" /></View>
          <Pressable accessibilityLabel="Move up" disabled={!i} onPress={() => { const n = [...list]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; setList(n); }} style={{ width: 34, height: 44, alignItems: "center", justifyContent: "center", opacity: i ? 1 : 0.25 }}><View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="arrow" size={13} color={c.ink} /></View></Pressable>
          {list.length > 1 ? <Pressable accessibilityLabel={`Remove ${t.title}`} onPress={() => setList(list.filter((x) => x.id !== t.id))} style={{ width: 34, height: 44, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={13} color={c.muted} /></Pressable> : null}
        </Row>
      ))}
      {list.length < MAX_TABS ? <Button small kind="soft" icon="plus" label="add a page" onPress={() => setList([...list, { id: newId(), title: "" }])} /> : null}
      {list.length > 1 ? <T size={12} color={c.muted2}>removing a page moves its blocks to the first page</T> : null}
      <Button label="save pages" onPress={done} />
    </Sheet>
  );
}

function LookSheet({ open, onClose, page, onSave }: { open: boolean; onClose: () => void; page: OrgPage; onSave: (p: OrgPage) => Promise<void> }) {
  const c = useColors();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const banners = [page.banner_path, ...(page.banners ?? [])].filter(Boolean) as string[];
  const up = async (aspect: [number, number]) => { const uri = await pickPhoto(aspect); if (!uri) return null; setBusy(true); try { return await uploadImage("media", uri, "org-page"); } catch (e) { toast(friendlyError(e)); return null; } finally { setBusy(false); } };
  const setBanners = (l: string[]) => onSave({ ...page, banner_path: l[0] ?? (null as any), banners: l.slice(1) });
  const bg = page.bg?.kind ?? "plain";
  return (
    <Sheet open={open} onClose={onClose} title="the look" sub="changes save as you make them">
      <T size={12.5} weight="black" color={c.muted2}>your colour</T>
      <Row gap={8} style={{ flexWrap: "wrap" }}>
        {ACCENTS.map((hex) => <Pressable key={hex} accessibilityLabel={`Colour ${hex}`} accessibilityState={{ selected: (page.accent ?? ACCENTS[0]) === hex }} onPress={() => onSave({ ...page, accent: hex })} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: hex, borderWidth: 3, borderColor: (page.accent ?? ACCENTS[0]) === hex ? c.ink : "transparent" }} />)}
      </Row>
      <T size={12.5} weight="black" color={c.muted2}>banner pictures</T>
      <T size={12} color={c.muted2}>add a few and the top of your page slowly cycles through them</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {banners.map((p, i) => (
          <View key={p} style={{ width: 120, height: 68, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft }}>
            <Image source={{ uri: media(p)! }} style={{ flex: 1 }} contentFit="cover" />
            <Pressable accessibilityLabel="Remove this banner" onPress={() => setBanners(banners.filter((_, n) => n !== i))} style={{ position: "absolute", top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(24,16,12,0.55)", alignItems: "center", justifyContent: "center" }}><Icon name="close" size={10} color={CREAM} stroke={3} /></Pressable>
          </View>
        ))}
        {banners.length < 6 ? <Pressable accessibilityLabel="Add a banner picture" disabled={busy} onPress={async () => { const p = await up([16, 9]); if (p) setBanners([...banners, p]); }} style={{ width: 120, height: 68, borderRadius: rad.sm, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.edge, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={16} color={c.muted2} /></Pressable> : null}
      </ScrollView>
      <T size={12.5} weight="black" color={c.muted2}>behind your blocks</T>
      <Segmented options={[["plain", "plain"], ["wash", "your colour, softly"], ["photo", "a photo"]]} value={bg} onChange={async (v) => {
        if (v === "photo") { const p = page.bg?.path ?? (await up([3, 4])); if (p) onSave({ ...page, bg: { kind: "photo", path: p } }); }
        else onSave({ ...page, bg: { kind: v } });
      }} />
      {bg === "photo" ? <T size={12.5} weight="bold" color={c.muted2} onPress={async () => { const p = await up([3, 4]); if (p) onSave({ ...page, bg: { kind: "photo", path: p } }); }}>change the photo</T> : null}
      <Button label="done" onPress={onClose} />
    </Sheet>
  );
}
