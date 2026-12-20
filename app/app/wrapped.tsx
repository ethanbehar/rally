// Your semester on rally: a handful of pages you tap through. Each is one of the app's own soft colours with a big
// number, photos from events you went to, and the goose riding a little further across the bottom on every page.
// It rises in its own layer (a Modal), so it opens over whatever it was opened from, settings included.
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Redirect, router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Platform, Pressable, Share, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GooseRide, type Ride } from "@/components/GooseRide";
import { recapEnough, recapKey, recapSeason } from "@/components/HomeExtras";
import { Icon } from "@/components/Icon";
import { Appear, Loading, T } from "@/components/ui";
import { useIsAdmin, useMe, useWrapped } from "@/hooks/data";
import * as api from "@/lib/api";
import { firstName } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import { dollars } from "@/lib/taskFlow";
import { rad, useIsDark, fx } from "@/lib/theme";

// the recap's own paper colours, and deeper ones of the same hues in dark mode
const pal = (dark: boolean) => dark
  ? { INK: "#F1E6DC", SOFT: "#CBBCB0", CARD: "#3A302A", PAPER: ["#283A3F", "#3B3524", "#40292D", "#2D3527", "#45302A", "#3A3027", "#283A3F"] }
  : { INK: fx.ink, SOFT: "#6E5A50", CARD: fx.cream, PAPER: [fx.denimSoft, fx.butter, "#ffd5d8", "#DCE5D2", "#F3B9A6", "#EBD7C3", fx.denimSoft] };
const RIDES: Ride[] = ["run", "bike", "buggy", "boat", "plane", "rocket", "rocket"];

/** A few photos set down like prints on a table, each tipped a little. */
function Prints({ paths, size }: { paths: string[]; size: number }) {
  const { CARD } = pal(useIsDark());
  const tilt = ["-6deg", "4deg", "-2deg"];
  if (!paths.length) return null;
  return (
    <View style={{ height: size + 26, flexDirection: "row", justifyContent: "center", marginBottom: 18 }}>
      {paths.slice(0, 3).map((p, i) => (
        <View key={p} style={{ marginLeft: i ? -size * 0.22 : 0, padding: 6, paddingBottom: 18, backgroundColor: CARD, borderRadius: 6, transform: [{ rotate: tilt[i] }, { translateY: i === 1 ? 10 : 0 }], shadowColor: "#3a2a20", shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } }}>
          <Image source={{ uri: publicUrl("media", p)! }} style={{ width: size, height: size, borderRadius: 3, backgroundColor: "#eadfd2" }} contentFit="cover" />
        </View>
      ))}
    </View>
  );
}

