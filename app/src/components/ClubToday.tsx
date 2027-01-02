// The pieces of a club's dashboard: tasks as a stack of cards you work through one at a time (the way rally hq does it), the month with
// everything on it, who's doing what, and the money as a sheet you type straight into.
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, TextInput, View, type GestureResponderEvent } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Star } from "@/components/Stars";
import { Avatar, T, useToast } from "@/components/ui";
import * as ws from "@/lib/api/workspace";
import { friendlyError } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, noon = (x: string) => new Date(x + "T12:00:00");
const near = (day: string | null) => { if (!day) return ""; const n = Math.round((noon(day).getTime() - noon(iso(new Date())).getTime()) / 864e5); return n === 0 ? "today" : n === 1 ? "tomorrow" : n < 0 ? `${-n} ${n === -1 ? "day" : "days"} late` : n < 7 ? noon(day).toLocaleDateString("en", { weekday: "long" }).toLowerCase() : noon(day).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase(); };
const money = (n: number) => `${n < 0 ? "-" : ""}$${(Math.abs(n) / 100).toLocaleString("en", { minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** One task at a time: swipe (or the arrows) for the next, the tick when it's done. The soonest is on top. */
export function TaskDeck({ tasks, onDone, onOpen, onAdd }: { tasks: ws.WsTask[]; onDone: (t: ws.WsTask) => Promise<unknown>; onOpen: (t: ws.WsTask) => void; onAdd: () => void }) {
  const c = useColors(), [at, setAt] = useState(0), [gone, setGone] = useState<string[]>([]), x = useRef(new Animated.Value(0)).current, up = useRef(new Animated.Value(0)).current, w = useRef(320), list = tasks.filter((t) => !gone.includes(t.id)), n = list.length, i = n ? Math.min(at, n - 1) : 0, t = list[i];
  const settle = () => Animated.spring(x, { toValue: 0, useNativeDriver: false, speed: 20, bounciness: 0 }).start();
  const go = (d: number) => { if (n < 2) { settle(); return; } Animated.timing(x, { toValue: -d * w.current * 1.1, duration: 190, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => { setAt((i + d + n) % n); x.setValue(0); }); };
  const done = () => { const me = t; Animated.timing(up, { toValue: 1, duration: 230, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => { setGone((g) => [...g, me.id]); up.setValue(0); void onDone(me).catch(() => setGone((g) => g.filter((k) => k !== me.id))); }); };
  const s = useRef({ x: 0, y: 0, on: false, off: false }).current, pt = (e: GestureResponderEvent) => { const q = e.nativeEvent.touches?.[0] ?? e.nativeEvent.changedTouches?.[0] ?? e.nativeEvent; return [q.pageX, q.pageY] as const; };
  const touch = { onTouchStart: (e: GestureResponderEvent) => { e.stopPropagation(); const [a, b] = pt(e); Object.assign(s, { x: a, y: b, on: false, off: false }); }, onTouchMove: (e: GestureResponderEvent) => { if (s.off) return; const [a, b] = pt(e), dx = a - s.x; if (!s.on) { if (Math.abs(b - s.y) > 10 && Math.abs(b - s.y) > Math.abs(dx)) { s.off = true; return; } if (Math.abs(dx) < 9) return; s.on = true; } e.stopPropagation(); x.setValue(dx); }, onTouchEnd: (e: GestureResponderEvent) => { if (!s.on) return; e.stopPropagation(); const dx = pt(e)[0] - s.x; if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1); else settle(); } };
  const dots = { backgroundImage: `radial-gradient(${c.ink}12 1px, transparent 1.3px)`, backgroundSize: "22px 22px" } as object;
  const paper = (k: ws.WsTask, top: boolean) => <View style={[{ flex: 1, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, padding: 20, alignItems: "center", justifyContent: "center", gap: 10 }, dots]}>
    {top ? <><T size={17} weight="bold" center asis lines={3} style={{ lineHeight: 24 }}>{k.title}</T>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>{k.owner ? <Avatar name={k.owner} path={k.owner_path} id={k.owner_id ?? undefined} size={22} /> : null}<T size={14} color={k.due_on && k.due_on < iso(new Date()) ? c.roseInk : c.muted2} asis lines={1}>{[k.mine ? "you" : k.owner?.split(" ")[0], near(k.due_on), k.event].filter(Boolean).join(" · ") || "anyone"}</T></View>
      <T size={14} color={c.muted2} style={{ position: "absolute", right: 14, bottom: 10, opacity: 0.7 }}>{n}</T></> : null}</View>;
  const key = (label: string, icon: IconName, press: () => void, main?: boolean, off?: boolean, turn?: boolean) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={press} style={({ pressed }) => ({ width: main ? 74 : 52, height: 42, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: main ? c.ink : pressed ? c.press : c.soft, opacity: off ? 0.3 : pressed ? 0.85 : 1 })}><View style={turn ? { transform: [{ rotate: "180deg" }] } : undefined}><Icon name={icon} size={main ? 18 : 13} color={main ? c.bg : c.ink} stroke={2.6} /></View></Pressable>;
  return (
    <View style={{ gap: 12 }}>
      <View {...touch} onLayout={(e) => { w.current = e.nativeEvent.layout.width; }} style={{ height: 184 }}>
        {t ? <>
          {n > 2 ? <View pointerEvents="none" style={{ position: "absolute", left: 16, right: 16, top: 12, bottom: 0, opacity: 0.6 }}>{paper(list[(i + 2) % n], false)}</View> : null}
          {n > 1 ? <View pointerEvents="none" style={{ position: "absolute", left: 8, right: 8, top: 6, bottom: 6, opacity: 0.85 }}>{paper(list[(i + 1) % n], false)}</View> : null}
          <Animated.View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 12, opacity: up.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateX: x }, { translateY: up.interpolate({ inputRange: [0, 1], outputRange: [0, -46] }) }, { rotate: x.interpolate({ inputRange: [-400, 400], outputRange: ["-4deg", "4deg"] }) }] }}><Pressable accessibilityRole="button" accessibilityLabel={`${t.title}. Open`} onPress={() => onOpen(t)} style={{ flex: 1 }}>{paper(t, true)}</Pressable></Animated.View>
        </> : <Pressable accessibilityRole="button" onPress={onAdd} style={{ flex: 1, borderRadius: rad.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center", gap: 8 }}><Icon name="plus" size={20} color={c.muted2} /><T size={15} weight="bold" color={c.muted2}>nothing left. add one</T></Pressable>}
      </View>
      {t ? <View style={{ flexDirection: "row", justifyContent: "center", gap: 8 }}>{key("The one before", "chevron", () => go(-1), false, n < 2, true)}{key("Done", "check", done, true)}{key("The next one", "chevron", () => go(1), false, n < 2)}<View style={{ position: "absolute", right: 0, top: 4 }}><Star kind="task" id={t.id} title={t.title} size={34} /></View></View> : null}
    </View>);
}

const TINT: Record<ws.WsCal["kind"], "denim" | "rose" | "tanInk" | "muted2"> = { event: "denim", meeting: "tanInk", content: "rose", task: "muted2" }, KIND: Record<ws.WsCal["kind"], string> = { event: "event", meeting: "meeting", content: "post", task: "task" };
/** The month: a mark for each kind of thing on a day, and what's on the day you press. Starts with what's next. */
export function ClubMonth({ items, right, onOpen }: { right?: React.ReactNode; items: ws.WsCal[]; onOpen: (x: ws.WsCal) => void }) {
  const c = useColors(), today = iso(new Date()), [m, setM] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1)), [day, setDay] = useState<string | null>(null), by = new Map<string, ws.WsCal[]>();
  for (const x of items) by.set(x.day, [...(by.get(x.day) ?? []), x]);
  const pad = m.getDay(), n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), list = day ? by.get(day) ?? [] : items.filter((x) => x.day >= today && !x.done).slice(0, 4);
  const arrow = (by: number) => <Pressable accessibilityRole="button" accessibilityLabel={by < 0 ? "The month before" : "The month after"} hitSlop={6} onPress={() => { setM(new Date(m.getFullYear(), m.getMonth() + by, 1)); setDay(null); }} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}><Icon name={by < 0 ? "back" : "chevron"} size={12} color={c.ink} /></Pressable>;
  return (
    <View style={{ gap: 8 }}>
      <View {...({ dataSet: { dgrip: "1" } } as object)} style={{ flexDirection: "row", alignItems: "center", cursor: "grab" } as object}><T size={16} weight="display">{m.toLocaleDateString("en", { month: "long" }).toLowerCase()}</T><View style={{ width: 6 }} />{arrow(-1)}{arrow(1)}<View style={{ flex: 1 }} />{right}</View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {Array.from({ length: pad }, (_, i) => <View key={"p" + i} style={{ width: `${100 / 7}%` }} />)}
        {Array.from({ length: n }, (_, i) => { const d = iso(new Date(m.getFullYear(), m.getMonth(), i + 1)), on = d === day, now = d === today, has = [...new Set((by.get(d) ?? []).map((x) => x.kind))]; return (
          <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${noon(d).toDateString()}${has.length ? `, ${(by.get(d) ?? []).length} on` : ""}`} onPress={() => setDay(on ? null : d)} style={{ width: `${100 / 7}%`, height: 42, alignItems: "center" }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.ink : now ? c.edge : "transparent" }}><T size={14} weight={on || now || has.length ? "bold" : "body"} color={on ? c.bg : d < today ? c.muted2 : c.ink}>{i + 1}</T></View>
            <View style={{ flexDirection: "row", gap: 3, height: 5, marginTop: 2 }}>{has.map((k) => <View key={k} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c[TINT[k]] }} />)}</View>
          </Pressable>); })}
      </View>
      <View>{list.map((x) => <Pressable key={x.kind + x.id} accessibilityRole="button" onPress={() => onOpen(x)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 38, borderRadius: rad.sm, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><View style={{ width: 7, height: 7, borderRadius: 4, marginLeft: 4, backgroundColor: c[TINT[x.kind]] }} /><T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{x.title}</T><T size={13} color={c.muted2}>{day ? KIND[x.kind] : near(x.day)}</T></Pressable>)}
        {!list.length ? <T size={14} color={c.muted2} style={{ paddingVertical: 8 }}>nothing {day ? "that day" : "coming up"}</T> : null}</View>
    </View>);
}

