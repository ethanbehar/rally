// A club fundraiser a campus mod boosted for 48 hours: one card in the home feed, clearly the club's ask.
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/Icon";
import { cardFill } from "@/lib/frost";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Avatar, Row, T } from "@/components/ui";
import * as api from "@/lib/api";
import { rad, useColors } from "@/lib/theme";

const usd = (c: number) => `$${Math.round(c / 100).toLocaleString("en")}`;

export function FundBoostCard() {
  const c = useColors();
  const q = useQuery({ queryKey: ["funds", "live"], queryFn: api.fundsLive, staleTime: 5 * 60_000 });
  const f = (q.data ?? []).find((x) => x.boosted);
  if (!f || !f.org) return null;
  const pct = Math.min(1, f.raised_cents / f.goal_cents);
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/fund/${f.id}` as never)} style={({ pressed }) => ({ padding: 14, gap: 8, borderRadius: rad.xl, ...(pressed ? { backgroundColor: c.press, borderColor: "rgba(78,68,64,0.06)" } : cardFill(c)), borderWidth: 1 })}>
      {/* laid out like a shoutout: the tag first, the cause in the middle, who's raising it at the bottom */}
      <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, height: 24, paddingHorizontal: 9, borderRadius: rad.sm, backgroundColor: c.butter }}><Icon name="heart" size={12} color={c.butterInk} solid /><T size={12} weight="black" color={c.butterInk}>fundraiser</T></View>
      <T size={18} weight="display" asis>{f.title}</T>
      {f.cause ? <T size={13} color={c.muted2} asis lines={1}>{f.cause}</T> : null}
      <View style={{ height: 10, borderRadius: 5, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.max(3, pct * 100)}%`, height: "100%", backgroundColor: c.sageInk }} /></View>
      <Row><T size={13} weight="black" style={{ flex: 1 }}>{usd(f.raised_cents)} of {usd(f.goal_cents)}</T></Row>
      <Row gap={8}>
        <Avatar name={f.org.name} path={f.org.logo_path} id={f.org.id} size={24} square bg={f.org.color ?? undefined} />
        <T size={12.5} color={c.muted2} asis lines={1} style={{ flex: 1 }}>{f.org.name}</T>
        <T size={13} weight="bold" color={c.roseInk}>give ›</T>
      </Row>
    </Pressable>
  );
}

/** An org's fundraisers that are still going, on its page. */
export function OrgFunds({ orgId, officer }: { orgId: string; officer: boolean }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["funds", "org", orgId], queryFn: () => api.orgFunds(orgId) });
  const live = (q.data ?? []).filter((f) => !f.closed);
  if (!live.length && !officer) return null;
  return (
    <View style={{ gap: 8 }}>
      {live.map((f) => {
        const pct = Math.min(1, f.raised_cents / f.goal_cents);
        return (
          <Pressable key={f.id} onPress={() => router.push(`/fund/${f.id}` as never)} style={({ pressed }) => ({ padding: 12, gap: 6, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <Row><T size={15} weight="black" asis lines={1} style={{ flex: 1 }}>{f.title}</T><T size={12.5} weight="bold" color={c.roseInk}>give ›</T></Row>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.max(3, pct * 100)}%`, height: "100%", backgroundColor: c.sageInk }} /></View>
            <T size={12.5} weight="bold" color={c.muted2}>{usd(f.raised_cents)} of {usd(f.goal_cents)}</T>
          </Pressable>
        );
      })}
      {officer ? <Pressable onPress={() => router.push(`/fund/new?org=${orgId}` as never)} hitSlop={6}><T size={13} weight="bold" color={c.roseInk}>+ start a fundraiser · officers</T></Pressable> : null}
    </View>
  );
}
