// A shoutout in the home feed: a public thank-you, posted from the post menu's "post" tab. Tap it for all of them.
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Icon } from "@/components/Icon";
import { Avatar, Row, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export function ShoutoutCard({ s }: { s: api.Shoutout }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const heart = async () => {
    qc.setQueryData<api.Shoutout[]>(["shoutouts"], (old) => (old ?? []).map((x) => (x.id === s.id ? { ...x, hearted: !x.hearted, hearts: x.hearts + (x.hearted ? -1 : 1) } : x)));
    try { await api.shoutoutHeart(s.id); } catch (e) { toast(friendlyError(e)); qc.invalidateQueries({ queryKey: ["shoutouts"] }); }
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Shoutout to ${s.to_name}`} onPress={() => router.push("/shoutouts" as never)}
      style={({ pressed }) => ({ padding: 14, gap: 8, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
      {/* the new style: a warm pink wash fading into the card, not a plain white box */}
      <LinearGradient pointerEvents="none" colors={[c.pinkLight, c.card]} start={{ x: 0, y: 0 }} end={{ x: 0.5, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, height: 24, paddingHorizontal: 9, borderRadius: rad.sm, backgroundColor: c.pink }}><Icon name="heart" size={12} color={c.pinkInk} solid /><T size={12} weight="black" color={c.pinkInk}>shoutout</T></View>
      <View>
        <T size={18} weight="display" asis>{s.to_name}</T>
        {s.to_where ? <T size={12.5} color={c.muted2} asis>{s.to_where}</T> : null}
      </View>
      <T size={15} asis style={{ lineHeight: 21 }} lines={4}>{s.body}</T>
      <Row gap={8}>
        <Avatar name={s.from_name} path={s.from_path} id={s.from_id} size={22} />
        <T size={12.5} color={c.muted2} asis style={{ flex: 1 }} lines={1}>from {s.mine ? "you" : s.from_name} · {ago(s.created_at)}</T>
        <Pressable accessibilityLabel={s.hearted ? "Take back your heart" : "Heart this"} hitSlop={8} onPress={heart}
          style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 34, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: s.hearted ? c.pink : c.soft }}>
          <Icon name="heart" size={14} color={s.hearted ? c.pinkInk : c.ink} solid={s.hearted} /><T size={13.5} weight="black" color={s.hearted ? c.pinkInk : c.ink}>{s.hearts}</T>
        </Pressable>
      </Row>
    </Pressable>
  );
}
