// The one prompt each side gets the day after a booking: stars and a short line. The review shows on the other
// person's booking page.
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Avatar, Button, Empty, Loading, Row, Screen, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";

export default function CreatorReview() {
  const c = useColors();
  const toast = useToast();
  const { r } = useLocalSearchParams<{ r: string }>();
  const q = useQuery({ queryKey: ["creatorReview", r], queryFn: () => api.creatorReviewCtx(String(r)), enabled: !!r });
  const [stars, setStars] = useState(0);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  if (q.isLoading) return <Screen title="review"><Loading /></Screen>;
  const d = q.data;
  if (!d || !d.ready) return <Screen title="review"><Empty quiet title={d ? "you can review this after the date" : "that booking isn't here"} /></Screen>;
  if (d.done) return <Screen title="review"><Empty quiet title="thanks · your review is in" /></Screen>;
  return (
    <Screen title="review">
      <Row gap={12}>
        <Avatar name={d.other} path={d.other_avatar} size={52} />
        <View style={{ flex: 1 }}>
          <T size={18} weight="display" asis>{d.creator ? `how was ${d.other.split(" ")[0]}?` : `how was working with ${d.other.split(" ")[0]}?`}</T>
          {d.day ? <T size={13.5} color={c.muted2}>{new Date(d.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }).toLowerCase()}</T> : null}
        </View>
      </Row>
      <Row gap={6}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} accessibilityRole="radio" accessibilityLabel={`${n} stars`} accessibilityState={{ checked: stars === n }} hitSlop={4} onPress={() => setStars(n)}>
            <T size={38} color={n <= stars ? c.wheat : c.line} style={{ lineHeight: 44 }}>★</T>
          </Pressable>
        ))}
      </Row>
      <TextInput value={body} onChangeText={setBody} multiline maxLength={300} placeholder="a line or two" placeholderTextColor={c.ph}
        style={{ height: 110, borderRadius: rad.sm, backgroundColor: c.soft, paddingHorizontal: 12, paddingTop: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink, textAlignVertical: "top" }} />
      <Button label="post review" disabled={!stars} loading={busy} onPress={async () => { setBusy(true); try { await api.leaveCreatorReview(String(r), stars, body); toast("thanks"); router.back(); } catch (e) { toast(friendlyError(e)); } setBusy(false); }} />
    </Screen>
  );
}
