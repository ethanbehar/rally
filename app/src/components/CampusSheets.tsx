// Two sheets opened from the campus tab: "new this week" as cards you swipe through, and "hours on campus".
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, Share, View, useWindowDimensions } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon, type IconName } from "@/components/Icon";
import { Button, Field, Row, Sheet, T, useToast } from "@/components/ui";
import { useIsAdmin } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
const WASH: [string, string, string][] = [["#8E9AB8", "#8FA89A", "#B9A083"], ["#9CB7A6", "#A9A58F", "#C79A8F"], ["#A7A0C0", "#93AFB5", "#B9B38A"], ["#B79A8E", "#A3A79B", "#8FB0B5"]];
export type Fresh = { key: string; tag: string; title: string; go: string; photo?: string | null; sub?: string };

export function FreshSheet({ items, at, onClose }: { items: Fresh[]; at: number | null; onClose: () => void }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const w = Math.min(width, 520) - 32;
  return (
    <Sheet open={at !== null} onClose={onClose} title="new this week" sub={items.length > 1 ? "swipe" : undefined}>
      <ScrollView horizontal pagingEnabled={false} snapToInterval={w + 10} decelerationRate="fast" showsHorizontalScrollIndicator={false} contentOffset={{ x: (at ?? 0) * (w + 10), y: 0 }} contentContainerStyle={{ gap: 10 }}>
        {items.map((f, i) => {
          const go = () => { onClose(); router.push(f.go as never); };
          return (
            <View key={f.key} style={{ width: w, gap: 10 }}>
              <Pressable onPress={go} style={{ height: 340, borderRadius: 20, overflow: "hidden" }}>
                <LinearGradient colors={WASH[i % WASH.length]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={FILL} />
                {f.photo ? <Image source={{ uri: f.photo }} style={FILL} contentFit="cover" /> : null}
                <LinearGradient colors={["rgba(30,20,15,0)", "rgba(30,20,15,0.72)"]} locations={[0.35, 1]} style={FILL} />
                <View style={{ flex: 1, padding: 14, justifyContent: "space-between" }}>
                  <Row style={{ justifyContent: "space-between" }}>
                    <View style={{ paddingHorizontal: 9, height: 24, borderRadius: 7, backgroundColor: "rgba(255,253,246,0.9)", justifyContent: "center" }}><T size={12} weight="black" color="#4E4440">{f.tag}</T></View>
                    <View style={{ paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: "rgba(30,20,15,0.42)", justifyContent: "center" }}><T size={11} weight="black" color="#fffdf6">{i + 1}/{items.length}</T></View>
                  </Row>
                  <View style={{ gap: 2 }}>
                    <T size={26} weight="display" color="#fffdf6" asis lines={3} style={{ lineHeight: 29 }}>{f.title}</T>
                    {f.sub ? <T size={13.5} weight="bold" color="#fffdf6" asis lines={1} style={{ opacity: 0.92 }}>{f.sub}</T> : null}
                  </View>
                </View>
              </Pressable>
              <Row gap={8}>
                <Pressable onPress={go} style={{ flex: 1, height: 46, borderRadius: 12, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><T size={14.5} weight="bold" color={c.bg}>{f.go.startsWith("/org") ? "see the org" : f.go.startsWith("/event") ? "see the event" : "take a look"}</T></Pressable>
                <Pressable onPress={() => Share.share({ message: `${f.title} · https://${process.env.EXPO_PUBLIC_DOMAIN}${f.go}` }).catch(() => {})} style={{ flex: 1, height: 46, borderRadius: 12, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><T size={14.5} weight="bold">share</T></Pressable>
              </Row>
            </View>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

const lbl = (m: number) => { const x = m % 1440; const h = Math.floor(x / 60), mm = x % 60; return `${((h + 11) % 12) + 1}${mm ? ":" + String(mm).padStart(2, "0") : ""} ${h < 12 ? "am" : "pm"}`; };
const KINDS = ["food", "study", "gym", "other"] as const;
const ICON: Record<string, IconName> = { food: "smile", study: "cap", gym: "heart", other: "pin" };

/** Is this place open at `now`? Handles places that close after midnight. */
export function openState(h: api.CampusHours, now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  const today = h.days.includes(now.getDay()), yest = h.days.includes((now.getDay() + 6) % 7);
  if (today && m >= h.open_min && m < h.close_min) return { open: true, note: `till ${lbl(h.close_min)}` };
  if (yest && h.close_min > 1440 && m < h.close_min - 1440) return { open: true, note: `till ${lbl(h.close_min)}` };
  return { open: false, note: today && m < h.open_min ? `opens ${lbl(h.open_min)}` : "closed" };
}

export function HoursSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const admin = useIsAdmin();
  const q = useQuery({ queryKey: ["campusHours"], queryFn: api.campusHours });
  const [kind, setKind] = useState<"all" | api.CampusHours["kind"]>("all");
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: "", kind: "food" as api.CampusHours["kind"], open: "8", close: "22" });
  const all = (q.data ?? []).filter((h) => kind === "all" || h.kind === kind).map((h) => ({ h, s: openState(h) }));
  const openNow = all.filter((x) => x.s.open), shut = all.filter((x) => !x.s.open);
  const chip = (on: boolean) => ({ height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", justifyContent: "center" as const });
  const row = ({ h, s }: (typeof all)[number]) => (
    <Pressable key={h.id} disabled={!admin.data} onLongPress={() => Alert.alert("remove these hours?", h.name, [{ text: "cancel", style: "cancel" }, { text: "remove", style: "destructive", onPress: async () => { try { await api.removeCampusHours(h.id); qc.invalidateQueries({ queryKey: ["campusHours"] }); } catch (e) { toast(friendlyError(e)); } } }])} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, opacity: s.open ? 1 : 0.6 }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: s.open ? c.blueTint : c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={ICON[h.kind]} size={18} color={s.open ? c.blueInk : c.muted2} /></View>
      <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{h.name}</T><T size={12.5} color={c.muted2}>{lbl(h.open_min)} – {lbl(h.close_min)}</T></View>
      <T size={12.5} weight="bold" color={s.open ? c.blueInk : c.muted2}>{s.note}</T>
    </Pressable>
  );
  const num = (v: string, d: number) => { const n = parseFloat(v); return isNaN(n) ? d : Math.round(n * 60); };
  return (
    <Sheet open={open} onClose={onClose} title="hours on campus" sub={new Date().toLocaleDateString("en", { weekday: "long" }).toLowerCase() + " · right now"}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {(["all", "food", "study", "gym"] as const).map((k) => <Pressable key={k} accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)} style={chip(kind === k)}><T size={13} weight="bold" color={kind === k ? c.bg : c.ink}>{k}</T></Pressable>)}
      </ScrollView>
      {!all.length ? <T size={13.5} color={c.muted2} center style={{ paddingVertical: 22 }}>{q.isLoading ? "loading…" : "no hours have been added yet"}</T> : (
        <>
          {openNow.length ? <T size={13} weight="black" color={c.blueInk}>open now · {openNow.length}</T> : null}
          {openNow.map(row)}
          {shut.length ? <T size={13} weight="black" color={c.muted2}>closed · {shut.length}</T> : null}
          {shut.map(row)}
        </>
      )}
      {admin.data ? adding ? (
        <View style={{ gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
          <Field label="place" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder="e.g. Commons Dining Hall" autoCapitalize="words" maxLength={60} />
          <Row gap={6}>{KINDS.map((k) => <Pressable key={k} onPress={() => setF({ ...f, kind: k })} style={chip(f.kind === k)}><T size={13} weight="bold" color={f.kind === k ? c.bg : c.ink}>{k}</T></Pressable>)}</Row>
          <Row gap={8}>
            <View style={{ flex: 1 }}><Field label="opens (hour, 0–24)" value={f.open} onChangeText={(v) => setF({ ...f, open: v })} keyboardType="decimal-pad" maxLength={5} /></View>
            <View style={{ flex: 1 }}><Field label="closes (26 = 2 am)" value={f.close} onChangeText={(v) => setF({ ...f, close: v })} keyboardType="decimal-pad" maxLength={5} /></View>
          </Row>
          <Button label="add hours" disabled={f.name.trim().length < 2} onPress={async () => { try { await api.addCampusHours({ name: f.name.trim(), kind: f.kind, days: [0, 1, 2, 3, 4, 5, 6], open_min: Math.min(1439, num(f.open, 480)), close_min: Math.min(1800, Math.max(1, num(f.close, 1320))) }); qc.invalidateQueries({ queryKey: ["campusHours"] }); setAdding(false); setF({ ...f, name: "" }); toast("hours added"); } catch (e) { toast(friendlyError(e)); } }} />
        </View>
      ) : <Button kind="soft" icon="plus" label="add a place's hours" onPress={() => setAdding(true)} /> : null}
      {admin.data && all.length ? <T size={12} color={c.muted2} center>hold a place to remove it</T> : null}
    </Sheet>
  );
}
