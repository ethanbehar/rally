// Moment albums: one shared album for a day everyone had (first snow, move-in, finals week). Everyone adds to it.
import { PhotoHero } from "@/components/PhotoHero";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Empty, Loading, Row, Screen, T } from "@/components/ui";
import * as api from "@/lib/api";
import { publicUrl } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export default function Moments() {
  const c = useColors();
  const q = useQuery({ queryKey: ["moments"], queryFn: api.momentsList });
  return (
    <Screen hero={<PhotoHero photo="leaves.jpg" title="moments" />}>
      <T size={14} color={c.muted2}>one album for the days everyone here had. add your photos while it's open.</T>
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? <Empty title="no albums yet" sub="the first snow, move-in day and finals week each get one" /> : (q.data ?? []).map((m) => (
        <Pressable key={m.id} accessibilityLabel={m.title} onPress={() => router.push(`/moment/${m.id}` as never)} style={({ pressed }) => ({ borderRadius: rad.lg, overflow: "hidden", backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.edge })}>
          <Row gap={2} style={{ height: 120, backgroundColor: c.soft }}>
            {m.covers.length ? m.covers.map((p) => <Image key={p} source={{ uri: publicUrl("media", p)! }} style={{ flex: 1, height: 120 }} contentFit="cover" />) : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><T size={13} color={c.muted2}>no photos yet. add the first</T></View>}
          </Row>
          <View style={{ padding: 12, gap: 2 }}>
            <Row gap={8}><T size={17} weight="display" asis style={{ flex: 1 }}>{m.title}</T>{m.open ? <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 6, justifyContent: "center", backgroundColor: c.butter }}><T size={11} weight="black" color={c.butterInk}>open</T></View> : null}</Row>
            <T size={12.5} color={c.muted2} asis>{m.n} photo{m.n === 1 ? "" : "s"}{m.blurb ? ` · ${m.blurb}` : ""}</T>
          </View>
        </Pressable>
      ))}
    </Screen>
  );
}
