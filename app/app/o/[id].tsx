import { schoolKey } from "@/lib/schoolKey";
import * as api from "@/lib/api";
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
import { useColors, rad } from "@/lib/theme";

/** A club's public page for share links: what it is, how many members, what's coming up. No member list. */
export default function PublicOrg() {
  const c = useColors();
  const { id, s: ref } = useLocalSearchParams<{ id: string; s?: string }>();
  const q = useQuery({ queryKey: ["publicOrg", id], queryFn: async () => (await supabase.rpc("public_org_by", { k: id })).data as any });
  useEffect(() => { if (id) api.logShareOpen(id, "org", ref); }, [id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const o = q.data;
  // clubs now live at /clubs/<school>/<slug>; send old links there
  useEffect(() => { supabase.auth.getSession().then(({ data: ses }) => { if (!ses.session) supabase.rpc("public_org_home", { o: id }).then(({ data }) => { const h = data as { school: string; slug: string } | null; if (h?.slug) router.replace(`/clubs/${h.school}/${h.slug}` as never); }, () => {}); }); }, [id]);
  // signed in: straight into the club in the app instead of its public page
  useEffect(() => { if (q.data?.id) supabase.auth.getSession().then(({ data }) => { if (data.session) router.replace(`/org/${q.data.id}` as never); }); }, [q.data?.id]);
  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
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
        {banner ? <Image source={{ uri: banner }} style={{ width: "100%", height: 160, borderRadius: rad.lg }} contentFit="cover" /> : null}
        <Row gap={12}>
          <Avatar name={o.name} path={o.logo_path} id={o.id} size={64} square bg={o.color} />
          <View style={{ flex: 1 }}><T size={26} weight="display" asis>{o.name}</T><T size={14} color={c.muted2} asis>{o.school} · {o.members} {o.members === 1 ? "member" : "members"}</T></View>
        </Row>
        {o.tagline ? <T size={16} weight="bold" asis>{o.tagline}</T> : null}
        {o.about ? <T size={15.5} asis style={{ lineHeight: 22 }}>{o.about}</T> : null}
        {o.events_count ? <T size={15} weight="bold" color={c.roseInk}>{o.events_count} event{o.events_count === 1 ? "" : "s"} coming up · see them in the app</T> : null}
        <GetRally open={`/org/${o.id}`} label="get rally to join" />
        <T size={13} weight="bold" color={c.muted2} center asis onPress={() => router.push(`/visit/${schoolKey(String(o.school))}`)}>more at {o.school}</T>
      </View>
    </ScrollView>
  );
}
