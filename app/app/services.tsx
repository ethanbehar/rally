import { CAMPUS_COL, CampusMenu, Deck } from "@/components/CampusFrame";
import { HELP, isHelp } from "@/lib/bookKinds";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { Icon } from "@/components/Icon";
import { publicUrl } from "@/lib/supabase";
import { Avatar, Empty, Loading, Row, SEARCH_BOX, Screen, T } from "@/components/ui";
import { finds } from "@/lib/format";
import { useMe, useServices } from "@/hooks/data";
import { CatBanner, exitCats, goCat, nextCat, useCampusCats } from "@/components/CampusCats";
import * as api from "@/lib/api";
import { pickBox, fonts, useColors, rad } from "@/lib/theme";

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
  const mine_ = (q.data ?? []).filter((s) => s.category !== "photo" && s.category !== "music");
  const list = mine_.filter((s) => cat === "all" || s.category === cat)
    .filter((s) => finds(find, s.title, s.description, s.category, s.location_name, s.provider?.full_name, ...((s.tags as string[] | null | undefined) ?? [])))
    .sort((a, b) => (order === "price" ? a.price_cents - b.price_cents : nextOpen(a) - nextOpen(b)));
  // people who take bookings by date (DJs, photographers, tutors) are found here too (Dec 22): one page for anyone
  // you can book. a service kind shows the people who do that kind of work
  const { cat: startCat } = useLocalSearchParams<{ cat?: string }>();
  useEffect(() => { if (startCat && (api.SERVICE_CATEGORIES as readonly string[]).includes(startCat)) setCat(startCat as api.ServiceCategory); }, [startCat]);
  const people_ = useQuery({ queryKey: ["creators", null], queryFn: () => api.creatorsList(null), staleTime: 60_000 });
  // tutors take bookings by date too; they sit here with the everyday help. the makers (DJs, photographers…) are on /talent
  const people = (people_.data ?? []).filter((p) => isHelp(p.kind) && (cat === "all" || cat === HELP[p.kind]))
    .filter((p) => finds(find, p.full_name, api.creatorKindLabel(p.kind), HELP[p.kind], p.proof, p.price));

  return (
    <Screen width={CAMPUS_COL} beside={<CampusMenu current="services" />} next={() => goCat(nextCat(cats, "services"), true)} onLeave={exitCats} hero={<CatBanner current="services" sub="tutoring, haircuts, tech, moving and more, from students" onBack={exitCats}
        stats={[`${mine_.length + (people_.data ?? []).filter((p) => isHelp(p.kind)).length} offered`, ...(new Set(mine_.map((x) => x.category)).size > 1 ? [`${new Set(mine_.map((x) => x.category)).size} kinds`] : [])]}
        action={{ label: "offer a service", onPress: () => router.push("/compose?kind=list&what=service" as never) }}
        tabs={{ options: [["all", "all"], ...api.SERVICE_CATEGORIES.filter((k) => k !== "photo" && k !== "music").map((k) => [k, k] as [string, string])], value: cat as string, onChange: (v) => setCat(v as api.ServiceCategory | "all") }} />}>
      <View style={[SEARCH_BOX, { backgroundColor: c.glassBar }]}>
        <Icon name="search" size={18} color={c.muted2} />
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search services" value={find} onChangeText={setFind} placeholder="what do you need? · haircut, calc, moving" placeholderTextColor={c.ph} returnKeyType="search" style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        {find ? <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setFind("")}><Icon name="close" size={15} color={c.muted2} /></Pressable> : null}
      </View>
      <Row gap={6}>
        {([["soon", "soonest opening"], ["price", "lowest price"]] as ["soon" | "price", string][]).map(([k, l]) => (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: order === k }} onPress={() => setOrder(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", ...pickBox(c, order === k) }}><T size={12.5} weight="bold" color={order === k ? c.ink : c.muted2}>{l}</T></Pressable>
        ))}
      </Row>
      {q.isLoading ? <Loading /> : !list.length && !people.length ? (find.trim() ? <Empty title={`nothing for "${find.trim()}"`} sub="try another word, or offer it yourself" /> : <Empty title="nothing here yet" sub="be the first to offer something" />) : (
        // a fast list: what it is, who does it, when they're next free, what it costs
        <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
          {people.map((p, i) => (
            <Pressable key={p.id} accessibilityRole="button" onPress={() => router.push(`/c/${p.handle}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.8 : 1 })}>
              <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15.5} weight="bold" asis lines={1}>{p.full_name}</T>
                <T size={13} color={c.muted2} asis lines={1}>{api.creatorKindLabel(p.kind)}{p.stars ? ` · ★ ${p.stars}` : ""} · {p.proof || "pick a date"}</T>
              </View>
              {p.price ? <T size={13.5} weight="black" asis style={{ maxWidth: 120 }} lines={1}>{p.price.split(" /")[0]}</T> : null}
            </Pressable>
          ))}
          {list.map((s, i) => {
            const next = nextOpen(s);
            const pic = publicUrl("media", s.photo_paths?.[0]);
            return (
              <Pressable key={s.id} accessibilityRole="button" onPress={() => router.push(`/service/${s.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderTopWidth: i || people.length ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.8 : 1 })}>
                {pic ? <Image source={{ uri: pic }} style={{ width: 44, height: 44, borderRadius: rad.md }} contentFit="cover" /> : <Avatar name={s.provider?.full_name ?? ""} path={s.provider?.avatar_path} id={s.provider?.id} size={44} />}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15.5} weight="bold" asis lines={1}>{s.title}</T>
                  <T size={13} color={c.muted2} asis lines={1}>{s.provider?.id === me.data?.id ? "yours" : s.provider?.full_name}{Number.isFinite(next) ? ` · next ${new Date(next).toLocaleDateString("en", { weekday: "short" }).toLowerCase()} ${new Date(next).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", "").replace(" ", "")}` : ""}</T>
                </View>
                <T size={15} weight="black" color={c.money}>{price(s.price_cents)}</T>
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