export default function Wrapped() {
  const { INK, SOFT, CARD, PAPER } = pal(useIsDark());
  const me = useMe();
  const q = useWrapped();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [i, setI] = useState(0);
  const admin = useIsAdmin();
  const photos = useQuery({ queryKey: ["wrappedPhotos"], queryFn: api.wrappedPhotos, staleTime: 10 * 60_000 });
  const ride = useRef(new Animated.Value(0)).current;
  // opening it once moves it off the feed: after that it lives on your profile
  useEffect(() => { AsyncStorage.setItem(recapKey(), "1").catch(() => {}); }, []);
  const w = q.data;
  type Page = { big: string; line: string; sub?: string; pics?: string[] };
  const ph = photos.data ?? [];
  const term = new Date().getMonth() > 6 ? "fall" : "spring";
  const pages: Page[] = w && me.data ? [
    { big: `${term} ${w.year}`, line: `${firstName(me.data.full_name)}, here's your semester on rally`, sub: "tap to go through it", pics: ph.slice(0, 3) },
    { big: String(w.events), line: w.events === 1 ? "event you went to" : "events you went to", sub: [w.checked_in ? `${w.checked_in} checked in at the door` : null, w.hosted ? `${w.hosted} you hosted` : null].filter(Boolean).join(" · ") || undefined, pics: ph.slice(3, 6).length ? ph.slice(3, 6) : ph.slice(0, 3) },
    ...(w.top_org ? [{ big: w.top_org, line: "is where you showed up most", sub: w.top_org_events ? `${w.top_org_events} ${w.top_org_events === 1 ? "event" : "events"} with them` : undefined }] : []),
    ...(w.tasks_done || w.tasks_posted ? [{ big: w.earned_cents ? dollars(w.earned_cents) : String(w.tasks_done + w.tasks_posted), line: w.earned_cents ? "earned helping people out" : "tasks you were part of", sub: [w.tasks_done ? `${w.tasks_done} done for others` : null, w.tasks_posted ? `${w.tasks_posted} you posted` : null].filter(Boolean).join(" · ") || undefined }] : []),
    { big: String(w.friends), line: w.friends === 1 ? "friend on rally" : "friends on rally", sub: [w.orgs ? `${w.orgs} ${w.orgs === 1 ? "org" : "orgs"}` : null, w.messages ? `${w.messages} messages sent` : null, w.pins ? `${w.pins} pins dropped` : null].filter(Boolean).join(" · ") || undefined },
  ] : [];
  const total = pages.length + 1;   // the last page is the card to share
  const at = Math.min(i, total - 1), last = at === total - 1;
  useEffect(() => { Animated.timing(ride, { toValue: total > 1 ? at / (total - 1) : 0, duration: 650, easing: Easing.bezier(0.3, 0.7, 0.2, 1), useNativeDriver: Platform.OS !== "web" }).start(); }, [at, total, ride]);
  const closeIt = () => (router.canGoBack() ? router.back() : router.replace("/you"));
  // the team can look any time; everyone else in the last weeks of a term, once they've done enough for it to say something
  if (admin.data === false && !recapSeason()) return <Redirect href="/" />;
  const loading = q.isLoading || !me.data;
  const thin = !loading && admin.data === false && !recapEnough(w);
  const summary = w ? `my ${term} on rally: ${w.events} events${w.top_org ? `, mostly with ${w.top_org}` : ""}${w.tasks_done ? `, ${w.tasks_done} tasks done` : ""}, ${w.friends} friends · https://${process.env.EXPO_PUBLIC_DOMAIN}` : "";
  const p = pages[at];
  const stats: [string, string][] = w ? [[String(w.events), "events"], [String(w.friends), "friends"], [String(w.orgs), w.orgs === 1 ? "org" : "orgs"], ...(w.tasks_done ? [[String(w.tasks_done), "tasks done"] as [string, string]] : [])] : [];
  return (
    <Modal visible transparent animationType="fade" onRequestClose={closeIt}>
      <View style={{ flex: 1, backgroundColor: PAPER[at % PAPER.length], paddingTop: insets.top }} onTouchStart={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()}>
        <View style={{ flexDirection: "row", gap: 4, paddingHorizontal: 12, paddingTop: 8 }}>
          {Array.from({ length: total }).map((_, n) => <View key={n} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: n <= at ? INK : INK + "2e" }} />)}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingTop: 10 }}>
          <T size={15} weight="display" color={INK} style={{ flex: 1 }}>rally</T>
          <Pressable accessibilityLabel="Close" hitSlop={10} onPress={closeIt} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: CARD + "b3" }}><Icon name="close" size={14} color={INK} stroke={2.6} /></Pressable>
        </View>
        {loading ? <Loading /> : thin || !pages.length ? (
          <View style={{ flex: 1, justifyContent: "center", padding: 28, gap: 8 }}>
            <T size={44} weight="display" color={INK}>not yet</T>
            <T size={18} weight="bold" color={SOFT}>your recap fills in once you've been to a few things. go to three events and come back.</T>
          </View>
        ) : (
          <Pressable accessibilityLabel={last ? "Start over" : "Next"} style={{ flex: 1, justifyContent: "center", padding: 26 }} onPress={() => setI(last ? 0 : at + 1)}>
            {last ? (
              <Appear key="card" from={24}>
                {/* the one to screenshot: everything on a single card */}
                <View style={{ borderRadius: 24, backgroundColor: CARD, padding: 20, gap: 14, borderWidth: 2, borderColor: INK }}>
                  <View><T size={14} weight="black" color={SOFT} asis>{term} {w!.year} · {firstName(me.data!.full_name).toLowerCase()}</T><T size={30} weight="display" color={INK}>my semester on rally</T></View>
                  <Prints paths={ph.slice(0, 3)} size={Math.min(92, (width - 150) / 2.4)} />
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {stats.map(([n, l]) => <View key={l} style={{ flexGrow: 1, minWidth: "44%", padding: 12, borderRadius: rad.md, backgroundColor: PAPER[(stats.findIndex((s) => s[1] === l)) % 5] }}><T size={30} weight="display" color={INK} asis>{n}</T><T size={13} weight="bold" color={SOFT}>{l}</T></View>)}
                  </View>
                  {w!.top_org ? <T size={14.5} weight="bold" color={INK} asis>mostly with {w!.top_org}</T> : null}
                </View>
              </Appear>
            ) : (
              <Appear key={at} from={24}>
                <Prints paths={p.pics ?? []} size={Math.min(120, (width - 110) / 2.3)} />
                <T size={p.big.length > 12 ? 42 : p.big.length > 6 ? 60 : 108} weight="display" color={INK} asis style={{ lineHeight: p.big.length > 12 ? 46 : p.big.length > 6 ? 64 : 110 }}>{p.big}</T>
                <T size={24} weight="display" color={INK} asis style={{ marginTop: 6 }}>{p.line}</T>
                {p.sub ? <T size={15} weight="bold" color={SOFT} asis style={{ marginTop: 10 }}>{p.sub}</T> : null}
              </Appear>
            )}
          </Pressable>
        )}
        {/* the duck makes its way across as you go, on a different ride each page */}
        <View pointerEvents="none" style={{ height: 70, marginBottom: last ? 0 : insets.bottom + 14 }}>
          <View style={{ position: "absolute", left: 20, right: 20, bottom: 8, borderBottomWidth: 2, borderStyle: "dashed", borderColor: INK + "4d" }} />
          <Animated.View style={{ position: "absolute", bottom: 10, left: 14, transform: [{ translateX: ride.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(0, width - 28 - 86)] }) }] }}>
            <GooseRide ride={RIDES[at % RIDES.length]} height={56} play={false} />
          </Animated.View>
        </View>
        {last && !loading && !thin && w ? (
          <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 16 }}>
            <Pressable accessibilityRole="button" onPress={() => Share.share({ message: summary }).catch(() => {})} style={{ height: 52, borderRadius: rad.lg, backgroundColor: INK, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <Icon name="share" size={18} color={CARD} /><T size={16} weight="black" color={CARD}>share it</T>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