/** Everyone who helps run it, with the one thing they've got next and how much is behind it. */
export function WhoDoes({ officers, tasks, onPick }: { officers: { id: string; full_name: string; avatar_path: string | null; title: string | null }[]; tasks: ws.WsTask[]; onPick: (who: string) => void }) {
  const c = useColors(), open = tasks.filter((t) => !t.done), none = open.filter((t) => !t.owner_id), today = iso(new Date());
  const row = (key: string, face: React.ReactNode, name: string, mine: ws.WsTask[]) => { const late = mine.filter((t) => t.due_on && t.due_on < today).length; return (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${name}, ${mine.length} to do`} onPress={() => onPick(key)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 42, borderRadius: rad.sm, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
      {face}<T size={14.5} weight="bold" asis lines={1} style={{ width: 84 }}>{name.split(" ")[0] === "nobody" ? name : name.split(" ")[0]}</T><T size={14} color={mine[0] ? c.ink : c.muted2} asis lines={1} style={{ flex: 1, minWidth: 0 }}>{mine[0]?.title ?? "nothing right now"}</T>{mine[0]?.due_on ? <T size={13} color={late ? c.roseInk : c.muted2} lines={1}>{near(mine[0].due_on)}</T> : null}
      {mine.length > 1 ? <T size={13} color={c.muted2}>+{mine.length - 1}</T> : null}
    </Pressable>); };
  return <View>{officers.map((o) => row(o.id, <Avatar name={o.full_name} path={o.avatar_path} id={o.id} size={28} />, o.full_name, open.filter((t) => t.owner_id === o.id)))}
    {none.length ? row("", <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="person" size={15} color={c.muted2} /></View>, "nobody yet", none) : null}</View>;
}

type Cell = "on_date" | "note" | "category" | "in" | "out";
const COLS: [Cell, string, number, "left" | "right"][] = [["on_date", "date", 66, "left"], ["note", "what", 0, "left"], ["category", "for", 84, "left"], ["in", "in", 74, "right"], ["out", "out", 74, "right"]];
/** a phone: one column for the amount, with a + for money in */
const SLIM: typeof COLS = [["on_date", "date", 70, "left"], ["note", "what", 0, "left"], ["out", "amount", 78, "right"]];
/** the day somebody typed: "1/4", "jan 4" or nothing for today */
const dayOf = (t: string): string | null => { const x = t.trim(); if (!x) return iso(new Date()); const y = new Date().getFullYear(), d = new Date(/\d{4}/.test(x) ? x : /^\d+[/.-]\d+$/.test(x) ? `${x.replace(/[.-]/, "/")}/${y}` : `${x} ${y}`); if (Number.isNaN(d.getTime())) return null; if (!/\d{4}/.test(x) && d.getTime() - Date.now() > 200 * 864e5) d.setFullYear(y - 1); return iso(d); };
const short = (x: string) => noon(x).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();
/** The money, as a sheet: a line for each thing that came in or went out, with what's left after it. Type in any cell; the last line is always an
 *  empty one. `most` keeps it short on the today page. */
export function MoneySheet({ o, rows, most, again, start = 0, plain, ev, onOpen }: { o: string; rows: ws.WsLedger[]; most?: number; again: () => void; /** what was there before the first of these */ start?: number; /** only some of the lines, so what's left after each means nothing */ plain?: boolean; /** new lines are for this event */ ev?: string; /** the rest about a line: its receipt, who paid, which event */ onOpen?: (l: ws.WsLedger) => void }) {
  const c = useColors(), toast = useToast(), blank = { on_date: "", note: "", category: "", in: "", out: "" }, [draft, setDraft] = useState<Record<Cell, string>>(blank), [edit, setEdit] = useState<{ id: string; k: Cell; v: string } | null>(null), [w, setW] = useState(0), busy = useRef(false);
  const all = [...rows].filter((r) => r.status !== "denied" && r.status !== "requested").sort((a, b) => a.on_date.localeCompare(b.on_date)), slim = w > 0 && w < 520, cols = slim ? (w < 340 ? SLIM.map((x): (typeof SLIM)[number] => [x[0], x[1], x[2] ? x[2] - 14 : 0, x[3]]) : SLIM) : COLS;
  let left = start; const lines = all.map((r) => ({ r, left: (left += r.kind === "income" ? r.amount_cents : -r.amount_cents) })), shown = most ? lines.slice(-most) : lines;
  const cents = (v: string) => { const n = Number(v.replace(/[$,\s]/g, "")); return v.trim() && Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0; };
  const run = async (patch: Record<string, unknown>) => { try { await ws.wsLedgerSave(o, patch); again(); return true; } catch (e) { toast(friendlyError(e)); return false; } };
  const add = async () => { const plus = slim && /^\s*\+/.test(draft.out), i = plus ? cents(draft.out.replace("+", "")) : cents(draft.in), t = plus ? 0 : cents(draft.out.replace(/^\s*-/, "")), d = dayOf(draft.on_date); if (busy.current || (!i && !t)) return; if (!d) { toast("the date didn't make sense. try jan 4"); return; } busy.current = true; const was = draft; setDraft(blank); if (!(await run({ kind: i ? "income" : "expense", amount_cents: i || t, category: draft.category, note: draft.note, on_date: d, ...(ev ? { event_id: ev } : null) }))) setDraft(was); busy.current = false; };
  const save = async () => { const e = edit; setEdit(null); if (!e) return; const r = all.find((x) => x.id === e.id); if (!r) return;
    if (e.k === "in" || e.k === "out") { const n = cents(e.v.replace(/^\s*[+-]/, "")), kind = slim ? (/^\s*\+/.test(e.v) ? "income" : "expense") : e.k === "in" ? "income" : "expense"; if (n && (n !== r.amount_cents || kind !== r.kind)) await run({ id: r.id, kind, amount_cents: n }); }
    else if (e.k === "on_date") { const d = dayOf(e.v); if (!d) toast("the date didn't make sense. try jan 4"); else if (d !== r.on_date) await run({ id: r.id, on_date: d }); }
    else if (e.v.trim() !== (r[e.k] ?? "")) await run({ id: r.id, [e.k]: e.v }); };
  const val = (r: ws.WsLedger, k: Cell) => (k === "on_date" ? short(r.on_date) : k === "note" ? r.note ?? "" : k === "category" ? r.category : slim ? `${r.kind === "income" ? "+" : "-"}${money(r.amount_cents).slice(1)}` : (k === "in") === (r.kind === "income") ? money(r.amount_cents).slice(1) : "");
  const wide = (n: number) => (n ? { width: n } : { flex: 1, minWidth: 0 }), line = { borderLeftWidth: 1, borderLeftColor: c.div } as const, cell = { height: 38, paddingHorizontal: 9, justifyContent: "center" } as const;
  const input = { height: 37, width: "100%", fontSize: 14.5, fontFamily: fonts.body, color: c.ink, outlineStyle: "none", padding: 0 } as object;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, backgroundColor: c.card, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", backgroundColor: c.soft }}>{cols.map(([k, l, n, al], i) => <View key={k} style={[cell, { height: 32 }, wide(n), i ? line : null]}><T size={12.5} weight="bold" color={c.muted2} style={{ textAlign: al }}>{l}</T></View>)}{plain ? null : <View style={[cell, { height: 32, width: slim ? 74 : 82 }, line]}><T size={12.5} weight="bold" color={c.muted2} style={{ textAlign: "right" }}>left</T></View>}{onOpen ? <View style={{ width: 34 }} /> : null}</View>
      {start && !plain && !most ? <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.div }}><View style={[cell, { flex: 1 }]}><T size={14.5} color={c.muted2}>carried over</T></View><View style={[cell, { width: slim ? 74 : 82 }, line]}><T size={14.5} weight="bold" lines={1} style={{ textAlign: "right" }}>{money(start)}</T></View>{onOpen ? <View style={{ width: 34 }} /> : null}</View> : null}
      {shown.map(({ r, left: after }) => (
        <View key={r.id} style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.div }}>
          {cols.map(([k, l, n, al], i) => { const on = edit?.id === r.id && edit.k === k, v = val(r, k); return (
            <Pressable key={k} accessibilityRole="button" accessibilityLabel={`${l}: ${v || "empty"}. Change`} disabled={on || r.status !== "recorded"} onPress={() => setEdit({ id: r.id, k, v })} style={(st) => [cell, wide(n), i ? line : null, on ? ({ boxShadow: `inset 0 0 0 2px ${c.ink}` } as object) : { backgroundColor: (st as { hovered?: boolean }).hovered ? c.soft : "transparent" }]}>
              {on ? <TextInput autoFocus value={edit!.v} onChangeText={(t) => setEdit({ ...edit!, v: t })} onBlur={() => { void save(); }} onSubmitEditing={() => { void save(); }} accessibilityLabel={l} style={[input, { textAlign: al }]} /> : <T size={14.5} asis lines={1} color={k === "category" || k === "on_date" ? c.muted2 : k === "in" || (slim && k === "out" && r.kind === "income") ? c.money : c.ink} style={{ textAlign: al }}>{v}</T>}
            </Pressable>); })}
          {plain ? null : <View style={[cell, { width: slim ? 74 : 82 }, line]}><T size={14.5} weight="bold" lines={1} color={after < 0 ? c.roseInk : c.ink} style={{ textAlign: "right" }}>{money(after)}</T></View>}{onOpen ? <Pressable accessibilityRole="button" accessibilityLabel={`More about ${r.note ?? r.category}`} onPress={() => onOpen(r)} style={({ pressed }) => ({ width: 34, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}><Icon name={r.receipt_path ? "image" : "chevron"} size={r.receipt_path ? 14 : 11} color={c.muted2} /></Pressable> : null}
        </View>))}
      <View {...({ onBlur: (e: { relatedTarget?: unknown; currentTarget: HTMLElement }) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void add(); } } as object)} style={{ flexDirection: "row", borderTopWidth: lines.length ? 1 : 0, borderTopColor: c.div }}>
        {cols.map(([k, l, n, al], i) => <View key={k} style={[cell, wide(n), i ? line : null]}><TextInput value={draft[k]} onChangeText={(t) => setDraft({ ...draft, [k]: t, ...(k === "in" && t ? { out: "" } : k === "out" && t ? { in: "" } : {}) })} onSubmitEditing={() => { void add(); }} placeholder={k === "on_date" ? "today" : k === "note" ? "add a line" : k === "category" ? "food" : slim ? "+20" : "0"} placeholderTextColor={c.ph} keyboardType={!slim && (k === "in" || k === "out") ? "decimal-pad" : "default"} accessibilityLabel={`New line, ${l}`} style={[input, { textAlign: al }]} /></View>)}
        {plain ? null : <View style={[cell, { width: slim ? 74 : 82 }, line]} />}{onOpen ? <View style={{ width: 34 }} /> : null}
      </View>
    </View>);
}
