// One place: its score and what it's made of, what people pay, the landlord, sublets there now, and every review.
// "rate it" is the main button; `?rate=1` opens it straight away (after adding the place).
import { later } from "@/components/Later";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { publicUrl } from "@/lib/supabase";
import { Again, CatBars, ReviewCard, ReviewSheet, Score, Tags } from "@/components/Housing";
import { Icon } from "@/components/Icon";
import { Button, Empty, Loading, Row, Screen, T } from "@/components/ui";
import * as api from "@/lib/api";
import { rad, useColors } from "@/lib/theme";

export default later("housing", Place);
function Place() {
  const c = useColors();
  const { id, rate } = useLocalSearchParams<{ id: string; rate?: string }>();
  const q = useQuery({ queryKey: ["housing", "place", id], queryFn: () => api.housingPlace(id) });
  const [rating, setRating] = useState(false);
  useEffect(() => { if (rate && q.data) setRating(true); }, [rate, !!q.data]);   // eslint-disable-line react-hooks/exhaustive-deps
  const p = q.data;
  if (q.isLoading) return <Screen title=""><Loading /></Screen>;
  if (!p) return <Screen title="housing"><Empty title="that place isn't here" sub="it may have been removed" /></Screen>;
  const s = p.stats, rent = api.rentRange(s), mine = p.reviews.find((r) => r.mine) ?? null;
  return (
    <Screen title={p.name ?? p.address}>
      {publicUrl("media", p.photo) ? <Image source={{ uri: publicUrl("media", p.photo)! }} style={{ height: 200, borderRadius: rad.lg, marginTop: -6 }} contentFit="cover" transition={200} /> : null}
      <View style={{ gap: 2, marginTop: -6 }}>
        <T size={14} color={c.muted2} asis>{[p.name ? p.address : null, p.area, p.kind].filter(Boolean).join(" · ")}</T>
      </View>
      {/* the numbers, in one card */}
      <View style={{ padding: 16, gap: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
        <Row gap={14}>
          <Score n={s.overall} size="lg" />
          <View style={{ flex: 1, gap: 4 }}>
            <T size={14} weight="black">{s.n ? `${s.n} ${s.n === 1 ? "review" : "reviews"}` : "no reviews yet"}</T>
            <Again pct={s.again} />
            {rent ? <T size={14} weight="black" color={c.money}>{rent}<T size={12.5} weight="bold" color={c.muted2}> a month each, what people paid</T></T> : null}
          </View>
        </Row>
        <CatBars s={s} />
        <Tags tags={s.tags} max={6} />
      </View>
      <Button icon={mine ? "edit" : "star"} label={mine ? "edit your review" : "lived here? rate it"} onPress={() => setRating(true)} />
      {p.landlord ? (
        <Pressable accessibilityRole="button" onPress={() => router.push(`/housing/landlord/${p.landlord!.id}` as never)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
          <Score n={p.landlord.stats.overall} size="sm" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={12} weight="black" color={c.muted2}>landlord</T>
            <T size={15} weight="black" asis lines={1}>{p.landlord.name}</T>
            <T size={12.5} color={c.muted2}>{p.landlord.stats.places} {p.landlord.stats.places === 1 ? "place" : "places"} · {p.landlord.stats.n} reviews</T>
          </View>
          {p.landlord.phone ? <Pressable accessibilityLabel={`Call ${p.landlord.name}`} hitSlop={8} onPress={() => Linking.openURL(`tel:${p.landlord!.phone}`)}><Icon name="phone" size={18} color={c.ink} /></Pressable> : null}
          <Icon name="chevron" size={13} color={c.muted2} />
        </Pressable>
      ) : null}
      {p.sublets.length ? (
        <View style={{ gap: 6 }}>
          <T size={15} weight="black">sublets here now</T>
          {p.sublets.map((l) => (
            <Pressable key={l.id} onPress={() => router.push("/market?kind=sublet" as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.pinkTint })}>
              <T size={14} weight="bold" asis lines={1} style={{ flex: 1 }}>{l.title}</T><T size={14} weight="black" color={c.money}>${Math.round(l.price_cents / 100)}/mo</T>
            </Pressable>
          ))}
        </View>
      ) : null}
      <T size={15} weight="black" style={{ marginTop: 4 }}>what people say</T>
      {p.reviews.length ? p.reviews.map((r, i) => <ReviewCard key={i} r={r} onEdit={() => setRating(true)} />) : <Empty quiet title="no reviews yet" sub="if you lived here, you'd be the first" />}
      <T size={12} color={c.muted2}>reviews are from students at your school about living here. they're opinions, not facts checked by rally.</T>
      <ReviewSheet open={rating} onClose={() => setRating(false)} place={p} mine={mine} />
    </Screen>
  );
}
