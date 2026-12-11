import { pol } from "@/lib/frost";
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
                <Pressable onPress={go} style={{ flex: 1, height: 46, borderRadius: rad.md, ...pol(c, c.ink), alignItems: "center", justifyContent: "center" }}><T size={14.5} weight="bold" color={c.bg}>{f.go.startsWith("/org") ? "see the org" : f.go.startsWith("/event") ? "see the event" : "take a look"}</T></Pressable>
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
