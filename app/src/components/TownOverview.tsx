// Around town on one page (Dec 22): a short shelf of each part (places, things to do, deals, traditions) with
// "see all" on each, the way Airbnb, Yelp and the App Store lay out a browse page. Before, you landed on places and
// had to know to switch tabs to find the rest.
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import * as api from "@/lib/api";
import { publicUrl } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { coverOf } from "./Activities";
import { Icon, type IconName } from "./Icon";
import { T } from "./ui";

export type TownTab = "places" | "things" | "deals" | "traditions";
export function TownOverview({ places, things, deals, onSee }: { places: api.LocalPlace[]; things: api.Activity[]; deals: api.Deal[]; onSee: (t: TownTab) => void }) {
  const c = useColors();
  // classes at local studios, at a student price (featured ones first): its own shelf, at the top when there are any
  const classes = useQuery({ queryKey: ["classes"], queryFn: api.classesList, staleTime: 60_000 });
  const seen = new Set<string>();
  const topClasses = (classes.data ?? []).filter((s) => (seen.has(s.class_id) ? false : (seen.add(s.class_id), true))).slice(0, 8);
  const img = (p: string | null | undefined) => (p ? (/^https?:/.test(p) ? p : publicUrl("media", p)) : null);
  const topPlaces = [...places].sort((a, b) => Number(!!b.image_path) - Number(!!a.image_path) || (b.likes + b.went) - (a.likes + a.went)).slice(0, 8);
  const topThings = [...things].sort((a, b) => Number(!!coverOf(b)) - Number(!!coverOf(a)) || (b.up + b.went) - (a.up + a.went)).slice(0, 8);
  const head = (title: string, n: number, t: TownTab) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. See all`} onPress={() => onSee(t)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, opacity: pressed ? 0.6 : 1 })}>
      <T size={18} weight="display" style={{ flex: 1 }}>{title}</T>
      <T size={13} weight="bold" color={c.muted2} asis>{n > 0 ? `see all ${n}` : "see all"}</T>
      <Icon name="chevron" size={12} color={c.muted2} />
    </Pressable>
  );
  const tile = (key: string, pic: string | null, title: string, sub: string, icon: IconName, go: () => void, w = 150) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={title} onPress={go} style={({ pressed }) => ({ width: w, gap: 6, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ height: w * 0.72, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.wheatSoft, alignItems: "center", justifyContent: "center" }}>
        {pic ? <Image source={{ uri: pic }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <Icon name={icon} size={24} color={c.wheatInk} />}
      </View>
      <View style={{ gap: 1, paddingHorizontal: 2 }}>
        <T size={14} weight="bold" asis lines={1}>{title}</T>
        {sub ? <T size={12} color={c.muted2} asis lines={1}>{sub}</T> : null}
      </View>
    </Pressable>
  );
  const shelf = (kids: React.ReactNode) => <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 10 }}>{kids}</ScrollView>;
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 22, paddingTop: 4, paddingBottom: 130 }}>
      {topClasses.length ? (
        <View style={{ gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Classes. See all" onPress={() => router.push("/classes" as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, opacity: pressed ? 0.6 : 1 })}>
            <T size={18} weight="display" style={{ flex: 1 }}>classes</T>
            <T size={13} weight="bold" color={c.muted2}>see all</T>
            <Icon name="chevron" size={12} color={c.muted2} />
          </Pressable>
          {shelf(topClasses.map((s) => tile(s.session_id, img(s.cover_path), s.title, `${s.business} · ${api.usd(s.price_cents)}`, "compass", () => router.push("/classes" as never), 170)))}
        </View>
      ) : null}
      {topPlaces.length ? (
        <View style={{ gap: 10 }}>
          {head("places", places.length, "places")}
          {shelf(topPlaces.map((p) => tile(p.id, img((p as { cover?: api.Cover }).cover?.path ?? p.image_path), p.name, [p.area, p.likes ? `${p.likes} like it` : null].filter(Boolean).join(" · "), "pin", () => onSee("places"))))}
        </View>
      ) : null}
      {topThings.length ? (
        <View style={{ gap: 10 }}>
          {head("things to do", things.length, "things")}
          {shelf(topThings.map((a) => tile(a.id, coverOf(a) ?? null, a.label, a.place, "compass", () => router.push(`/thing/${a.id}` as never))))}
        </View>
      ) : null}
      {deals.length ? (
        <View style={{ gap: 10 }}>
          {head("student deals", deals.length, "deals")}
          {shelf(deals.slice(0, 8).map((d) => tile(d.id, img(d.image_path), d.title, d.business, "dollar", () => onSee("deals"), 190)))}
        </View>
      ) : null}
      <Pressable accessibilityRole="button" onPress={() => onSee("traditions")} style={({ pressed }) => ({ marginHorizontal: 14, padding: 14, borderRadius: rad.lg, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: pressed ? 0.8 : 1 })}>
        <View style={{ width: 40, height: 40, borderRadius: rad.md, backgroundColor: c.wheatSoft, alignItems: "center", justifyContent: "center" }}><Icon name="cap" size={18} color={c.wheatInk} /></View>
        <View style={{ flex: 1 }}><T size={15.5} weight="display">traditions</T><T size={12.5} color={c.muted2}>the things everyone here does once</T></View>
        <Icon name="chevron" size={13} color={c.muted} />
      </Pressable>
    </ScrollView>
  );
}
