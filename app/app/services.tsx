import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { Icon } from "@/components/Icon";
import { publicUrl } from "@/lib/supabase";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, VerifiedBadge, useToast } from "@/components/ui";
import { useMe, useServices } from "@/hooks/data";
import { CatBanner, exitCats, goCat, nextCat, useCampusCats } from "@/components/CampusCats";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export const price = (cents: number) => (cents ? `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}` : "free");

/** Things students offer each other: tutoring, haircuts, photos. Pick a time to book. */
export default function Services() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const q = useServices();
  const [cat, setCat] = useState<api.ServiceCategory | "all">("all");
  const cats = useCampusCats();
  const now = Date.now();
  const list = (q.data ?? []).filter((s) => cat === "all" || s.category === cat);
  const { width } = useWindowDimensions();
  const cardW = (Math.min(width, 560) - 32 - 10) / 2;

  return (
    <Screen next={() => goCat(nextCat(cats, "services"), true)} onLeave={exitCats} hero={<CatBanner current="services" sub="tutoring, hair, photos and more, from students" onBack={exitCats}
        stats={[`${(q.data ?? []).length} offered`, ...(new Set((q.data ?? []).map((x) => x.category)).size > 1 ? [`${new Set((q.data ?? []).map((x) => x.category)).size} kinds`] : [])]}
        action={{ label: "offer one", onPress: () => router.push("/compose?kind=list&what=service" as never) }}
        tabs={{ options: [["all", "all"], ["tutoring", "tutoring"], ["hair", "hair"], ["photo", "photo"], ["other", "other"]] as [string, string][], value: ["all", "tutoring", "hair", "photo"].includes(cat) ? (cat as "all") : ("other" as "all") as string, onChange: (v) => setCat(v as api.ServiceCategory | "all") }} />}>
      {q.isLoading ? <Loading /> : !list.length ? <Empty title="nothing here yet" sub="be the first to offer something" /> : (
        // picture first, two to a row: their work (or them), the price on it, then who and when
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {list.map((s) => {
            const openSlots = (s.slots ?? []).filter((x) => !x.booked_by && new Date(x.starts_at).getTime() > now).length;
            const pic = publicUrl("media", s.photo_paths?.[0]) ?? publicUrl("avatars", s.provider?.avatar_path);
            return (
              <Pressable key={s.id} onPress={() => router.push(`/service/${s.id}`)} style={({ pressed }) => ({ width: cardW, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: pressed ? 0.92 : 1 })}>
                <View style={{ height: cardW * 0.85, backgroundColor: c.blue }}>
                  {pic ? <Image source={{ uri: pic }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} />
                    : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Icon name="tool" size={30} color={c.blueInk} /></View>}
                  <View style={{ position: "absolute", left: 8, bottom: 8, height: 26, paddingHorizontal: 9, borderRadius: rad.sm, justifyContent: "center", backgroundColor: "rgba(255,253,246,0.95)" }}><T size={13} weight="black" color={c.money}>{price(s.price_cents)}</T></View>
                  {openSlots ? <View style={{ position: "absolute", right: 8, top: 8, height: 22, paddingHorizontal: 8, borderRadius: 6, justifyContent: "center", backgroundColor: c.pink }}><T size={11.5} weight="black" color={c.pinkInk}>{openSlots} open</T></View> : null}
                </View>
                <View style={{ padding: 10, gap: 4 }}>
                  <T size={14.5} weight="black" asis lines={2} style={{ lineHeight: 18 }}>{s.title}</T>
                  <Row gap={5}>
                    <Avatar name={s.provider?.full_name ?? ""} path={s.provider?.avatar_path} id={s.provider?.id} size={20} />
                    <T size={12} color={c.muted2} asis lines={1} style={{ flexShrink: 1 }}>{s.provider?.id === me.data?.id ? "yours" : s.provider?.full_name}</T>
                    {s.provider?.verified ? <VerifiedBadge size={11} /> : null}
                  </Row>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
