import { Tag } from "@/components/Tag";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { Icon } from "@/components/Icon";
import { publicUrl } from "@/lib/supabase";
import { Avatar, Empty, Loading, Row, SEARCH_BOX, Screen, T, VerifiedBadge } from "@/components/ui";
import { finds } from "@/lib/format";
import { useMe, useServices } from "@/hooks/data";
import { CatBanner, exitCats, goCat, nextCat, useCampusCats } from "@/components/CampusCats";
import * as api from "@/lib/api";
import { fonts, useColors, rad } from "@/lib/theme";

export const price = (cents: number) => (cents ? `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}` : "free");

/** Things students offer each other: tutoring, haircuts, photos. Pick a time to book. */
export default function Services() {
  const c = useColors();
  const me = useMe();
  const q = useServices();
  const [cat, setCat] = useState<api.ServiceCategory | "all">("all");
  const cats = useCampusCats();
  const now = Date.now();
  // how people look for a service (Dec 22): they type what they need ("haircut", "calc", a friend's name), then
  // care about either when they can get it or what it costs
  const [find, setFind] = useState("");
  const [order, setOrder] = useState<"soon" | "price">("soon");
  const nextOpen = (s: api.Service) => Math.min(...(s.slots ?? []).filter((x) => !x.booked_by && new Date(x.starts_at).getTime() > now).map((x) => new Date(x.starts_at).getTime()), Infinity);
  const list = (q.data ?? []).filter((s) => cat === "all" || s.category === cat)
    .filter((s) => finds(find, s.title, s.description, s.category, s.location_name, s.provider?.full_name, ...((s.tags as string[] | null | undefined) ?? [])))
    .sort((a, b) => (order === "price" ? a.price_cents - b.price_cents : nextOpen(a) - nextOpen(b)));
  // people who take bookings by date (DJs, photographers, tutors) are found here too (Dec 22): one page for anyone
  // you can book. a service kind shows the people who do that kind of work
  const { cat: startCat } = useLocalSearchParams<{ cat?: string }>();
  useEffect(() => { if (startCat && (api.SERVICE_CATEGORIES as readonly string[]).includes(startCat)) setCat(startCat as api.ServiceCategory); }, [startCat]);
  const people_ = useQuery({ queryKey: ["creators", null], queryFn: () => api.creatorsList(null), staleTime: 60_000 });
  const KIND_OF: Record<string, api.CreatorKind[]> = { tutoring: ["tutor"], photo: ["photographer", "videographer"], music: ["dj"], other: ["other"] };
  const people = (people_.data ?? []).filter((p) => cat === "all" || (KIND_OF[cat] ?? []).includes(p.kind))
    .filter((p) => finds(find, p.full_name, api.creatorKindLabel(p.kind), p.kind, p.area, p.price));
  const { width } = useWindowDimensions();
  const cardW = (Math.min(width, 560) - 32 - 10) / 2;

  return (
    <Screen next={() => goCat(nextCat(cats, "services"), true)} onLeave={exitCats} hero={<CatBanner current="services" sub="tutors, haircuts, photos, DJs and more, from students" onBack={exitCats}
        stats={[`${(q.data ?? []).length + (people_.data ?? []).length} offered`, ...(new Set((q.data ?? []).map((x) => x.category)).size > 1 ? [`${new Set((q.data ?? []).map((x) => x.category)).size} kinds`] : [])]}
        action={{ label: "offer one", onPress: () => router.push("/compose?kind=list&what=service" as never) }}
        tabs={{ options: [["all", "all"], ...api.SERVICE_CATEGORIES.map((k) => [k, k] as [string, string])], value: cat as string, onChange: (v) => setCat(v as api.ServiceCategory | "all") }} />}>
      <View style={[SEARCH_BOX, { backgroundColor: c.glassBar }]}>
        <Icon name="search" size={18} color={c.muted2} />
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search services" value={find} onChangeText={setFind} placeholder="what do you need? · haircut, calc, photos" placeholderTextColor={c.ph} returnKeyType="search" style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        {find ? <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setFind("")}><Icon name="close" size={15} color={c.muted2} /></Pressable> : null}
      </View>
      <Row gap={6}>
        {([["soon", "soonest opening"], ["price", "lowest price"]] as ["soon" | "price", string][]).map(([k, l]) => (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: order === k }} onPress={() => setOrder(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: order === k ? c.ink : "transparent", borderWidth: 1, borderColor: order === k ? c.ink : c.div }}><T size={12.5} weight="bold" color={order === k ? c.bg : c.ink}>{l}</T></Pressable>
        ))}
      </Row>
      {people.length ? (
        <View style={{ gap: 8 }}>
          <Row gap={8}>
            <T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>book by date</T>
            <T size={13} weight="bold" color={c.roseInk} onPress={() => router.push("/creator" as never)}>i take bookings</T>
          </Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
            {people.map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.full_name}, ${api.creatorKindLabel(p.kind)}`} onPress={() => router.push(`/c/${p.handle}` as never)} style={({ pressed }) => ({ width: 132, gap: 6, opacity: pressed ? 0.8 : 1 })}>
                <View style={{ height: 150, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.wheatSoft, alignItems: "center", justifyContent: "center" }}>
                  {p.cover ? <Image source={{ uri: /^https?:/.test(p.cover) ? p.cover : publicUrl("media", p.cover)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <Avatar name={p.full_name} path={p.avatar_path} size={64} />}
                </View>
                <View style={{ gap: 1, paddingHorizontal: 2 }}>
                  <T size={14.5} weight="bold" asis lines={1}>{p.full_name}</T>
                  <T size={12.5} weight="bold" color={c.roseInk} asis lines={1}>{api.creatorKindLabel(p.kind)}{p.stars ? ` · ★ ${p.stars}` : ""}</T>
                  {p.price ? <T size={12.5} color={c.muted2} asis lines={1}>{p.price}</T> : null}
                </View>
              </Pressable>
            ))}
          </ScrollView>
          {list.length ? <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>book a time</T> : null}
        </View>
      ) : null}
      {q.isLoading ? <Loading /> : !list.length ? (people.length ? null : find.trim() ? <Empty title={`nothing for "${find.trim()}"`} sub="try another word, or offer it yourself" /> : <Empty title="nothing here yet" sub="be the first to offer something" />) : (
        // picture first, two to a row: their work (or them), the price on it, then who and when
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {list.map((s) => {
            const openSlots = (s.slots ?? []).filter((x) => !x.booked_by && new Date(x.starts_at).getTime() > now).length;
            const pic = publicUrl("media", s.photo_paths?.[0]) ?? publicUrl("avatars", s.provider?.avatar_path);
            return (
              <Pressable key={s.id} onPress={() => router.push(`/service/${s.id}`)} style={({ pressed }) => ({ width: cardW, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: pressed ? 0.8 : 1 })}>
                <View style={{ height: cardW * 0.85, backgroundColor: c.blue }}>
                  {pic ? <Image source={{ uri: pic }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} />
                    : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Icon name="tool" size={30} color={c.blueInk} /></View>}
                  <Tag bg={"rgba(255,253,246,0.95)"} fg={c.money} style={{ position: "absolute", left: 8, bottom: 8 }}>{price(s.price_cents)}</Tag>
                  {openSlots ? <Tag tone="matters" style={{ position: "absolute", right: 8, top: 8 }}>{openSlots} open</Tag> : null}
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
