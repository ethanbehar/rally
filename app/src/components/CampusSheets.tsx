// Two sheets opened from the campus tab: "new this week" as cards you swipe through, and "hours on campus".
import { shareUrl } from "@/lib/shareUrl";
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
import { useColors, rad, fx } from "@/lib/theme";
import { hoursAlert } from "@/lib/holidays";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
const WASH: [string, string, string][] = [[fx.washSlate, fx.washSage, fx.washTan], [fx.washMint, fx.washStone, fx.washClay], [fx.washLav, fx.washMist, fx.washOlive], ["#B79A8E", "#A3A79B", fx.washTeal]];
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
              <Pressable onPress={go} style={{ height: 340, borderRadius: rad.xl, overflow: "hidden" }}>
                <LinearGradient colors={WASH[i % WASH.length]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={FILL} />
                {f.photo ? <Image source={{ uri: f.photo }} style={FILL} contentFit="cover" /> : null}
                <LinearGradient colors={["rgba(30,20,15,0)", "rgba(30,20,15,0.72)"]} locations={[0.35, 1]} style={FILL} />
                <View style={{ flex: 1, padding: 14, justifyContent: "space-between" }}>
                  <Row style={{ justifyContent: "space-between" }}>
                    <View style={{ paddingHorizontal: 9, height: 24, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.9)", justifyContent: "center" }}><T size={12} weight="black" color={fx.ink}>{f.tag}</T></View>
                    <View style={{ paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: "rgba(30,20,15,0.42)", justifyContent: "center" }}><T size={11} weight="black" color={fx.cream}>{i + 1}/{items.length}</T></View>
                  </Row>
                  <View style={{ gap: 2 }}>
                    <T size={26} weight="display" color={fx.cream} asis lines={3} style={{ lineHeight: 29 }}>{f.title}</T>
                    {f.sub ? <T size={13.5} weight="bold" color={fx.cream} asis lines={1} style={{ opacity: 0.92 }}>{f.sub}</T> : null}
                  </View>
                </View>
              </Pressable>
              <Row gap={8}>
                <Pressable onPress={go} style={{ flex: 1, height: 46, borderRadius: rad.md, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><T size={14.5} weight="bold" color={c.bg}>{f.go.startsWith("/org") ? "see the org" : f.go.startsWith("/event") ? "see the event" : "take a look"}</T></Pressable>
                <Pressable onPress={() => shareUrl(`https://${process.env.EXPO_PUBLIC_DOMAIN}${f.go}`).catch(() => {})} style={{ flex: 1, height: 46, borderRadius: rad.md, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><T size={14.5} weight="bold">share</T></Pressable>
              </Row>
            </View>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

const lbl = (m: number) => { const x = m % 1440; const h = Math.floor(x / 60), mm = x % 60; return `${((h + 11) % 12) + 1}${mm ? ":" + String(mm).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`; };
const KINDS = ["food", "study", "gym", "services", "shops", "other"] as const;
const ICON: Record<string, IconName> = { food: "smile", study: "cap", gym: "heart", services: "tool", shops: "box", other: "pin" };
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export function openState(h: api.CampusHours, now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  const today = h.days.includes(now.getDay()), yest = h.days.includes((now.getDay() + 6) % 7);
  if (today && m >= h.open_min && m < h.close_min) return { open: true, note: `till ${lbl(h.close_min)}` };
  if (yest && h.close_min > 1440 && m < h.close_min - 1440) return { open: true, note: `till ${lbl(h.close_min)}` };
  return { open: false, note: today && m < h.open_min ? `opens ${lbl(h.open_min)}` : "closed" };
}

type Place = { name: string; kind: api.CampusHours["kind"]; building: string | null; note: string | null; rows: api.CampusHours[] };
/** Is this place open now, and when does that change? A place can have different hours on different days. */
function placeState(p: Place, now = new Date()) {
  for (const r of p.rows) { const s = openState(r, now); if (s.open) {
    const left = (r.close_min >= now.getHours() * 60 + now.getMinutes() ? r.close_min : r.close_min - 1440) - (now.getHours() * 60 + now.getMinutes());
    return { open: true, soon: left <= 45, note: left <= 45 ? `closes in ${left} min` : `open till ${lbl(r.close_min)}` };
  } }
  const m = now.getHours() * 60 + now.getMinutes();
  const later = p.rows.filter((r) => r.days.includes(now.getDay()) && r.open_min > m).sort((a, b) => a.open_min - b.open_min)[0];
  if (later) return { open: false, soon: later.open_min - m <= 45, note: `opens ${lbl(later.open_min)}` };
  for (let k = 1; k <= 6; k++) {
    const d = (now.getDay() + k) % 7;
    const r = p.rows.filter((x) => x.days.includes(d)).sort((a, b) => a.open_min - b.open_min)[0];
    if (r) return { open: false, soon: false, note: `opens ${k === 1 ? "tomorrow" : DAYS[d]} ${lbl(r.open_min)}` };
  }
  return { open: false, soon: false, note: "closed" };
}
/** The week for one place, with days that share hours folded together: "mon–thu 8 am – 2 am". */
function week(p: Place) {
  const out: { days: string; hours: string; today: boolean }[] = [];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const per = order.map((d) => { const r = p.rows.find((x) => x.days.includes(d)); return { d, h: r ? `${lbl(r.open_min)} – ${lbl(r.close_min)}` : "closed" }; });
  for (let i = 0; i < per.length; ) {
    let j = i; while (j + 1 < per.length && per[j + 1].h === per[i].h) j++;
    const today = per.slice(i, j + 1).some((x) => x.d === new Date().getDay());
    out.push({ days: i === j ? DAYS[per[i].d] : `${DAYS[per[i].d]}–${DAYS[per[j].d]}`, hours: per[i].h, today });
    i = j + 1;
  }
  return out;
}

export function HoursSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const admin = useIsAdmin();
  const q = useQuery({ queryKey: ["campusHours"], queryFn: api.campusHours, enabled: open });
  const [kind, setKind] = useState<"all" | api.CampusHours["kind"]>("all");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: "", kind: "food" as api.CampusHours["kind"], open: "8", close: "22" });
  const alert = hoursAlert();
  const places = new Map<string, Place>();
  for (const h of q.data ?? []) { const p = places.get(h.name) ?? { name: h.name, kind: h.kind, building: h.building ?? null, note: h.note ?? null, rows: [] }; p.rows.push(h); p.note = p.note ?? h.note ?? null; places.set(h.name, p); }
  const kinds = KINDS.filter((k) => [...places.values()].some((p) => p.kind === k));
  const all = [...places.values()].filter((p) => kind === "all" || p.kind === kind).map((p) => ({ p, s: placeState(p) })).filter((x) => !onlyOpen || x.s.open);
  const openNow = all.filter((x) => x.s.open), shut = all.filter((x) => !x.s.open);
  const chip = (on: boolean) => ({ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", justifyContent: "center" as const });
  const row = ({ p, s }: (typeof all)[number]) => (
    <Pressable key={p.name} onPress={() => setOpenRow(openRow === p.name ? null : p.name)}
      onLongPress={admin.data ? () => Alert.alert("remove these hours?", p.name, [{ text: "cancel", style: "cancel" }, { text: "remove", style: "destructive", onPress: async () => { try { for (const r of p.rows) await api.removeCampusHours(r.id); qc.invalidateQueries({ queryKey: ["campusHours"] }); } catch (e) { toast(friendlyError(e)); } } }]) : undefined}
      style={{ gap: 8, paddingVertical: 8 }}>
      <Row gap={12}>
        <View style={{ width: 40, height: 40, borderRadius: rad.md, backgroundColor: s.open ? c.blueTint : c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={ICON[p.kind] ?? "pin"} size={18} color={s.open ? c.blueInk : c.muted2} /></View>
        <View style={{ flex: 1, opacity: s.open ? 1 : 0.7 }}>
          <T size={15} weight="bold" asis lines={1}>{p.name}</T>
          <T size={12.5} color={c.muted2} asis lines={1}>{[p.building && p.building !== p.name ? p.building : null, p.note].filter(Boolean).join(" · ") || p.kind}</T>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: s.open ? (s.soon ? fx.gold : fx.green) : c.faint }} />
            <T size={12.5} weight="bold" color={s.open ? (s.soon ? "#9A6A12" : c.blueInk) : c.muted2}>{s.open ? "open" : "closed"}</T>
          </View>
          <T size={11.5} color={c.muted2}>{s.note}</T>
        </View>
      </Row>
      {openRow === p.name ? (
        <View style={{ marginLeft: 52, padding: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 4 }}>
          {week(p).map((w) => (
            <Row key={w.days}><T size={13} weight={w.today ? "black" : "semi"} style={{ width: 80 }}>{w.days}</T><T size={13} weight={w.today ? "black" : "regular"} color={w.hours === "closed" ? c.muted2 : c.ink}>{w.hours}</T></Row>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
  const num = (v: string, d: number) => { const n = parseFloat(v); return isNaN(n) ? d : Math.round(n * 60); };
  return (
    <Sheet open={open} onClose={onClose} title="hours on campus" sub={new Date().toLocaleDateString("en", { weekday: "long" }).toLowerCase() + " · " + (openNow.length ? `${openNow.length} open right now` : "right now")}>
      {alert ? (
        <View style={{ flexDirection: "row", gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: c.butter }}>
          <Icon name="bell" size={16} color={c.butterInk} />
          <View style={{ flex: 1, gap: 2 }}>
            <T size={14} weight="black" color={c.butterInk}>{alert.now ? alert.title : `${alert.title} is coming up`} · hours may change</T>
            <T size={12.5} color={c.butterInk}>{alert.body}</T>
          </View>
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        <Pressable accessibilityState={{ selected: onlyOpen }} onPress={() => setOnlyOpen(!onlyOpen)} style={[chip(onlyOpen), { flexDirection: "row", alignItems: "center", gap: 5 }]}><View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: fx.green }} /><T size={13} weight="bold" color={onlyOpen ? c.bg : c.ink}>open now</T></Pressable>
        {(["all", ...kinds] as const).map((k) => <Pressable key={k} accessibilityState={{ selected: kind === k }} onPress={() => setKind(k as never)} style={chip(kind === k)}><T size={13} weight="bold" color={kind === k ? c.bg : c.ink}>{k}</T></Pressable>)}
      </ScrollView>
      {!all.length ? <T size={13.5} color={c.muted2} center style={{ paddingVertical: 22 }}>{q.isLoading ? "loading…" : onlyOpen ? "nothing in this list is open right now" : "no hours have been added yet"}</T> : (
        <>
          {openNow.length ? <T size={13} weight="black" color={c.blueInk}>open now · {openNow.length}</T> : null}
          {openNow.map(row)}
          {shut.length ? <T size={13} weight="black" color={c.muted2}>closed · {shut.length}</T> : null}
          {shut.map(row)}
        </>
      )}
      <T size={12} color={c.muted2} center>tap a place for the week. these are typical hours, so check before a long trip</T>
      {admin.data ? adding ? (
        <View style={{ gap: 10, padding: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
          <Field label="place" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder="e.g. Commons Dining Hall" autoCapitalize="words" maxLength={60} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{KINDS.map((k) => <Pressable key={k} onPress={() => setF({ ...f, kind: k })} style={chip(f.kind === k)}><T size={13} weight="bold" color={f.kind === k ? c.bg : c.ink}>{k}</T></Pressable>)}</View>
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
