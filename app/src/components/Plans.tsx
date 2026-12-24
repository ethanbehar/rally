import { Panel, SoftField, Stepper, ValueRow } from "@/components/compose/kit";
import { showDone } from "@/components/DoneOverlay";
// Plans with friends: "heading to commons at 6, want to come?" You pick who to ask (each gets a notification that
// opens the plan), a few seats, and whoever's in shares a chat. A group chat can make what it agreed on a plan.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { polished, pol, polishedTone } from "@/lib/frost";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { TodayCard } from "@/components/TodayStrip";
import { Avatar, Button, Faces, Field, GroupAvatar, Row, SEARCH_BOX, Sheet, T, useToast } from "@/components/ui";
import { useCloseness, useFriends, useMe, useThreads } from "@/hooks/data";
import { found } from "@/lib/fold";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { patchCache } from "@/lib/queryClient";
import { tap } from "@/lib/haptics";
import { fonts, useColors, rad } from "@/lib/theme";

export const planWhen = (iso: string | null) => {
  if (!iso) return "no set time";
  const d = new Date(iso), now = new Date(), mins = Math.round((d.getTime() - now.getTime()) / 60000);
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(/\s*([ap]m)/, "$1").replace(":00", "");
  const date = () => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();
  if (mins < -180) return date();   // long past: the day it was, not "now"
  if (mins < -5) return "now";
  if (mins < 50) return mins <= 5 ? "now" : `in ${Math.round(mins / 5) * 5} min`;
  const sameDay = d.toDateString() === now.toDateString(), tmrw = d.toDateString() === new Date(now.getTime() + 86_400_000).toDateString();
  return sameDay ? (d.getHours() >= 17 ? `tonight ${time}` : `today ${time}`) : tmrw ? `tomorrow ${time}` : mins > 6 * 1440 ? `${date()} ${time}` : `${d.toLocaleDateString("en-US", { weekday: "short" }).toLowerCase()} ${time}`;
};
export const usePlans = () => useQuery({ queryKey: ["plans"], queryFn: api.plansMine, staleTime: 60_000, refetchInterval: 120_000 });

/** Quick times to pick from: soon, then the evening's hours, then tomorrow. */
function times(): { label: string; at: Date }[] {
  const now = new Date(), out: { label: string; at: Date }[] = [];
  out.push({ label: "in 15 min", at: new Date(now.getTime() + 15 * 60000) }, { label: "in 30 min", at: new Date(now.getTime() + 30 * 60000) }, { label: "in an hour", at: new Date(now.getTime() + 60 * 60000) });
  for (const h of [12, 17, 18, 19, 20, 21, 22]) { const d = new Date(now); d.setHours(h, 0, 0, 0); if (d.getTime() > now.getTime() + 70 * 60000) out.push({ label: planWhen(d.toISOString()), at: d }); }
  for (const h of [12, 18, 20]) { const d = new Date(now.getTime() + 86_400_000); d.setHours(h, 0, 0, 0); out.push({ label: planWhen(d.toISOString()), at: d }); }
  return out;
}

/** Reads a typed time: "7", "7pm", "7:30", "19:15", with "tomorrow" or a weekday in front if it isn't today. */
export function readWhen(text: string): Date | null {
  const t = text.trim().toLowerCase(); if (!t) return null;
  // "in 20", "in 20 min", "in an hour", "in 2 hours"
  const rel = t.match(/\bin (an|\d{1,3})\s*(m|min|mins|minutes|h|hr|hrs|hour|hours)?$/);
  if (rel) { const n = rel[1] === "an" ? 1 : Number(rel[1]); const hrs = rel[1] === "an" || (rel[2] ?? "").startsWith("h"); return new Date(Date.now() + n * (hrs ? 3600e3 : 60e3)); }
  const m = t.match(/(?:^|\s|@)(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?\s*$/); if (!m) return null;
  let h = parseInt(m[1], 10); const min = m[2] ? parseInt(m[2], 10) : 0; if (h > 23 || min > 59) return null;
  const ap = m[3]?.[0];
  if (ap === "p" && h < 12) h += 12; else if (ap === "a" && h === 12) h = 0; else if (!ap && h >= 1 && h <= 7) h += 12;   // "6" means this evening
  const d = new Date(); d.setHours(h, min, 0, 0);
  const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], wd = days.findIndex((x) => t.includes(x));
  if (t.includes("tomorrow") || t.includes("tmrw")) d.setDate(d.getDate() + 1);
  else if (wd >= 0) { let add = (wd - d.getDay() + 7) % 7; if (add === 0 && d.getTime() < Date.now()) add = 7; d.setDate(d.getDate() + add); }
  else if (d.getTime() < Date.now() - 5 * 60000) d.setDate(d.getDate() + 1);
  return d;
}

