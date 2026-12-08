// Most active orgs this month. Ranked on what's good for campus (events held, people who checked in, new members),
// reset on the 1st so a new club can win. Greek houses have their own view of the same board.
import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, useWindowDimensions } from "react-native";
import { RideWith, type Ride } from "@/components/GooseRide";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar, Empty, Loading, Row, Screen, T } from "@/components/ui";
import * as api from "@/lib/api";
import { rad, useColors } from "@/lib/theme";

const VIEWS: [string, boolean | null][] = [["all", null], ["clubs", false], ["greek", true]];

const RACE_RIDES: Ride[] = ["rocket", "plane", "bike", "buggy", "boat"];
const points = (r: api.BoardRow) => r.events * 5 + r.checkins + r.joined * 2;
/** The top five as a race: each org's logo in a ride, as far along the track as its month has taken it. */
function Race({ rows }: { rows: api.BoardRow[] }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const go = useRef(new Animated.Value(0)).current;
  useEffect(() => { go.setValue(0); Animated.timing(go, { toValue: 1, duration: 1600, delay: 250, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: Platform.OS !== "web" }).start(); }, [rows.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (rows.length < 2) return null;
  const track = Math.min(width, 520) - 32 - 24, rideW = 74, max = Math.max(1, ...rows.map(points));
  return (
    <View accessibilityLabel="This month as a race" style={{ padding: 12, paddingRight: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, gap: 2 }}>
      {rows.map((r, i) => (
        <View key={r.id} style={{ height: 56, justifyContent: "flex-end" }}>
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 4, borderBottomWidth: 1.5, borderStyle: "dashed", borderColor: c.edge }} />
          <Animated.View style={{ position: "absolute", left: 0, bottom: 6, transform: [{ translateX: go.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(0, (points(r) / max) * (track - rideW - 14))] }) }] }}>
            <RideWith ride={RACE_RIDES[i % RACE_RIDES.length]} height={50} rider={(size) => <Avatar name={r.name} path={r.logo_path} id={r.id} size={size} />} />
          </Animated.View>
          {i === 0 ? <View style={{ position: "absolute", right: 0, top: 0, bottom: 4, width: 8, borderRadius: 2, backgroundColor: c.ink, opacity: 0.12 }} /> : null}
        </View>
      ))}
    </View>
  );
}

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
          <Race rows={rows.slice(0, 5)} />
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
