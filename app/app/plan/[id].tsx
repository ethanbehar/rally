import { nameAmong } from "@/lib/format";
import { useMe } from "@/hooks/data";
import { answerPlan } from "@/components/Plans";
// One plan: what, where, when, who's in, and your answer. Whoever's in shares a chat.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Alert, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { planWhen } from "@/components/Plans";
import { Avatar, Button, Empty, Loading, Row, Screen, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export default function PlanPage() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["plan", id], queryFn: () => api.planGet(id!), enabled: !!id });
  if (q.isLoading) return <Screen title="plan"><Loading /></Screen>;
  const p = q.data;
  if (!p) return <Screen title="plan"><Empty title="this plan isn't open to you" sub="plans are between friends" /></Screen>;
  const inn = p.people.filter((x) => x.status === "in"), asked = p.people.filter((x) => x.status === "asked"), out = p.people.filter((x) => x.status === "out");
  const full = !!p.seats && inn.length >= p.seats;
  const answer = (yes: boolean) => answerPlan(qc, p, yes, toast, me.data?.id);
  const person = (x: api.PlanPerson, note?: string) => (
    <Pressable key={x.id} onPress={() => router.push(`/u/${x.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 }}>
      <Avatar name={x.full_name} path={x.avatar_path} id={x.id} size={36} />
      <T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{x.full_name}</T>
      {note ? <T size={12.5} color={c.muted2}>{note}</T> : null}
    </Pressable>
  );
  const faces = (list: api.PlanPerson[], dim: boolean) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 12 }}>
      {list.map((x) => (
        <Pressable key={x.id} accessibilityLabel={x.full_name} onPress={() => router.push(`/u/${x.id}`)} style={{ width: "20%", alignItems: "center", gap: 4, opacity: dim ? 0.55 : 1 }}>
          <Avatar name={x.full_name} path={x.avatar_path} id={x.id} size={48} />
          <T size={12} weight="semi" asis lines={1}>{x.id === me.data?.id ? "you" : nameAmong(x, p.people)}</T>
        </Pressable>
      ))}
    </View>
  );
  return (
    <Screen title="plan">
      <View style={{ padding: 18, gap: 14, borderRadius: 24, backgroundColor: c.wheatSoft }}>
        <Row gap={8}><Avatar name={p.host.full_name} path={p.host.avatar_path} id={p.host.id} size={26} /><T size={13} weight="bold" color={c.wheatInk} asis>{p.mine ? "your plan" : `${p.host.full_name.split(" ")[0]} invited you`}</T></Row>
        <Row gap={14} style={{ alignItems: "center" }}>
          {p.at ? (
            <View style={{ width: 62, borderRadius: 14, overflow: "hidden", backgroundColor: c.card, transform: [{ rotate: "-4deg" }], shadowColor: "#3A2A1C", shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}>
              <View style={{ height: 20, backgroundColor: c.rose, alignItems: "center", justifyContent: "center" }}><T size={10.5} weight="black" color="#fff" asis>{new Date(p.at).toLocaleDateString("en-US", { weekday: "short" }).toLowerCase()}</T></View>
              <View style={{ height: 42, alignItems: "center", justifyContent: "center" }}><T size={25} weight="display" asis>{new Date(p.at).getDate()}</T></View>
            </View>
          ) : null}
          <T size={27} weight="display" asis style={{ flex: 1, lineHeight: 31 }}>{p.what}</T>
        </Row>
        <View style={{ gap: 7 }}>
          <Row gap={9}><Icon name="clock" size={15} color={c.wheatInk} /><T size={14.5} weight="semi" asis>{planWhen(p.at)}</T></Row>
          {p.place ? <Row gap={9}><Icon name="pin" size={15} color={c.muted2} /><T size={14.5} weight="semi" asis style={{ flex: 1 }}>{p.place}</T></Row> : null}
          {/* the rest of the night, in order */}
          {(p.stops ?? []).length ? (
            <View style={{ width: "100%", gap: 8, marginTop: 6, paddingLeft: 4 }}>
              {p.stops!.map((st, n) => (
                <Row key={n} gap={10} style={{ alignItems: "flex-start" }}>
                  <View style={{ alignItems: "center", width: 14, paddingTop: 5 }}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.rose }} /></View>
                  <View style={{ flex: 1 }}>
                    <T size={15} weight="bold" asis>{st.what}</T>
                    {st.at || st.place ? <T size={13.5} color={c.muted2} asis>{[st.at ? new Date(st.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(" ", "") : null, st.place].filter(Boolean).join(" · ")}</T> : null}
                  </View>
                </Row>
              ))}
            </View>
          ) : null}
        </View>
        {p.cancelled ? <T size={14} weight="bold" color={c.danger}>this one was called off</T> : (
          p.mine ? (
            <Row gap={8}>
              {p.thread_id ? <View style={{ flex: 1 }}><Button label="open the chat" onPress={() => router.push(`/chat/${p.thread_id}`)} /></View> : <T size={13} color={c.muted2} style={{ flex: 1 }}>the chat opens when the first person says they're in</T>}
              <Button kind="outline" label="call it off" onPress={() => Alert.alert("call this plan off?", "everyone who said they're in gets told", [{ text: "keep it", style: "cancel" }, { text: "call it off", style: "destructive", onPress: async () => { try { await api.planCancel(p.id); q.refetch(); qc.invalidateQueries({ queryKey: ["plans"] }); toast("called off · everyone who was in has been told"); } catch (e) { toast(friendlyError(e)); } } }])} />
            </Row>
          ) : p.me === "in" ? (
            <Row gap={8}>
              <View style={{ flex: 1 }}>{p.thread_id ? <Button label="open the chat" onPress={() => router.push(`/chat/${p.thread_id}`)} /> : null}</View>
              <Button kind="outline" label="can't make it" onPress={() => answer(false)} />
            </Row>
          ) : (
            <Row gap={8}>
              <View style={{ flex: 1 }}><Button kind="soft" label="can't" onPress={() => answer(false)} /></View>
              <View style={{ flex: 2 }}><Button label={full ? "it's full" : "i'm in"} disabled={full} onPress={() => answer(true)} /></View>
            </Row>
          )
        )}
      </View>
      <T size={13} weight="black" color={c.muted2}>in · {p.seats ? `${inn.length} of ${p.seats}` : inn.length}</T>
      {faces(inn, false)}
      {asked.length ? (<><T size={13} weight="black" color={c.muted2}>haven't answered</T>{faces(asked, true)}</>) : null}
      {out.length ? (<><T size={13} weight="black" color={c.muted2}>can't make it</T>{faces(out, true)}</>) : null}
      {p.everyone ? <T size={12.5} color={c.muted2}>any friend of {p.mine ? "yours" : p.host.full_name.split(" ")[0] + "'s"} can join until it's full.</T> : null}
    </Screen>
  );
}
