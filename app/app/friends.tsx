import { found } from "@/lib/fold";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { ContactsFind } from "@/components/ContactsFind";
import { Icon } from "@/components/Icon";
import { Avatar, Empty, Loading, Screen, T, useToast, SEARCH_BOX } from "@/components/ui";
import { useFriends } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad } from "@/lib/theme";

/** Your friends, who's asking, and people you might know: the prototype's friends screen. */
export default function Friends() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const friends = useFriends();
  // friends at the community on screen are listed; the rest are a quiet count
  const elsewhere = useQuery({ queryKey: ["friendsElsewhere"], queryFn: api.friendsElsewhere, staleTime: 5 * 60_000 });
  const reqs = useQuery({ queryKey: ["friendRequests"], queryFn: api.friendRequests });
  const out = useQuery({ queryKey: ["sentRequests"], queryFn: api.sentRequests });
  const sugg = useQuery({ queryKey: ["suggestions"], queryFn: api.suggestions });
  const [q, setQ] = useState("");
  const meet = useQuery({ queryKey: ["openToMeet"], queryFn: api.openToMeet });
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const refresh = () => { reqs.refetch(); out.refetch(); qc.invalidateQueries({ queryKey: ["friends"] }); qc.invalidateQueries({ queryKey: ["friendLinks"] }); };
  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast(ok); refresh(); } catch (e) { toast(friendlyError(e)); } };
  const match = (n?: string | null) => found(n, q);
  const pill = (ink: boolean) => ({ height: 34, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center" as const, backgroundColor: ink ? c.ink : "transparent", borderWidth: 1, borderColor: ink ? c.ink : c.line });
  const row = (u: any, right: React.ReactNode, sub?: string) => (
    <Pressable key={u.id} onPress={() => router.push(`/u/${u.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 7, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
      <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={44} />
      <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{u.full_name}</T>{sub ? <T size={12.5} color={c.muted2} asis lines={1}>{sub}</T> : null}</View>
      {right}
    </Pressable>
  );
  const list = (friends.data ?? []).filter((f) => match(f.full_name));
  const maybe = ((sugg.data ?? []) as any[]).filter((u) => match(u.full_name) && !sent[u.id]).slice(0, 8);
  return (
    <Screen title="friends">
      <View style={[SEARCH_BOX, { backgroundColor: c.glassBar }]}>
        <Icon name="search" size={18} color={c.muted2} />
        <TextInput maxFontSizeMultiplier={1.3} value={q} onChangeText={setQ} placeholder="search friends" placeholderTextColor={c.ph} autoCapitalize="none" style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
      </View>
      <ContactsFind />
      {((reqs.data ?? []) as any[]).length ? (
        <View style={{ gap: 2 }}>
          <T size={13} weight="bold" color={c.roseInk}>requests</T>
          {((reqs.data ?? []) as any[]).map((r) => row({ id: r.requester_id, ...r.requester }, (
            <View style={{ flexDirection: "row", gap: 6 }}>
              <Pressable accessibilityLabel="Decline" onPress={() => act(() => api.removeFriend(r.requester_id), "request removed")} style={pill(false)}><T size={13} weight="bold" color={c.muted2}>decline</T></Pressable>
              <Pressable accessibilityLabel="Accept" onPress={() => act(() => api.requestFriend(r.requester_id), "you're friends now")} style={pill(true)}><T size={13} weight="bold" color={c.bg}>accept</T></Pressable>
            </View>
          ), "wants to be friends"))}
        </View>
      ) : null}
      {/* the ones you've sent that haven't been answered: you can take any of them back */}
      {((out.data ?? []) as any[]).filter((r) => r.addressee).length ? (
        <View style={{ gap: 2 }}>
          <T size={13} weight="bold" color={c.muted2}>sent · waiting on them</T>
          {((out.data ?? []) as any[]).filter((r) => r.addressee).map((r) => row({ id: r.addressee_id, ...r.addressee }, (
            <Pressable accessibilityLabel="Take the request back" onPress={() => act(() => api.removeFriend(r.addressee_id), "request taken back")} style={pill(false)}><T size={13} weight="bold" color={c.muted2}>take back</T></Pressable>
          ), "requested"))}
        </View>
      ) : null}
      <View style={{ gap: 2 }}>
        <T size={13} weight="bold" color={c.muted2}>your friends{friends.data?.length ? ` · ${friends.data.length}` : ""}</T>
        {friends.isLoading ? <Loading /> : !list.length ? <Empty title={q ? "nobody by that name" : "no friends yet"} sub={q ? undefined : "add a few people below"} /> : list.map((f) => row(f, (
          <Pressable accessibilityLabel={`Message ${f.full_name}`} onPress={async () => { try { router.push(`/chat/${await api.startDm(f.id)}`); } catch (e) { toast(friendlyError(e)); } }} style={pill(false)}><T size={13} weight="bold">message</T></Pressable>
        )))}
        {elsewhere.data ? <T size={12.5} color={c.muted2} style={{ marginTop: 6 }}>{elsewhere.data} {elsewhere.data === 1 ? "friend" : "friends"} in other communities</T> : null}
      </View>
      {(meet.data ?? []).filter((u) => match(u.full_name) && !sent[u.id]).length ? (
        <View style={{ gap: 2 }}>
          <T size={13} weight="bold" color={c.muted2}>open to meeting people</T>
          {(meet.data ?? []).filter((u) => match(u.full_name) && !sent[u.id]).slice(0, 10).map((u) => row(u, (
            <Pressable accessibilityLabel={`Say hi to ${u.full_name}`} onPress={async () => { try { router.push(`/chat/${await api.startDm(u.id)}`); } catch (e) { toast(friendlyError(e)); } }} style={pill(true)}><T size={13} weight="bold" color={c.bg}>say hi</T></Pressable>
          ), u.major ?? (u.class_year ? `class of '${String(u.class_year).slice(2)}` : undefined)))}
        </View>
      ) : null}
      {maybe.length ? (
        <View style={{ gap: 2 }}>
          <T size={13} weight="bold" color={c.muted2}>people you may know</T>
          {maybe.map((u) => row(u, (
            <Pressable accessibilityLabel={`Add ${u.full_name}`} onPress={async () => { setSent({ ...sent, [u.id]: true }); try { await api.requestFriend(u.id); toast("request sent"); out.refetch(); qc.invalidateQueries({ queryKey: ["friendLinks"] }); } catch (e) { toast(friendlyError(e)); } }} style={pill(true)}><T size={13} weight="bold" color={c.bg}>add</T></Pressable>
          ), u.why ?? u.major ?? (u.class_year ? `class of '${String(u.class_year).slice(2)}` : undefined)))}
        </View>
      ) : null}
    </Screen>
  );
}
