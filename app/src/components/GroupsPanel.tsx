// Small groups, for rally's team and moderators: are people starting groups, do they stick, and how big do they get.
// Two kinds: groups (small spaces students start, listed or invite-only) and plain group chats between friends.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Empty, Loading, Segmented, T } from "@/components/ui";
import { Bars, Section, Stat, StatGrid } from "@/components/Viz";
import * as api from "@/lib/api";
import { useColors } from "@/lib/theme";

export function GroupsPanel({ school }: { school?: string | null }) {
  const c = useColors();
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const q = useQuery({ queryKey: ["groupInsights", days, school ?? null], queryFn: () => api.groupInsights(Number(days), school ?? null) });
  const d = q.data;
  const range = `last ${days} days`;
  return (
    <View style={{ gap: 10 }}>
      <Segmented options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} value={days} onChange={setDays} />
      {q.isLoading ? <Loading /> : !d ? <Empty quiet title="no numbers yet" sub="they show up as people start groups" /> : (() => {
        const g = d.groups, ch = d.chats;
        const stick = g.total ? Math.round(((g.total - g.quiet_2wk) / g.total) * 100) : null;
        return (
          <>
            <StatGrid per={3}>{[
              <Stat key="a" bare n={g.total} label="groups" sub={`${g.new} new · ${range}`} />,
              <Stat key="b" bare n={g.active_week} label="active groups" sub="talked this week" />,
              <Stat key="c" bare n={stick} suffix="%" label="still going" sub="not quiet 2 weeks" />,
              <Stat key="d" bare n={g.people_in_one} label="people in a group" />,
              <Stat key="e" bare n={g.talkers_in_one_pct} suffix="%" label="of people chatting" sub="are in a group" />,
              <Stat key="f" bare n={g.median_size} label="typical size" sub={g.avg_size != null ? `${g.avg_size} on average` : undefined} />,
            ]}</StatGrid>
            <Section title="how groups start and grow" sub={range} pages={[
              { key: "start", label: "starting", node: (
                <Bars rows={[
                  { label: "made from a group chat", value: g.from_chat },
                  { label: "started from scratch", value: Math.max(0, g.new - g.from_chat) },
                  { label: "people joining one", value: g.joins, note: "not counting whoever started it" },
                ]} />
              ) },
              { key: "size", label: "sizes", node: (
                <Bars rows={[
                  { label: "just the founder", value: g.sizes["just one"] },
                  { label: "2 to 3", value: g.sizes["2-3"] },
                  { label: "4 to 8", value: g.sizes["4-8"] },
                  { label: "9 to 20", value: g.sizes["9-20"] },
                  { label: "21 or more", value: g.sizes["21+"] },
                ]} total={g.total} />
              ) },
              { key: "open", label: "listed or not", node: (
                <Bars rows={[{ label: "listed in the directory", value: g.listed }, { label: "invite only", value: g.invite_only }]} total={g.total} />
              ) },
              { key: "use", label: "what they do", node: (
                <StatGrid per={3}>{[
                  <Stat key="m" bare n={g.messages} label="messages" sub={range} />,
                  <Stat key="w" bare n={g.msgs_per_active_week} label="a week" sub="per active group" />,
                  <Stat key="e" bare n={g.events} label="events" sub="posted by groups" />,
                ]}</StatGrid>
              ) },
            ]} />
            <Section title="busiest groups" sub={range} pages={[{ key: "top", label: "by messages", node: !g.top.length ? <T size={12.5} color={c.muted2}>nothing yet</T> : (
              <View>
                {g.top.map((t, i) => (
                  <Pressable key={t.id} onPress={() => router.push(`/org/${t.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
                    <T size={12} weight="black" color={c.muted2} style={{ width: 16 }}>{i + 1}</T>
                    <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{t.name}</T>
                    <T size={12} color={c.muted2}>{t.members} people · {t.msgs} msgs{t.listed ? "" : " · invite only"}</T>
                  </Pressable>
                ))}
              </View>
            ) }]} />
            <Section title="group chats" sub="plain chats between friends" pages={[{ key: "ch", label: "chats", node: (
              <StatGrid per={3}>{[
                <Stat key="t" bare n={ch.total} label="group chats" sub={`${ch.new} new`} />,
                <Stat key="a" bare n={ch.active_week} label="active" sub="this week" />,
                <Stat key="s" bare n={ch.avg_size} label="people" sub="on average" />,
                <Stat key="m" bare n={ch.messages} label="messages" sub={range} />,
                <Stat key="g" bare n={ch.turned_into_groups} label="became groups" />,
              ]}</StatGrid>
            ) }]} />
          </>
        );
      })()}
    </View>
  );
}
