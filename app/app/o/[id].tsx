import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import Head from "expo-router/head";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Avatar, Loading, Row, T } from "@/components/ui";
import { GetRally } from "@/components/GetRally";
import { when } from "@/lib/format";
import { publicUrl, supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

/** A club's public page for share links: what it is, how many members, what's coming up. No member list. */
export default function PublicOrg() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["publicOrg", id], queryFn: async () => (await supabase.rpc("public_org", { o: id })).data as any });
  const o = q.data;
  // clubs now live at /clubs/<school>/<slug>; send old links there
  useEffect(() => { supabase.rpc("public_org_home", { o: id }).then(({ data }) => { const h = data as { school: string; slug: string } | null; if (h?.slug) router.replace(`/clubs/${h.school}/${h.slug}` as never); }, () => {}); }, [id]);
  if (q.isLoading) return <Loading />;
  if (!o) return <View style={{ flex: 1, backgroundColor: c.bg, padding: 24, gap: 12 }}><T size={18} weight="bold">this club isn't public</T><T size={14} weight="bold" color={c.muted2} onPress={() => router.replace("/welcome")}>what's rally?</T></View>;
  const banner = publicUrl("media", o.banner_path);
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: "center", padding: 20, paddingBottom: 60 }}>
      <Head>
        <title>{`${o.name} · rally`}</title>
        <meta property="og:title" content={`${o.name} at ${o.school}`} />
        <meta property="og:description" content={o.tagline ?? o.about ?? `${o.members} members on rally`} />
        {banner ? <meta property="og:image" content={banner} /> : null}
      </Head>
      <View style={{ width: "100%", maxWidth: 560, gap: 14 }}>
        {banner ? <Image source={{ uri: banner }} style={{ width: "100%", height: 160, borderRadius: 18 }} contentFit="cover" /> : null}
        <Row gap={12}>
          <Avatar name={o.name} path={o.logo_path} size={64} square bg={o.color} />
          <View style={{ flex: 1 }}><T size={26} weight="display" asis>{o.name}</T><T size={14} color={c.muted2} asis>{o.school} · {o.members} {o.members === 1 ? "member" : "members"}</T></View>
        </Row>
        {o.tagline ? <T size={16} weight="bold" asis>{o.tagline}</T> : null}
        {o.about ? <T size={15.5} asis style={{ lineHeight: 22 }}>{o.about}</T> : null}
        {o.events?.length ? (
          <View style={{ gap: 8 }}>
            <T size={13} weight="black" color={c.muted2}>coming up</T>
            {o.events.map((e: any) => (
              <Pressable key={e.id} onPress={() => router.push(`/e/${e.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
                {e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ width: 48, height: 48, borderRadius: 10 }} contentFit="cover" /> : <View style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: c.soft }} />}
                <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{e.title}</T><T size={13} color={c.muted2} asis lines={1}>{when(e.starts_at)}{e.location_name ? " · " + e.location_name : ""}</T></View>
              </Pressable>
            ))}
          </View>
        ) : null}
        <GetRally open={`/org/${o.id}`} label="get rally to join" />
        <T size={13} weight="bold" color={c.muted2} center asis onPress={() => router.push(`/visit/${String(o.school).toLowerCase()}`)}>more at {o.school}</T>
      </View>
    </ScrollView>
  );
}
