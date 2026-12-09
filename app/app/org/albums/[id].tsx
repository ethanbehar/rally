import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Pressable, View, useWindowDimensions } from "react-native";
import { AlbumCover } from "@/components/Albums";
import { frost } from "@/lib/frost";
import { Empty, Loading, Row, Screen, T } from "@/components/ui";
import { useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { publicUrl } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

/** An org's photo albums: one per event, plus the photos the org put on its page. */
export default function OrgAlbums() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const org = useOrg(id);
  const q = useQuery({ queryKey: ["orgAlbums", id], queryFn: () => api.orgAlbums(id), enabled: !!id });
  const o = org.data?.org as any;
  const gallery = ((o?.page as api.OrgPage | undefined)?.gallery ?? []) as string[];
  const W = Math.min(width, 560);
  const tile = (W - 32 - 12) / 2;
  const date = (s: string) => new Date(s).toLocaleDateString("en", { month: "short", day: "numeric", year: new Date(s).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }).toLowerCase();
  return (
    <Screen title={o ? `${o.name} albums` : "albums"}>
      {q.isLoading ? <Loading /> : !(q.data ?? []).length && !gallery.length ? <Empty title="no albums yet" sub="after an event, anyone who went can add their photos" /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {(q.data ?? []).map((a) => (
          // the new style: the photos fill the tile and the name sits on them in a frosted strip
          <Pressable key={a.event_id} accessibilityLabel={a.title} onPress={() => router.push(`/recap/${a.event_id}`)} style={({ pressed }) => ({ width: tile, height: tile * 1.2, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
            <AlbumCover photos={a.photos} size={tile} height={tile * 1.2} radius={16} />
            <View style={[{ position: "absolute", left: 6, right: 6, bottom: 6, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 10, gap: 1 }, frost(c.card) as any]}>
              <T size={14} weight="bold" asis lines={1}>{a.title}</T>
              <T size={12} color={c.muted2}>{date(a.starts_at)} · {a.photos.length} photo{a.photos.length === 1 ? "" : "s"}</T>
            </View>
          </Pressable>
        ))}
      </View>
      {gallery.length ? (
        <>
          <Row><T size={15} weight="black" style={{ flex: 1 }}>on the page</T><T size={12} color={c.muted2}>{gallery.length} photos</T></Row>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, borderRadius: rad.md, overflow: "hidden" }}>
            {gallery.map((g) => <Image key={g} source={{ uri: publicUrl("media", g)! }} style={{ width: (W - 32 - 6) / 3, height: (W - 32 - 6) / 3, backgroundColor: c.soft }} contentFit="cover" />)}
          </View>
        </>
      ) : null}
    </Screen>
  );
}