/** A stop's time ("9 pm", "11:30") on the plan's day, rolled to the next day if that's before the plan. */
function readWhenAfter(t: string, after: Date): Date | null {
  const m = t.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/);
  if (!m) return readWhen(t);
  let h = Number(m[1]); const min = Number(m[2] ?? 0);
  if (m[3]?.startsWith("p") && h < 12) h += 12;
  if (m[3]?.startsWith("a") && h === 12) h = 0;
  if (!m[3] && h < 12 && h + 12 > after.getHours()) h += 12;   // "9" after a 7pm dinner is 9 pm
  const d = new Date(after); d.setHours(h, min, 0, 0);
  if (d < after) d.setDate(d.getDate() + 1);
  return d;
}

/** Making one. A few of the people and group chats you talk to most are right there; everyone else is a search away.
 *  From a group chat, the chat's people are the ones asked and there's nobody to pick. */
export function PlanSheet({ open, onClose, fromChat, start }: { open: boolean; onClose: () => void; fromChat?: { id: string; name: string; count: number } | null; start?: { what?: string; place?: string } }) {
  const f = usePlanForm({ open, onDone: onClose, fromChat, start });
  return (
    <Sheet open={open} onClose={onClose} title={fromChat ? "make it a plan" : "make a plan"} sub={fromChat ? `everyone in ${fromChat.name} can say they're in` : "the friends you pick each get asked. it isn't posted anywhere"}>
      {f.body}
      <Button label={f.label} loading={f.busy} onPress={f.send} />
    </Sheet>
  );
}

