import { Tag } from "@/components/Tag";
import { pol, polished } from "@/lib/frost";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Head from "expo-router/head";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarSheet } from "@/components/CalendarSheet";
import { Icon } from "@/components/Icon";
import { Avatar, Logo, T, useToast } from "@/components/ui";
import { useSession } from "@/hooks/session";
import * as api from "@/lib/api";
import { when } from "@/lib/format";
import { costBits, groupChatText, urgency } from "@/lib/eventFacts";
import { publicEventFacts } from "@/lib/eventFactsApi";
import { publicUrl, supabase } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

const cream = fx.creamWarm;
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "tonight", "tomorrow", "in 3 days": how close it is, in the words you'd say it. */
function soon(iso: string): string | null {
  const t = new Date(iso), now = new Date();
  const days = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400e3);
  if (t.getTime() < now.getTime() - 3 * 3600e3) return null;
  if (days <= 0) return t.getHours() >= 17 ? "tonight" : "today";
  if (days === 1) return "tomorrow";
  return days < 7 ? `in ${days} days` : days < 14 ? "next week" : null;
}

/** The page a shared event link opens for anyone, signed in or not. It's a poster: the photo fills the screen with
 *  the event written on it, the details sit on a sheet below, and one button at the bottom gets you in. Only what's
 *  already public (what a paper flyer would say) is shown. */
