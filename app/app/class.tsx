import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { StoryStrip } from "@/components/Stories";
import { ActionList, Avatar, Button, Empty, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useClassSpace } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";

/** Your class year's space: the class chat, who's in your year, and a board with slow mode. */
export default function ClassSpace() {
  const c = useColors();
  const toast = useToast();
  const cls = useClassSpace();
  const mates = useQuery({ queryKey: ["classmates"], queryFn: api.classmates });
  const posts = useQuery({ queryKey: ["spacePosts"], queryFn: api.spacePosts });
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<any | null>(null);
  const [people, setPeople] = useState(false);
  const yr = mates.data?.year;
  const send = async () => {
    const b = draft.trim();
    if (!b) return;
    setBusy(true);
    try { await api.postToSpace(b); setDraft(""); posts.refetch(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const vote = async (p: any) => { try { await api.voteSpacePost(p.id, !p.mine); posts.refetch(); } catch (e) { toast(friendlyError(e)); } };
  if (mates.isLoading) return <Screen title="your class"><Loading /></Screen>;
  if (!yr) return <Screen title="your class"><Empty title="add your class year" sub="set it in settings and your year's space opens up" /><Button label="open settings" onPress={() => router.push("/settings?edit=1")} /></Screen>;
  return (
    <Screen title={`class of '${String(yr).slice(2)}`}>
      <StoryStrip />
      <Row gap={8}>
        {cls.data ? <Pressable accessibilityLabel="Class chat" onPress={() => router.push(`/chat/${cls.data}`)} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.blue, gap: 2 })}><Icon name="chat" size={18} color={c.ink} /><T size={15} weight="black">class chat</T><T size={12.5} color={c.blueInk}>everyone in your year</T></Pressable> : null}
        <Pressable accessibilityLabel="People in your class" onPress={() => setPeople(true)} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.pink, gap: 2 })}><Icon name="people" size={18} color={c.ink} /><T size={15} weight="black">{(mates.data?.people ?? []).length} people</T><T size={12.5} color={c.pinkInk}>on rally in your year</T></Pressable>
      </Row>
      <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>class board</T><View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Icon name="clock" size={12} color={c.muted2} /><T size={12} color={c.muted2}>slow mode · one post a minute</T></View></Row>
      <Row gap={6} style={{ minHeight: 50, padding: 4, borderRadius: 14, backgroundColor: c.soft, borderWidth: 1, borderColor: c.div }}>
        <TextInput value={draft} onChangeText={setDraft} placeholder="ask your class something" placeholderTextColor={c.ph} maxLength={600} multiline style={{ flex: 1, minHeight: 42, paddingHorizontal: 10, paddingTop: 11, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        <Pressable accessibilityLabel="Post" disabled={!draft.trim() || busy} onPress={send} style={{ width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: draft.trim() ? c.ink : "transparent" }}><Icon name="send" size={17} color={draft.trim() ? c.bg : c.muted} /></Pressable>
      </Row>
      {posts.isLoading ? <Loading /> : !(posts.data ?? []).length ? <Empty title="nothing on the board yet" sub="housing questions, class picks, who's going to what" /> : (posts.data ?? []).map((p) => (
        <View key={p.id} style={{ flexDirection: "row", gap: 10, padding: 12, borderRadius: 18, backgroundColor: p.pinned ? c.warm : c.card, borderWidth: 1, borderColor: c.div }}>
          <Pressable accessibilityLabel="Upvote" accessibilityState={{ selected: p.mine }} hitSlop={6} onPress={() => vote(p)} style={{ alignItems: "center", width: 34, gap: 1 }}>
            <View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={15} color={p.mine ? c.roseInk : c.muted} stroke={2.8} /></View>
            <T size={13} weight="bold" color={p.mine ? c.roseInk : c.muted2}>{p.up}</T>
          </Pressable>
          <View style={{ flex: 1, gap: 3 }}>
            {p.pinned ? <T size={11} weight="black" color={c.roseInk}>pinned</T> : null}
            <T size={15} asis>{p.body}</T>
            <Row gap={6}><Pressable onPress={() => router.push(`/u/${p.author_id}`)}><T size={12} weight="bold" color={c.muted2} asis>{p.author?.full_name}</T></Pressable><T size={12} color={c.faint}>{ago(p.created_at)}</T></Row>
          </View>
          <Pressable accessibilityLabel="More" hitSlop={10} onPress={() => setPick(p)}><Icon name="more" size={18} color={c.muted} /></Pressable>
        </View>
      ))}
      <Sheet open={!!pick} onClose={() => setPick(null)}>
        {pick ? <ActionList items={[
          { label: "message them", icon: "chat" as const, onPress: async () => { const p = pick; setPick(null); try { router.push(`/chat/${await api.startDm(p.author_id)}`); } catch (e) { toast(friendlyError(e)); } } },
          ...(pick.own ? [
            { label: pick.pinned ? "unpin" : "pin to the top", icon: "pin" as const, onPress: async () => { const p = pick; setPick(null); try { await api.setSpacePost(p.id, !p.pinned, null); posts.refetch(); } catch (e) { toast(friendlyError(e)); } } },
            { label: "take it down", icon: "trash" as const, danger: true, onPress: async () => { const p = pick; setPick(null); try { await api.setSpacePost(p.id, null, true); posts.refetch(); toast("removed"); } catch (e) { toast(friendlyError(e)); } } },
          ] : [{ label: "report", icon: "flag" as const, danger: true, onPress: async () => { const p = pick; setPick(null); try { await api.report("profile", p.author_id, "other"); toast("reported · a mod will look"); } catch (e) { toast(friendlyError(e)); } } }]),
        ]} /> : null}
      </Sheet>
      <Sheet open={people} onClose={() => setPeople(false)} title={`class of '${String(yr).slice(2)}`} sub={`${(mates.data?.people ?? []).length} on rally`}>
        <ScrollView style={{ maxHeight: 420 }}>
          {(mates.data?.people ?? []).map((u: any) => (
            <Pressable key={u.id} onPress={() => { setPeople(false); router.push(`/u/${u.id}`); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50 }}>
              <Avatar name={u.full_name} path={u.avatar_path} size={38} /><View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{u.full_name}</T>{u.major ? <T size={12.5} color={c.muted2} asis lines={1}>{u.major}</T> : null}</View>
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
    </Screen>
  );
}
