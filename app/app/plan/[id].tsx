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
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["plan", id], queryFn: () => api.planGet(id!), enabled: !!id });
  if (q.isLoading) return <Screen title="plan"><Loading /></Screen>;
  const p = q.data;
  if (!p) return <Screen title="plan"><Empty title="this plan isn't open to you" sub="plans are between friends" /></Screen>;
  const inn = p.people.filter((x) => x.status === "in"), asked = p.people.filter((x) => x.status === "asked"), out = p.people.filter((x) => x.status === "out");
  const full = !!p.seats && inn.length >= p.seats;
  const answer = async (yes: boolean) => { try { await api.planAnswer(p.id, yes); await q.refetch(); qc.invalidateQueries({ queryKey: ["plans"] }); qc.invalidateQueries({ queryKey: ["threads"] }); toast(yes ? "you're in" : "no worries"); } catch (e) { toast(friendlyError(e)); q.refetch(); } };
  const person = (x: api.PlanPerson, note?: string) => (
    <Pressable key={x.id} onPress={() => router.push(`/u/${x.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 }}>
      <Avatar name={x.full_name} path={x.avatar_path} id={x.id} size={36} />
      <T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{x.full_name}</T>
      {note ? <T size={12.5} color={c.muted2}>{note}</T> : null}
    </Pressable>
  );
  return (
    <Screen title="plan">
      <View style={{ padding: 16, gap: 10, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
        <Row gap={8}><Avatar name={p.host.full_name} path={p.host.avatar_path} id={p.host.id} size={26} /><T size={13} weight="bold" color={c.muted2} asis>{p.mine ? "your plan" : `${p.host.full_name.split(" ")[0]} invited you`}</T></Row>
        <T size={24} weight="display" asis>{p.what}</T>
        <Row gap={14} style={{ flexWrap: "wrap" }}>
          <Row gap={6}><Icon name="clock" size={15} color={c.muted2} /><T size={14.5} weight="semi" asis>{planWhen(p.at)}</T></Row>
          {p.place ? <Row gap={5}><Icon name="pin" size={15} color={c.muted2} /><T size={14.5} weight="semi" asis>{p.place}</T></Row> : null}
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
        </Row>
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
      <View>{inn.map((x) => person(x, x.id === p.host.id ? "made it" : undefined))}</View>
      {asked.length ? (<><T size={13} weight="black" color={c.muted2}>asked</T><View>{asked.map((x) => person(x, "hasn't answered"))}</View></>) : null}
      {out.length ? (<><T size={13} weight="black" color={c.muted2}>can't make it</T><View>{out.map((x) => person(x))}</View></>) : null}
      {p.everyone ? <T size={12.5} color={c.muted2}>any friend of {p.mine ? "yours" : p.host.full_name.split(" ")[0] + "'s"} can join until it's full.</T> : null}
    </Screen>
  );
}
