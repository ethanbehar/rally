// Social on a computer with no chat open, or "friends" picked at the top of your messages: everyone you're friends with,
// who's out right now and where, and who's asking. Down the side: plans you've been asked along to, and the map.
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { byNow, DotAvatar, MyNote, usePeopleNow } from "@/components/Notes";
import { openPerson } from "@/components/PersonCard";
import { Avatar, Button, Logo, Row, Segmented, T, useToast } from "@/components/ui";
import { useFriendLocations, useFriends } from "@/hooks/data";
import * as api from "@/lib/api";
import { found } from "@/lib/fold";
import { when } from "@/lib/format";
import { openFriends } from "@/lib/friendsPop";
import { useLive, whereText } from "@/lib/live";
import { friendlyError } from "@/lib/supabase";
import { fonts, fx, rad, useColors } from "@/lib/theme";

type Who = { id: string; full_name: string; avatar_path: string | null };
/** how many people are asking to be friends */
export const useAsking = () => useQuery({ queryKey: ["friendRequests"], queryFn: api.friendRequests, staleTime: 60_000 });
export function FriendsHome({ onChat }: { onChat: (id: string) => void }) {
  const c = useColors(), toast = useToast(), qc = useQueryClient(), friends = useFriends(), asking = useAsking(), now = usePeopleNow(((friends.data ?? []) as Who[]).map((f) => f.id).slice(0, 300));
  const [show, setShow] = useState<"all" | "on" | "asking">("all"), [q, setQ] = useState("");
  const people = ((friends.data ?? []) as Who[]).filter((f) => found(f.full_name, q)), asks = ((asking.data ?? []) as unknown as { requester_id: string; requester: Omit<Who, "id"> }[]).filter((r) => found(r.requester?.full_name, q));
  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast(ok); void asking.refetch(); qc.invalidateQueries({ queryKey: ["friends"] }); } catch (e) { toast(friendlyError(e)); } };
  const chat = async (id: string) => { try { onChat(await api.startDm(id)); } catch (e) { toast(friendlyError(e)); } };
  const line = (u: Who, where: string | undefined, right: React.ReactNode) => (
    <Pressable key={u.id} accessibilityRole="button" onPress={() => openPerson(u.id)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 54, paddingHorizontal: 10, borderRadius: rad.md, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
      <DotAvatar name={u.full_name} path={u.avatar_path} id={u.id} size={38} on={now.get(u.id)?.on} />
      <T size={15.5} weight="bold" asis lines={1}>{u.full_name}</T>
      <T size={14} weight={now.get(u.id)?.note ? "bold" : "body"} color={now.get(u.id)?.note ? c.roseInk : c.muted2} asis lines={1} style={{ flex: 1 }}>{where ?? ""}</T>
      {right}
    </Pressable>);
  const sorted = byNow(people, now), here = sorted.filter((f) => { const n = now.get(f.id); return n?.on || n?.note; }), list = show === "on" ? here : sorted;
  const none = show === "asking" ? "nobody's asking right now" : show === "on" ? "nobody's around right now" : q ? "nobody by that name" : "";
  return (
    <View style={{ flex: 1 }}>
      <Row gap={10} style={{ height: 68, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: c.div }}>
        <T size={22} weight="display">friends</T>
        <Segmented options={[["all", "everyone"], ["on", `around now · ${here.length}`], ["asking", `asking · ${(asking.data ?? []).length}`]]} value={show} onChange={setShow} />
        <View style={{ flex: 1, minWidth: 0, maxWidth: 320, height: 38, borderRadius: rad.md, backgroundColor: c.soft, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, marginLeft: "auto" }}><Icon name="search" size={15} color={c.muted2} /><TextInput value={q} onChangeText={setQ} placeholder="find a friend" placeholderTextColor={c.ph} accessibilityLabel="Find a friend" style={{ flex: 1, minWidth: 0, height: 38, fontSize: 14.5, fontFamily: fonts.body, color: c.ink }} /></View>
        <Button small icon="addfriend" label="add" onPress={() => openFriends()} />
      </Row>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 10, paddingBottom: 40 }}>
        <MyNote />
        {asks.length && show !== "on" ? asks.map((r) => line({ id: r.requester_id, ...r.requester }, "wants to be friends", <Row gap={6}><Button small kind="soft" label="no" onPress={() => act(() => api.removeFriend(r.requester_id), "removed")} /><Button small label="accept" onPress={() => act(() => api.requestFriend(r.requester_id), "you're friends now")} /></Row>)) : null}
        {show === "asking" ? null : list.map((f) => line(f, now.get(f.id)?.note ?? undefined, <Pressable accessibilityLabel={`Message ${f.full_name}`} hitSlop={4} onPress={() => { void chat(f.id); }} style={(st) => ({ width: 36, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.edge : "transparent" })}><Icon name="chat" size={17} color={c.ink} /></Pressable>))}
        {friends.isFetched && !(show === "asking" ? asks.length : list.length) ? (none ? <T size={14.5} color={c.muted2} center style={{ paddingTop: 50 }}>{none}</T> : (
          <View style={{ alignItems: "center", gap: 10, paddingTop: 70 }}><Logo height={80} /><T size={20} weight="display">no friends on here yet</T><Button icon="addfriend" label="find some" onPress={() => openFriends()} /></View>)) : null}
      </ScrollView>
    </View>);
}

