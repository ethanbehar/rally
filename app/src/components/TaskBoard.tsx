// The club's tasks in three columns: to do, doing, done. Pick one up to move it or change the order, press its words to change them, its face to
// hand it to somebody, its day to move that. Everything saves as you do it.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import type { LiftItem } from "@/components/LiftMenu";
import { PopMenu } from "@/components/PopMenu";
import { Star, useStars } from "@/components/Stars";
import { Avatar, T, useToast } from "@/components/ui";
import * as ws from "@/lib/api/workspace";
import { useBoardDrag } from "@/lib/boardDrag";
import { friendlyError } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

type Who = { id: string; full_name: string; avatar_path: string | null };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, plus = (n: number) => iso(new Date(Date.now() + n * 864e5));
const near = (day: string) => { const n = Math.round((new Date(day + "T12:00:00").getTime() - new Date(iso(new Date()) + "T12:00:00").getTime()) / 864e5), d = new Date(day + "T12:00:00"); return n === 0 ? "today" : n === 1 ? "tomorrow" : n < 0 ? `${-n} ${n === -1 ? "day" : "days"} late` : n < 7 ? d.toLocaleDateString("en", { weekday: "long" }).toLowerCase() : d.toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase(); };
const COLS: [ws.WsTaskStage, string, "wheatSoft" | "denimSoft" | "sage"][] = [["todo", "to do", "wheatSoft"], ["doing", "doing", "denimSoft"], ["done", "done", "sage"]];

