// Move-out swap: the countdown, how it works and when it runs (the prototype's swap page). The listings themselves
// live on the market page; this is the front door the box button on home opens.
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Pressable, Share, Text, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Row, Screen, T, useToast } from "@/components/ui";
import { useListings, useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const DAY = 864e5;
/** Is the swap running today, and if not, how long until the next move-out window? */
function season(now = new Date()) {
  const y = now.getFullYear();
  const win = (m1: number, d1: number, m2: number, d2: number, yr: number) => [new Date(yr, m1, d1).getTime(), new Date(yr, m2, d2, 23, 59).getTime()] as const;
  const out = win(3, 20, 4, 15, y), inn = win(7, 15, 8, 10, y);
  const t = now.getTime();
  if (t >= out[0] && t <= out[1]) return { live: "move-out" as const, days: 0 };
  if (t >= inn[0] && t <= inn[1]) return { live: "move-in" as const, days: 0 };
  const next = t < out[0] ? out[0] : win(3, 20, 4, 15, y + 1)[0];
  return { live: null, days: Math.ceil((next - t) / DAY) };
}
const STEPS = [
  ["list it now or anytime", "snap a photo, set a price or make it free. pre-listed stuff goes live on day one."],
  ["someone reserves it", "only verified students at your school can see and reserve it."],
  ["they grab it from your dorm", "pick a pickup window that works with your move-out day."],
];

export default function Swap() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const listed = useListings("item");
  const s = season();
  const priv = ((me.data as any)?.privacy ?? {}) as Record<string, unknown>;
  const remind = !!priv.swap_remind;
  const hand = (color: string, size: number) => ({ fontFamily: "Caveat_700Bold", fontSize: size, lineHeight: size + 2, color, alignSelf: "flex-start" as const });
  const toggle = async () => {
    try { await api.updateMe({ privacy: { ...priv, swap_remind: !remind } } as never); qc.invalidateQueries({ queryKey: ["me"] }); toast(remind ? "reminder off" : "we'll remind you when it opens"); } catch (e) { toast(friendlyError(e)); }
  };
  const n = (listed.data ?? []).length;
  return (
    <Screen title="campus" right={
      <Pressable accessibilityLabel="Share the swap" onPress={() => Share.share({ message: `rally's move-out swap · free and cheap stuff from students · https://${process.env.EXPO_PUBLIC_DOMAIN}/swap` }).catch(() => {})} style={{ width: 34, height: 34, borderRadius: 9, borderWidth: 1, borderColor: c.grey1, alignItems: "center", justifyContent: "center", marginRight: 8 }}><Icon name="upload" size={15} color={c.ink} /></Pressable>}>
      <View style={{ borderRadius: 22, backgroundColor: c.blue, paddingTop: 18, paddingHorizontal: 16, paddingBottom: 16, gap: 8, overflow: "hidden" }}>
        <View style={{ position: "absolute", right: -24, top: -24, width: 110, height: 110, borderRadius: 55, backgroundColor: "rgba(255,253,246,0.45)" }} />
        <Text style={[hand(c.blueInk, 30), { transform: [{ rotate: "-2deg" }] }]}>move-out swap</Text>
        {s.live ? (
          <Row gap={8} style={{ alignItems: "baseline" }}><T size={40} weight="display" style={{ letterSpacing: -1, lineHeight: 44 }}>open now</T><T size={14} weight="bold">{s.live} season</T></Row>
        ) : (
          <Row gap={8} style={{ alignItems: "baseline" }}><T size={46} weight="display" style={{ letterSpacing: -1, lineHeight: 48 }}>{s.days}</T><T size={14} weight="bold">{s.days === 1 ? "day" : "days"} until it opens · apr 20</T></Row>
        )}
        <T size={13} style={{ lineHeight: 19 }}>every may, people move out and toss perfectly good stuff. for a few weeks around move-out and move-in, rally turns into a free & cheap swap for everything in your dorm.</T>
        <Row gap={8} style={{ marginTop: 6 }}>
          {s.live
            ? <Pressable onPress={() => router.push("/market")} style={{ flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: c.pink, alignItems: "center", justifyContent: "center" }}><T size={14} weight="bold">browse the swap</T></Pressable>
            : <Pressable accessibilityState={{ selected: remind }} onPress={toggle} style={{ flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: remind ? c.ink : c.pink, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}><Icon name={remind ? "check" : "bell"} size={15} color={remind ? c.bg : c.ink} /><T size={14} weight="bold" color={remind ? c.bg : c.ink}>{remind ? "we'll remind you" : "remind me"}</T></Pressable>}
          <Pressable onPress={() => router.push("/market?add=1")} style={{ flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}><T size={14} weight="bold">{s.live ? "list your stuff" : "pre-list your stuff"}</T></Pressable>
        </Row>
      </View>

      <T size={13} weight="black" color={c.muted2} style={{ marginTop: 4 }}>how it works</T>
      <View style={{ backgroundColor: c.card, borderRadius: 18, paddingVertical: 4, paddingHorizontal: 14 }}>
        {STEPS.map(([title, desc], i) => (
          <Row key={title} gap={12} style={{ alignItems: "flex-start", paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.pink, alignItems: "center", justifyContent: "center" }}><T size={13} weight="black">{i + 1}</T></View>
            <View style={{ flex: 1, gap: 2 }}><T size={14.5} weight="black">{title}</T><T size={13} color={c.muted2} style={{ lineHeight: 18 }}>{desc}</T></View>
          </Row>
        ))}
      </View>

      <T size={13} weight="black" color={c.muted2} style={{ marginTop: 4 }}>when it's open</T>
      <Row gap={10} style={{ alignItems: "stretch" }}>
        <View style={{ flex: 1, backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 4 }}>
          <Text style={hand(c.roseInk, 24)}>move-out</Text><T size={14.5} weight="black">apr 20 – may 15</T><T size={12.5} color={c.muted2}>sell or give away stuff before you leave</T>
        </View>
        <View style={{ flex: 1, backgroundColor: c.card, borderRadius: 18, padding: 14, gap: 4 }}>
          <Text style={hand(c.blueInk, 24)}>move-in</Text><T size={14.5} weight="black">aug 15 – sep 10</T><T size={12.5} color={c.muted2}>stock your new room for cheap</T>
        </View>
      </Row>
      <Pressable onPress={() => router.push("/market")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
        <Icon name="box" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>{n ? `see what's listed · ${n}` : "see what's listed"}</T><Icon name="chevron" size={14} color={c.muted} />
      </Pressable>
    </Screen>
  );
}
