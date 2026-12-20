import { pol } from "@/lib/frost";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { trackItem } from "@/lib/signals";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PostCard } from "@/components/FeedCards";
import { Comments } from "@/components/Comments";
import { Icon } from "@/components/Icon";
import { Loading, Screen, T } from "@/components/ui";
import { useMe } from "@/hooks/data";
import { publicUrl, supabase } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

// The feed opens a post's comments as a sheet (quick, you stay in the feed, the way Instagram does it). This page is
// where a post lands from outside the feed: a link, a notification, a share, or "open" in the hold menu. (Dec 20)
export default function PostScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  useEffect(() => { trackItem(`post:${id}`); }, [id]);   // what you open shapes your order and what trends
  const qc = useQueryClient();
  const q = useQuery({ initialData: () => ((qc.getQueryData<any[]>(["feed"]) ?? []).find((i) => i.type === "post" && i.post.id === id) as any)?.post, initialDataUpdatedAt: 0, queryKey: ["post", id], queryFn: async () => (await supabase.from("posts").select("*, author:profiles!posts_author_id_fkey(id, full_name, avatar_path), org:orgs(id, name, initials, logo_path, color, kind)").eq("id", id).single()).data });
  const [at, setAt] = useState<number | null>(null);
  const me = useMe();
  const mine = !!me.data && (q.data as any)?.author_id === me.data.id;
  const photos: string[] = (q.data as any)?.kind === "recap" ? ((q.data as any).image_paths ?? []) : [];
  return (
    <Screen title="" right={mine ? <Pressable accessibilityRole="button" accessibilityLabel="Edit" hitSlop={10} onPress={() => router.push({ pathname: "/edit", params: { kind: "post", id } } as never)}><T size={14} weight="bold">edit</T></Pressable> : undefined}>
      {q.data ? <PostCard post={q.data} here /> : <Loading />}
      {photos.length > 1 ? (
        <View style={{ gap: 6 }}>
          <T size={13} weight="black" color={c.muted2}>all {photos.length} photos</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
            {photos.map((ph, i) => (
              <Pressable key={ph} accessibilityLabel={`Photo ${i + 1}`} onPress={() => setAt(i)} style={{ width: "32.4%", aspectRatio: 1, borderRadius: rad.sm, overflow: "hidden", ...pol(c, c.soft)}}>
                <Image source={{ uri: publicUrl("media", ph)! }} style={{ flex: 1 }} contentFit="cover" />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      <Comments type="post" id={id} />
      <Modal visible={at !== null} animationType="fade" onRequestClose={() => setAt(null)}>
        <View style={{ flex: 1, backgroundColor: fx.night }}>
          {at !== null ? <Image source={{ uri: publicUrl("media", photos[at])! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="contain" /> : null}
          <View style={{ flex: 1, flexDirection: "row" }}>
            <Pressable accessibilityLabel="Previous photo" style={{ flex: 1 }} onPress={() => setAt((n) => (n === null ? n : Math.max(0, n - 1)))} />
            <Pressable accessibilityLabel="Next photo" style={{ flex: 1 }} onPress={() => setAt((n) => (n === null ? n : n + 1 >= photos.length ? null : n + 1))} />
          </View>
          <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 10, left: 14, right: 14, flexDirection: "row", alignItems: "center" }}>
            <T size={14} weight="black" color={fx.creamWarm} style={{ flex: 1 }}>{at !== null ? `${at + 1} of ${photos.length}` : ""}</T>
            <Pressable accessibilityLabel="Close" hitSlop={12} onPress={() => setAt(null)}><Icon name="close" size={24} color={fx.creamWarm} /></Pressable>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
