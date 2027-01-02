import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Loading, T } from "@/components/ui";
import { useEvent } from "@/hooks/data";
import * as api from "@/lib/api";
import { heroGradient, rad, fx } from "@/lib/theme";

const CREAM = fx.creamWarm;

/** The live vote for projecting at an event: big question, bars that fill as votes come in.
 *  Open it on the laptop that's plugged into the screen. Only hosts see live numbers. */
export default function BigScreenVote() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ev = useEvent(id);
  const q = useQuery({ queryKey: ["event", id, "vote", "big"], queryFn: () => api.liveVote(id), refetchInterval: 2500 });
  const v = q.data;
  const total = v?.results ? v.results.reduce((a, b) => a + b, 0) : 0;
  const top = v?.results ? Math.max(...v.results) : 0;
  return (
    <LinearGradient {...({ dataSet: { strip: heroGradient[1] } } as object)} colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.1 }} end={{ x: 1, y: 0.9 }} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1, padding: 28, gap: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <T size={22} weight="display" color={CREAM} asis style={{ flex: 1 }}>{ev.data?.title ?? "rally"}</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 34, paddingHorizontal: 14, borderRadius: rad.sm, backgroundColor: CREAM }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: v?.open ? fx.rose : fx.inkFaint }} />
            <T size={14} weight="black" color={fx.ink}>{v?.open ? "voting is open" : "voting closed"}</T>
          </View>
          <Pressable accessibilityLabel="Close" hitSlop={10} onPress={() => (router.canGoBack() ? router.back() : router.replace(`/event/${id}`))}><Icon name="close" size={26} color={CREAM} /></Pressable>
        </View>
        {q.isLoading ? <Loading /> : !v ? <T size={34} weight="display" color={CREAM}>no vote running · start one from the event's host tools</T> : (
          <View style={{ flex: 1, justifyContent: "center", gap: 18, maxWidth: 1100, width: "100%", alignSelf: "center" }}>
            <T size={56} weight="display" color={CREAM} asis style={{ lineHeight: 62, textShadowColor: "rgba(60,40,30,0.25)", textShadowRadius: 10 }}>{v.question}</T>
            {v.options.map((o, i) => {
              const n = v.results?.[i] ?? 0;
              const lead = !v.open && n === top && top > 0;
              return (
                <View key={i} style={{ minHeight: 66, borderRadius: rad.lg, overflow: "hidden", backgroundColor: "rgba(255,251,242,0.22)", borderWidth: 2, borderColor: lead ? CREAM : "rgba(255,251,242,0.5)", justifyContent: "center" }}>
                  <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${total ? (n / total) * 100 : 0}%`, backgroundColor: lead ? CREAM : "rgba(255,251,242,0.55)" }} />
                  <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20 }}>
                    <T size={28} weight="display" color={lead ? fx.ink : CREAM} asis style={{ flex: 1 }}>{o}</T>
                    {v.results ? <T size={28} weight="display" color={lead ? fx.ink : CREAM}>{n}</T> : null}
                  </View>
                </View>
              );
            })}
            <T size={20} weight="bold" color={CREAM} asis>
              {v.results ? `${total} ${total === 1 ? "vote" : "votes"}` : "numbers show here for hosts · sign in as a host on this screen"} · vote at {process.env.EXPO_PUBLIC_DOMAIN}/v/{(ev.data)?.share_code ?? id}
            </T>
          </View>
        )}
      </SafeAreaView>
    </LinearGradient>
  );
}