/** beside it: what you've been asked along to, then where everyone is */
export function FriendsSide({ map }: { /** the map, small */ map?: React.ReactNode }) {
  const c = useColors(), toast = useToast(), qc = useQueryClient(), q = useQuery({ queryKey: ["plansMine"], queryFn: api.plansMine }), out = useLive(useFriendLocations().data), now = Date.now();
  const plans = (q.data ?? []).filter((p) => !p.cancelled && !p.mine && (!p.at || +new Date(p.at) > now - 3 * 36e5)), asked = plans.filter((p) => p.me === "asked"), going = plans.filter((p) => p.me === "in");
  const say = async (id: string, yes: boolean) => { qc.setQueryData(["plansMine"], (old: api.Plan[] | undefined) => (old ?? []).map((p) => (p.id === id ? { ...p, me: yes ? "in" : "out" } : p))); try { await api.planAnswer(id, yes); toast(yes ? "you're in" : "told them no"); } catch (e) { toast(friendlyError(e)); } void q.refetch(); qc.invalidateQueries({ queryKey: ["plans"] }); };
  const head = (t: string, n?: number) => <Row gap={6} style={{ paddingHorizontal: 4, paddingBottom: 6 }}><T size={14} weight="bold" color={c.muted2}>{t}</T>{n ? <T size={14} weight="bold" color={c.muted2}>{n}</T> : null}</Row>;
  const card = (p: api.Plan) => (
    <Pressable key={p.id} accessibilityRole="button" onPress={() => router.push(`/plan/${p.id}` as never)} style={(st) => ({ gap: 9, padding: 11, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : c.card })}>
      <Row gap={10}><Avatar name={p.host.full_name} path={p.host.avatar_path} id={p.host.id} size={34} /><View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis lines={1}>{p.what}</T><T size={13} color={c.muted2} asis lines={1}>{[p.at && !p.timeless ? when(p.at) : null, p.place].filter(Boolean).join(" · ") || p.host.full_name}</T></View></Row>
      {p.me === "asked" ? <Row gap={6}><Button small label="i'm in" style={{ flex: 1 }} onPress={() => { void say(p.id, true); }} /><Button small kind="soft" label="can't" style={{ flex: 1 }} onPress={() => { void say(p.id, false); }} /></Row> : null}
    </Pressable>);
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24, gap: 20 }}>
      {asked.length ? <View style={{ gap: 6 }}>{head("asked along", asked.length)}{asked.map(card)}</View> : null}
      {going.length ? <View style={{ gap: 6 }}>{head("you're in")}{going.slice(0, 4).map(card)}</View> : null}
      <View>
        {head("out now", out.length)}
        <Pressable accessibilityRole="button" accessibilityLabel="Open the map" onPress={() => router.push("/map")} style={{ height: 190, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.map, borderWidth: 1, borderColor: c.div }}>
          <View pointerEvents="none" style={{ flex: 1 }}>{map}</View>
          <View style={{ position: "absolute", right: 8, bottom: 8, height: 30, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(30,20,15,0.62)" }}><Icon name="map" size={13} color={fx.cream} /><T size={13} weight="bold" color={fx.cream}>open map</T></View>
        </Pressable>
        <View style={{ paddingTop: 6 }}>{out.slice(0, 8).map((l) => (
          <Pressable key={l.user_id} accessibilityRole="button" onPress={() => router.push("/map")} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 42, paddingHorizontal: 6, borderRadius: rad.sm, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
            <Avatar name={l.user?.full_name ?? ""} path={l.user?.avatar_path} id={l.user?.id} size={28} /><T size={14.5} weight="bold" asis lines={1}>{(l.user?.full_name ?? "").split(" ")[0]}</T><T size={13.5} color={c.muted2} asis lines={1} style={{ flex: 1 }}>{whereText(l)}</T>
          </Pressable>))}</View>
      </View>
    </ScrollView>);
}
