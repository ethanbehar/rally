// The two-week calendar on your profile and the day sheet it opens (the prototype's "you" calendar).
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/components/Icon";
import { Row, Sheet, T, useToast } from "@/components/ui";
import { useFeed } from "@/hooks/data";
import * as api from "@/lib/api";
import { clock } from "@/lib/format";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { dollars } from "@/lib/taskFlow";
import { useColors, rad, fx } from "@/lib/theme";

const DAY = 864e5;
const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
const TASK_WASH = ["#E6C570", "#CFA07A", "#5A3F33"] as const;
const EVENT_WASH = [fx.washSlate, fx.washSage, "#6E5A4C"] as const;
const minLabel = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}${mm ? ":" + String(mm).padStart(2, "0") : ""} ${h < 12 ? "am" : "pm"}`; };
const hour = (d: Date) => clock(d).replace(":00", "");
const sod = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

type Lookups = { today: Date; classesOn: (d: Date) => api.ClassBlock[]; itemsOn: (d: Date) => api.WeekItem[] };

/** A photo card for an event, or the warm wash for a paid task. */
function Tile({ w, height, big, onPress }: { w: api.WeekItem; height: number; big?: boolean; onPress?: () => void }) {
  const cover = w.kind === "task" ? null : publicUrl("media", w.cover);
  const t = new Date(w.at);
  const kicker = w.kind === "task" ? (w.pay ? `${dollars(w.pay)} task` : "task") : w.kind === "hosting" ? "hosting" : null;
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={{ height, borderRadius: big ? 18 : 12, overflow: "hidden", backgroundColor: fx.washSlate, shadowColor: fx.shadow, shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } }}>
      <LinearGradient colors={(w.kind === "task" ? TASK_WASH : EVENT_WASH) as unknown as [string, string, string]} style={FILL} />
      {cover ? <Image source={{ uri: cover }} style={FILL} contentFit="cover" /> : null}
      <LinearGradient colors={["rgba(30,20,15,0)", "rgba(30,20,15,0.78)"]} locations={[0.15, 1]} style={FILL} />
      <View style={{ position: "absolute", left: big ? 14 : 8, right: big ? 12 : 6, bottom: big ? 12 : 7, gap: 2 }}>
        {kicker ? <T size={big ? 11.5 : 10} weight="black" color={fx.cream} style={{ opacity: 0.92 }}>{kicker}</T> : null}
        <T size={big ? 20 : 13.5} weight="black" asis lines={3} color={fx.cream} style={{ lineHeight: big ? 24 : 16 }}>{w.title}</T>
        <T size={big ? 12.5 : 11} weight="bold" asis lines={1} color={fx.cream} style={{ opacity: 0.92 }}>{hour(t)}{w.where ? " · " + w.where : ""}</T>
      </View>
    </Pressable>
  );
}

/** Two weeks, each a row of seven day columns you swipe through three at a time. */
/** Settle a sideways row onto the nearest step a moment after it stops moving (what css scroll-snap did, without
 *  catching the page's vertical scroll). */
export function snapAfter(step: number, get: () => { scrollTo: (o: { x: number; animated?: boolean }) => void } | null | undefined) {
  let t: ReturnType<typeof setTimeout> | null = null;
  let settled = 0;
  return {
    scrollEventThrottle: 16,
    onScroll: (e: any) => {
      const n = e.nativeEvent, x = n.contentOffset.x as number;
      const max = Math.max(0, (n.contentSize?.width ?? 0) - (n.layoutMeasurement?.width ?? 0));
      if (t) clearTimeout(t);
      // an up-and-down swipe across the row nudges it sideways a hair, or bounces it at an end. snapping after that
      // would be a programmatic scroll, and on iphones that stops the page's own fling dead. only settle after a
      // real sideways move, and leave the bounce at either end to the browser
      if (x <= 0 || x >= max - 1 || Math.abs(x - settled) < step * 0.15 || Math.abs(x - Math.round(x / step) * step) < 8) return;
      t = setTimeout(() => {
        const to = Math.min(max, Math.round(x / step) * step);
        settled = to;
        if (Math.abs(to - x) > 1) get()?.scrollTo({ x: to, animated: true });
      }, 160);
    },
  };
}

export function WeekRows({ weekStart, offset, today, classesOn, itemsOn, onDay }: Lookups & { weekStart: Date; offset: number; onDay: (d: Date) => void }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const colW = Math.floor((Math.min(width, 520) - 28 - 12) / 3);
  const [at, setAt] = useState<Record<string, number>>({});
  const rows = useRef<Record<number, any>>({});
  // both weeks share one height (the taller one's), so the rows line up and don't jump as you page
  const [hs, setHs] = useState<Record<string, number>>({});
  const rowH = Math.max(150, hs[`${offset}`] ?? 0, hs[`${offset + 1}`] ?? 0);
  const lead = useRef<number | null>(null);
  const follow = (k: number, x: number) => {
    if (lead.current !== null && lead.current !== k) return;
    for (const other of [offset, offset + 1]) {
      if (other === k) continue;
      const r = rows.current[other]; if (!r) continue;
      const node = Platform.OS === "web" ? (r.getScrollableNode?.() as HTMLElement | undefined) : undefined;
      if (node) { if (Math.abs(node.scrollLeft - x) > 0.5) node.scrollLeft = x; } else r.scrollTo?.({ x, animated: false });
    }
  };
  return (
    <View style={{ gap: 10, marginHorizontal: -16 }}>
      {[0, 1].map((wk) => {
        const k = offset + wk;
        const mon = new Date(weekStart.getTime() + k * 7 * DAY);
        // both weeks open on the same days of the week (today's, in this week), so monday sits over monday
        const todayIdx = Math.round((today.getTime() - weekStart.getTime()) / DAY);
        const first = Math.max(0, Math.min(4, todayIdx));
        return (
          <View key={k} style={{ gap: 4 }}>
            <Row gap={8} style={{ paddingHorizontal: 16 }}><View style={{ flex: 1, height: 1, backgroundColor: c.div }} /><T size={11.5} weight="black" color={c.muted2}>{k === 0 ? "this week" : k === 1 ? "next week" : "week of " + mon.toLocaleDateString("en", { month: "short", day: "numeric" })}</T><View style={{ flex: 1, height: 1, backgroundColor: c.div }} /></Row>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={colW + 6} snapToAlignment="start" decelerationRate="fast" contentOffset={{ x: first * (colW + 6), y: 0 }}
              ref={(r) => { rows.current[k] = r as any; if (r && first && !(r as any).__placed) { (r as any).__placed = true; setTimeout(() => r.scrollTo({ x: first * (colW + 6), animated: false }), 0); } }}
              {...(Platform.OS === "web" ? (() => { const sn = snapAfter(colW + 6, () => rows.current[k]); return { ...sn, onScroll: (e: any) => { sn.onScroll(e); follow(k, e.nativeEvent.contentOffset.x); } }; })() : { onScroll: (e: any) => follow(k, e.nativeEvent.contentOffset.x), scrollEventThrottle: 16 })}
              // whichever row your finger is on leads; the other week slides along with it, so both weekends show together
              onTouchStart={() => { lead.current = k; }} {...({ onPointerDown: () => { lead.current = k; } } as object)}
              // no css scroll-snap here: on iphones a snapping row stops the page's own up-and-down fling dead
              // whenever a swipe crosses it. it settles onto a day once it stops moving instead
              style={Platform.OS === "web" ? ({ overscrollBehaviorX: "contain" } as object) : undefined}
              contentContainerStyle={{ gap: 6, paddingLeft: 12, paddingRight: 16, paddingTop: 2, paddingBottom: 6, alignItems: "stretch" }}>
              {[0, 1, 2, 3, 4, 5, 6].map((i) => {
                const d = sod(new Date(mon.getTime() + i * DAY + 36e5 * 3));
                const key = d.toDateString();
                const isToday = d.getTime() === today.getTime();
                const past = d.getTime() < today.getTime();
                const cls = classesOn(d);
                const list = itemsOn(d);
                const n = list.length ? (at[key] ?? 0) % list.length : 0;
                const inner = colW - 8;
                return (
                  <Pressable key={i} accessibilityLabel={`Open ${key}`} onPress={() => onDay(d)} onLayout={(e) => { const h = Math.ceil(e.nativeEvent.layout.height); if (h > (hs[`${k}`] ?? 0) && h !== rowH) setHs((x) => ({ ...x, [`${k}`]: Math.max(x[`${k}`] ?? 0, h) })); }} style={{ width: colW, minHeight: rowH, ...(Platform.OS === "web" ? ({ scrollSnapAlign: "start" } as object) : {}), gap: 6, paddingTop: 5, paddingHorizontal: 4, paddingBottom: 6, opacity: past ? 0.5 : 1,
                    // today: a soft raised patch behind the whole column, so your eye lands on now first
                    ...(isToday ? { borderRadius: 14, backgroundColor: c.card, shadowColor: fx.shadow, shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 2 } } : {}) }}>
                    {({ pressed }) => (<>
                    {/* the whole column is the button; only the date circle lights up */}
                    <View style={{ alignItems: "center", gap: 1 }}>
                      <T size={11} weight="black" color={isToday ? c.roseInk : c.muted2}>{d.toLocaleDateString("en", { weekday: "short" })}</T>
                      <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: pressed ? (isToday ? c.rose : c.press) : isToday ? c.pink : "transparent", alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 1.08 : 1 }] }}><T size={15} weight="black" style={{ lineHeight: 18 }}>{d.getDate()}</T></View>
                    </View>
                    {cls.map((b) => (
                      <View key={b.id} style={{ gap: 1, paddingTop: 5, paddingRight: 7, paddingBottom: 6, paddingLeft: 8, borderLeftWidth: 3, borderLeftColor: b.busy ? c.grey2 : c.blueInk, borderTopLeftRadius: 4, borderBottomLeftRadius: 4, borderTopRightRadius: rad.sm, borderBottomRightRadius: rad.sm, backgroundColor: b.busy ? c.grey3 : c.blueTint }}>
                        <Row gap={4}><Icon name={b.busy ? "clock" : "cap"} size={10} color={b.busy ? c.muted2 : c.blueInk} /><T size={10.5} weight="black" color={b.busy ? c.muted2 : c.blueInk} style={{ lineHeight: 13 }}>{minLabel(b.start_min)}</T></Row>
                        <T size={12} weight="bold" asis lines={2} style={{ lineHeight: 14.5 }}>{b.title}{b.busy && b.location ? " · " + b.location : ""}</T>
                      </View>
                    ))}
                    {list.length ? (
                      <View style={{ height: 132 }}>
                        {list.length > 1 ? <View style={{ position: "absolute", left: 9, top: 4, width: inner - 9, opacity: 0.9 }}><Tile w={list[(n + 1) % list.length]} height={124} /></View> : null}
                        <View style={{ width: list.length > 1 ? inner - 7 : inner }}><Tile w={list[n]} height={132} /></View>
                        {list.length > 1 ? (
                          <Pressable accessibilityLabel="Next thing that day" hitSlop={8} onPress={() => setAt({ ...at, [key]: n + 1 })} style={{ position: "absolute", top: 7, right: 14, height: 18, paddingHorizontal: 6, borderRadius: 9, backgroundColor: "rgba(30,20,15,0.42)", justifyContent: "center" }}>
                            <T size={10} weight="black" color={fx.cream} style={{ lineHeight: 12 }}>{n + 1}/{list.length}</T>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}
                    {/* an empty day is just a faint dot, the way the prototype marks it */}
                    {!list.length && !cls.length ? <View accessibilityLabel="Nothing on" style={{ alignSelf: "center", width: 4, height: 4, marginTop: 6, borderRadius: 2, backgroundColor: c.faint }} /> : null}
                    </>)}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        );
      })}
    </View>
  );
}

/** One day: the week strip, what you have on hour by hour, then what else is on at school. */
export function DaySheet({ day, setDay, today, classesOn, itemsOn }: Lookups & { day: Date | null; setDay: (d: Date | null) => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const feed = useFeed();
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  if (!day) return <Sheet open={false} onClose={() => setDay(null)}>{null}</Sheet>;
  const mon = sod(new Date(day.getTime() - ((day.getDay() + 6) % 7) * DAY + 36e5 * 3));
  const cls = classesOn(day);
  const list = itemsOn(day);
  const mine = new Set(list.map((w) => w.id));
  const campus = ((feed.data ?? []) as any[]).filter((i) => i.type === "event").map((i) => ({ ...i.event, mine: i.mine })).filter((e) => sod(new Date(e.starts_at)).getTime() === day.getTime() && !mine.has(e.id)).slice(0, 4);
  const go = (path: string) => { setDay(null); router.push(path as never); };
  const rows = [
    ...cls.map((b) => ({ key: "c" + b.id, min: b.start_min, time: minLabel(b.start_min), el: (
      <Row style={{ flex: 1, minHeight: 56, paddingVertical: 10, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, borderLeftWidth: 4, borderLeftColor: b.busy ? c.grey2 : c.blueInk }}>
        <View style={{ flex: 1 }}><T size={15} weight="black" asis>{b.title}</T><T size={12.5} color={c.muted2} asis>{b.location ?? `${minLabel(b.start_min)} – ${minLabel(b.end_min)}`}</T></View>
        <View style={{ paddingHorizontal: 8, height: 22, borderRadius: rad.sm, backgroundColor: b.busy ? c.grey3 : c.blueTint, justifyContent: "center" }}><T size={11} weight="black" color={b.busy ? c.muted2 : c.blueInk}>{b.busy ? "busy" : "class"}</T></View>
      </Row>) })),
    ...list.map((w) => { const t = new Date(w.at); return { key: w.key, min: t.getHours() * 60 + t.getMinutes(), time: hour(t), el: <View style={{ flex: 1 }}><Tile w={w} big height={206} onPress={() => go(w.kind === "task" ? `/task/${w.id}` : `/event/${w.id}`)} /></View> }; }),
  ].sort((x, y) => x.min - y.min);
  const blocks = cls.length;
  return (
    <Sheet open onClose={() => setDay(null)} title={day.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()}>
      <Row gap={0} style={{ paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: c.div, alignItems: "flex-end" }}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => {
          const d = sod(new Date(mon.getTime() + i * DAY + 36e5 * 3));
          const on = d.getTime() === day.getTime();
          const isToday = d.getTime() === today.getTime();
          const busy = classesOn(d).length + itemsOn(d).length > 0;
          return (
            <Pressable key={i} accessibilityLabel={d.toDateString()} onPress={() => setDay(d)} style={{ flex: 1, alignItems: "center", gap: 4 }}>
              <T size={10} weight="black" color={c.roseInk} style={{ height: 12, lineHeight: 12 }}>{d.getDate() === 1 ? d.toLocaleDateString("en", { month: "short" }) : ""}</T>
              <T size={11} weight="black" color={c.muted}>{d.toLocaleDateString("en", { weekday: "narrow" })}</T>
              <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: on ? c.ink : isToday ? c.pink : "transparent", alignItems: "center", justifyContent: "center" }}><T size={16} weight="black" color={on ? c.bg : isToday ? c.pinkInk : c.ink}>{d.getDate()}</T></View>
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: busy ? c.rose : "transparent" }} />
            </Pressable>
          );
        })}
      </Row>
      <Row style={{ justifyContent: "space-between", marginTop: 2 }}>
        <T size={12.5} weight="black" color={c.muted2} style={{ flex: 1 }}>{rows.length ? `${blocks ? `${blocks} ${blocks === 1 ? "block" : "blocks"} busy` : `${rows.length} ${rows.length === 1 ? "thing" : "things"} on`} · rest of the day is free` : "nothing on · the whole day is free"}</T>
        <Pressable onPress={() => go("/schedule")} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 30, paddingHorizontal: 11, borderRadius: rad.sm, backgroundColor: c.soft }}><Icon name="edit" size={12} color={c.ink} /><T size={12.5} weight="black">edit schedule</T></Pressable>
      </Row>
      {rows.map((r) => (
        <Row key={r.key} gap={8} style={{ alignItems: "flex-start" }}>
          <T size={12.5} weight="black" color={c.muted2} style={{ width: 50, paddingTop: 18 }}>{r.time}</T>
          {r.el}
        </Row>
      ))}
      <T size={14.5} weight="black" style={{ marginTop: 8 }}>{campus.length ? "also happening on campus" : "nothing else posted for this day yet"}</T>
      {campus.map((e: any) => {
        const cover = publicUrl("media", e.cover_path);
        const on = saved[e.id] ?? !!e.mine;
        return (
          <Pressable key={e.id} onPress={() => go(`/event/${e.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 5, opacity: pressed ? 0.7 : 1 })}>
            <View style={{ width: 54, height: 54, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.grey3 }}>{cover ? <Image source={{ uri: cover }} style={FILL} contentFit="cover" /> : <LinearGradient colors={EVENT_WASH as unknown as [string, string, string]} style={FILL} />}</View>
            <View style={{ flex: 1 }}><T size={15} weight="black" asis lines={1}>{e.title}</T><T size={13} color={c.muted2} asis lines={1}>{hour(new Date(e.starts_at))}{e.location_name ? " · " + e.location_name : ""}</T></View>
            <Pressable accessibilityLabel={on ? "Saved" : "Save to your calendar"} hitSlop={6} onPress={async () => {
              setSaved({ ...saved, [e.id]: !on });
              try { await api.rsvp(e.id, on ? "not_going" : "saved"); qc.invalidateQueries({ queryKey: ["myWeek"] }); toast(on ? "removed" : "saved to your calendar"); } catch (err) { setSaved({ ...saved, [e.id]: on }); toast(friendlyError(err)); }
            }} style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}><Icon name="save" size={14} color={on ? c.bg : c.ink} /></Pressable>
          </Pressable>
        );
      })}
      <Pressable onPress={() => go("/campus?seg=events")} style={{ height: 38, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><T size={13} weight="bold">everything on campus ›</T></Pressable>
    </Sheet>
  );
}
