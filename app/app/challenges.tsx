// Every challenge: the ones you're in, what's new to join, club challenges, crawls, and the ones you finished.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, View, useWindowDimensions } from "react-native";
import { QuestBanner } from "@/components/Quests";
import { ChallengeCard } from "@/components/Things";
import { Loading, Row, Screen, T, useCanModerate } from "@/components/ui";
import * as api from "@/lib/api";
import { rad, useColors } from "@/lib/theme";

export default function Challenges() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const canMod = useCanModerate();
  const q = useQuery({ queryKey: ["challenges"], queryFn: api.challenges });
  const quests = useQuery({ queryKey: ["quests"], queryFn: api.quests });
  const w = (Math.min(width, 640) - 32 - 10) / 2;
  const all = q.data ?? [];
  const groups: [string, api.Challenge[]][] = [
    ["you're in", all.filter((x) => x.joined && !x.done_at)],
    ["from clubs", all.filter((x) => !x.joined && x.org)],
    ["join one", all.filter((x) => !x.joined && !x.org)],
    ["finished", all.filter((x) => x.done_at)],
  ];
  return (
    <Screen title="challenges" right={canMod ? <Pressable hitSlop={8} onPress={() => router.push("/challenge/new" as never)}><T size={14} weight="bold" color={c.roseInk}>+ new</T></Pressable> : undefined}>
      <T size={13.5} color={c.muted2}>goals you join: some you tap once a day, some you log (miles), some count themselves from what you post. clubs can run their own from their page.</T>
      <QuestBanner />
      {q.isLoading ? <Loading /> : groups.filter(([, l]) => l.length).map(([title, l]) => (
        <View key={title} style={{ gap: 8 }}>
          <T size={17} weight="display">{title}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{l.map((ch) => <ChallengeCard key={ch.id} ch={ch} w={w} />)}</View>
        </View>
      ))}
      {(quests.data ?? []).length ? (
        <View style={{ gap: 8 }}>
          <T size={17} weight="display">community crawls</T>
          {(quests.data ?? []).map((qq) => (
            <Pressable key={qq.id} onPress={() => router.push(`/quest/${qq.id}` as never)} style={({ pressed }) => ({ padding: 12, gap: 2, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: qq.joined ? c.ink : c.div })}>
              <Row><T size={15} weight="black" asis style={{ flex: 1 }}>{qq.title}</T><T size={12.5} weight="bold" color={c.muted2}>{qq.joined ? `${qq.mine} of ${qq.stops}` : `${qq.stops} stops`}</T></Row>
              {qq.blurb ? <T size={13} color={c.muted2} asis lines={2}>{qq.blurb}</T> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
