// One landlord, scored from every review of every place they rent out (plus older landlord-only star reviews):
// the score and what it's made of, their places, and what people say.
import { later } from "@/components/Later";
import { useQuery } from "@tanstack/react-query";
import { polished } from "@/lib/frost";
import { router, useLocalSearchParams } from "expo-router";
import { Linking, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { publicUrl } from "@/lib/supabase";
import { Again, CatBars, ReviewCard, Score, Tags } from "@/components/Housing";
import { Icon } from "@/components/Icon";
import { Empty, Loading, Row, Screen, T } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { rad, useColors } from "@/lib/theme";

export default later("housing", Landlord);
function Landlord() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["housing", "landlord", id], queryFn: () => api.housingLandlord(id) });
  const l = q.data;
  if (q.isLoading) return <Screen title=""><Loading /></Screen>;
  if (!l) return <Screen title="landlords"><Empty title="that landlord isn't here" /></Screen>;
  const s = l.stats;
  return (
    <Screen title={l.name}>
      <View style={{ padding: 16, gap: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, marginTop: -4 }}>
        <Row gap={14}>
          <Score n={s.overall} size="lg" />
          <View style={{ flex: 1, gap: 4 }}>
            <T size={14} weight="black">{s.n} {s.n === 1 ? "review" : "reviews"} · {s.places} {s.places === 1 ? "place" : "places"}</T>
            <Again pct={s.again} />
            {l.area ? <T size={12.5} color={c.muted2} asis>mostly {l.area}</T> : null}
          </View>
        </Row>
        <CatBars s={s} />
        <Tags tags={s.tags} max={6} />
        {l.phone || l.site ? (
          <Row gap={8}>
            {l.phone ? <Pressable onPress={() => Linking.openURL(`tel:${l.phone}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 12, borderRadius: rad.sm, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}><Icon name="phone" size={14} color={c.ink} /><T size={13} weight="bold" asis>{l.phone}</T></Pressable> : null}
            {l.site ? <Pressable onPress={() => Linking.openURL(l.site!)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 12, borderRadius: rad.sm, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}><Icon name="link" size={14} color={c.ink} /><T size={13} weight="bold">website</T></Pressable> : null}
          </Row>
        ) : null}
      </View>
      {l.places.length ? (
        <View style={{ gap: 6 }}>
          <T size={15} weight="black">their places</T>
          {l.places.map((p) => (
            <Pressable key={p.id} accessibilityRole="button" onPress={() => router.push(`/housing/place/${p.id}` as never)}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
              {publicUrl("media", p.photo) ? <Image source={{ uri: publicUrl("media", p.photo)! }} style={{ width: 52, height: 52, borderRadius: rad.sm }} contentFit="cover" /> : null}
              <Score n={p.stats.overall} size="sm" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={14.5} weight="black" asis lines={1}>{p.name ?? p.address}</T>
                <T size={12.5} color={c.muted2} asis lines={1}>{[api.rentRange(p.stats) ? `${api.rentRange(p.stats)}/mo each` : null, `${p.stats.n} reviews`].filter(Boolean).join(" · ")}</T>
              </View>
              <Icon name="chevron" size={13} color={c.muted2} />
            </Pressable>
          ))}
        </View>
      ) : null}
      <T size={15} weight="black" style={{ marginTop: 4 }}>what people say</T>
      {l.reviews.length || l.older.length ? (
        <>
          {l.reviews.map((r, i) => <ReviewCard key={i} r={r} />)}
          {l.older.map((o, i) => (
            <View key={"o" + i} style={{ padding: 14, gap: 6, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
              <Row gap={10}><Score n={o.stars} size="sm" /><T size={12.5} color={c.muted2}>a student · {ago(o.at)}</T></Row>
              <T size={14.5} asis style={{ lineHeight: 20 }}>{o.body}</T>
            </View>
          ))}
        </>
      ) : <Empty quiet title="no reviews yet" sub="rate a place of theirs you lived in" />}
      <T size={12} color={c.muted2}>reviews are from students at your school. they're opinions, not facts checked by rally.</T>
    </Screen>
  );
}
