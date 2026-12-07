// Most active orgs this month. Ranked on what's good for campus (events held, people who checked in, new members),
// reset on the 1st so a new club can win. Greek houses have their own view of the same board.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar, Empty, Loading, Row, Screen, T } from "@/components/ui";
import * as api from "@/lib/api";
import { rad, useColors } from "@/lib/theme";

const VIEWS: [string, boolean | null][] = [["all", null], ["clubs", false], ["greek", true]];

export default function OrgBoard() {
  const c = useColors();
  const [view, setView] = useState<boolean | null>(null);
  const q = useQuery({ queryKey: ["orgBoard", view], queryFn: () => api.orgBoard(view), staleTime: 120_000 });
  const rows = (q.data ?? []).filter((r) => r.score > 0);
  const month = new Date().toLocaleDateString("en", { month: "long" }).toLowerCase();
  const bit = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : null);
  return (
    <Screen title="most active">
      <T size={13.5} color={c.muted2}>{month}, so far. it starts over on the 1st.</T>
      <Row gap={6}>
        {VIEWS.map(([label, v]) => (
          <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: view === v }} onPress={() => setView(v)} style={{ height: 34, paddingHorizontal: 14, borderRadius: rad.sm, justifyContent: "center", borderWidth: 1.5, borderColor: view === v ? c.ink : c.edge, backgroundColor: view === v ? c.ink : c.card }}>
            <T size={13} weight="bold" color={view === v ? c.bg : c.ink}>{label}</T>
          </Pressable>
        ))}
      </Row>
      {q.isLoading ? <Loading /> : !rows.length ? (
        <Empty quiet title="nothing on the board yet" sub="an org gets on it by holding an event this month, checking people in, or bringing in new members" />
      ) : (
        <View style={{ gap: 8 }}>
          {rows.map((r, i) => (
            <Pressable key={r.id} accessibilityRole="button" accessibilityLabel={`${i + 1}. ${r.name}`} onPress={() => router.push(`/org/${r.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: i < 3 ? 72 : 60, paddingHorizontal: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: i === 0 ? c.ink : c.div })}>
              <T size={i < 3 ? 22 : 16} weight="display" color={i < 3 ? c.ink : c.muted2} style={{ width: 26, textAlign: "center" }}>{i + 1}</T>
              <Avatar name={r.name} path={r.logo_path} id={r.id} size={i < 3 ? 46 : 38} square bg={r.color ?? undefined} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={i < 3 ? 16.5 : 15} weight="black" asis lines={1}>{r.name}</T>
                <T size={12.5} color={c.muted2} lines={1}>{[bit(r.events, "event", "events"), bit(r.checkins, "checked in", "checked in"), bit(r.joined, "new member", "new members")].filter(Boolean).join(" · ")}</T>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      <T size={12.5} color={c.muted2}>what counts: events an org actually held, people who checked in at them, and new members. dues and money never count.</T>
    </Screen>
  );
}
