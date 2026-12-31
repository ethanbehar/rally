import { useMe } from "@/hooks/data";
import { ClubsHere } from "@/components/ClubsHere";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, T } from "@/components/ui";
import { useAccess } from "@/hooks/access";
import * as api from "@/lib/api";
import { POSES } from "@/lib/duck";
import { useColors } from "@/lib/theme";

/** What someone who came in on a claim link sees before launch, anywhere outside their club or creator page: rally opens in january, and here is the one
 *  thing to do until then. It is their home screen for now; when sign-ups open they get the whole app with no step. */
export default function Early() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const a = useAccess();
  const me = useMe();
  // sign-ups opened while they were away: straight into the app. asked again each time this screen opens or comes back
  useEffect(() => {
    void a.refetch();
    if (typeof document === "undefined") return;
    const again = () => { if (document.visibilityState === "visible") void a.refetch(); };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (a.open) router.replace("/" as never); }, [a.open]);
  const org = a.orgs[0], mine = a.creator;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24, paddingHorizontal: 24, gap: 12 }}>
      <Image source={POSES.scarf} style={{ width: 96, height: 96 }} contentFit="contain" />
      <T size={34} weight="display" style={{ lineHeight: 37 }}>opens in january</T>
      <T size={16} color={c.muted2} asis style={{ lineHeight: 23 }}>
        {org ? `you're in early. until rally opens you can set up ${org.name}'s page and add its events, so it's ready on day one.` : mine ? `you're in early. until rally opens you can set up ${mine.name}'s page and post shows, so it's ready on day one.` : "you're in early. open your claim link again to take over your page."}
      </T>
      {a.orgs.length ? (
        <View style={{ gap: 10, marginTop: 10 }}>
          {a.orgs.map((o, i) => <Button key={o.id} kind={i ? "soft" : "ink"} asis label={`open ${o.name}`} onPress={() => router.push(`/org/${o.id}` as never)} />)}
          <Button kind="soft" icon="cal" label="add an event" onPress={() => router.push(`/compose?kind=event&org=${org!.id}` as never)} />
        </View>
      ) : null}
      {mine ? (
        <View style={{ gap: 10, marginTop: a.orgs.length ? 0 : 10 }}>
          <Button kind={a.orgs.length ? "soft" : "ink"} asis label={`edit ${mine.name}`} onPress={() => router.push("/creator" as never)} />
          <Button kind="soft" icon="cal" label="post a show" onPress={() => router.push("/compose?kind=event&creator=1" as never)} />
        </View>
      ) : null}
      <View style={{ marginTop: 18 }}><ClubsHere schoolId={me.data?.school_id} skip={org?.id} words="also" /></View>
      <View style={{ flex: 1 }} />
      <Pressable accessibilityRole="button" onPress={() => api.signOut().catch(() => {})} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}><T size={14} weight="bold" color={c.muted2}>sign out</T></Pressable>
    </View>
  );
}
