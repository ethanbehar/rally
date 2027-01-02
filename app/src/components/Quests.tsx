// Quests: a themed challenge with a set of stops, like "every pizza in Troy". Join, get to each stop (rating it on a
// rating quest), race your friends, and everyone's scores add up to a ranking.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import { Bounce, Row, T } from "@/components/ui";
import * as api from "@/lib/api";
import { publicUrl } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
export const daysLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5)) : null);

/** The quest that's on now, as a wide card: what it is, how far you've got, and how long is left. */
export function QuestBanner({ style, tall }: { style?: object; /** campus on a phone, where cards are big */ tall?: boolean }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["quests"], queryFn: api.quests });
  const x = q.data?.[0];
  if (!x) return null;
  const left = daysLeft(x.ends_at);
  const pct = x.stops ? x.mine / x.stops : 0;
  const cover = publicUrl("media", x.cover_path);
  return (
    <Bounce label={`Quest: ${x.title}`} scale={0.98} onPress={() => router.push(`/quest/${x.id}`)} style={[{ height: tall ? 264 : 132, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.rose }, style]}>
      {cover ? <Image source={{ uri: cover }} style={FILL} contentFit="cover" /> : null}
      <LinearGradient colors={tall ? ["rgba(30,20,15,0.2)", "rgba(30,20,15,0.78)"] : ["rgba(30,20,15,0.72)", "rgba(30,20,15,0.25)"]} start={{ x: 0, y: 0 }} end={tall ? { x: 0, y: 1 } : { x: 1, y: 0 }} style={FILL} />
      <View style={{ flex: 1, padding: tall ? 16 : 13, justifyContent: "space-between" }}>
        <Row gap={6}>
          <View style={{ paddingHorizontal: 8, height: 22, borderRadius: rad.sm, backgroundColor: fx.cream, justifyContent: "center" }}><T size={11} weight="black" color={c.roseInk}>quest</T></View>
          <T size={12} weight="bold" color="rgba(255,253,246,0.9)">{[x.people ? `${x.people} in` : null, left != null ? (left ? `${left} ${left === 1 ? "day" : "days"} left` : "last day") : null].filter(Boolean).join(" · ")}</T>
        </Row>
        <View style={{ gap: 6 }}>
          <T size={tall ? 27 : 21} weight="display" color={fx.cream} asis lines={tall ? 2 : 1}>{x.title}</T>
          <Row gap={8}>
            <View style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: "rgba(255,253,246,0.3)", overflow: "hidden" }}><View style={{ width: `${Math.max(pct * 100, 2)}%`, height: 7, borderRadius: 4, backgroundColor: fx.cream }} /></View>
            <T size={12.5} weight="black" color={fx.cream}>{x.joined || x.mine ? `${x.mine} of ${x.stops}` : "join"}</T>
          </Row>
        </View>
      </View>
    </Bounce>
  );
}
