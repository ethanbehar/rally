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
import { rad, useColors } from "@/lib/theme";
import { mediaUrl } from "./c/[handle]";

const H = 250;
export default function Talent() {
  const c = useColors();
  const { kind: start } = useLocalSearchParams<{ kind?: string }>();
  const [kind, setKind] = useState<api.CreatorKind | null>(api.TALENT_KINDS.some((k) => k[0] === start) ? (start as api.CreatorKind) : null);
  const q = useQuery({ queryKey: ["creators", null], queryFn: () => api.creatorsList(null), staleTime: 60_000 });
  const mine = useQuery({ queryKey: ["creatorMine"], queryFn: api.creatorMine, staleTime: 60_000 });
  const cats = useCampusCats();
  const all = (q.data ?? []).filter((p) => p.kind !== "tutor");
  const list = all.filter((p) => !kind || p.kind === kind);
  const pic = (path: string) => <Image source={{ uri: mediaUrl(path) }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} />;
  return (
    <Screen next={() => goCat(nextCat(cats, "talent"), true)} onLeave={exitCats} hero={<CatBanner current="talent" sub="students who DJ, shoot, design and make things" onBack={exitCats}
        stats={all.length ? [`${all.length} ${all.length === 1 ? "person" : "people"}`] : []}
        action={{ label: mine.data ? "my page" : "show my work", onPress: () => router.push("/creator" as never) }}
        tabs={{ options: [["all", "everyone"], ...api.TALENT_KINDS.map(([k, l]) => [k, k === "dj" ? "DJs" : k === "other" ? "other" : l + "s"] as [string, string])], value: kind ?? "all", onChange: (v) => setKind(v === "all" ? null : (v as api.CreatorKind)) }} />}>
      {q.isLoading ? <Loading /> : !list.length ? (
        <Empty title="nobody yet" action="show my work" onAction={() => router.push("/creator" as never)} says={["i'd dj. nobody asked.", "empty. i only know one song."]} />
      ) : list.map((p) => {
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
                <T size={13} asis lines={1} color={c.muted2}><T size={13} weight="bold" color={c.roseInk} asis>{api.creatorKindLabel(p.kind)}</T>{p.stars ? ` · ★ ${p.stars}` : ""}{p.price ? ` · ${p.price}` : ""}</T>
              </View>
              <Button small label="book" onPress={open} />
            </Row>
          </Pressable>
        );
      })}
    </Screen>
  );
}
