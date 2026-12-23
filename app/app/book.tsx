// "book someone": the people at your school who take bookings, by type. Clubs planning formals and events are the
// main people hiring. Cards are light on purpose: a photo, a name, a type and a price range.
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Avatar, Empty, Loading, Screen, T } from "@/components/ui";
import * as api from "@/lib/api";
import { rad, useColors } from "@/lib/theme";
import { mediaUrl } from "./c/[handle]";

export default function BookSomeone() {
  const c = useColors();
  const { kind: start } = useLocalSearchParams<{ kind?: string }>();
  const [kind, setKind] = useState<api.CreatorKind | null>((start as api.CreatorKind) ?? null);
  const q = useQuery({ queryKey: ["creators", kind], queryFn: () => api.creatorsList(kind), staleTime: 60_000 });
  const mine = useQuery({ queryKey: ["creatorMine"], queryFn: api.creatorMine, staleTime: 60_000 });
  return (
    <Screen title="book someone" right={<T size={14} weight="bold" color={c.roseInk} onPress={() => router.push("/creator" as never)}>{mine.data ? "my page" : "i take bookings"}</T>}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
        {([[null, "everyone"], ...api.CREATOR_KINDS.map(([k, l]) => [k, k === "dj" ? "DJs" : l + "s"])] as [api.CreatorKind | null, string][]).map(([k, label]) => (
          <Pressable key={label} accessibilityRole="radio" accessibilityState={{ checked: kind === k }} onPress={() => setKind(k)}
            style={{ height: 36, paddingHorizontal: 14, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: kind === k ? c.ink : c.soft }}>
            <T size={14} weight="bold" color={kind === k ? c.bg : c.ink} asis>{label === "others" ? "other" : label}</T>
          </Pressable>
        ))}
      </ScrollView>
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? (
        <Empty title="nobody yet" action="i take bookings" onAction={() => router.push("/creator" as never)} says={["i'd dj. nobody asked.", "empty. i only know one song."]} />
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {(q.data ?? []).map((p) => (
            <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.full_name}, ${api.creatorKindLabel(p.kind)}`} onPress={() => router.push(`/c/${p.handle}` as never)}
              style={({ pressed }) => ({ width: "48.5%", flexGrow: 1, maxWidth: "49%", gap: 6, opacity: pressed ? 0.8 : 1 })}>
              <View style={{ aspectRatio: 0.9, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.wheatSoft, alignItems: "center", justifyContent: "center" }}>
                {p.cover ? <Image source={{ uri: mediaUrl(p.cover) }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <Avatar name={p.full_name} path={p.avatar_path} size={72} />}
              </View>
              <View style={{ gap: 1, paddingHorizontal: 2 }}>
                <T size={15} weight="bold" asis lines={1}>{p.full_name}</T>
                <T size={12.5} weight="bold" color={c.roseInk} asis lines={1}>{api.creatorKindLabel(p.kind)}{p.stars ? ` · ★ ${p.stars}` : ""}</T>
                {p.price ? <T size={13} color={c.muted2} asis lines={1}>{p.price}</T> : null}
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}
