import { recapSeason } from "@/components/HomeExtras";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, router } from "expo-router";
import { useState } from "react";
import { Pressable, Share, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Appear, Loading, T } from "@/components/ui";
import { useIsAdmin, useMe, useWrapped } from "@/hooks/data";
import { firstName } from "@/lib/format";
import { dollars } from "@/lib/taskFlow";

import { rad, fx } from "@/lib/theme";
const CREAM = fx.creamWarm;
const WASH: [string, string, string][] = [[fx.washSea, "#AFAFA3", fx.washRose], [fx.washSlate, fx.washSage, fx.washTan], [fx.washClay, fx.washStone, fx.washMint], [fx.washLav, fx.washMist, fx.washOlive], [fx.washRose, fx.washTan, fx.washTeal]];

/** A look back at your year: one big number per page, tap to move through them. */
export default function Wrapped() {
  const me = useMe();
  const q = useWrapped();
  const [i, setI] = useState(0);
  // not open to everyone yet: admins can look at it while it's being finished
  const admin = useIsAdmin();
  // open to everyone in the last weeks of a semester; the team can look any time
  if (admin.data === false && !recapSeason()) return <Redirect href="/" />;
  if (q.isLoading || !me.data) return <View style={{ flex: 1, backgroundColor: fx.washSea }}><SafeAreaView><Loading /></SafeAreaView></View>;
  const w = q.data;
  const pages: { big: string; line: string; sub?: string }[] = w ? [
    { big: String(w.year), line: `${firstName(me.data.full_name)}, here's your year on rally`, sub: "tap to go through it" },
    { big: String(w.events), line: w.events === 1 ? "event you went to" : "events you went to", sub: [w.checked_in ? `${w.checked_in} checked in at the door` : null, w.hosted ? `${w.hosted} you hosted` : null].filter(Boolean).join(" · ") || undefined },
    ...(w.top_org ? [{ big: w.top_org, line: "is where you showed up most", sub: w.top_org_events ? `${w.top_org_events} ${w.top_org_events === 1 ? "event" : "events"} with them` : undefined }] : []),
    ...(w.tasks_done || w.tasks_posted ? [{ big: w.earned_cents ? dollars(w.earned_cents) : String(w.tasks_done + w.tasks_posted), line: w.earned_cents ? "earned helping people out" : "tasks you were part of", sub: [w.tasks_done ? `${w.tasks_done} done for others` : null, w.tasks_posted ? `${w.tasks_posted} done for you` : null].filter(Boolean).join(" · ") || undefined }] : []),
    { big: String(w.friends), line: w.friends === 1 ? "friend on rally" : "friends on rally", sub: [w.orgs ? `${w.orgs} ${w.orgs === 1 ? "org" : "orgs"}` : null, w.messages ? `${w.messages} messages sent` : null, w.pins ? `${w.pins} pins dropped` : null].filter(Boolean).join(" · ") || undefined },
    { big: "that's a wrap", line: "see you out there", sub: "share it with your friends" },
  ] : [{ big: "soon", line: "your year on rally shows up here once you've been around a bit" }];
  const p = pages[Math.min(i, pages.length - 1)];
  const last = i >= pages.length - 1;
  const summary = w ? `my ${w.year} on rally: ${w.events} events${w.top_org ? `, mostly with ${w.top_org}` : ""}${w.tasks_done ? `, ${w.tasks_done} tasks done` : ""}, ${w.friends} friends · https://${process.env.EXPO_PUBLIC_DOMAIN}` : "";

  return (
    <LinearGradient colors={WASH[i % WASH.length]} start={{ x: 0, y: 0.1 }} end={{ x: 1, y: 0.9 }} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", gap: 4, paddingHorizontal: 12, paddingTop: 8 }}>
          {pages.map((_, n) => <View key={n} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: n <= i ? CREAM : "rgba(255,251,242,0.35)" }} />)}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", padding: 12 }}>
          <Pressable accessibilityLabel="Close" hitSlop={10} onPress={() => (router.canGoBack() ? router.back() : router.replace("/you"))}><Icon name="close" size={24} color={CREAM} /></Pressable>
        </View>
        <Pressable accessibilityLabel={last ? "Start over" : "Next"} style={{ flex: 1, justifyContent: "center", padding: 28 }} onPress={() => setI(last ? 0 : i + 1)}>
          <Appear key={i} from={24}>
            <T size={p.big.length > 12 ? 44 : p.big.length > 6 ? 64 : 104} weight="display" color={CREAM} asis style={{ textShadowColor: "rgba(60,40,30,0.25)", textShadowRadius: 10, textShadowOffset: { width: 0, height: 2 } }}>{p.big}</T>
            <T size={24} weight="display" color={CREAM} asis style={{ marginTop: 6 }}>{p.line}</T>
            {p.sub ? <T size={15} weight="bold" color={CREAM} asis style={{ marginTop: 10, opacity: 0.92 }}>{p.sub}</T> : null}
          </Appear>
        </Pressable>
        {last && w ? (
          <View style={{ padding: 20 }}>
            <Pressable accessibilityRole="button" onPress={() => Share.share({ message: summary }).catch(() => {})} style={{ height: 52, borderRadius: rad.lg, backgroundColor: CREAM, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <Icon name="share" size={18} color={fx.ink} /><T size={16} weight="black" color={fx.ink}>share</T>
            </Pressable>
          </View>
        ) : null}
      </SafeAreaView>
    </LinearGradient>
  );
}
