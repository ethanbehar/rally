import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import Head from "expo-router/head";
import { useLocalSearchParams } from "expo-router";
import { Linking, ScrollView, View } from "react-native";
import { Button, Loading, T } from "@/components/ui";
import { GetRally } from "@/components/GetRally";
import { useSession } from "@/hooks/session";
import { when } from "@/lib/format";
import { publicUrl, supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { router } from "expo-router";
import { useEffect } from "react";
import * as api from "@/lib/api";

/** Public event page for share links. Signed-out visitors see what's on the poster only. */
export default function PublicEvent() {
  const c = useColors();
  const { id, s: ref } = useLocalSearchParams<{ id: string; s?: string }>();
  const { session } = useSession();
  const q = useQuery({ queryKey: ["publicEvent", id], queryFn: async () => (await supabase.rpc("public_event_by", { k: id })).data?.[0] ?? null });
  useEffect(() => { if (id) api.logShareOpen(id, "event", ref); }, [id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const e = q.data as any;
  if (q.isLoading) return <Loading />;
  if (!e) return <View style={{ flex: 1, backgroundColor: c.bg, padding: 24 }}><T size={18} weight="bold">this event isn't public</T></View>;
  const cover = publicUrl("media", e.cover_path);
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: "center", padding: 20 }}>
      <Head>
        <title>{`${e.title} · rally`}</title>
        <meta property="og:title" content={e.title} />
        <meta property="og:description" content={`${when(e.starts_at)}${e.location_name ? " · " + e.location_name : ""} · hosted by ${e.host_name}`} />
        {cover ? <meta property="og:image" content={cover} /> : null}
      </Head>
      <View style={{ width: "100%", maxWidth: 560, gap: 14 }}>
        {cover ? <Image source={{ uri: cover }} style={{ width: "100%", aspectRatio: 4 / 5, borderRadius: 18 }} contentFit="cover" /> : null}
        <T size={30} weight="display" asis>{e.title}</T>
        <T size={16} color={c.muted2} asis>{when(e.starts_at)}{e.location_name ? " · " + e.location_name : ""}</T>
        <T size={15}>hosted by <T size={15} weight="bold" asis>{e.host_name}</T> · {e.school}</T>
        {e.description ? <T size={16} asis>{e.description}</T> : null}
        {e.going_count ? <T size={14} weight="bold" color={c.roseInk}>{e.going_count} going</T> : null}
        <GetRally open={`/event/${e.id}`} label="get rally to rsvp" />
      </View>
    </ScrollView>
  );
}
