// The today page of a club's dashboard, made of blocks the officers put where they like: what the club is up to (tasks, the calendar, money) and
// blocks of their own (links, a doc or a calendar from somewhere else, a note, a photo, a countdown, a goal). One arrangement for everyone
// who runs it. Hold a block by its heading to move it any time; "customize" is for adding, changing and taking away.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import { Linking, Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Player } from "@/components/Player";
import { Button, Field, PageTabs, Row, Sheet, T, useToast } from "@/components/ui";
import * as ws from "@/lib/api/workspace";
import { useBoardDrag } from "@/lib/boardDrag";
import { BlockSheet, blankTable } from "@/components/BlockSheet";
import { embedFor, hostOf, https } from "@/lib/embeds";
import { countdownTo as toDate } from "@/lib/orgBlocks";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

/** a panel's heading, which is also what you hold it by */
export const grip = { dataSet: { dgrip: "1" } } as object;
/** something rally fills in by itself */
export type Built = { kind: string; label: string; icon: IconName; /** null when there's nothing to show yet */ node: ReactNode | null };
type B = ws.WsBlock;
const OWN: [ws.WsOwnKind, string, IconName][] = [["sheet", "spreadsheet", "grid"], ["links", "links", "link"], ["embed", "doc, sheet or calendar", "code"], ["note", "note", "edit"], ["photo", "photo", "image"], ["countdown", "countdown", "clock"], ["goal", "goal", "chart"]];
const isOwn = (k: string) => OWN.some((x) => x[0] === k);
/** where everything starts */
export const START: B[] = ([["next", 0], ["todo", 0], ["month", 1], ["money", 2], ["who", 0], ["starred", 2], ["questions", 1], ["announcement", 2], ["last", 2], ["people", 2], ["poll", 1]] as [string, 0 | 1 | 2][]).map(([kind, col]) => ({ id: kind, kind, c: col }));
const newId = () => Math.random().toString(36).slice(2, 10);

/** and for an event being planned: its money, a list to fill in, its links, and what's being posted */
export const EVENT_START: B[] = [{ id: "money", kind: "money", c: 0 }, { id: "list", kind: "sheet", c: 1, title: "what we need", table: { cols: ["item", "how many", "who", "cost"], rows: [] } }, { id: "links", kind: "links", c: 2, links: [] }, { id: "posts", kind: "posts", c: 2 }, { id: "notes", kind: "notes", c: 1 }];
/** changes still being kept, in the order they were made */
const line_: Record<string, Promise<void>> = {}, left_: Record<string, number> = {};
const keyOf = (o: string, ev?: string) => ["wsDash", o, ev ?? ""];
export function useDash(o: string, ev?: string) { return useQuery({ queryKey: keyOf(o, ev), queryFn: () => ws.wsDash(o, ev), staleTime: 30_000 }); }

