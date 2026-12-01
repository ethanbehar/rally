import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Animated, Pressable, View } from "react-native";
import { useSideSwipe } from "@/components/gestures";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatView, SharedPhotos } from "@/components/ChatView";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Field, IconButton, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import { useFriendLocations, useFriends, useMe, useThread, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function Chat() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const th = useThread(id);
  const me = useMe();
  const friends = useFriends();
  const all = useThreads();
  // swipe left for the next chat, right to go back to the list (always the list, never the chat before)
  const chats = (all.data ?? []).filter((x) => x.kind !== "task" && !x.org_id);
  const here = chats.findIndex((x) => x.id === id);
  const side = useSideSwipe(here >= 0 && chats.length > 1 ? () => router.replace(`/chat/${chats[(here + 1) % chats.length].id}`) : null, () => (router.canGoBack() ? router.back() : router.replace("/social")));
  const locs = useFriendLocations();
  const [menu, setMenu] = useState(false);
  const muted = useQuery({ queryKey: ["thread", id, "muted"], queryFn: () => api.chatMuted(id) });
  const [rename, setRename] = useState(false);
  const [shared, setShared] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  if (!th.data || !me.data) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><Loading /></SafeAreaView>;
  const t = th.data;
  const people = t.members.map((m) => m.user);
  const others = people.filter((p) => p.id !== me.data!.id);
  if (t.kind === "task" && t.task_id) return <Redirect href={`/task/${t.task_id}`} />;
  const title = t.name ? (t.kind === "org_channel" ? "# " + t.name : t.name) : others.map((o) => o.full_name).join(", ");
  const dm = t.kind === "dm" ? others[0] : null;
  const next = (all.data ?? []).find((x) => x.unread && x.id !== t.id && x.kind !== "task");
  const group = t.kind === "group" && !(t as any).class_year;
  const unreadElse = (all.data ?? []).filter((x) => x.unread && x.id !== t.id && x.kind !== "task").length;
  const openInfo = () => (dm ? router.push(`/u/${dm.id}`) : t.org_id ? router.push(`/org/${t.org_id}`) : setMenu(true));
  const outNow = ((locs.data ?? []) as any[]).filter((l) => people.some((p) => p.id === l.user_id));
  const inIt = new Set(people.map((p) => p.id));
  const canAdd = (friends.data ?? []).filter((f) => !inIt.has(f.id));
  const tile = { flex: 1, height: 64, borderRadius: 14, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, alignItems: "center", justifyContent: "center", gap: 5 } as const;
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); qc.invalidateQueries({ queryKey: ["thread", id] }); qc.invalidateQueries({ queryKey: ["threads"] }); if (ok) toast(ok); } catch (e) { toast(friendlyError(e)); }
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top"]}>
      <Animated.View {...side.handlers} style={{ flex: 1, transform: [{ translateX: side.x }] }}>
      <Row gap={8} style={{ paddingLeft: 4, paddingRight: 12, paddingVertical: 8 }}>
        <Pressable accessibilityLabel={unreadElse ? `Back, ${unreadElse} unread` : "Back"} hitSlop={6} onPress={() => (router.canGoBack() ? router.back() : router.replace("/social"))} style={{ height: 40, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", gap: 3 }}>
          <Icon name="back" size={20} color={c.ink} />
          {unreadElse ? <View style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.rose, alignItems: "center", justifyContent: "center" }}><T size={11} weight="black" color="#fffdf6" style={{ lineHeight: 13 }}>{unreadElse > 9 ? "9+" : unreadElse}</T></View> : null}
        </Pressable>
        <Pressable onPress={openInfo} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 9 }}>
          {group && others.length > 1 ? (
            <View style={{ width: 44, height: 40 }}>
              <View style={{ position: "absolute", left: 0, top: 0 }}><Avatar name={others[0].full_name} path={others[0].avatar_path} size={28} /></View>
              <View style={{ position: "absolute", right: 0, bottom: 0, borderRadius: 17, borderWidth: 2, borderColor: c.bg }}><Avatar name={others[1].full_name} path={others[1].avatar_path} size={28} /></View>
            </View>
          ) : <Avatar name={title} path={dm?.avatar_path} size={40} square={t.kind === "org_channel"} />}
          <View style={{ flex: 1 }}>
            <T size={15} weight="bold" asis lines={1}>{title}</T>
            <T size={12} color={group ? c.muted2 : c.roseInk} asis lines={1}>{t.kind === "dm" ? "direct message" : group ? others.map((o) => o.full_name.split(" ")[0]).join(", ") : `${people.length} people`}{muted.data ? " · muted" : ""}</T>
          </View>
        </Pressable>
        <IconButton name="cal" label="Make a plan" size={17} square bg={c.soft} onPress={() => router.push("/compose?kind=event")} />
        <IconButton name="more" label="Chat details" square bg={c.soft} onPress={() => setMenu(true)} />
      </Row>
      {next ? (
        <Pressable accessibilityLabel="Next unread chat" onPress={() => router.replace(`/chat/${next.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 12, marginBottom: 4, height: 36, paddingHorizontal: 12, borderRadius: 12, backgroundColor: pressed ? c.warm : c.soft })}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.rose }} />
          <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>next: {next.name ? (next.kind === "org_channel" ? "# " + next.name : next.name) : next.members.map((m) => m.user).filter((u) => u.id !== me.data!.id).map((u) => u.full_name.split(" ")[0]).join(", ")}</T>
          <View><T size={12} weight="bold" color={c.muted2}>open</T></View>
        </Pressable>
      ) : null}
      <ChatView threadId={t.id} people={people} placeholder={`message ${dm ? dm.full_name.split(" ")[0] : t.name ?? "the group"}`} />
      </Animated.View>

      <Sheet open={menu} onClose={() => setMenu(false)}>
        <View style={{ alignItems: "center", gap: 6, paddingTop: 2 }}>
          <Row gap={0}>{(group ? people.slice(0, 3) : people.slice(0, 1)).map((p, i) => <View key={p.id} style={{ marginLeft: i ? -16 : 0, borderRadius: 34, borderWidth: 3, borderColor: c.bg }}><Avatar name={p.full_name} path={p.avatar_path} size={60} /></View>)}</Row>
          <T size={21} weight="display" asis center onPress={group ? () => { setName(t.name ?? ""); setMenu(false); setRename(true); } : undefined}>{title}</T>
          <T size={13} color={c.muted2}>{group ? "group chat" : t.kind === "org_channel" ? "channel" : "chat"} · {people.length} people</T>
        </View>
        <Row gap={8}>
          {group ? <Pressable onPress={() => { setMenu(false); setAdding(true); }} style={({ pressed }) => [tile, { opacity: pressed ? 0.6 : 1 }]}><Icon name="addfriend" size={19} color={c.ink} /><T size={12.5} weight="bold">add people</T></Pressable> : null}
          <Pressable onPress={async () => { try { await api.setChatMuted(id, !muted.data); await muted.refetch(); toast(muted.data ? "notifications on for this chat" : "muted · you won't be notified"); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => [tile, { opacity: pressed ? 0.6 : 1 }]}><Icon name="bell" size={19} color={c.ink} /><T size={12.5} weight="bold">{muted.data ? "muted" : "notifications"}</T></Pressable>
          <Pressable onPress={() => { setMenu(false); setShared(true); }} style={({ pressed }) => [tile, { opacity: pressed ? 0.6 : 1 }]}><Icon name="camera" size={19} color={c.ink} /><T size={12.5} weight="bold">shared</T></Pressable>
        </Row>
        <Pressable onPress={() => { setMenu(false); router.push("/map"); }} style={{ height: 96, borderRadius: 16, overflow: "hidden", backgroundColor: c.map, padding: 12, justifyContent: "space-between" }}>
          <Row gap={0}>{outNow.slice(0, 5).map((l: any, i: number) => <View key={l.user_id} style={{ marginLeft: i ? -8 : 0, borderRadius: 18, borderWidth: 2, borderColor: "#fffdf6" }}><Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} size={30} /></View>)}</Row>
          <Row style={{ justifyContent: "space-between" }}>
            <T size={14} weight="bold" color="#fffdf6">{outNow.length ? `out now · ${outNow.map((l: any) => (l.user?.full_name ?? "").split(" ")[0]).slice(0, 3).join(", ")}` : "nobody here is out right now"}</T>
            <T size={13} weight="bold" color="#fffdf6">open map ›</T>
          </Row>
        </Pressable>
        {group ? (
          <Pressable onPress={() => { setMenu(false); router.push("/org/new"); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", borderColor: c.line, backgroundColor: pressed ? c.press : "transparent" })}>
            <Icon name="plus" size={18} color={c.ink} />
            <View style={{ flex: 1 }}><T size={14.5} weight="bold">add channels & a board</T><T size={12} color={c.muted2}>start an org for this group · channels, a board and events</T></View>
            <Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
        ) : null}
        <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
          {people.map((p, i) => (
            <Pressable key={p.id} onPress={() => { setMenu(false); router.push(`/u/${p.id}`); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
              <Avatar name={p.full_name} path={p.avatar_path} size={32} /><T size={14.5} weight="bold" asis style={{ flex: 1 }}>{p.full_name}</T>{p.id === me.data!.id ? <T size={12} color={c.muted2}>you</T> : null}
            </Pressable>
          ))}
        </View>
        {group ? <Pressable onPress={() => Alert.alert("leave this group?", undefined, [{ text: "cancel", style: "cancel" as const }, { text: "leave", style: "destructive" as const, onPress: async () => { setMenu(false); await run(() => api.leaveGroup(t.id)); router.replace("/social"); } }])} style={{ height: 46, borderRadius: 14, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><T size={14.5} weight="bold" color={c.danger}>leave group</T></Pressable> : null}
      </Sheet>
      <Sheet open={shared} onClose={() => setShared(false)} title="shared in this chat">
        <SharedPhotos threadId={t.id} />
      </Sheet>
      <Sheet open={rename} onClose={() => setRename(false)} title="rename group">
        <Field value={name} onChangeText={setName} maxLength={40} placeholder="group name" />
        <Button label="save" disabled={!name.trim()} onPress={() => run(() => api.renameGroup(t.id, name.trim())).then(() => setRename(false))} />
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="add a friend">
        {canAdd.length ? canAdd.map((f) => (
          <Pressable key={f.id} onPress={() => run(() => api.addToGroup(t.id, f.id), `${f.full_name.split(" ")[0]} added`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
            <Avatar name={f.full_name} path={f.avatar_path} size={34} /><T size={15} weight="bold" asis style={{ flex: 1 }}>{f.full_name}</T><T size={13} weight="black" color={c.blueInk}>add</T>
          </Pressable>
        )) : <T size={14} color={c.muted2}>all your friends are already here</T>}
      </Sheet>
    </SafeAreaView>
  );
}
