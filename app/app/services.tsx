import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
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

  return (
    <Screen next={() => goCat(nextCat(cats, "services"), true)} onLeave={exitCats} hero={<CatBanner current="services" sub="tutoring, hair, photos and more, from students" onBack={exitCats}
        stats={[`${(q.data ?? []).length} offered`, ...(new Set((q.data ?? []).map((x) => x.category)).size > 1 ? [`${new Set((q.data ?? []).map((x) => x.category)).size} kinds`] : [])]}
        action={{ label: "offer one", onPress: () => router.push("/compose?kind=list&what=service" as never) }}
        tabs={{ options: [["all", "all"], ["tutoring", "tutoring"], ["hair", "hair"], ["photo", "photo"], ["other", "other"]] as [string, string][], value: ["all", "tutoring", "hair", "photo"].includes(cat) ? (cat as "all") : ("other" as "all") as string, onChange: (v) => setCat(v as api.ServiceCategory | "all") }} />}>
            {q.isLoading ? <Loading /> : !list.length ? <Empty title="nothing here yet" sub="be the first to offer something" /> : list.map((s) => {
        const openSlots = (s.slots ?? []).filter((x) => !x.booked_by && new Date(x.starts_at).getTime() > now).length;
        return (
          <Pressable key={s.id} onPress={() => router.push(`/service/${s.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, backgroundColor: c.card }}>
            <Avatar name={s.provider?.full_name ?? ""} path={s.provider?.avatar_path} id={s.provider?.id} size={44} />
            <View style={{ flex: 1 }}>
              <T size={15} weight="black" asis lines={1}>{s.title}</T>
              <Row gap={4}><T size={12.5} color={c.muted2} asis lines={1}>{s.provider?.id === me.data?.id ? "yours" : s.provider?.full_name}</T>{s.provider?.verified ? <VerifiedBadge size={12} /> : null}</Row>
              <T size={12.5} color={c.muted2}>{s.duration_min ? `${s.duration_min} min · ` : ""}{openSlots ? `${openSlots} ${openSlots === 1 ? "opening" : "openings"}` : "no openings right now"}</T>
            </View>
            <T size={15} weight="black" color={c.money}>{price(s.price_cents)}</T>
          </Pressable>
        );
      })}
    </Screen>
  );
}
