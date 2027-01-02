import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Share, View } from "react-native";
import { PhotoHero } from "@/components/PhotoHero";
import { Icon } from "@/components/Icon";
import { Button, Card, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useClassBlocks } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { pickBox, useColors, rad } from "@/lib/theme";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const minLabel = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}${mm ? ":" + String(mm).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`; };
const STARTS = Array.from({ length: 29 }, (_, i) => 8 * 60 + i * 30);   // 8:00 am to 10:00 pm
const LENGTHS = [50, 80, 110, 170];

/** Your classes, so your week shows when you're busy and friends can see when you're free. */
export default function Schedule() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useClassBlocks();
  const [open, setOpen] = useState(false);
  // opened from "free times" on your profile: straight to sharing them
  const [freeOpen, setFreeOpen] = useState(useLocalSearchParams<{ share?: string }>().share === "1");
  const [freeDay, setFreeDay] = useState(0);
  const [title, setTitle] = useState("");
  const [busyKind, setBusyKind] = useState(false);
  const [where, setWhere] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState(10 * 60);
  const [len, setLen] = useState(80);
  const chats = useQuery({ queryKey: ["classChats"], queryFn: api.classChats });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["classBlocks"] }); qc.invalidateQueries({ queryKey: ["classChats"] }); };
  const add = async () => {
    try {
      await api.addClassBlock({ title: title.trim(), location: where.trim() || null, days: [...days].sort(), start_min: start, end_min: Math.min(1440, start + len), busy: busyKind });
      await refresh(); setOpen(false); setTitle(""); setWhere(""); setDays([]);
    } catch (e) { toast(friendlyError(e)); }
  };
  const chip = (on: boolean) => ({ minHeight: 40, paddingHorizontal: 12, borderRadius: rad.md, justifyContent: "center" as const, ...pickBox(c, on) });
  return (
    <Screen hero={<PhotoHero photo="ev/hack3.jpg" title="your classes" sub="add them once · friends see when you're free" />}>
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? <Empty title="no classes yet" /> : (q.data ?? []).map((b) => (
        <Card key={b.id}>
          <Row>
            <View style={{ flex: 1 }}>
              <T size={15} weight="black" asis>{b.title}</T>
              <T size={12.5} color={c.muted2} asis>{b.days.map((d) => DAYS[d]).join(" · ")} · {minLabel(b.start_min)} – {minLabel(b.end_min)}{b.location ? " · " + b.location : ""}</T>
            </View>
            <Pressable accessibilityLabel={`Remove ${b.title}`} hitSlop={10} onPress={async () => { try { await api.removeClassBlock(b.id); refresh(); } catch (e) { toast(friendlyError(e)); } }}><Icon name="trash" size={18} color={c.muted2} /></Pressable>
          </Row>
        </Card>
      ))}
      {/* a chat for each class, made of the students who added it. nobody official is in it */}
      {(chats.data ?? []).length ? (
        <Card style={{ gap: 10 }}>
          <View style={{ gap: 2 }}>
            <T size={15} weight="black">class chats</T>
            <T size={12.5} color={c.muted2}>students only, matched by class name. no professors, nothing official.</T>
          </View>
          {(chats.data ?? []).map((k) => (
            <Row key={k.key} gap={10}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={14.5} weight="bold" asis lines={1}>{k.title}</T>
                <T size={12.5} color={c.muted2}>{k.joined ? `${k.members} in the chat` : k.classmates ? `${k.classmates} ${k.classmates === 1 ? "other student has" : "other students have"} this class` : "you're the first with this class"}</T>
              </View>
              <Button small kind={k.joined ? "soft" : "ink"} label={k.joined ? "open" : k.thread_id ? "join" : "start it"} onPress={async () => {
                try { const t = k.joined && k.thread_id ? k.thread_id : await api.classChatJoin(k.title); chats.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); router.push(`/chat/${t}`); } catch (e) { toast(friendlyError(e)); }
              }} />
            </Row>
          ))}
        </Card>
      ) : null}
      {(q.data ?? []).length ? <Button icon="share" label="share when i'm free" onPress={() => setFreeOpen(true)} /> : null}
      <Sheet open={freeOpen} onClose={() => setFreeOpen(false)} title="share your openings" sub="sends the gaps between your classes and busy times, 8am to 10pm">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => { const d = new Date(Date.now() + i * 864e5); const on = freeDay === i; return <Pressable key={i} onPress={() => setFreeDay(i)} style={chip(on)}><T size={13} weight="bold" color={on ? c.ink : c.muted2}>{i === 0 ? "today" : i === 1 ? "tomorrow" : d.toLocaleDateString("en", { weekday: "short" }).toLowerCase()}</T></Pressable>; })}
        </View>
        {(() => {
          const d = new Date(Date.now() + freeDay * 864e5), dow = d.getDay();
          const busy = (q.data ?? []).filter((b) => b.days.includes(dow)).map((b) => [b.start_min, b.end_min] as [number, number]).sort((x, y) => x[0] - y[0]);
          const free: [number, number][] = []; let at = 8 * 60;
          for (const [s0, e0] of busy) { if (s0 - at >= 30) free.push([at, Math.min(s0, 22 * 60)]); at = Math.max(at, e0); }
          if (22 * 60 - at >= 30) free.push([at, 22 * 60]);
          const label = freeDay === 0 ? "today" : freeDay === 1 ? "tomorrow" : d.toLocaleDateString("en", { weekday: "long" }).toLowerCase();
          const text = free.length ? `i'm free ${label}: ${free.map(([a, b]) => `${minLabel(a)}–${minLabel(b)}`).join(", ")}` : `i'm booked solid ${label}`;
          return (
            <>
              <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.soft }}><T size={15} asis>{text}</T></View>
              <Button label="send it" onPress={() => { setFreeOpen(false); Share.share({ message: text }).catch(() => {}); }} />
            </>
          );
        })()}
      </Sheet>
      <Button kind="soft" icon="plus" label="add a class" onPress={() => { setBusyKind(false); setOpen(true); }} />
      <Button kind="outline" icon="clock" label="add a busy time" onPress={() => { setBusyKind(true); setTitle("busy"); setOpen(true); }} />
      <T size={12.5} color={c.muted2}>busy times work like classes: work shifts, practice, anything that repeats</T>
      <Sheet open={open} onClose={() => setOpen(false)} title="add a class">
        <Field value={title} onChangeText={setTitle} placeholder="e.g. Data Structures" autoCapitalize="words" maxLength={40} />
        <Field value={where} onChangeText={setWhere} placeholder="room · optional" maxLength={40} />
        <T size={13} weight="black" color={c.muted2}>days</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const on = days.includes(d);
            return <Pressable key={d} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setDays(on ? days.filter((x) => x !== d) : [...days, d])} style={chip(on)}><T size={13.5} weight="black" color={on ? c.ink : c.muted2}>{DAYS[d]}</T></Pressable>;
          })}
        </View>
        <T size={13} weight="black" color={c.muted2}>starts</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {STARTS.map((m) => <Pressable key={m} onPress={() => setStart(m)} style={chip(start === m)}><T size={13} weight="bold" color={start === m ? c.ink : c.muted2}>{minLabel(m)}</T></Pressable>)}
        </View>
        <T size={13} weight="black" color={c.muted2}>how long</T>
        <Row gap={6}>{LENGTHS.map((l) => <Pressable key={l} onPress={() => setLen(l)} style={[chip(len === l), { flex: 1, alignItems: "center" }]}><T size={13} weight="bold" color={len === l ? c.ink : c.muted2}>{l < 60 ? l + " min" : `${Math.floor(l / 60)}h ${l % 60 || ""}`.trim()}</T></Pressable>)}</Row>
        <Button label="add" disabled={!title.trim() || !days.length} onPress={add} />
      </Sheet>
    </Screen>
  );
}
