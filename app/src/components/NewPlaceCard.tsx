import { polished } from "@/lib/frost";
// A place just added to the campus page, shown once to a few people likely to care (they like places of that kind,
// or a friend added it), at most one a week each. The server picks who and when; showing it counts as seen.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "./Icon";
import { Row, T } from "./ui";
import * as api from "@/lib/api";
import { rad, useColors } from "@/lib/theme";

export function NewPlaceCard() {
  const c = useColors();
  const q = useQuery({ queryKey: ["newPlaceForMe"], queryFn: api.newPlaceForMe, staleTime: 30 * 60e3 });
  const p = q.data;
  const [liked, setLiked] = useState<boolean | null>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => { if (p?.id) api.placeCardSeen(p.id).catch(() => {}); }, [p?.id]);
  if (!p || gone) return null;
  const on = liked ?? p.liked;
  return (
    <View style={{ marginHorizontal: 4, marginBottom: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, padding: 14, gap: 8 }}>
      <Row gap={8}>
        <View style={{ height: 24, paddingHorizontal: 9, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.blue }}><T size={12} weight="black" color={c.blueInk}>new on campus</T></View>
        <T size={12.5} color={c.muted2} asis style={{ flex: 1 }}>{p.by ? `${p.by} added it` : p.category}</T>
        <Pressable accessibilityLabel="Hide" hitSlop={10} onPress={() => setGone(true)}><Icon name="close" size={14} color={c.muted2} /></Pressable>
      </Row>
      <T size={20} weight="display" asis>{p.name}</T>
      {p.area || p.blurb ? <T size={14} color={c.muted2} asis lines={2}>{[p.area, p.blurb].filter(Boolean).join(" · ")}</T> : null}
      <Row gap={8}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { setLiked(!on); api.likePlace(p.id, !on).catch(() => setLiked(on)); }}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 13, borderRadius: rad.sm, borderWidth: 1, borderColor: on ? c.pink : c.line, backgroundColor: on ? c.pink : pressed ? c.press : "transparent" })}>
          <Icon name="heart" size={14} color={on ? c.pinkInk : c.ink} solid={on} /><T size={13.5} weight="black" color={on ? c.pinkInk : c.ink}>{p.likes + (on && !p.liked ? 1 : !on && p.liked ? -1 : 0) || "like"}</T>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="link" onPress={() => router.push("/campus" as never)} style={({ pressed }) => ({ height: 36, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center", ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}>
          <T size={13.5} weight="black">all places</T>
        </Pressable>
      </Row>
    </View>
  );
}