/** The plan form itself (what, where, when, more stops, who, a limit), for the sheet and for the post menu's plan tab. */
export function usePlanForm({ open, onDone, fromChat, start, tab }: { /** inside the post menu: who-can-join is the pill at the top, so the chip at the bottom is left out */ tab?: boolean; open: boolean; onDone: () => void; fromChat?: { id: string; name: string; count: number } | null; start?: { what?: string; place?: string } }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const friends = useFriends();
  const threads = useThreads();
  const me = useMe();
  const close = useCloseness();
  const [what, setWhat] = useState("");
  const [place, setPlace] = useState("");
  const opts = useMemo(times, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [ti, setTi] = useState(-1);   // -1: no time (it can live in the title: "tacos friday 7")
  const [extra, setExtra] = useState<{ place?: boolean; time?: boolean }>({});
  const [own, setOwn] = useState<string | null>(null);   // a time typed in, when none of the quick ones fit
  const [limit, setLimit] = useState<number | null>(null);
  const [ask, setAsk] = useState<Record<string, boolean>>({});
  const [chat, setChat] = useState<{ id: string; name: string } | null>(null);   // ask a whole group chat
  const [find, setFind] = useState("");
  const [everyone, setEveryone] = useState(false);
  const [busy, setBusy] = useState(false);
  // more stops after the first (dinner, then the show, then dessert): what, where, and a time typed like the plan's
  const [stops, setStops] = useState<{ what: string; place: string; at: string }[]>([]);
  useEffect(() => { if (open) { setStops([]); setWhat(start?.what ?? ""); setPlace(start?.place ?? ""); setTi(-1); setExtra({}); setOwn(null); setLimit(null); setAsk({}); setChat(null); setFind(""); setEveryone(false); } }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const all = useMemo(() => ((friends.data ?? []) as any[]).slice().sort((a, b) => (close.get(b.id) ?? 0) - (close.get(a.id) ?? 0)), [friends.data, close]);
  const groups = useMemo(() => ((threads.data ?? []) as any[]).filter((t) => t.kind === "group" && !t.event_id && t.name).slice(0, 3), [threads.data]);
  const picked = Object.keys(ask).filter((k) => ask[k]);
  // what's on show: the five you're closest to and anyone already picked; typing looks through everyone
  const shown = find.trim() ? all.filter((f) => found(f.full_name, find)).slice(0, 8) : [...all.slice(0, 5), ...all.slice(5).filter((f) => ask[f.id])];
  const ownAt = own !== null ? readWhen(own) : null;
  // a time at the end of the title ("tacos friday 7") is the plan's time unless they picked one
  // × on the time it read from your words: leave that reading alone until the words change
  const [skipRead, setSkipRead] = useState<string | null>(null);
  const titleAt = own === null && ti < 0 && skipRead !== what && /\d/.test(what) ? readWhen(what) : null;
  const at = own !== null ? ownAt : ti >= 0 ? opts[ti].at : titleAt;
  const send = async () => {
    if (what.trim().length < 2) { toast("say what the plan is"); return; }
    if (own !== null && !at) { toast("that time didn't read. try 7:30 pm, or tomorrow 6"); return; }
    const target = fromChat ?? chat;
    if (!target && !everyone && !picked.length) { toast("pick who to ask"); return; }
    setBusy(true);
    try {
      const more = stops.filter((x) => x.what.trim().length >= 2);
      const moreAt = more.map((x) => (x.at.trim() ? readWhenAfter(x.at, at ?? new Date()) : null));
      if (moreAt.some((t, i) => more[i].at.trim() && !t)) { toast("a stop's time didn't read. try 9 pm"); setBusy(false); return; }
      const id = await api.planMake({ what: what.trim(), place: place.trim() || null, at: at ? at.toISOString() : null, seats: limit, ask: target ? [] : picked, everyone: target ? false : everyone, fromChat: target?.id ?? null });
      if (more.length) await api.planSetStops(id, more.map((x, i) => ({ what: x.what.trim(), place: x.place.trim() || null, at: moreAt[i] ? moreAt[i]!.toISOString() : null })));
      qc.invalidateQueries({ queryKey: ["plans"] }); qc.invalidateQueries({ queryKey: ["week"] });
      showDone({ title: "it's a plan", sub: target ? `everyone in ${target.name} can say they're in · it's on home and in your calendar` : `asked ${everyone && !picked.length ? "your friends" : picked.length === 1 ? "them" : picked.length + " people"} · you'll see who's in on home`, action: { label: "see it", onPress: () => router.push(`/plan/${id}` as never) } });
      onDone();   // straight back to what they were doing; the plan's on home and in the chat
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const chip = (on: boolean) => ({ height: 34, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center" as const, backgroundColor: on ? c.ink : c.div });
  const body = (
    <>
      <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="The plan" value={what} onChangeText={(v) => setWhat(v.slice(0, 80))} placeholder={tab ? "what's the plan?" : "tacos friday 7, gym in 20…"} placeholderTextColor={c.ph}
        style={{ minHeight: 46, paddingHorizontal: 12, paddingTop: 6, fontSize: 21, fontFamily: fonts.displayBold, color: c.ink, ...({ outlineStyle: "none" } as object) }} />
      {!tab && !titleAt && !what.trim() ? <T size={12.5} color={c.muted2} style={{ paddingHorizontal: 12, marginTop: -8 }}>put a time in, like “fri 7”, and we’ll set it</T> : null}
      {/* the time it caught, right under what you typed, so you know it got it. × drops it */}
      {titleAt ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Time set to ${planWhen(titleAt.toISOString())}. Remove`} onPress={() => setSkipRead(what)}
          style={{ alignSelf: "flex-start", marginLeft: 10, marginTop: -4, height: 32, paddingLeft: 11, paddingRight: 9, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: c.ink }}>
          <Icon name="clock" size={13} color={c.bg} />
          <T size={13.5} weight="semi" color={c.bg} asis>{planWhen(titleAt.toISOString())}{titleAt.toDateString() !== new Date().toDateString() ? ` · ${titleAt.toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase()}` : ""}</T>
          <Icon name="close" size={10} color={c.bg} stroke={2.8} />
        </Pressable>
      ) : null}
      {/* in the composer the optional parts are rows like the task and event tabs (name left, what it's set to right),
          not a strip of chips at the bottom (Dec 24) */}
      {tab ? (
        <View style={{ marginHorizontal: -4 }}>
          <ValueRow label="when" value={titleAt ? planWhen(titleAt.toISOString()) : ownAt ? planWhen(ownAt.toISOString()) : own === null && ti >= 0 && opts[ti] ? opts[ti].label : "add"} muted={!titleAt && !ownAt && !(own === null && ti >= 0)} open={!!extra.time} onPress={() => setExtra({ ...extra, time: !extra.time })} />
          {extra.time ? <Panel>
      {extra.time ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -14 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}>
          {opts.slice(0, 7).map((o, i) => <Pressable key={o.label + i} accessibilityState={{ selected: own === null && ti === i }} onPress={() => { setOwn(null); setTi(ti === i ? -1 : i); }} style={chip(own === null && ti === i)}><T size={13} weight="bold" color={own === null && ti === i ? c.bg : c.ink}>{o.label}</T></Pressable>)}
          <Pressable accessibilityState={{ selected: own !== null }} onPress={() => setOwn(own === null ? "" : null)} style={chip(own !== null)}><T size={13} weight="bold" color={own !== null ? c.bg : c.ink}>another time</T></Pressable>
        </ScrollView>
      ) : null}
      {own !== null ? (
        <View style={{ gap: 4 }}>
          <Field value={own} onChangeText={setOwn} placeholder="7:30 pm, tomorrow 6, sat 2" autoCapitalize="none" autoFocus />
          <T size={12.5} weight="bold" color={ownAt ? c.muted2 : c.ph} asis>{ownAt ? planWhen(ownAt.toISOString()) + (ownAt.toDateString() !== new Date().toDateString() ? ` · ${ownAt.toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase()}` : "") : own.trim() ? "can't read that yet" : "type a time"}</T>
        </View>
      ) : null}
          </Panel> : null}
          <ValueRow label="where" value={place.trim() || "add"} muted={!place.trim()} open={!!extra.place} onPress={() => setExtra({ ...extra, place: !extra.place })} />
          {extra.place ? <Panel><SoftField accessibilityLabel="Where" value={place} onChangeText={setPlace} placeholder="where, or where to meet" maxLength={80} autoFocus /></Panel> : null}
          <ValueRow label="spot limit" value={limit === null ? "none" : String(limit)} muted={limit === null} open={limit !== null} onPress={() => setLimit(limit === null ? 4 : null)} />
          {limit !== null ? <Panel><View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><T size={14} weight="bold">room for, counting you</T><Stepper label="spots" value={String(limit)} onMinus={() => setLimit(Math.max(2, limit - 1))} onPlus={() => setLimit(Math.min(50, limit + 1))} minusOff={limit <= 2} /></View></Panel> : null}
          {stops.length < 5 ? <ValueRow label="another stop" value="add" muted onPress={() => setStops([...stops, { what: "", place: "", at: "" }])} /> : null}
        </View>
      ) : null}
      {extra.place && !tab ? <Field value={place} onChangeText={setPlace} placeholder="where, or where to meet" maxLength={80} autoFocus /> : null}
      {extra.time && !tab ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -14 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}>
          {opts.slice(0, 7).map((o, i) => <Pressable key={o.label + i} accessibilityState={{ selected: own === null && ti === i }} onPress={() => { setOwn(null); setTi(ti === i ? -1 : i); }} style={chip(own === null && ti === i)}><T size={13} weight="bold" color={own === null && ti === i ? c.bg : c.ink}>{o.label}</T></Pressable>)}
          <Pressable accessibilityState={{ selected: own !== null }} onPress={() => setOwn(own === null ? "" : null)} style={chip(own !== null)}><T size={13} weight="bold" color={own !== null ? c.bg : c.ink}>another time</T></Pressable>
        </ScrollView>
      ) : null}
      {own !== null && !tab ? (
        <View style={{ gap: 4 }}>
          <Field value={own} onChangeText={setOwn} placeholder="7:30 pm, tomorrow 6, sat 2" autoCapitalize="none" autoFocus />
          <T size={12.5} weight="bold" color={ownAt ? c.muted2 : c.ph} asis>{ownAt ? planWhen(ownAt.toISOString()) + (ownAt.toDateString() !== new Date().toDateString() ? ` · ${ownAt.toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase()}` : "") : own.trim() ? "can't read that yet" : "type a time"}</T>
        </View>
      ) : null}
      {fromChat ? null : (
        <>
          {tab && !chat && !picked.length ? null : <T size={13} weight="bold" color={c.muted2} style={{ paddingTop: 4, paddingHorizontal: 4 }}>{tab ? "" : "who · "}{chat ? `everyone in ${chat.name}` : picked.length ? `${picked.length} picked` : "a group chat, or friends"}</T>}
          {/* one even grid: group chats first, then friends, then "more" to search everyone. picking a chat unpicks
              friends and the other way round */}
          {/* the same search box as everywhere else, always there (it was a dashed "more" circle that opened a field
              under the faces, Dec 20) */}
          {all.length > 3 ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, height: 46, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: c.soft }}>
              <Icon name="search" size={18} color={c.muted2} />
              <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search your friends" value={find.trimStart()} onChangeText={setFind} placeholder="search friends" placeholderTextColor={c.ph} autoCapitalize="none" autoCorrect={false} style={{ flex: 1, minWidth: 0, height: 44, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
              {find.trim() ? <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setFind("")}><Icon name="close" size={13} color={c.muted2} /></Pressable> : null}
            </View>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 12, paddingVertical: 4 }}>
            {(find.trim() ? [] : groups).map((g) => {
              const on = chat?.id === g.id;
              return (
                <Pressable key={g.id} accessibilityLabel={`Ask everyone in ${g.name}`} accessibilityState={{ selected: on }} onPress={() => { setChat(on ? null : { id: g.id, name: g.name }); setAsk({}); setEveryone(false); }} style={{ width: "25%", alignItems: "center", gap: 4 }}>
                  {/* the chat's own picture: its members' faces, the same as in the chats list */}
                  <View style={{ borderRadius: 29, borderWidth: 2, borderColor: on ? c.denim : "transparent" }}><GroupAvatar people={((g.members ?? []) as any[]).filter((m) => m.user?.id !== me.data?.id).map((m) => m.user)} size={54} /></View>
                  {on ? <View style={{ position: "absolute", top: 36, right: 12, width: 20, height: 20, borderRadius: 10, backgroundColor: c.denim, borderWidth: 2, borderColor: c.card, alignItems: "center", justifyContent: "center" }}><Icon name="check" size={10} color={c.bg} stroke={3} /></View> : null}
                  <T size={12} weight="bold" asis lines={1} center style={{ maxWidth: 76 }}>{g.name}</T>
                </Pressable>
              );
            })}
            {(find.trim() ? shown : [...all.slice(0, Math.max(3, 7 - groups.length)), ...all.slice(Math.max(3, 7 - groups.length)).filter((f) => ask[f.id])]).map((f) => {
              const on = !!ask[f.id];
              return (
                <Pressable key={f.id} accessibilityLabel={`Ask ${f.full_name}`} accessibilityState={{ selected: on }} onPress={() => { setAsk({ ...ask, [f.id]: !on }); setChat(null); }} style={{ width: "25%", alignItems: "center", gap: 4 }}>
                  <View style={{ borderRadius: 29, borderWidth: 2, borderColor: on ? c.ink : "transparent", padding: 0 }}><Avatar name={f.full_name} path={f.avatar_path} id={f.id} size={54} /></View>
                  {on ? <View style={{ position: "absolute", top: 36, right: 12, width: 20, height: 20, borderRadius: 10, backgroundColor: c.ink, borderWidth: 2, borderColor: c.card, alignItems: "center", justifyContent: "center" }}><Icon name="check" size={10} color={c.bg} stroke={3} /></View> : null}
                  <T size={12} weight="bold" asis lines={1} center style={{ maxWidth: 76 }}>{String(f.full_name).split(" ")[0]}</T>
                </Pressable>
              );
            })}
          </View>
          {!all.length ? <T size={13.5} color={c.muted2}>add some friends first, then you can ask them along.</T> : null}
        </>
      )}
      <>
      {/* more stops: one plan for the whole night, not a separate itinerary */}
      {stops.map((st, n) => (
        <View key={n} style={{ gap: 6, padding: 10, borderRadius: rad.md, backgroundColor: c.soft }}>
          <Row gap={8}><T size={12.5} weight="black" color={c.muted2} style={{ flex: 1 }}>then · stop {n + 2}</T><Pressable accessibilityLabel="Remove this stop" hitSlop={8} onPress={() => setStops(stops.filter((_, k) => k !== n))}><Icon name="close" size={14} color={c.muted2} /></Pressable></Row>
          <Field value={st.what} onChangeText={(v) => setStops(stops.map((x, k) => (k === n ? { ...x, what: v } : x)))} placeholder={n === 0 ? "the show" : "dessert"} maxLength={60} />
          <Row gap={6}>
            <View style={{ flex: 1.3 }}><Field value={st.place} onChangeText={(v) => setStops(stops.map((x, k) => (k === n ? { ...x, place: v } : x)))} placeholder="where (optional)" maxLength={80} /></View>
            <View style={{ flex: 1 }}><Field value={st.at} onChangeText={(v) => setStops(stops.map((x, k) => (k === n ? { ...x, at: v } : x)))} placeholder="9 pm" autoCapitalize="none" maxLength={20} /></View>
          </Row>
        </View>
      ))}
      </>
      {/* everything else is optional and one tap away */}
      {tab ? null : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingTop: 2 }}>
        {!extra.place ? <Pressable onPress={() => setExtra({ ...extra, place: true })} style={chip(false)}><T size={13.5} weight="semi">where</T></Pressable> : null}
        {!extra.time ? <Pressable onPress={() => setExtra({ ...extra, time: true })} style={chip(false)}><T size={13.5} weight="semi">time</T></Pressable> : null}
        {stops.length < 5 ? <Pressable onPress={() => setStops([...stops, { what: "", place: "", at: "" }])} style={chip(false)}><T size={13.5} weight="semi">another stop</T></Pressable> : null}
        {limit === null ? <Pressable onPress={() => setLimit(4)} style={chip(false)}><T size={13.5} weight="semi">spot limit</T></Pressable> : null}
        {fromChat || chat || tab ? null : <Pressable accessibilityRole="switch" accessibilityState={{ checked: everyone }} onPress={() => setEveryone(!everyone)} style={chip(everyone)}><T size={13} weight="bold" color={everyone ? c.bg : c.ink}>any friend can join</T></Pressable>}
      </View>}
      {limit === null || tab ? null : (
        <Row gap={10}>
          <View style={{ flex: 1 }}><T size={13} weight="bold" color={c.muted2}>room for, counting you</T></View>
          <Pressable accessibilityLabel="Fewer" hitSlop={6} onPress={() => setLimit(limit <= 2 ? null : limit - 1)} style={{ width: 34, height: 34, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><T size={18} weight="bold">−</T></Pressable>
          <T size={16} weight="black" style={{ width: 24, textAlign: "center" }}>{limit}</T>
          <Pressable accessibilityLabel="More" hitSlop={6} onPress={() => setLimit(Math.min(50, limit + 1))} style={{ width: 34, height: 34, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><T size={18} weight="bold">+</T></Pressable>
          <T size={12.5} weight="bold" color={c.muted2} onPress={() => setLimit(null)}>no limit</T>
        </Row>
      )}
    </>
  );
  const label = fromChat ? "make it a plan" : chat ? `ask ${chat.name}` : picked.length ? `ask ${picked.length === 1 ? "them" : "all " + picked.length}` : "make the plan";
  return { body, send, busy, label: tab && !fromChat && !chat && !picked.length ? "make plan" : label, ready: what.trim().length >= 2, everyone, setEveryone, chat };
}

/** Plans you've answered this session: they stay where they were on home (showing "you're in") instead of dropping out
 *  of the today strip the moment you answer one that's later in the week (Dec 12). */
export const justAnswered = new Set<string>();
/** Answering a plan, everywhere: your answer shows at once (the cache changes first), the server catches up, a refusal
 *  puts it back, and the toast says where it went. */
export async function answerPlan(qc: ReturnType<typeof useQueryClient>, p: api.Plan, yes: boolean, toast: (m: string) => void, myId?: string) {
  justAnswered.add(p.id); tap();
  const flip = (x: api.Plan): api.Plan => x.id !== p.id ? x : { ...x, me: yes ? "in" : "out", people: x.people.map((pp) => (pp.id === myId ? { ...pp, status: yes ? "in" : "out" } : pp)) } as api.Plan;
  const undo1 = patchCache<api.Plan[]>(["plans"], (ps) => ps.map(flip));
  const undo2 = patchCache<api.Plan>(["plan", p.id], (x) => flip(x));
  try {
    await api.planAnswer(p.id, yes);
    toast(yes ? `you're in · it's in your calendar${p.at ? ` for ${planWhen(p.at)}` : ""} · there's a chat for it` : "got it · they'll know you can't");
    qc.invalidateQueries({ queryKey: ["plans"] }); qc.invalidateQueries({ queryKey: ["week"] }); qc.invalidateQueries({ queryKey: ["threads"] }); qc.invalidateQueries({ queryKey: ["plan", p.id] });
  } catch (e) { undo1(); undo2(); justAnswered.delete(p.id); toast(friendlyError(e)); }
}

/** One plan as a card for home's "today" strip: who, what, when, and your answer in a tap. */
export function PlanCard({ p, style }: { p: api.Plan; style?: any }) {
  const toast = useToast();
  const qc = useQueryClient();
  const inn = p.people.filter((x) => x.status === "in");
  const meCard = useMe();
  const answer = (yes: boolean) => answerPlan(qc, p, yes, toast, meCard.data?.id);
  const open = p.me === "asked" || (!p.me && !p.mine);
  const c = useColors();
  return (
    <TodayCard style={style} label={`${p.host.full_name}: ${p.what}`} onPress={() => router.push(`/plan/${p.id}` as never)}
      // about the people (Dec 22): whoever made it is the picture, with the day on a small leaf at its corner, and the
      // faces of who's in sit under the words
      bare at={p.at} faces={{ names: inn.map((x) => x.full_name), paths: inn.map((x) => x.avatar_path) }}
      thumb={(
        <View>
          <Avatar name={p.host.full_name} path={p.host.avatar_path} id={p.host.id} size={42} />
          {p.at ? (
            <View style={{ position: "absolute", right: -7, bottom: -5, width: 22, borderRadius: 6, overflow: "hidden", backgroundColor: c.card, borderWidth: 1.5, borderColor: c.card, transform: [{ rotate: "-5deg" }], shadowColor: "#3A2A1C", shadowOpacity: 0.16, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }}>
              <View style={{ height: 6, backgroundColor: c.rose }} />
              <View style={{ height: 14, alignItems: "center", justifyContent: "center" }}><T size={10} weight="black" asis style={{ lineHeight: 12 }}>{new Date(p.at).getDate()}</T></View>
            </View>
          ) : null}
        </View>
      )}
      under={inn.length ? (
        <Row gap={6} style={{ marginTop: 5 }}>
          <Faces names={inn.slice(0, 5).map((x) => x.full_name)} paths={inn.slice(0, 5).map((x) => x.avatar_path)} size={20} />
          <T size={12} weight="bold" color={c.muted2} asis lines={1} style={{ flexShrink: 1 }}>{inn.length === 1 ? `${inn[0].full_name.split(" ")[0]} is in` : inn.length === 2 ? `${inn[0].full_name.split(" ")[0]} and ${inn[1].full_name.split(" ")[0]} are in` : `${inn[0].full_name.split(" ")[0]} and ${inn.length - 1} more are in`}</T>
        </Row>
      ) : undefined}
      kicker={p.mine ? "your plan" : p.me === "in" ? `you're in · ${p.host.full_name.split(" ")[0]}'s plan` : p.me === "out" ? "you said you can't" : `${p.host.full_name.split(" ")[0]} invited you · want in?`} title={p.what}
      sub={`${planWhen(p.at)}${p.place ? ` · ${p.place}` : ""}${p.stops?.length ? ` · then ${p.stops[0].what}${p.stops.length > 1 ? ` +${p.stops.length - 1}` : ""}` : ""}${p.seats ? ` · ${inn.length} of ${p.seats} in` : ""}`}
      actions={open ? [{ label: "can't", icon: "close", onPress: () => answer(false) }, { label: "i'm in", icon: "check", main: true, onPress: () => answer(true) }] : undefined} />
  );
}