export default function PublicEvent() {
  const c = useColors();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const { id, s: ref } = useLocalSearchParams<{ id: string; s?: string }>();
  const { session } = useSession();
  const [cal, setCal] = useState(false);
  const q = useQuery({ queryKey: ["publicEvent", id], queryFn: async () => (await supabase.rpc("public_event_by", { k: id })).data?.[0] ?? null });
  useEffect(() => { if (id) api.logShareOpen(id, "event", ref); }, [id]);   // eslint-disable-line react-hooks/exhaustive-deps
  // opened from someone's link: say who ("Maya invited you")
  // what the group chat asks next: how much, what's free, how many spots, by when (see src/lib/eventFacts.ts)
  const facts = useQuery({ queryKey: ["publicEventFacts", id], queryFn: () => publicEventFacts(String(id)), enabled: !!id, staleTime: 60_000 });
  const who = useQuery({ queryKey: ["sharer", ref], queryFn: async () => (await supabase.rpc("sharer", { code: ref })).data as { first: string } | null, enabled: !!ref });
  const e = q.data as any;
  // a plain page while it loads, not the app's loading screen: this is the website
  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  if (!e) return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: "center", justifyContent: "center", padding: 28, gap: 10 }}>
      <Logo height={44} />
      <T size={22} weight="display" center>this event isn't public</T>
      <T size={14.5} color={c.muted2} center>it may be for members only, or it's over. sign in to see what's on at your school.</T>
      <Pressable accessibilityRole="button" onPress={() => router.push(session ? "/" : "/join")} style={{ marginTop: 6, height: 44, paddingHorizontal: 22, borderRadius: rad.md, ...pol(c, c.ink), justifyContent: "center" }}><T size={15} weight="bold" color={c.bg}>{session ? "open rally" : "get rally"}</T></Pressable>
    </View>
  );
  const cover = publicUrl("media", e.cover_path);
  const logo = publicUrl("media", e.host_logo);
  const start = new Date(e.starts_at);
  const near = soon(e.starts_at);
  const posterH = Math.max(430, Math.min(640, Math.round(H * 0.7)));
  const go = () => router.push((session ? `/event/${e.id}${ref ? `?from=${encodeURIComponent(ref)}` : ""}` : "/join") as never);
  const share = async () => {
    const url = `https://${process.env.EXPO_PUBLIC_DOMAIN}/e/${e.share_code ?? e.id}`;
    // one message that can be forwarded as it is: what, when, where, what it costs, why answer now, and the link
    const msg = groupChatText({ title: e.title, when: when(e.starts_at), where: e.location_name, going: e.going_count }, facts.data, url);
    try { if (Platform.OS === "web" && (navigator as any).share) await (navigator as any).share({ text: msg }); else if (Platform.OS === "web") { await navigator.clipboard.writeText(msg); toast("copied · paste it in the chat"); } } catch { /* closed */ }
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Head>
        <title>{`${e.title} · rally`}</title>
        <meta property="og:title" content={e.title} />
        <meta property="og:description" content={`${when(e.starts_at)}${e.location_name ? " · " + e.location_name : ""} · hosted by ${e.host_name}`} />
        {cover ? <meta property="og:image" content={cover} /> : null}
      </Head>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: "center", paddingBottom: 130 + insets.bottom }}>
        <View style={{ width: "100%", maxWidth: 560 }}>
          {/* the poster */}
          <View style={{ height: posterH, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, overflow: "hidden", backgroundColor: fx.washSlate }}>
            {cover ? <Image source={{ uri: cover }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />
              : <LinearGradient colors={[fx.washSlate, "#C9A7B0", "#E8C9A0"]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />}
            <LinearGradient colors={["rgba(30,20,15,0.5)", "rgba(30,20,15,0)", "rgba(30,20,15,0)", "rgba(30,20,15,0.82)"]} locations={[0, 0.24, 0.42, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
            <View style={{ flex: 1, paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: 22, justifyContent: "space-between" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Pressable accessibilityLabel="rally" onPress={() => router.push(session ? "/" : "/welcome")} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                  <Logo height={30} />
                  <T size={22} weight="display" color={cream}>rally</T>
                </Pressable>
                <View style={{ flex: 1 }} />
                <Tag bg={"rgba(255,253,246,0.2)"} fg={cream}>{e.school}</Tag>
              </View>
              <View style={{ gap: 10 }}>
                {/* the one handwritten thing on the page */}
                <T size={22} weight="display" color="#FFE9A8" style={{ textShadowColor: "rgba(20,14,10,0.5)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }}>{who.data?.first ? `${who.data.first} invited you${near ? ` · ${near}` : ""}` : near ? `you're invited · ${near}` : "you're invited"}</T>
                <T size={38} weight="display" color={cream} asis style={{ lineHeight: 41, letterSpacing: 0.2 }}>{e.title}</T>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Avatar name={e.host_name ?? "rally"} path={null} size={26} square />
                  {logo ? <Image source={{ uri: logo }} style={{ position: "absolute", left: 0, width: 26, height: 26, borderRadius: rad.sm }} contentFit="cover" /> : null}
                  <T size={14.5} weight="bold" color={cream} asis lines={1} style={{ flexShrink: 1 }}>{e.host_name}</T>
                </View>
              </View>
            </View>
          </View>

          {/* the facts, the way a ticket has them */}
          <View style={{ marginTop: -18, marginHorizontal: 14, borderRadius: 22, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, flexDirection: "row", alignItems: "stretch", shadowColor: fx.shadow, shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }}>
            <View style={{ width: 78, alignItems: "center", justifyContent: "center", paddingVertical: 14, borderRightWidth: 1.5, borderRightColor: c.line, borderStyle: "dashed" }}>
              <T size={12.5} weight="black" color={c.roseInk}>{MON[start.getMonth()]}</T>
              <T size={32} weight="display" style={{ lineHeight: 34 }}>{start.getDate()}</T>
            </View>
            <View style={{ flex: 1, minWidth: 0, paddingVertical: 14, paddingHorizontal: 14, gap: 5, justifyContent: "center" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><Icon name="clock" size={14} color={c.muted2} /><T size={15} weight="bold" asis lines={1} style={{ flexShrink: 1 }}>{when(e.starts_at)}</T></View>
              {e.location_name ? <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><Icon name="pin" size={14} color={c.muted2} /><T size={15} weight="bold" asis lines={1} style={{ flexShrink: 1 }}>{e.location_name}</T></View> : null}
              {costBits(facts.data).length ? <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><Icon name="dollar" size={14} color={c.muted2} /><T size={15} weight="bold" asis lines={1} style={{ flexShrink: 1 }}>{costBits(facts.data).join(" · ")}</T></View> : null}
              {facts.data?.bring ? <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><Icon name="box" size={14} color={c.muted2} /><T size={14.5} asis lines={1} style={{ flexShrink: 1 }}>bring {facts.data.bring}</T></View> : null}
              {e.going_count ? <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><Icon name="social" size={14} color={c.muted2} /><T size={14} color={c.muted2}>{e.going_count} going so far</T></View> : null}
              {/* the reason to answer now, when there is one */}
              {urgency(facts.data) ? <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><Icon name="clock" size={14} color={c.roseInk} /><T size={14.5} weight="bold" color={c.roseInk} asis>{urgency(facts.data)}</T></View> : null}
            </View>
          </View>

          <View style={{ paddingHorizontal: 14, paddingTop: 12, gap: 12 }}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable accessibilityRole="button" onPress={() => setCal(true)} style={({ pressed }) => ({ flex: 1, height: 40, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}><Icon name="cal" size={15} color={c.ink} /><T size={13.5} weight="bold">add to calendar</T></Pressable>
              <Pressable accessibilityRole="button" onPress={share} style={({ pressed }) => ({ flex: 1, height: 40, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}><Icon name="send" size={14} color={c.ink} /><T size={13.5} weight="bold">send to the group chat</T></Pressable>
            </View>
            {e.description ? (
              <View style={{ padding: 16, borderRadius: rad.xl, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 6 }}>
                <T size={12.5} weight="black" color={c.muted2}>from {e.host_name}</T>
                <T size={16} asis style={{ lineHeight: 23 }}>{e.description}</T>
              </View>
            ) : null}
            {/* what rally is, for someone who has never seen it: three plain lines, not a pitch */}
            {session ? null : (
              <View style={{ padding: 16, borderRadius: rad.xl, backgroundColor: c.pink, gap: 10 }}>
                <T size={19} weight="display">this is on rally, the app for {String(e.school ?? "your campus").toLowerCase() === "your campus" ? "your campus" : <T size={19} weight="display" asis>{e.school}</T>}</T>
                {([["cal", "every event on campus, in one feed"], ["social", "see which friends are going before you commit"], ["dollar", "clubs, deals and paid tasks from other students"]] as const).map(([icon, line]) => (
                  <View key={line} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: "rgba(255,253,246,0.7)", alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={14} color={c.ink} /></View>
                    <T size={14.5} style={{ flex: 1 }}>{line}</T>
                  </View>
                ))}
                <T size={12.5} color={c.muted2}>students only · sign up with your school email</T>
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* the one thing to do, floating like every sheet in the app */}
      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center" }}>
        <View style={{ width: "100%", maxWidth: 560, paddingHorizontal: 10, paddingBottom: Math.max(10, insets.bottom) }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, paddingLeft: 16, borderRadius: 24, backgroundColor: "rgba(255,251,242,0.94)", borderWidth: 1, borderColor: c.div, shadowColor: fx.shadow, shadowOpacity: 0.2, shadowRadius: 22, shadowOffset: { width: 0, height: 8 }, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as object) : {}) }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={15} weight="black" asis lines={1}>{session ? e.title : "say you're going"}</T>
              <T size={12.5} color={c.muted2} lines={1}>{session ? "save it, see who's going" : e.going_count ? `join ${e.going_count} others on rally` : "it takes a minute with your school email"}</T>
            </View>
            <Pressable accessibilityRole="button" onPress={go} style={({ pressed }) => ({ height: 46, paddingHorizontal: 20, borderRadius: rad.lg, ...pol(c, pressed ? fx.inkDeep : c.ink), justifyContent: "center", transform: [{ scale: pressed ? 0.96 : 1 }] })}>
              <T size={15} weight="bold" color={c.bg}>{session ? "open in rally" : "get rally"}</T>
            </Pressable>
          </View>
        </View>
      </View>
      <CalendarSheet event={cal ? e : null} onClose={() => setCal(false)} />
    </View>
  );
}
