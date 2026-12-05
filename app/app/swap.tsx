// Move-out swap: the countdown, how it works and when it runs (the prototype's swap page). The listings themselves
// live on the market page; this is the front door the box button on home opens.
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Pressable, Share, Text, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Row, T, useToast } from "@/components/ui";
import { SidePage } from "@/components/SidePage";
import { GooseBuggy } from "@/components/GooseBuggy";
import { LinearGradient } from "expo-linear-gradient";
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
  const tiny = (bg: string, ink: string, label: string) => <View style={{ alignSelf: "flex-start", paddingHorizontal: 9, height: 22, borderRadius: 11, backgroundColor: bg, justifyContent: "center" }}><T size={11.5} weight="black" color={ink}>{label}</T></View>;
  return (
    <SidePage title="move-out swap" sub={s.live ? `${s.live} season · open now` : `opens apr 20 · ${s.days} ${s.days === 1 ? "day" : "days"} to go`} right={
      <Pressable accessibilityLabel="Share the swap" onPress={() => Share.share({ message: `rally's move-out swap · free and cheap stuff from students · https://${process.env.EXPO_PUBLIC_DOMAIN}/swap` }).catch(() => {})} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : "transparent" })}><Icon name="upload" size={19} color={c.ink} /></Pressable>}>
      {/* the postcard: a beach at golden hour, the goose bumping along with a box in the back */}
      <View style={{ borderRadius: 24, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
        <View style={{ height: 188, overflow: "hidden" }}>
          <LinearGradient colors={["#9FE3F0", "#CFF4FA", "#FFE3E4"]} locations={[0, 0.55, 1]} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
          <View style={{ position: "absolute", right: 26, top: 22, width: 54, height: 54, borderRadius: 27, backgroundColor: "#FFF0C4" }} />
          <View style={{ position: "absolute", right: 16, top: 12, width: 74, height: 74, borderRadius: 37, backgroundColor: "rgba(255,240,196,0.35)" }} />
          {/* the sea, then the sand */}
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 44, height: 22, backgroundColor: "#8FDCEC" }} />
          <Row gap={0} style={{ position: "absolute", left: -10, bottom: 34, right: -10 }}>
            {Array.from({ length: 14 }, (_, i) => <View key={i} style={{ width: 34, height: 22, borderRadius: 17, backgroundColor: "#F6E4CC", marginRight: -6 }} />)}
          </Row>
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 46, backgroundColor: "#F6E4CC" }} />
          <Text style={[hand(c.blueInk, 32), { position: "absolute", left: 18, top: 16, transform: [{ rotate: "-3deg" }] }]}>move-out swap</Text>
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 6, alignItems: "center" }}><GooseBuggy width={210} /></View>
        </View>
        <View style={{ padding: 16, gap: 10 }}>
          {s.live ? (
            <Row gap={8} style={{ alignItems: "baseline" }}><T size={38} weight="display" style={{ letterSpacing: -1, lineHeight: 42 }}>open now</T>{tiny(c.pink, c.pinkInk, s.live)}</Row>
          ) : (
            <Row gap={8} style={{ alignItems: "baseline" }}>
              <T size={48} weight="display" style={{ letterSpacing: -1.5, lineHeight: 50 }}>{s.days}</T>
              <T size={15} weight="bold" color={c.muted2}>{s.days === 1 ? "day" : "days"} till it opens</T>
            </Row>
          )}
          <T size={14} color={c.muted2} style={{ lineHeight: 20 }}>every may people move out and toss perfectly good stuff. around move-out and move-in, rally turns into a free and cheap swap for everything in your dorm.</T>
          <Row gap={8} style={{ marginTop: 2 }}>
            {s.live
              ? <Pressable onPress={() => router.push("/market")} style={({ pressed }) => ({ flex: 1, height: 46, borderRadius: 23, overflow: "hidden", alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.97 : 1 }] })}><LinearGradient colors={[c.pink, c.blue]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} /><T size={14.5} weight="bold">browse the swap</T></Pressable>
              : <Pressable accessibilityState={{ selected: remind }} onPress={toggle} style={({ pressed }) => ({ flex: 1, height: 46, borderRadius: 23, overflow: "hidden", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: remind ? c.ink : "transparent", transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                  {remind ? null : <LinearGradient colors={[c.pink, c.blue]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />}
                  <View><Icon name={remind ? "check" : "bell"} size={15} color={remind ? c.bg : c.ink} /></View><T size={14.5} weight="bold" color={remind ? c.bg : c.ink}>{remind ? "we'll remind you" : "remind me"}</T>
                </Pressable>}
            <Pressable onPress={() => router.push("/market?add=1")} style={({ pressed }) => ({ flex: 1, height: 46, borderRadius: 23, backgroundColor: pressed ? c.press : c.soft, alignItems: "center", justifyContent: "center" })}><T size={14.5} weight="bold">{s.live ? "list your stuff" : "pre-list your stuff"}</T></Pressable>
          </Row>
        </View>
      </View>

      <T size={15} weight="black" style={{ marginTop: 6 }}>how it works</T>
      <View style={{ backgroundColor: c.card, borderRadius: 20, paddingHorizontal: 14, borderWidth: 1, borderColor: c.div }}>
        {STEPS.map(([title, desc], i) => (
          <Row key={title} gap={12} style={{ alignItems: "flex-start", paddingVertical: 13, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
            <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: i === 1 ? c.blue : c.pink, alignItems: "center", justifyContent: "center" }}><Icon name={(["camera", "check", "box"] as const)[i]} size={15} color={i === 1 ? c.blueInk : c.pinkInk} /></View>
            <View style={{ flex: 1, gap: 2 }}><T size={14.5} weight="black">{title}</T><T size={13} color={c.muted2} style={{ lineHeight: 18 }}>{desc}</T></View>
          </Row>
        ))}
      </View>

      <T size={15} weight="black" style={{ marginTop: 6 }}>when it's open</T>
      <Row gap={10} style={{ alignItems: "stretch" }}>
        <View style={{ flex: 1, backgroundColor: c.pinkTint, borderRadius: 20, padding: 14, gap: 4 }}>
          <Text style={hand(c.roseInk, 24)}>move-out</Text><T size={15} weight="black">apr 20 – may 15</T><T size={12.5} color={c.muted2}>sell or give away stuff before you leave</T>
        </View>
        <View style={{ flex: 1, backgroundColor: c.blueTint, borderRadius: 20, padding: 14, gap: 4 }}>
          <Text style={hand(c.blueInk, 24)}>move-in</Text><T size={15} weight="black">aug 15 – sep 10</T><T size={12.5} color={c.muted2}>stock your new room for cheap</T>
        </View>
      </Row>
      <Pressable onPress={() => router.push("/market")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 56, paddingHorizontal: 14, borderRadius: 18, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
        <Icon name="box" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>{n ? `see what's listed · ${n}` : "see what's listed"}</T><Icon name="chevron" size={14} color={c.muted} />
      </Pressable>
    </SidePage>
  );
}
