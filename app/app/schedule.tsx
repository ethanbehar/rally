import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Card, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useClassBlocks } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const minLabel = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}${mm ? ":" + String(mm).padStart(2, "0") : ""} ${h < 12 ? "am" : "pm"}`; };
const STARTS = Array.from({ length: 29 }, (_, i) => 8 * 60 + i * 30);   // 8:00 am to 10:00 pm
const LENGTHS = [50, 80, 110, 170];

/** Your classes, so your week shows when you're busy and friends can see when you're free. */
export default function Schedule() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useClassBlocks();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [where, setWhere] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState(10 * 60);
  const [len, setLen] = useState(80);
  const refresh = () => qc.invalidateQueries({ queryKey: ["classBlocks"] });
  const add = async () => {
    try {
      await api.addClassBlock({ title: title.trim(), location: where.trim() || null, days: [...days].sort(), start_min: start, end_min: Math.min(1440, start + len) });
      await refresh(); setOpen(false); setTitle(""); setWhere(""); setDays([]);
    } catch (e) { toast(friendlyError(e)); }
  };
  const chip = (on: boolean) => ({ minHeight: 40, paddingHorizontal: 12, borderRadius: 12, justifyContent: "center" as const, backgroundColor: on ? c.ink : c.soft });
  return (
    <Screen title="your classes">
      <T size={14} color={c.muted2}>add your classes once · they repeat every week on your profile, and friends can see when you're free</T>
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
      <Button kind="soft" icon="plus" label="add a class" onPress={() => setOpen(true)} />
      <Button kind="outline" icon="clock" label="add a busy time" onPress={() => { setTitle("busy"); setOpen(true); }} />
      <T size={12.5} color={c.muted2}>busy times work like classes: work shifts, practice, anything that repeats</T>
      <Sheet open={open} onClose={() => setOpen(false)} title="add a class">
        <Field value={title} onChangeText={setTitle} placeholder="e.g. Data Structures" autoCapitalize="words" maxLength={40} />
        <Field value={where} onChangeText={setWhere} placeholder="room · optional" maxLength={40} />
        <T size={13} weight="black" color={c.muted2}>days</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => {
            const on = days.includes(d);
            return <Pressable key={d} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setDays(on ? days.filter((x) => x !== d) : [...days, d])} style={chip(on)}><T size={13.5} weight="black" color={on ? c.bg : c.ink}>{DAYS[d]}</T></Pressable>;
          })}
        </View>
        <T size={13} weight="black" color={c.muted2}>starts</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {STARTS.map((m) => <Pressable key={m} onPress={() => setStart(m)} style={chip(start === m)}><T size={13} weight="bold" color={start === m ? c.bg : c.ink}>{minLabel(m)}</T></Pressable>)}
        </View>
        <T size={13} weight="black" color={c.muted2}>how long</T>
        <Row gap={6}>{LENGTHS.map((l) => <Pressable key={l} onPress={() => setLen(l)} style={[chip(len === l), { flex: 1, alignItems: "center" }]}><T size={13} weight="bold" color={len === l ? c.bg : c.ink}>{l < 60 ? l + " min" : `${Math.floor(l / 60)}h ${l % 60 || ""}`.trim()}</T></Pressable>)}</Row>
        <Button label="add" disabled={!title.trim() || !days.length} onPress={add} />
      </Sheet>
    </Screen>
  );
}
