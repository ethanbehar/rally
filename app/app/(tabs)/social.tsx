import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { StepBar } from "@/components/StepBar";
import { Avatar, Button, Empty, Field, IconButton, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import { useActiveTasks, useFriends, useMe, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago, firstName } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { doerView, dollars, posterView, segments } from "@/lib/taskFlow";
import { useColors } from "@/lib/theme";

export default function Social() {
  const c = useColors();
  const toast = useToast();
  const me = useMe();
  const threads = useThreads();
  const tasks = useActiveTasks();
  const friends = useFriends();
  const [q, setQ] = useState("");
  const [picker, setPicker] = useState(false);

  const myId = me.data?.id;
  const live = (tasks.data ?? []).filter((t) => t.status !== "open");
  const rows = (threads.data ?? []).filter((t) => t.kind !== "task").filter((t) => {
    if (!q.trim()) return true;
    const label = t.name ?? t.members.map((m) => m.user.full_name).join(" ");
    return label.toLowerCase().includes(q.trim().toLowerCase());
  });

  const titleOf = (t: api.ThreadRow) => {
    if (t.name) return t.name;
    const others = t.members.filter((m) => m.user.id !== myId).map((m) => m.user.full_name);
    return others.join(", ") || "you";
  };
  const avatarOf = (t: api.ThreadRow) => t.members.find((m) => m.user.id !== myId)?.user;
  const preview = (t: api.ThreadRow) => {
    const m = t.last;
    if (!m) return "say hi";
    if (m.kind === "system") return m.body ?? "";
    const who = m.sender_id === myId ? "you" : firstName(t.members.find((x) => x.user.id === m.sender_id)?.user.full_name);
    return `${who}: ${m.kind === "photo" ? "sent a photo" : m.body ?? ""}`;
  };

  const startWith = async (id: string) => {
    setPicker(false);
    try { const t = await api.startDm(id); router.push(`/chat/${t}`); } catch (e) { toast(friendlyError(e)); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top"]}>
      <View style={{ paddingHorizontal: 16, paddingTop: 4, gap: 10 }}>
        <Row style={{ justifyContent: "space-between" }}>
          <View><T size={30} weight="display">social</T><T size={13} color={c.muted2}>friends, chats and orgs</T></View>
          <Row gap={4}>
            <IconButton name="map" label="Open map" onPress={() => router.push("/map")} bg={c.soft} />
            <IconButton name="plus" label="New message" onPress={() => setPicker(true)} bg={c.soft} />
          </Row>
        </Row>
        <Field value={q} onChangeText={setQ} placeholder="search" autoCapitalize="none" />
      </View>
      <FlatList
        data={rows}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: 10, paddingBottom: 200 }}
        refreshControl={<RefreshControl refreshing={threads.isRefetching} onRefresh={() => { threads.refetch(); tasks.refetch(); }} tintColor={c.rose} />}
        ListHeaderComponent={live.length ? (
          <View style={{ gap: 2, marginBottom: 6 }}>
            {live.map((t) => {
              const doer = t.claimer_id === myId;
              const other = doer ? t.poster : t.claimer;
              const v = doer ? doerView(t.kind, t.status, t.step, firstName(other?.full_name), dollars(t.pay_cents)) : posterView(t.kind, t.status, t.step, firstName(other?.full_name), dollars(t.pay_cents));
              const needs = !doer && t.status === "review";
              return (
                <Pressable key={t.id} onPress={() => router.push(`/task/${t.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, padding: 10, borderRadius: 14, backgroundColor: pressed ? c.soft : "transparent" })}>
                  <View>
                    <Avatar name={other?.full_name ?? "?"} path={other?.avatar_path} size={43} />
                    <View style={{ position: "absolute", right: -3, bottom: -3, width: 19, height: 19, borderRadius: 10, borderWidth: 2, borderColor: c.bg, backgroundColor: c.money, alignItems: "center", justifyContent: "center" }}><T size={10} weight="black" color="#fffdf6">$</T></View>
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Row gap={6}><T size={14} weight="black" asis lines={1} style={{ flex: 1 }}>{t.title}</T><T size={13} weight="black" color={c.money}>{dollars(t.pay_cents)}</T></Row>
                    <T size={12.5} weight="bold" asis color={needs ? c.roseInk : c.ink} lines={1}>{v.status}</T>
                    <StepBar segs={segments(t.kind, t.status, t.step)} labels={false} height={3} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        ListEmptyComponent={threads.isLoading ? <Loading /> : <Empty title="no chats yet" sub="message a friend or join an org to get its chat" />}
        renderItem={({ item: t }) => {
          const av = avatarOf(t);
          return (
            <Pressable onPress={() => router.push(`/chat/${t.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, padding: 10, borderRadius: 14, backgroundColor: pressed ? c.soft : "transparent" })}>
              <Avatar name={titleOf(t)} path={t.kind === "dm" ? av?.avatar_path : null} size={43} square={t.kind === "org_channel"} />
              <View style={{ flex: 1 }}>
                <Row gap={6}>
                  <T size={14.5} weight={t.unread ? "black" : "bold"} asis lines={1} style={{ flex: 1 }}>{t.kind === "org_channel" ? "# " + titleOf(t) : titleOf(t)}</T>
                  <T size={11.5} color={c.faint}>{ago(t.last_message_at)}</T>
                </Row>
                <T size={13} asis lines={1} color={t.unread ? c.ink : c.muted2}>{preview(t)}</T>
              </View>
              {t.unread ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.rose }} /> : null}
            </Pressable>
          );
        }}
      />
      <Sheet open={picker} onClose={() => setPicker(false)} title="new message">
        {(friends.data ?? []).map((f) => (
          <Pressable key={f.id} onPress={() => startWith(f.id)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 }}>
            <Avatar name={f.full_name} path={f.avatar_path} size={40} />
            <T size={15} weight="bold" asis style={{ flex: 1 }}>{f.full_name}</T>
            <Icon name="chat" size={17} color={c.muted2} />
          </Pressable>
        ))}
        {!friends.data?.length ? <T size={14} color={c.muted2}>add friends from their profile to message them</T> : null}
        <Button kind="soft" label="find people" onPress={() => { setPicker(false); router.push("/campus?seg=people"); }} />
      </Sheet>
    </SafeAreaView>
  );
}
