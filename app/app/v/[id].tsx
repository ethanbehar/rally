import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import * as api from "@/lib/api";
import Head from "expo-router/head";
import { useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { Loading, T } from "@/components/ui";
import { GetRally } from "@/components/GetRally";
import { supabase } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

/** An event's vote for share links: the question and the choices. Voting happens in Rally. */
export default function PublicVote() {
  const c = useColors();
  const { id, s: ref } = useLocalSearchParams<{ id: string; s?: string }>();
  const q = useQuery({ queryKey: ["publicVote", id], queryFn: async () => (await supabase.rpc("public_vote_by", { k: id })).data as any, refetchInterval: 8000 });
  useEffect(() => { if (id) api.logShareOpen(id, "vote", ref); }, [id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const v = q.data;
  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  if (!v) return <View style={{ flex: 1, backgroundColor: c.bg, padding: 24 }}><T size={18} weight="bold">this vote isn't public</T></View>;
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: "center", padding: 20, paddingTop: 48, paddingBottom: 60 }}>
      <Head><title>{`${v.question} · rally`}</title><meta property="og:title" content={v.question} /><meta property="og:description" content={`a vote at ${v.event} · ${v.school}`} /></Head>
      <View style={{ width: "100%", maxWidth: 560, gap: 14 }}>
        <T size={14} weight="bold" color={c.roseInk} asis>{v.event} · {v.school}</T>
        <T size={30} weight="display" asis>{v.question}</T>
        <View style={{ gap: 8 }}>
          {(v.options as string[]).map((o, i) => <View key={i} style={{ padding: 14, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}><T size={16} weight="bold" asis>{o}</T></View>)}
        </View>
        <T size={13.5} color={c.muted2}>{v.open ? `voting is open · ${v.votes} ${v.votes === 1 ? "vote" : "votes"} so far` : `voting closed · ${v.votes} ${v.votes === 1 ? "vote" : "votes"}`}</T>
        <GetRally open={`/vote/${v.event_id}`} label="get rally to vote" />
      </View>
    </ScrollView>
  );
}