export function DashBlocks({ o, ev, built, top }: { o: string; /** the event it's for, when it isn't the club's own page */ ev?: string; built: Built[]; /** what's waiting, beside the customize button */ top?: ReactNode }) {
  const c = useColors(), wide = useWide(), toast = useToast(), qc = useQueryClient(), q = useDash(o, ev), start = ev ? EVENT_START : START, key = keyOf(o, ev), [w, setW] = useState(0), [edit, setEdit] = useState(false), [pick, setPick] = useState<number | null>(null), [form, setForm] = useState<B | null>(null);
  const list = (q.data ?? start).filter((b) => isOwn(b.kind) || built.some((x) => x.kind === b.kind)), n = !w ? (wide ? 3 : 1) : w >= 880 ? 3 : w >= 600 ? 2 : 1, colOf = (b: B) => Math.min(n - 1, b.c ?? 0);
  // each change is made to whatever is there right now, one after another, so two officers changing different things don't undo each other
  const save = (change: (b: B[]) => B[]) => {
    const k = key.join("|"); qc.setQueryData<B[] | null>(key, (was) => change(was ?? start)); left_[k] = (left_[k] ?? 0) + 1;
    line_[k] = (line_[k] ?? Promise.resolve()).then(async () => { try { const next = change((await ws.wsDash(o, ev)) ?? start); await ws.wsDashSave(o, next, ev); if (left_[k] === 1) qc.setQueryData(key, next); } catch (e) { if (left_[k] === 1) void qc.invalidateQueries({ queryKey: key }); toast(friendlyError(e)); } finally { left_[k]--; } });
  };
  const setOne = (id: string, f: (b: B) => B) => save((all) => all.map((x) => (x.id === id ? f(x) : x)));
  // it lands after whatever it's now under, so the order on a phone stays close to what the columns read like
  const put = (id: string, col: number, ids: string[]) => save((all) => { const me = all.find((b) => b.id === id); if (!me) return all; const rest = all.filter((b) => b.id !== id), i = ids.indexOf(id), before = rest.findIndex((b) => b.id === ids[i - 1]), after = rest.findIndex((b) => b.id === ids[i + 1]), at = after >= 0 ? after : before >= 0 ? before + 1 : rest.length; return [...rest.slice(0, at), { ...me, c: n === 1 ? me.c : col }, ...rest.slice(at)]; });
  const drag = useBoardDrag((id, col, _n, ids) => put(id, Number(col), ids), { grip: true });
  const nudge = (b: B, by: number) => { const col = list.filter((x) => colOf(x) === colOf(b)).map((x) => x.id), i = col.indexOf(b.id); if (i + by < 0 || i + by >= col.length) return; col.splice(i, 1); col.splice(i + by, 0, b.id); put(b.id, colOf(b), col); };
  const off = (b: B) => { const i = list.findIndex((x) => x.id === b.id); save((all) => all.filter((x) => x.id !== b.id)); toast(`${nameOf(b)} is off the page`, { label: "undo", onPress: () => save((all) => [...all.slice(0, i), b, ...all.slice(i)]) }); };
  const nameOf = (b: B) => (isOwn(b.kind) ? b.title || OWN.find((x) => x[0] === b.kind)![1] : built.find((x) => x.kind === b.kind)?.label ?? "");
  const tool = (label: string, icon: IconName, press: () => void, turn?: string) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={press} style={(st) => ({ width: 34, height: 34, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.press : "transparent", ...(turn ? { transform: [{ rotate: turn }] } : null) })}><Icon name={icon} size={13} color={c.ink} stroke={2.4} /></Pressable>;
  const one = (b: B) => {
    const own = isOwn(b.kind), x = built.find((k) => k.kind === b.kind), node = own ? <Own b={b} onEdit={() => setForm(b)} onTable={(f) => setOne(b.id, (k) => ({ ...k, table: f(k.table ?? blankTable()) }))} /> : x?.node;
    if (!node && !edit) return null;
    return <View key={b.id} {...({ dataSet: { dcard: b.id } } as object)} style={edit ? { borderRadius: rad.lg, backgroundColor: c.edge, padding: 4, paddingTop: 0 } : undefined}>
      {edit ? <View {...grip} style={{ flexDirection: "row", alignItems: "center", gap: 2, height: 42, paddingLeft: 10, cursor: "grab" } as object}><Icon name="menu" size={14} color={c.muted2} /><T size={14.5} weight="bold" lines={1} style={{ flex: 1, marginLeft: 8 }}>{nameOf(b)}</T>{own ? tool(`Change ${nameOf(b)}`, "edit", () => setForm(b)) : null}{tool(`Move ${nameOf(b)} up`, "chevron", () => nudge(b, -1), "-90deg")}{tool(`Move ${nameOf(b)} down`, "chevron", () => nudge(b, 1), "90deg")}{tool(`Take ${nameOf(b)} off`, "close", () => off(b))}</View> : null}
      {node ? <View pointerEvents={edit ? "none" : "auto"}>{node}</View> : <T size={14} color={c.muted2} style={{ padding: 12, paddingTop: 2 }}>shows up when there is one</T>}
    </View>;
  };
  const add = (b: B) => { const at = pick ?? 0; setPick(null); const next = { ...b, c: at, ...(b.kind === "sheet" ? { table: blankTable() } : null) }; if (isOwn(b.kind) && b.kind !== "sheet") setForm(next); else save((all) => [...all, next]); };
  const left = built.filter((x) => !list.some((b) => b.kind === x.kind));
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 14 }}>
      <Row gap={10} style={{ alignItems: "center" }}><View style={{ flex: 1, minWidth: 0 }}>{top}</View>
        <Button small kind={edit ? "ink" : "soft"} icon={edit ? "check" : "edit"} label={edit ? "done" : "customize"} onPress={() => setEdit(!edit)} /></Row>
      <View {...drag}><View style={{ flexDirection: n > 1 ? "row" : "column", gap: 14, alignItems: n > 1 ? "flex-start" : "stretch" }}>
        {Array.from({ length: n }, (_, k) => <View key={k} {...({ dataSet: { dcol: String(k), dlist: "1" } } as object)} style={{ flex: n > 1 ? 1 : undefined, minWidth: 0, gap: 14, minHeight: 80 }}>
          {list.filter((b) => colOf(b) === k).map(one)}
          {edit ? <Pressable accessibilityRole="button" onPress={() => setPick(k)} style={({ pressed }) => ({ height: 54, borderRadius: rad.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: pressed ? c.soft : "transparent" })}><Icon name="plus" size={14} color={c.ink} stroke={2.6} /><T size={15} weight="bold">add a block</T></Pressable> : null}
        </View>)}
      </View></View>
      <Sheet open={pick !== null} onClose={() => setPick(null)} title="add a block">
        <View style={{ gap: 16 }}>{([["your own", OWN.map(([kind, label, icon]) => ({ kind, label, icon }))], ["from the club", left]] as [string, { kind: string; label: string; icon: IconName }[]][]).filter((g) => g[1].length).map(([t, g]) => <View key={t} style={{ gap: 8 }}><T size={14} weight="bold" color={c.muted2}>{t}</T>
          <View style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 } as object}>{g.map((x) => <Pressable key={x.kind} accessibilityRole="button" onPress={() => add({ id: isOwn(x.kind) ? newId() : x.kind, kind: x.kind })} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 54, paddingHorizontal: 14, borderRadius: rad.md, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.press : c.soft })}><Icon name={x.icon} size={17} color={c.ink} /><T size={15} weight="bold" lines={2} style={{ flex: 1 }}>{x.label}</T></Pressable>)}</View></View>)}</View>
      </Sheet>
      {form ? <BlockForm key={form.id} b={form} onClose={() => setForm(null)} onSave={(b) => { setForm(null); save((all) => (all.some((x) => x.id === b.id) ? all.map((x) => (x.id === b.id ? { ...b, c: x.c } : x)) : [...all, b])); }} /> : null}
    </View>);
}

