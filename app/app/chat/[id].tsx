import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatView, SharedPhotos } from "@/components/ChatView";
import { ActionList, Avatar, Button, Field, IconButton, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import { useFriends, useMe, useThread, useThreads } from "@/hooks/data";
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
  const inIt = new Set(people.map((p) => p.id));
  const canAdd = (friends.data ?? []).filter((f) => !inIt.has(f.id));
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); qc.invalidateQueries({ queryKey: ["thread", id] }); qc.invalidateQueries({ queryKey: ["threads"] }); if (ok) toast(ok); } catch (e) { toast(friendlyError(e)); }
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top"]}>
      <Row gap={8} style={{ paddingLeft: 4, paddingRight: 12, paddingVertical: 8 }}>
        <IconButton name="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/social"))} />
        <Avatar name={title} path={dm?.avatar_path} size={40} square={t.kind === "org_channel"} />
        <View style={{ flex: 1 }}>
          <T size={15} weight="bold" asis lines={1} onPress={() => (dm ? router.push(`/u/${dm.id}`) : t.org_id ? router.push(`/org/${t.org_id}`) : group ? setMenu(true) : undefined)}>{title}</T>
          <T size={12} color={c.roseInk}>{t.kind === "dm" ? "direct message" : `${people.length} people`}{muted.data ? " · muted" : ""}</T>
        </View>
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

      <Sheet open={menu} onClose={() => setMenu(false)} title={title} sub={`${people.length} people`}>
        {people.map((p) => (
          <Pressable key={p.id} onPress={() => { setMenu(false); router.push(`/u/${p.id}`); }} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Avatar name={p.full_name} path={p.avatar_path} size={34} /><T size={15} weight="bold" asis>{p.full_name}</T>
          </Pressable>
        ))}
        <ActionList items={[
          { label: muted.data ? "turn notifications back on" : "mute this chat", icon: "bell" as const, onPress: async () => { try { await api.setChatMuted(id, !muted.data); await muted.refetch(); toast(muted.data ? "notifications on for this chat" : "muted · you won't be notified"); } catch (e) { toast(friendlyError(e)); } } },
          { label: "shared in this chat", icon: "camera" as const, onPress: () => { setMenu(false); setShared(true); } },
          ...(group ? [
            { label: "rename group", onPress: () => { setName(t.name ?? ""); setMenu(false); setRename(true); } },
            { label: "add a friend", icon: "plus" as const, onPress: () => { setMenu(false); setAdding(true); } },
            { label: "leave group", danger: true, onPress: () => Alert.alert("leave this group?", undefined, [{ text: "cancel", style: "cancel" as const }, { text: "leave", style: "destructive" as const, onPress: async () => { setMenu(false); await run(() => api.leaveGroup(t.id)); router.replace("/social"); } }]) },
          ] : []),
        ]} />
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
