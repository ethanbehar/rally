// Planning one event from the club's dashboard: who's doing what, the money for it, a list to fill in, and whatever else the officers want beside
// it (links, a doc, a spreadsheet). The same blocks as the today page, kept for this event.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { MoneyLine, cash, moved } from "@/components/ClubMoney";
import { MoneySheet } from "@/components/ClubToday";
import { DashBlocks, grip, type Built } from "@/components/DashBlocks";
import { EventCover } from "@/components/EventCover";
import { Icon } from "@/components/Icon";
import { PopMenu } from "@/components/PopMenu";
import { Star } from "@/components/Stars";
import { TaskBoard } from "@/components/TaskBoard";
import { Button, Row, T } from "@/components/ui";
import * as ws from "@/lib/api/workspace";
import { when } from "@/lib/format";
import { rad, useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

const day = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();
export function EventPlan({ o, e, cover, tasks, officers, again, onBack, onTask, onAdd, onTemplate, onSaveTemplate, onNotes }: { o: string; e: ws.WsEvent; cover: unknown; tasks: ws.WsTask[]; officers: Parameters<typeof TaskBoard>[0]["officers"]; again: () => void; onBack: () => void; onTask: (t: ws.WsTask) => void; onAdd: (k: "expense" | "content" | "note") => void; onTemplate: () => void; onSaveTemplate: () => void; onNotes: () => void }) {
  const c = useColors(), wide = useWide(), [at, setAt] = useState<{ x: number; y: number } | null>(null), [line, setLine] = useState<ws.WsLedger | null>(null);
  const money = useQuery({ queryKey: ["wsMoney", o], queryFn: () => ws.wsMoney(o) }), posts = useQuery({ queryKey: ["wsContent", o], queryFn: () => ws.wsContent(o) }), notes = useQuery({ queryKey: ["wsNotes", o], queryFn: () => ws.wsNotes(o) });
  const mine = money.data ? moved(money.data).filter((l) => l.event_id === e.id) : [], sum = (k: string) => mine.filter((l) => l.kind === k).reduce((n, l) => n + l.amount_cents, 0), got = sum("income"), spent = sum("expense"), done = tasks.filter((t) => t.done).length;
  const plus = (label: string, press: () => void) => <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={press} style={({ pressed }) => ({ width: 30, height: 30, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft })}><Icon name="plus" size={13} color={c.ink} stroke={2.6} /></Pressable>;
  const panel = (title: string, right: React.ReactNode, kids: React.ReactNode) => <View style={{ borderRadius: rad.lg, backgroundColor: c.card, padding: 16, gap: 10 }}><Row gap={8} {...grip} style={{ minHeight: 30, cursor: "grab" } as object}><T size={16} weight="display" style={{ flex: 1 }}>{title}</T>{right}</Row>{kids}</View>;
  const list = (rows: { key: string; title: string; sub?: string; press: () => void }[], none: string) => rows.length ? <View style={{ marginTop: -4 }}>{rows.map((x) => <Pressable key={x.key} accessibilityRole="button" onPress={x.press} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 42, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><T size={14.5} weight="bold" asis lines={1} style={{ flex: 1, minWidth: 0 }}>{x.title}</T><T size={13.5} color={c.muted2}>{x.sub}</T></Pressable>)}</View> : <T size={14} color={c.muted2}>{none}</T>;
  const built: Built[] = [
    { kind: "money", label: "money", icon: "dollar", node: panel("money", <><T size={13.5} color={c.muted2} asis>{[got ? `${cash(got)} in` : null, spent ? `${cash(spent)} out` : null].filter(Boolean).join(" · ")}</T><Pressable accessibilityRole="button" accessibilityLabel="Add with a receipt" hitSlop={8} onPress={() => onAdd("expense")}><Icon name="camera" size={15} color={c.muted2} /></Pressable></>, <MoneySheet o={o} rows={mine} ev={e.id} plain again={again} onOpen={setLine} />) },
    { kind: "posts", label: "posts to make", icon: "image", node: panel("posts to make", plus("Plan a post", () => onAdd("content")), list((posts.data ?? []).filter((x) => x.event_id === e.id).map((x) => ({ key: x.id, title: x.title, sub: x.posted ? "posted" : day(x.due_on), press: () => { void ws.wsContentSave(o, { id: x.id, posted: !x.posted }).then(again); } })), "nothing planned")) },
    { kind: "notes", label: "meeting notes", icon: "edit", node: panel("meeting notes", plus("Write a note", () => onAdd("note")), list((notes.data ?? []).filter((x) => x.event_id === e.id).map((x) => ({ key: x.id, title: x.title, sub: day(x.held_on), press: onNotes })), "none about this yet")) },
  ];
  const stat = (n: string, l: string) => <View key={l} style={{ gap: 1, minWidth: 74 }}><T size={18} weight="display" asis>{n}</T><T size={13} color={c.muted2}>{l}</T></View>;
  return (
    <View style={{ gap: 14 }}>
      <Row gap={12}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to events" hitSlop={8} onPress={onBack} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft })}><Icon name="back" size={15} color={c.ink} /></Pressable>
        {wide ? <View style={{ width: 62, height: 46, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft }}><EventCover e={cover as never} /></View> : null}
        <View style={{ flex: 1, minWidth: 0 }}><T size={20} weight="display" asis lines={1}>{e.title}</T><T size={14} color={c.muted2} asis lines={1}>{[when(e.starts_at), e.location_name].filter(Boolean).join(" · ")}</T></View>
        <Star kind="event" id={e.id} title={e.title} />
        {wide ? <><Button small kind="soft" icon="edit" label="edit" onPress={() => router.push(`/edit?kind=event&id=${e.id}` as never)} /><Button small kind="soft" label="event page" onPress={() => router.push(`/event/${e.id}` as never)} /></> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="More" hitSlop={8} onPress={(x) => setAt({ x: x.nativeEvent.pageX - 190, y: x.nativeEvent.pageY })} style={{ width: 28, height: 34, alignItems: "center", justifyContent: "center" }}><Icon name="more" size={17} color={c.ink} /></Pressable>
      </Row>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 18, rowGap: 10, padding: 14, paddingHorizontal: 16, borderRadius: rad.lg, backgroundColor: c.card }}>{[stat(`${e.going}${e.capacity ? ` of ${e.capacity}` : ""}`, "going"), e.past ? stat(String(e.came), "came") : e.saved ? stat(String(e.saved), "saved it") : null, stat(tasks.length ? `${done} of ${tasks.length}` : "0", "tasks done"), stat(cash(spent), "spent"), got ? stat(cash(got), "came in") : null]}</View>
      <TaskBoard o={o} tasks={tasks} officers={officers} again={again} onOpen={onTask} event={e.id} />
      <DashBlocks o={o} ev={e.id} built={built} />
      <MoneyLine o={o} l={line} treasurer={money.data?.treasurer} onClose={() => setLine(null)} again={again} />
      <PopMenu at={at} onClose={() => setAt(null)} items={[...(wide ? [] : [{ label: "edit event", icon: "edit" as const, onPress: () => router.push(`/edit?kind=event&id=${e.id}` as never) }, { label: "event page", icon: "cal" as const, onPress: () => router.push(`/event/${e.id}` as never) }]), { label: "tasks from a template", icon: "list", onPress: onTemplate }, ...(tasks.length ? [{ label: "save as a template", icon: "save" as const, onPress: onSaveTemplate }] : [])]} />
    </View>);
}