/** the site's own little picture, or a plain link one */
function SiteIcon({ url }: { url: string }) {
  const c = useColors(), [bad, setBad] = useState(false), h = hostOf(url);
  return <View style={{ width: 32, height: 32, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>{h && !bad ? <Image source={{ uri: `https://icons.duckduckgo.com/ip3/${h}.ico` }} onError={() => setBad(true)} style={{ width: 18, height: 18 }} contentFit="contain" /> : <Icon name={url.startsWith("mailto:") ? "mail" : "link"} size={15} color={c.ink} />}</View>;
}
const H = { small: 240, medium: 420, tall: 640 } as const;
/** one of the blocks they made */
function Own({ b, onEdit, onTable }: { b: B; onEdit: () => void; onTable: (f: (t: NonNullable<B["table"]>) => NonNullable<B["table"]>) => void }) {
  const c = useColors(), [w, setW] = useState(0), open = (u: string) => void Linking.openURL(u), e = b.kind === "embed" ? embedFor(b.url) : null, left = b.kind === "countdown" && b.date ? Math.ceil((new Date(b.date + "T00:00:00").getTime() - Date.now()) / 864e5) : 0;
  const fallback = { sheet: "spreadsheet", links: "links", embed: e?.name ?? "link", note: "note", photo: "", countdown: "", goal: "goal" }[b.kind as ws.WsOwnKind], title = b.title || fallback;
  const see = (icon: IconName, label: string, press: () => void) => <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={press} style={({ pressed }) => ({ width: 28, height: 28, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 0.75 })}><Icon name={icon} size={13} color={c.muted2} /></Pressable>;
  if (b.kind === "photo") return <Pressable accessibilityRole={b.url ? "link" : "button"} accessibilityLabel={b.title || "Photo"} onPress={() => (b.url ? open(b.url) : onEdit())} {...grip} style={{ borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card }}>{b.img ? <Image source={{ uri: publicUrl("media", b.img)! }} style={{ width: "100%", aspectRatio: 4 / 3 }} contentFit="cover" /> : null}{b.title ? <T size={15} weight="bold" asis style={{ padding: 14 }}>{b.title}</T> : null}</Pressable>;
  if (b.kind === "sheet") return <BlockSheet title={b.title || "spreadsheet"} table={b.table ?? blankTable()} onChange={onTable} onName={onEdit} />;
  if (b.kind === "countdown") return <View {...grip} style={{ borderRadius: rad.lg, backgroundColor: c.card, padding: 16, flexDirection: "row", alignItems: "center", gap: 14, cursor: "grab" } as object}><T size={34} weight="display">{left > 0 ? left : left === 0 ? "today" : "done"}</T><View style={{ flex: 1, minWidth: 0 }}><T size={15.5} weight="bold" asis lines={2}>{b.title}</T>{left > 0 ? <T size={13.5} color={c.muted2}>{left === 1 ? "day" : "days"} to go</T> : null}</View></View>;
  const have = Number(b.have) || 0, want = Number(b.want) || 0;
  return (
    <View style={{ borderRadius: rad.lg, backgroundColor: c.card, padding: 16, gap: 10, overflow: "hidden" }}>
      <Row gap={8} {...grip} style={{ minHeight: 30, cursor: "grab" } as object}><T size={16} weight="display" asis={!!b.title} lines={1} style={{ flex: 1 }}>{title}</T>{b.kind === "embed" && b.url ? see("external", "Open it in its own tab", () => open(b.url!)) : null}{see(b.kind === "links" ? "plus" : "edit", b.kind === "links" ? "Add a link" : "Change this", onEdit)}</Row>
      {b.kind === "links" ? <View style={{ marginTop: -4, marginBottom: -6 }}>{(b.links ?? []).map((l, i) => <Pressable key={i} accessibilityRole="link" onPress={() => open(l.url)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><SiteIcon url={l.url} /><T size={15} weight="bold" asis lines={1} style={{ flex: 1, minWidth: 0 }}>{l.title || hostOf(l.url)}</T><Icon name="external" size={12} color={c.muted} /></Pressable>)}</View> : null}
      {b.kind === "note" ? <T size={15} asis style={{ lineHeight: 22 }}>{b.body}</T> : null}
      {b.kind === "goal" ? <View style={{ gap: 8 }}><Row gap={6} style={{ alignItems: "baseline" }}><T size={24} weight="display" asis>{b.money ? "$" : ""}{have.toLocaleString("en")}</T><T size={14.5} color={c.muted2} asis>of {b.money ? "$" : ""}{want.toLocaleString("en")}</T></Row><View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${want ? Math.min(100, (have / want) * 100) : 0}%`, height: 8, borderRadius: 4, backgroundColor: c.ink }} /></View></View> : null}
      {e ? <View onLayout={(x) => setW(x.nativeEvent.layout.width)} style={{ borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft, height: e.h < 200 ? e.h : H[b.size ?? "medium"] }}>{w ? <Player src={e.src} width={w} height={e.h < 200 ? e.h : H[b.size ?? "medium"]} /> : null}</View> : null}
    </View>);
}

function BlockForm({ b: start, onSave, onClose }: { b: B; onSave: (b: B) => void; onClose: () => void }) {
  const c = useColors(), toast = useToast(), [b, setB] = useState<B>(start), [busy, setBusy] = useState(false), [links, setLinks] = useState<{ title: string; url: string }[]>([...(start.links ?? []), { title: "", url: "" }]), [day, setDay] = useState(start.date ?? ""), set = (p: Partial<B>) => setB((x) => ({ ...x, ...p }));
  const e = b.kind === "embed" ? embedFor(b.url) : null, when = b.kind === "countdown" ? toDate(day) : null, good = links.filter((l) => https(l.url));
  const ok = b.kind === "links" ? good.length > 0 : b.kind === "embed" ? !!e : b.kind === "note" ? !!b.body?.trim() : b.kind === "photo" ? !!b.img : b.kind === "sheet" ? !!b.title?.trim() : b.kind === "countdown" ? !!b.title?.trim() && !!when : !!Number(b.want);
  const done = () => { const t = { ...b, title: b.title?.trim() || undefined }; if (b.kind === "links") t.links = good.map((l) => ({ title: l.title.trim(), url: https(l.url) })).slice(0, 30); if (t.url) t.url = https(t.url) || undefined; if (when) t.date = `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, "0")}-${String(when.getDate()).padStart(2, "0")}`; onSave(t); };
  const line = (i: number, p: Partial<{ title: string; url: string }>) => setLinks((x) => { const y = x.map((l, k) => (k === i ? { ...l, ...p } : l)); return y[y.length - 1].url || y[y.length - 1].title ? [...y, { title: "", url: "" }] : y; });
  return (
    <Sheet open onClose={onClose} title={OWN.find((x) => x[0] === b.kind)![1]} footer={<Button label="save" disabled={!ok || busy} onPress={done} />}>
      <View style={{ gap: 12 }}>
        {b.kind === "embed" ? <><Field label="link" value={b.url ?? ""} onChangeText={(url) => set({ url })} placeholder="docs.google.com/…" autoCapitalize="none" autoCorrect={false} autoFocus />
          {b.url?.trim() && !e ? <T size={14} color={c.roseInk}>that one can't be shown inside a card. add it to a links block instead</T> : e ? <T size={14} color={c.muted2}>{e.name}{/google|drive/.test(e.name) ? " · set it to anyone with the link, or it asks people to sign in" : ""}</T> : <T size={14} color={c.muted2}>google docs, sheets, slides, forms, drive, calendar, canva, figma, airtable, youtube, spotify</T>}
          {e && e.h >= 200 ? <PageTabs size={14} options={[["small", "small"], ["medium", "medium"], ["tall", "tall"]] as const} value={b.size ?? "medium"} onChange={(size) => set({ size })} /> : null}</> : null}
        {b.kind === "photo" ? <><Pressable accessibilityRole="button" accessibilityLabel="Pick a photo" onPress={async () => { try { const uri = await pickPhoto([4, 3]); if (!uri) return; setBusy(true); set({ img: await uploadImage("media", uri, "org-page") }); } catch (x) { toast(friendlyError(x)); } finally { setBusy(false); } }} style={{ height: 180, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft, alignItems: "center", justifyContent: "center", gap: 8 }}>{b.img ? <Image source={{ uri: publicUrl("media", b.img)! }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <><Icon name="image" size={20} color={c.ink} /><T size={15} weight="bold">{busy ? "adding it" : "pick a photo"}</T></>}</Pressable><Field label="link, if it goes somewhere" value={b.url ?? ""} onChangeText={(url) => set({ url })} autoCapitalize="none" autoCorrect={false} /></> : null}
        <Field label={b.kind === "countdown" ? "until what" : b.kind === "photo" ? "caption" : "name"} value={b.title ?? ""} onChangeText={(title) => set({ title })} maxLength={60} placeholder={{ sheet: "shopping list", links: "links", embed: "e-board agenda", note: "note", photo: "", countdown: "spring fest", goal: "members by april" }[b.kind as ws.WsOwnKind]} />
        {b.kind === "links" ? links.map((l, i) => <Row key={i} gap={8} style={{ alignItems: "center" }}><View style={{ flex: 2 }}><Field value={l.title} onChangeText={(title) => line(i, { title })} placeholder="name" maxLength={60} accessibilityLabel="Name of the link" /></View><View style={{ flex: 3 }}><Field value={l.url} onChangeText={(url) => line(i, { url })} placeholder="paste the link" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Link" autoFocus={i === links.length - 1 && !l.title} /></View><Pressable accessibilityRole="button" accessibilityLabel="Remove this link" disabled={i === links.length - 1} onPress={() => setLinks(links.filter((_, k) => k !== i))} style={{ width: 28, height: 40, alignItems: "center", justifyContent: "center", opacity: i === links.length - 1 ? 0 : 1 }}><Icon name="close" size={11} color={c.muted2} /></Pressable></Row>) : null}
        {b.kind === "note" ? <Field label="what it says" value={b.body ?? ""} onChangeText={(body) => set({ body })} multiline maxLength={2000} style={{ minHeight: 120 }} /> : null}
        {b.kind === "countdown" ? <Field label="the day" value={day} onChangeText={setDay} placeholder="apr 18" /> : null}
        {b.kind === "goal" ? <><Row gap={10}><View style={{ flex: 1 }}><Field label="so far" value={String(b.have ?? "")} onChangeText={(v) => set({ have: Number(v.replace(/[^0-9]/g, "")) })} keyboardType="number-pad" /></View><View style={{ flex: 1 }}><Field label="goal" value={b.want ? String(b.want) : ""} onChangeText={(v) => set({ want: Number(v.replace(/[^0-9]/g, "")) })} keyboardType="number-pad" placeholder="100" /></View></Row><PageTabs size={14} options={[["n", "a number"], ["m", "dollars"]] as const} value={b.money ? "m" : "n"} onChange={(k) => set({ money: k === "m" })} /></> : null}
      </View>
    </Sheet>);
}
