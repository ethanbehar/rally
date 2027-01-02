import { CAMPUS_COL, CampusMenu, Deck } from "@/components/CampusFrame";
import { isHelp, MAKER_KINDS, shows } from "@/lib/bookKinds";
// "talent": the students who make things — DJs, photographers, videographers, designers, artists — shown by their
// work. People browse this just to see what's being made on campus, so it's picture first: big cards of real work,
// then a name, a kind and a way to book. Everyday help (tutoring, haircuts, moving) is a separate, compact list.
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar, Button, Empty, Loading, Row, Screen, T } from "@/components/ui";
import { CatBanner, exitCats, goCat, nextCat, useCampusCats } from "@/components/CampusCats";
import * as api from "@/lib/api";
import { useServices } from "@/hooks/data";
import { publicUrl } from "@/lib/supabase";
import { price } from "./services";
import { rad, useColors } from "@/lib/theme";
import { mediaUrl } from "@/components/BookingPage";

const H = 250;
export default function Talent() {
  const c = useColors();
  const { kind: start } = useLocalSearchParams<{ kind?: string }>();
  const [kind, setKind] = useState<api.CreatorKind | null>(MAKER_KINDS.some((k) => k[0] === start) ? (start as api.CreatorKind) : null);
  const q = useQuery({ queryKey: ["creators", null], queryFn: () => api.creatorsList(null), staleTime: 60_000 });
  const mine = useQuery({ queryKey: ["creatorMine"], queryFn: api.creatorMine, staleTime: 60_000 });
  const cats = useCampusCats();
  const all = (q.data ?? []).filter((p) => !isHelp(p.kind));
  const list = all.filter((p) => !kind || p.kind === kind);
  // photo and music work offered by the hour, from people who haven't made a page yet: it belongs here, not in help
  const sv = useServices();
  const has = new Set(all.map((p) => p.id));
  const CAT: Record<string, string[]> = { photographer: ["photo"], videographer: ["photo"], dj: ["music"] };
  const slots = (sv.data ?? []).filter((s) => (s.category === "photo" || s.category === "music") && !(s.provider?.id && has.has(s.provider.id)) && (!kind || (CAT[kind] ?? []).includes(s.category)));
  const pic = (path: string) => <Image source={{ uri: mediaUrl(path) }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} />;
  return (
    <Screen width={CAMPUS_COL} beside={<CampusMenu current="talent" />} next={() => goCat(nextCat(cats, "talent"), true)} onLeave={exitCats} hero={<CatBanner current="talent" sub="students who DJ, shoot, design and make things" onBack={exitCats}
        stats={all.length ? [`${all.length} ${all.length === 1 ? "person" : "people"}`] : []}
        action={{ label: mine.data ? "my page" : "make my page", onPress: () => router.push("/creator" as never) }}
        tabs={{ options: [["all", "everyone"], ...MAKER_KINDS.map(([k, l]) => [k, k === "dj" ? "DJs" : k === "other" ? "other" : l + "s"] as [string, string])], value: kind ?? "all", onChange: (v) => setKind(v === "all" ? null : (v as api.CreatorKind)) }} />}>
      {q.isLoading ? <Loading /> : !list.length && !slots.length ? (
        <Empty title="nobody yet" action="make my page" onAction={() => router.push("/creator" as never)} says={["i'd dj. nobody asked.", "empty. i only know one song."]} />
      ) : <Deck min={320}>{list.map((p) => {
        const work = (p.work?.length ? p.work : p.cover ? [p.cover] : []).slice(0, 3);
        const open = () => router.push(`/c/${p.handle}` as never);
        return (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.full_name}, ${api.creatorKindLabel(p.kind)}`} onPress={open}
            style={({ pressed }) => ({ borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: pressed ? 0.9 : 1 })}>
            {/* their work: one big piece, with two more beside it when they have them */}
            <View style={{ height: H, flexDirection: "row", gap: 2, backgroundColor: c.wheatSoft }}>
              {!work.length ? <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Avatar name={p.full_name} path={p.avatar_path} size={84} /></View> : (
                <>
                  <View style={{ flex: 2 }}>{pic(work[0])}</View>
                  {work.length > 1 ? <View style={{ flex: 1, gap: 2 }}>{work.slice(1).map((w) => <View key={w} style={{ flex: 1 }}>{pic(w)}</View>)}</View> : null}
                </>
              )}
            </View>
            <Row gap={10} style={{ padding: 12 }}>
              <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={38} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={16.5} weight="black" asis lines={1}>{p.full_name}</T>
                <T size={13} asis lines={1} color={c.muted2}><T size={13} weight="bold" color={c.roseInk} asis>{api.creatorKindLabel(p.kind)}</T>{p.stars ? ` · ★ ${p.stars}` : ""}{p.price && !shows(p.kind) ? ` · ${p.price}` : ""}</T>
                {p.proof ? <T size={13} weight="bold" asis lines={1}>{p.proof}</T> : null}
              </View>
              <Button small kind="soft" label="see page" onPress={open} />
            </Row>
          </Pressable>
        );
      })}</Deck>}
      {slots.length ? (
        <View style={{ gap: 8 }}>
          <T size={13} weight="black" color={c.muted2}>by the hour</T>
          <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
            {slots.map((s, i) => {
              const img = publicUrl("media", s.photo_paths?.[0]);
              return (
                <Pressable key={s.id} accessibilityRole="button" onPress={() => router.push(`/service/${s.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.8 : 1 })}>
                  {img ? <Image source={{ uri: img }} style={{ width: 52, height: 52, borderRadius: rad.md }} contentFit="cover" /> : <Avatar name={s.provider?.full_name ?? ""} path={s.provider?.avatar_path} id={s.provider?.id} size={52} />}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={15.5} weight="bold" asis lines={1}>{s.title}</T>
                    <T size={13} color={c.muted2} asis lines={1}>{s.provider?.full_name}</T>
                  </View>
                  <T size={15} weight="black" color={c.money}>{price(s.price_cents)}</T>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
