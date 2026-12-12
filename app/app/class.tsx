import { pol, cardFill } from "@/lib/frost";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { PhotoHero } from "@/components/PhotoHero";
import { Icon } from "@/components/Icon";
import { StoryStrip } from "@/components/Stories";
import { ActionList, Avatar, Button, Empty, Loading, Row, Screen, Sheet, T, useToast, useCanModerate } from "@/components/ui";
import { useClassSpace, useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad } from "@/lib/theme";

/** Your class year's space: the class chat, who's in your year, and a board with slow mode. */
export default function ClassSpace() {
  const canMod = useCanModerate();   // a mod removes (marked) instead of reporting to themselves
  const c = useColors();
  const toast = useToast();
  const cls = useClassSpace();
  const mates = useQuery({ queryKey: ["classmates"], queryFn: api.classmates });
  const posts = useQuery({ queryKey: ["spacePosts"], queryFn: api.spacePosts });
  const threadsId = useQuery({ queryKey: ["classThreads"], queryFn: api.myClassThreads });
  const threadList = useQuery({ queryKey: ["forum", threadsId.data], queryFn: () => api.forumPosts(threadsId.data!), enabled: !!threadsId.data });
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<any | null>(null);
  const [people, setPeople] = useState(false);
  const yr = mates.data?.year;
  const { incoming } = useLocalSearchParams<{ incoming?: string }>();
  const me = useMe();
  const inc = useQuery({ queryKey: ["incomingSpace"], queryFn: api.incomingSpace });
  if (incoming === "1" || me.data?.incoming) return <IncomingClass data={inc.data ?? null} loading={inc.isLoading} guide={!!inc.data?.guide} onLeave={async () => { try { await api.leaveGuide(); inc.refetch(); toast("you've stepped out · thanks for helping"); router.back(); } catch (e) { toast(friendlyError(e)); } }} />;
  const send = async () => {
    const b = draft.trim();
    if (!b) return;
    setBusy(true);
    try { await api.postToSpace(b); setDraft(""); posts.refetch(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const vote = async (p: any) => { try { await api.voteSpacePost(p.id, !p.mine); posts.refetch(); } catch (e) { toast(friendlyError(e)); } };
  if (mates.isLoading) return <Screen title="your class"><Loading /></Screen>;
  if (!yr) return <Screen title="your class"><Empty title="add your class year" sub="set it in settings and your year's space opens up" action="open settings" onAction={() => router.push("/account" as never)} /><Button label="open settings" onPress={() => router.push("/settings?edit=1")} /></Screen>;
  return (
    <Screen hero={<PhotoHero photo="ev/street.jpg" title={`class of '${String(yr).slice(2)}`} sub="your year's space" />}>
      <StoryStrip />
      <Row gap={8}>
        {cls.data ? <Pressable accessibilityLabel="Class chat" onPress={() => router.push(`/chat/${cls.data}`)} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: rad.lg, ...cardFill(c), opacity: pressed ? 0.8 : 1, gap: 2 })}><Icon name="chat" size={18} color={c.ink} /><T size={15} weight="black">class chat</T><T size={12.5} color={c.blueInk}>everyone in your year</T></Pressable> : null}
        <Pressable accessibilityLabel="People in your class" onPress={() => setPeople(true)} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: rad.lg, ...cardFill(c), opacity: pressed ? 0.8 : 1, gap: 2 })}><Icon name="people" size={18} color={c.ink} /><T size={15} weight="black">{(mates.data?.people ?? []).length} people</T><T size={12.5} color={c.pinkInk}>on rally in your year</T></Pressable>
      </Row>
      {/* threads: one conversation per topic, each with its own replies */}
      {threadsId.data ? (
        <View style={{ gap: 2 }}>
          <Row style={{ marginBottom: 2 }}>
            <T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>threads</T>
            <Pressable accessibilityLabel="New thread" hitSlop={8} onPress={() => router.push(`/chat/${threadsId.data}?new=1` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Icon name="plus" size={12} color={c.ink} stroke={2.6} /><T size={13.5} weight="bold">new</T></Pressable>
          </Row>
          {(threadList.data ?? []).slice(0, 4).map((p) => (
            <Pressable key={p.id} onPress={() => router.push(`/chat/${threadsId.data}?post=${p.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 10, paddingHorizontal: 6, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
              <View style={{ marginTop: 2 }}><Icon name="chat" size={17} color={c.muted} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15.5} weight="bold" asis lines={1}>{p.title}</T>
                <T size={12.5} color={c.muted2}>{p.replies} {p.replies === 1 ? "reply" : "replies"} · {ago(p.last_reply_at)}</T>
              </View>
            </Pressable>
          ))}
          {threadList.isSuccess && !threadList.data.length ? <T size={13.5} color={c.muted2} style={{ paddingHorizontal: 6, paddingVertical: 6 }}>start one: housing lottery, two 8ams, selling a textbook</T> : null}
          {(threadList.data ?? []).length > 4 ? <T size={13.5} weight="bold" color={c.tanInk} style={{ paddingHorizontal: 6, paddingTop: 4 }} onPress={() => router.push(`/chat/${threadsId.data}` as never)}>see all {threadList.data!.length} threads</T> : null}
        </View>
      ) : null}
      <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>class board</T><View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Icon name="clock" size={12} color={c.muted2} /><T size={12} color={c.muted2}>slow mode · one post a minute</T></View></Row>
      <Row gap={6} style={{ minHeight: 50, padding: 4, borderRadius: rad.md, backgroundColor: c.soft, borderWidth: 1, borderColor: c.div }}>
        <TextInput maxFontSizeMultiplier={1.3} value={draft} onChangeText={setDraft} placeholder="ask your class something" placeholderTextColor={c.ph} maxLength={600} multiline style={{ flex: 1, minHeight: 42, paddingHorizontal: 10, paddingTop: 11, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        <Pressable accessibilityLabel="Post" disabled={!draft.trim() || busy} onPress={send} style={{ width: 42, height: 42, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, draft.trim() ? c.ink : "transparent")}}><Icon name="send" size={17} color={draft.trim() ? c.bg : c.muted} /></Pressable>
      </Row>
      {posts.isLoading ? <Loading /> : !(posts.data ?? []).length ? <Empty title="nothing on the board yet" sub="housing questions, class picks, who's going to what" /> : (posts.data ?? []).map((p) => (
        <View key={p.id} style={{ flexDirection: "row", gap: 10, padding: 12, borderRadius: rad.lg, backgroundColor: p.pinned ? c.warm : c.card, borderWidth: 1, borderColor: c.div }}>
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
          ] : [{ label: canMod ? "take their photo down · mods only" : "report", icon: (canMod ? "trash" : "flag") as "flag", danger: true, onPress: async () => { const p = pick; setPick(null); try { if (canMod) { await api.modRemove("profile", p.author_id); toast("photo taken down"); } else { await api.report("profile", p.author_id, "other"); toast("reported · a mod will look"); } } catch (e) { toast(friendlyError(e)); } } }]),
        ]} /> : null}
      </Sheet>
      <Sheet open={people} onClose={() => setPeople(false)} title={`class of '${String(yr).slice(2)}`} sub={`${(mates.data?.people ?? []).length} on rally`}>
        <ScrollView style={{ maxHeight: 420 }}>
          {(mates.data?.people ?? []).map((u: any) => (
            <Pressable key={u.id} onPress={() => { setPeople(false); router.push(`/u/${u.id}`); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50 }}>
              <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={38} /><View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{u.full_name}</T>{u.major ? <T size={12.5} color={c.muted2} asis lines={1}>{u.major}</T> : null}</View>
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
    </Screen>
  );
}

const CHANNEL: Record<string, { icon: "chat" | "star" | "home" | "cap"; sub: string }> = {
  general: { icon: "chat", sub: "say hi" }, "ask-upperclassmen": { icon: "star", sub: "current students answer" },
  roommates: { icon: "home", sub: "find your match" }, majors: { icon: "cap", sub: "meet people in your program" },
};
/** The incoming class's space: who's in so far, the class story, and its channels. */
function IncomingClass({ data, loading, guide, onLeave }: { data: api.IncomingSpace | null; loading: boolean; guide: boolean; onLeave: () => void }) {
  const c = useColors();
  if (loading) return <Screen title="class"><Loading /></Screen>;
  if (!data) return <Screen title="class"><Empty title="no incoming class yet" sub="it opens when the first admitted students arrive" /></Screen>;
  const yy = "'" + String(data.year).slice(2);
  return (
    <Screen title={`class of ${yy}`}>
      <T size={14} color={c.muted2} style={{ marginTop: -8 }}>{data.admitted} admitted so far{data.guides ? ` · ${data.guides} guides` : ""}</T>
      <StoryStrip />
      <View style={{ padding: 14, borderRadius: rad.xl, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 4 }}>
        <T size={15} weight="black" style={{ marginBottom: 6 }}>channels</T>
        {data.channels.map((ch, i) => {
          const meta = CHANNEL[ch.name] ?? CHANNEL.general;
          return (
            <Pressable key={ch.id} onPress={() => router.push(`/chat/${ch.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.8 : 1 })}>
              <View style={{ width: 40, height: 40, borderRadius: rad.md, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name={meta.icon} size={17} color={c.ink} /></View>
              <T size={15.5} weight="black" asis style={{ flex: 1 }}>#{ch.name}<T size={13} color={c.muted2}>  ·  {meta.sub}</T></T>
              {ch.unread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.alert }} /> : null}
            </Pressable>
          );
        })}
      </View>
      <T size={13} color={c.muted2}>admitted students and guides only. be nice.</T>
      {guide ? <T size={13.5} weight="bold" color={c.muted2} center onPress={onLeave}>step out as a guide</T> : null}
    </Screen>
  );
}