export function TaskBoard({ o, tasks, officers, again, onOpen, event }: { o: string; tasks: ws.WsTask[]; officers: Who[]; again: () => void; /** everything about it */ onOpen: (t: ws.WsTask) => void; /** new ones are for this */ event?: string }) {
  const c = useColors(), wide = useWide(), toast = useToast(), qc = useQueryClient(), stars = useStars(), key = ["wsTasks", o];
  const [edit, setEdit] = useState<string | null>(null), [menu, setMenu] = useState<{ x: number; y: number; items: LiftItem[] } | null>(null), [more, setMore] = useState(false);
  const put = (f: (l: ws.WsTask[]) => ws.WsTask[]) => qc.setQueryData<ws.WsTask[]>(key, (l) => f(l ?? []));
  const run = async (f: () => Promise<unknown>) => { try { await f(); } catch (e) { toast(friendlyError(e)); } again(); };
  const fix = (t: ws.WsTask, x: Partial<ws.WsTask>, patch: Record<string, unknown>) => { put((l) => l.map((y) => (y.id === t.id ? { ...y, ...x } : y))); void run(() => ws.wsTaskSave(o, { id: t.id, ...patch })); };
  const move = (id: string, to: ws.WsTaskStage, ids?: string[]) => {
    put((l) => { const it = l.find((x) => x.id === id); if (!it) return l; const rest = l.map((x) => (x.id === id ? { ...x, stage: to, done: to === "done", done_at: to === "done" ? new Date().toISOString() : null } : x)); if (!ids) return rest; const at = new Map(ids.map((x, n) => [x, n])); const inn = rest.filter((x) => at.has(x.id)).sort((a, b) => at.get(a.id)! - at.get(b.id)!); let n = 0; return rest.map((x) => (at.has(x.id) ? inn[n++] : x)); });
    // the others in that column that aren't on screen (somebody else's, when you're only looking at yours) keep their places after these
    void run(() => ws.wsTaskMove(o, id, to, ids && to !== "done" ? ids : undefined));
  };
  const drag = useBoardDrag((id, col, _at, ids) => move(id, col as ws.WsTaskStage, ids));
  const at = (e: { nativeEvent: unknown }) => { const n = e.nativeEvent as { pageX?: number; pageY?: number }; return { x: n.pageX ?? 200, y: n.pageY ?? 200 }; };
  const who = (t: ws.WsTask): LiftItem[] => [...officers.map((m) => ({ label: m.full_name, icon: (m.id === t.owner_id ? "check" : "person") as IconName, onPress: () => fix(t, { owner_id: m.id, owner: m.full_name.split(" ")[0], owner_path: m.avatar_path }, { owner_id: m.id }) })), { label: "anyone", icon: "people", onPress: () => fix(t, { owner_id: null, owner: null, owner_path: null }, { owner_id: "" }) }];
  const days = (t: ws.WsTask): LiftItem[] => [...([["today", 0], ["tomorrow", 1], ["in a few days", 3], ["next week", 7]] as [string, number][]).map(([label, n]) => ({ label, icon: "cal" as IconName, right: near(plus(n)) === label ? undefined : near(plus(n)), onPress: () => fix(t, { due_on: plus(n) }, { due_on: plus(n) }) })), { label: "another day", icon: "edit", onPress: () => onOpen(t) }, ...(t.due_on ? [{ label: "no day", icon: "close" as IconName, onPress: () => fix(t, { due_on: null }, { due_on: "" }) }] : [])];
  const rest = (t: ws.WsTask): LiftItem[] => [{ label: "change it", icon: "edit", onPress: () => onOpen(t) }, ...(stars ? [{ label: stars.has("task", t.id) ? "take the star off" : "star it", icon: "star" as IconName, onPress: () => stars.flip("task", t.id, t.title) }] : []),
    ...COLS.filter(([k]) => k !== t.stage).map(([k, l]) => ({ label: `move to ${l}`, icon: "chevron" as IconName, onPress: () => move(t.id, k) })),
    { label: "delete", icon: "trash", danger: true, onPress: () => { put((l) => l.filter((x) => x.id !== t.id)); void run(() => ws.wsTaskRemove(t.id)); } }];
  const card = (t: ws.WsTask) => { const late = !t.done && !!t.due_on && t.due_on < iso(new Date()); return (
    <View key={t.id} {...({ dataSet: { dcard: t.id }, onContextMenu: (e: { preventDefault: () => void; nativeEvent: unknown }) => { e.preventDefault(); setMenu({ ...at(e), items: rest(t) }); } } as object)} style={{ borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, padding: 12, gap: 10, cursor: "grab", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" } as object}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
        {edit === t.id ? <Words v={t.title} onDone={(v) => { setEdit(null); if (v && v !== t.title) fix(t, { title: v }, { title: v }); }} />
          : <Pressable accessibilityRole="button" accessibilityLabel={`${t.title}. Change the words`} onPress={() => setEdit(t.id)} style={{ flex: 1, minWidth: 0, paddingTop: 4, cursor: "text" } as object}><T size={15} weight="bold" asis color={t.done ? c.muted2 : c.ink} style={{ lineHeight: 20 }}>{t.title}</T></Pressable>}
        <Star kind="task" id={t.id} title={t.title} size={28} />
      </View>
      {t.event ? <T size={13} color={c.muted2} asis lines={1}>{t.event}</T> : null}
      <View {...({ dataSet: { nodrag: "1" } } as object)} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t.owner ?? "Anyone"}. Hand it to someone`} hitSlop={4} onPress={(e) => setMenu({ ...at(e), items: who(t) })} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 30, paddingHorizontal: 4, marginLeft: -4, borderRadius: rad.sm, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
          {t.owner_id ? <Avatar name={t.owner ?? "?"} path={t.owner_path} id={t.owner_id} size={22} /> : <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={9} color={c.muted2} stroke={2.6} /></View>}<T size={13} color={c.muted2} asis>{t.mine ? "you" : t.owner ?? "anyone"}</T></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t.due_on ? near(t.due_on) : "No day"}. Change the day`} hitSlop={4} onPress={(e) => setMenu({ ...at(e), items: days(t) })} style={(st) => ({ height: 30, paddingHorizontal: 6, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><Icon name="cal" size={12} color={late ? c.roseInk : c.muted2} />{t.due_on ? <T size={13} weight={late ? "bold" : "body"} color={late ? c.roseInk : c.muted2}>{near(t.due_on)}</T> : null}</Pressable>
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel={`More for ${t.title}`} hitSlop={6} onPress={(e) => setMenu({ ...at(e), items: rest(t) })} style={{ width: 28, height: 30, alignItems: "center", justifyContent: "center" }}><Icon name="more" size={15} color={c.muted2} /></Pressable>
      </View>
    </View>); };
  const col = ([k, label, tint]: (typeof COLS)[number]) => { const all = tasks.filter((t) => t.stage === k), list = k === "done" && !more ? all.slice(0, 6) : all; return (
    <View key={k} {...({ dataSet: { dcol: k } } as object)} style={[{ borderRadius: rad.lg, backgroundColor: `${c[tint]}88`, padding: 10, gap: 10, minHeight: 220 }, wide ? { flex: 1, minWidth: 0 } : { width: 284 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, minHeight: 26 }}><T size={15} weight="display" style={{ flex: 1 }}>{label}</T><T size={13.5} weight="bold" color={c.muted2}>{all.length || ""}</T></View>
      <View {...({ dataSet: { dlist: "1" } } as object)} style={{ gap: 8 }}>{list.map(card)}</View>
      {k === "done" ? (all.length > list.length ? <Pressable accessibilityRole="button" onPress={() => setMore(true)} style={{ minHeight: 34, justifyContent: "center", paddingHorizontal: 4 }}><T size={14} weight="bold" color={c.muted2}>{all.length - list.length} more</T></Pressable> : null)
        : <NewOne onAdd={(title) => { void run(async () => { const t = await ws.wsTaskSave(o, { title, ...(event ? { event_id: event } : {}) }); if (k === "doing") await ws.wsTaskMove(o, t.id, "doing"); }); }} />}
    </View>); };
  return (
    <View {...drag}>
      {wide ? <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>{COLS.map(col)}</View> : <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, alignItems: "flex-start" }}>{COLS.map(col)}</ScrollView>}
      <PopMenu at={menu} onClose={() => setMenu(null)} items={menu?.items ?? []} />
    </View>);
}
const box = { outlineStyle: "none", padding: 0 } as object;
function Words({ v, onDone }: { v: string; onDone: (v: string) => void }) {
  const c = useColors(), [x, setX] = useState(v);
  return <TextInput autoFocus value={x} onChangeText={(t) => setX(t.replace(/\n/g, " "))} onBlur={() => onDone(x.trim())} onSubmitEditing={() => onDone(x.trim())} onKeyPress={(e) => { if (e.nativeEvent.key === "Escape") { (e as unknown as { stopPropagation: () => void }).stopPropagation(); onDone(v); } }} maxLength={120} accessibilityLabel="The task" style={[{ flex: 1, minWidth: 0, minHeight: 28, fontSize: 16, fontFamily: fonts.bodyBold, color: c.ink }, box]} />;
}
function NewOne({ onAdd }: { onAdd: (t: string) => void }) {
  const c = useColors(), [x, setX] = useState(""), add = () => { const t = x.trim(); if (!t) return; setX(""); onAdd(t); };
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingHorizontal: 10, borderRadius: rad.md, backgroundColor: x ? c.card : "transparent" }}><Icon name="plus" size={12} color={c.muted2} stroke={2.6} /><TextInput value={x} onChangeText={setX} onSubmitEditing={add} onBlur={add} blurOnSubmit={false} placeholder="add a task" placeholderTextColor={c.muted2} maxLength={120} accessibilityLabel="Add a task" style={[{ flex: 1, minWidth: 0, height: 38, fontSize: 16, fontFamily: fonts.body, color: c.ink }, box]} /></View>;
}
