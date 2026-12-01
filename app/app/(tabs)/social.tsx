import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { MapView, Marker } from "@/components/Map";
import { StepBar } from "@/components/StepBar";
import { StoryStrip } from "@/components/Stories";
import { Avatar, Button, Empty, Hero, HeroTitle, LiveDot, Loading, Row, Sheet, T, TabIn, useToast } from "@/components/ui";
import { useActiveTasks, useFriendLocations, useChatFolders, useClassSpace, useFriends, useMe, useMyOrgs, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago, firstName } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { doerView, dollars, posterView, segments } from "@/lib/taskFlow";
import { fonts, useColors } from "@/lib/theme";

export default function Social() {
  const c = useColors();
  const toast = useToast();
  const me = useMe();
  const threads = useThreads();
  const tasks = useActiveTasks();
  const friends = useFriends();
  const [q, setQ] = useState("");
  const [picker, setPicker] = useState(false);
  const [space, setSpace] = useState<string | null>(null);
  const [reqOpen, setReqOpen] = useState(false);
  const folders = useChatFolders();
  const [openFolder, setOpenFolder] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<api.ThreadRow | null>(null);
  const [newFolder, setNewFolder] = useState("");   // null = messages, otherwise an org's channels
  const orgs = useMyOrgs();
  const cls = useClassSpace();
  const locs = useFriendLocations();
  const out = (locs.data ?? []) as any[];

  const myId = me.data?.id;
  const live = (tasks.data ?? []).filter((t) => t.status !== "open");
  const all = (threads.data ?? []).filter((t) => t.kind !== "task");
  const clsId = cls.data ?? null;
  const unreadIn = (orgId: string | null) => all.filter((t) => t.unread && t.id !== clsId && (orgId ? t.org_id === orgId : !t.org_id)).length;
  const friendIds = new Set((friends.data ?? []).map((f) => f.id));
  const isRequest = (t: api.ThreadRow) => {
    if (t.kind !== "dm" || !friends.data) return false;
    const other = t.members.find((m) => m.user.id !== myId)?.user.id;
    return !!other && !friendIds.has(other) && !!t.last && t.last.sender_id !== myId && t.last.kind !== "system";
  };
  const requests = all.filter(isRequest);
  const folderOf = (t: api.ThreadRow) => (folders.data ?? {})[t.id] ?? null;
  const folderNames = [...new Set(Object.values(folders.data ?? {}))].sort();
  const rows = all.filter((t) => t.id !== clsId && !isRequest(t)).filter((t) => (space || q.trim() ? true : folderOf(t) === openFolder)).filter((t) => (space ? t.org_id === space : !t.org_id)).filter((t) => {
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

  const spaceOrg = (orgs.data ?? []).map((m: any) => m.org).find((o: any) => o.id === space);
  const railItem = (key: string, on: boolean, n: number, onPress: () => void, child: React.ReactNode, label: string) => (
    <Pressable key={key} accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress} style={{ width: 50, height: 50, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: on ? c.ink : "transparent" }}>
      {child}
      {n ? <View style={{ position: "absolute", right: -3, bottom: -3, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: c.rose, borderWidth: 2, borderColor: c.bg, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}><T size={10} weight="black" color="#fffdf6">{n}</T></View> : null}
    </Pressable>
  );

  return (
    <TabIn style={{ backgroundColor: c.bg }}>
      <Hero height={236} background={
        <MapView style={{ flex: 1 }} scrollEnabled={false} zoomEnabled={false} pitchEnabled={false} rotateEnabled={false}
          initialRegion={{ latitude: out[0]?.lat ?? 42.7302, longitude: out[0]?.lng ?? -73.6788, latitudeDelta: 0.008, longitudeDelta: 0.008 }}>
          {out.slice(0, 8).map((l) => <Marker key={l.user_id} coordinate={{ latitude: l.lat, longitude: l.lng }}><View style={{ borderRadius: 18, borderWidth: 2.5, borderColor: "#FFFBF2" }}><Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} size={30} /></View></Marker>)}
        </MapView>
      }>
        <HeroTitle title="social" sub="friends, chats and orgs" right={
          <Pressable accessibilityLabel="Open the friends map" onPress={() => router.push("/map")} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,251,242,0.28)", alignItems: "center", justifyContent: "center" }}><Icon name="map" size={20} color="#FFFBF2" /></Pressable>
        } />
        <Pressable onPress={() => router.push("/map")} style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 7, height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: "#FFFBF2" }}>
            {out.length ? <LiveDot /> : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.grey1 }} />}
            <T size={13} weight="black" color="#4E4440">{out.length ? `${out.length} out now` : "nobody out right now"}</T>
          </View>
          {out.slice(0, 4).map((l) => <View key={l.user_id} style={{ borderRadius: 20, borderWidth: 2, borderColor: "#FFFBF2" }}><Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} size={32} /></View>)}
        </Pressable>
        <StoryStrip />
        <Row gap={8} style={{ marginTop: 12 }}>
          <View style={{ flex: 1, height: 44, borderRadius: 12, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, backgroundColor: "rgba(255,251,242,0.3)", borderWidth: 1, borderColor: "rgba(255,251,242,0.6)" }}>
            <Icon name="search" size={17} color="#FFFBF2" />
            <TextInput value={q} onChangeText={setQ} placeholder="search" placeholderTextColor="rgba(255,251,242,0.85)" autoCapitalize="none" style={{ flex: 1, fontSize: 16, color: "#FFFBF2", fontFamily: fonts.body }} />
          </View>
          <Pressable accessibilityLabel="New message" onPress={() => setPicker(true)} style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: "rgba(255,251,242,0.3)", borderWidth: 1, borderColor: "rgba(255,251,242,0.6)", alignItems: "center", justifyContent: "center" }}><Icon name="edit" size={19} color="#FFFBF2" /></Pressable>
        </Row>
      </Hero>
      <View style={{ flex: 1, flexDirection: "row", marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg, overflow: "hidden" }}>
        <ScrollView style={{ width: 66, flexGrow: 0, borderRightWidth: 1, borderRightColor: c.div }} contentContainerStyle={{ alignItems: "center", gap: 10, paddingTop: 14, paddingBottom: 200 }} showsVerticalScrollIndicator={false}>
          {railItem("msgs", space === null, unreadIn(null), () => setSpace(null), <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center" }}><Icon name="chat" size={19} color={c.ink} /></View>, "Messages")}
          {cls.data ? railItem("cls", false, all.filter((t) => t.id === cls.data && t.unread).length, () => router.push(`/chat/${cls.data}`),
            <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><T size={14} weight="display" color={c.bg}>{me.data?.class_year ? "'" + String(me.data.class_year).slice(2) : "yr"}</T></View>, "Your class") : null}
          {(orgs.data ?? []).map((m: any) => railItem(m.org.id, space === m.org.id, unreadIn(m.org.id), () => setSpace(m.org.id), <Avatar name={m.org.name} path={m.org.logo_path} size={42} square bg={m.org.color} />, m.org.name))}
          <Pressable accessibilityLabel="Find orgs to join" onPress={() => router.push("/campus?seg=orgs")} style={{ width: 42, height: 42, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={18} color={c.muted2} /></Pressable>
        </ScrollView>
        <FlatList
          style={{ flex: 1 }}
          data={rows}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ padding: 8, paddingBottom: 200 }}
          refreshControl={<RefreshControl refreshing={threads.isRefetching} onRefresh={() => { threads.refetch(); tasks.refetch(); }} tintColor={c.rose} />}
          ListHeaderComponent={<View>
            <Row style={{ paddingHorizontal: 8, paddingTop: 8, paddingBottom: 6 }}>
              <T size={19} weight="display" asis style={{ flex: 1 }} lines={1}>{spaceOrg ? spaceOrg.name : "messages"}</T>
              {spaceOrg ? <T size={13} weight="black" color={c.muted2} onPress={() => router.push(`/org/${spaceOrg.id}`)}>org page</T> : null}
            </Row>
            {!space && !q.trim() && openFolder ? (
              <Pressable onPress={() => setOpenFolder(null)} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 8 }}>
                <Icon name="back" size={15} color={c.muted2} /><T size={14} weight="black" color={c.muted2}>all messages</T><T size={14} weight="black" asis style={{ flex: 1 }}>  {openFolder}</T>
              </Pressable>
            ) : null}
            {!space && !q.trim() && !openFolder ? folderNames.map((f) => {
              const inside = all.filter((t) => folderOf(t) === f);
              const n = inside.filter((t) => t.unread).length;
              return (
                <Pressable key={f} onPress={() => setOpenFolder(f)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, padding: 10, borderRadius: 14, backgroundColor: pressed ? c.press : "transparent" })}>
                  <View style={{ width: 43, height: 43, borderRadius: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center" }}><Icon name="folder" size={19} color={c.muted2} /></View>
                  <View style={{ flex: 1 }}><T size={14.5} weight="black" asis>{f}</T><T size={13} color={c.muted2} asis lines={1}>{inside.map((t) => titleOf(t)).join(", ") || "empty"}</T></View>
                  {n ? <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.rose, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 }}><T size={11} weight="black" color="#fffdf6">{n}</T></View> : <T size={13} weight="bold" color={c.muted2}>{inside.length}</T>}
                </Pressable>
              );
            }) : null}
            {!space && requests.length ? (
              <Pressable onPress={() => setReqOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, padding: 10, borderRadius: 14, backgroundColor: pressed ? c.press : "transparent" })}>
                <View style={{ width: 43, height: 43, borderRadius: 22, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="chat" size={19} color={c.muted2} /></View>
                <View style={{ flex: 1 }}>
                  <T size={14.5} weight="black">message requests</T>
                  <T size={13} color={c.muted2} asis lines={1}>{firstName(requests[0].members.find((m) => m.user.id !== myId)?.user.full_name)}{requests.length > 1 ? ` and ${requests.length - 1} other${requests.length > 2 ? "s" : ""}` : ""} want{requests.length > 1 ? "" : "s"} to message you</T>
                </View>
                <View style={{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: c.rose, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 }}><T size={11.5} weight="black" color="#fffdf6">{requests.length}</T></View>
              </Pressable>
            ) : null}
            {!space && live.length ? (

          <View style={{ gap: 2, marginBottom: 6 }}>
            {live.map((t) => {
              const doer = t.claimer_id === myId;
              const other = doer ? t.poster : t.claimer;
              const v = doer ? doerView(t.kind, t.status, t.step, firstName(other?.full_name), dollars(t.pay_cents)) : posterView(t.kind, t.status, t.step, firstName(other?.full_name), dollars(t.pay_cents));
              const needs = !doer && t.status === "review";
              return (
                <Pressable key={t.id} onPress={() => router.push(`/task/${t.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, padding: 10, borderRadius: 14, backgroundColor: pressed ? c.press : "transparent" })}>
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
          </View>}
          ListEmptyComponent={threads.isLoading ? <Loading /> : <Empty title={space ? "no channels yet" : "no chats yet"} sub={space ? undefined : "message a friend or join an org to get its chat"} />}
        renderItem={({ item: t }) => {
          const av = avatarOf(t);
          return (
            <Pressable onPress={() => router.push(`/chat/${t.id}`)} onLongPress={() => { setNewFolder(""); setMenuFor(t); }} delayLongPress={300} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, padding: 10, borderRadius: 14, backgroundColor: pressed ? c.press : "transparent" })}>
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
      </View>
      <Sheet open={!!menuFor} onClose={() => setMenuFor(null)} title={menuFor ? titleOf(menuFor) : ""} sub="move this chat into a folder · only you see your folders">
        {menuFor ? (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {folderNames.map((f) => {
                const on = folderOf(menuFor) === f;
                return <Pressable key={f} onPress={async () => { try { await api.setChatFolder(menuFor.id, on ? null : f); folders.refetch(); setMenuFor(null); } catch (e) { toast(friendlyError(e)); } }} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: "center", backgroundColor: on ? c.ink : c.soft }}><T size={13.5} weight="bold" color={on ? c.bg : c.ink} asis>{f}</T></Pressable>;
              })}
            </View>
            <Row>
              <View style={{ flex: 1, height: 46, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, justifyContent: "center", paddingHorizontal: 12 }}>
                <TextInput value={newFolder} onChangeText={setNewFolder} placeholder="new folder name" placeholderTextColor={c.faint} maxLength={24} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
              </View>
              <Button small label="add" disabled={!newFolder.trim()} onPress={async () => { try { await api.setChatFolder(menuFor.id, newFolder.trim().toLowerCase()); folders.refetch(); setMenuFor(null); } catch (e) { toast(friendlyError(e)); } }} />
            </Row>
            {folderOf(menuFor) ? <T size={13} weight="black" color={c.muted2} onPress={async () => { try { await api.setChatFolder(menuFor.id, null); folders.refetch(); setMenuFor(null); } catch (e) { toast(friendlyError(e)); } }}>take it out of {folderOf(menuFor)}</T> : null}
          </>
        ) : null}
      </Sheet>
      <Sheet open={reqOpen} onClose={() => setReqOpen(false)} title="message requests" sub="people you aren't friends with yet · replying moves the chat to messages">
        {requests.map((t) => {
          const u = t.members.find((m) => m.user.id !== myId)?.user;
          if (!u) return null;
          return (
            <View key={t.id} style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: c.card }}>
              <Pressable onPress={() => { setReqOpen(false); router.push(`/u/${u.id}`); }}><Row><Avatar name={u.full_name} path={u.avatar_path} size={38} /><View style={{ flex: 1 }}><T size={15} weight="bold" asis>{u.full_name}</T><T size={13} color={c.muted2} asis lines={2}>{t.last?.kind === "photo" ? "sent a photo" : t.last?.body}</T></View></Row></Pressable>
              <Row>
                <Button small kind="outline" label="block" style={{ flex: 1 }} onPress={async () => { try { await api.blockUser(u.id); threads.refetch(); toast("blocked"); } catch (e) { toast(friendlyError(e)); } }} />
                <Button small label="open" style={{ flex: 1 }} onPress={() => { setReqOpen(false); router.push(`/chat/${t.id}`); }} />
              </Row>
            </View>
          );
        })}
        {!requests.length ? <T size={14} color={c.muted2}>no requests</T> : null}
      </Sheet>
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
    </TabIn>
  );
}
