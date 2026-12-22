import { pol, cardFill } from "@/lib/frost";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { PhotoHero } from "@/components/PhotoHero";
import { Icon } from "@/components/Icon";
import { StoryStrip } from "@/components/Stories";
import { ActionList, Avatar, Button, Empty, Loading, Row, Screen, Sheet, T, useToast, useCanModerate } from "@/components/ui";
import { useClassSpace, useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fonts, useColors, rad } from "@/lib/theme";

/** Your class year's space: the class chat, who's in your year, and a board with slow mode. */
/** sticky-note papers and pin heads for the class pinboard */
const NOTE_COLORS = ["#FFF3A8", "#FFD9E0", "#D6ECFF", "#DDF3D2", "#FFE2BF"];
const PIN_COLORS = ["#3F7FD0", "#E0A21B", "#3E9A62", "#D2445C"];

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
  const [flyer, setFlyer] = useState<string | null>(null);   // a picture to pin
  const [loud, setLoud] = useState(false);                   // post it as an announcement
  const [pick, setPick] = useState<any | null>(null);
  const [people, setPeople] = useState(false);
  const yr = mates.data?.year;
  const { incoming } = useLocalSearchParams<{ incoming?: string }>();
  const me = useMe();
  const inc = useQuery({ queryKey: ["incomingSpace"], queryFn: api.incomingSpace });
  if (incoming === "1" || me.data?.incoming) return <IncomingClass data={inc.data ?? null} loading={inc.isLoading} guide={!!inc.data?.guide} onLeave={async () => { try { await api.leaveGuide(); inc.refetch(); toast("you've stepped out · thanks for helping"); router.back(); } catch (e) { toast(friendlyError(e)); } }} />;
  const send = async () => {
    const b = draft.trim();
    if (!b && !flyer) return;
    setBusy(true);
    try { const image = flyer ? await uploadImage("media", flyer, "board") : null; await api.postToSpace(b, image, loud ? "announcement" : "note"); setDraft(""); setFlyer(null); setLoud(false); posts.refetch(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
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
      {/* the class board is a pinboard (Dec 22): flyers, notes and announcements pinned up in two columns, newest at the
          top, on cork you scroll down. it was a plain list of text posts */}
      <T size={13} weight="black" color={c.muted2}>class board</T>
      <View style={{ borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
        <TextInput maxFontSizeMultiplier={1.3} value={draft} onChangeText={setDraft} placeholder="pin something for your class" placeholderTextColor={c.ph} maxLength={600} multiline style={{ minHeight: 46, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 6, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        {flyer ? <View style={{ marginHorizontal: 12, marginBottom: 6, width: 86, height: 86 }}><Image source={{ uri: flyer }} style={{ width: 86, height: 86, borderRadius: rad.sm }} contentFit="cover" /><Pressable accessibilityLabel="Remove the picture" hitSlop={8} onPress={() => setFlyer(null)} style={{ position: "absolute", top: -6, right: -6, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: c.ink }}><Icon name="close" size={10} color={c.bg} stroke={2.8} /></Pressable></View> : null}
        <Row gap={6} style={{ paddingHorizontal: 6, paddingBottom: 6 }}>
          <Pressable accessibilityLabel="Add a flyer or photo" onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 }); if (!r.canceled) setFlyer(r.assets[0].uri); }} style={({ pressed }) => ({ height: 36, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.6 : 1 })}><Icon name="camera" size={16} color={c.roseInk} /><T size={13} weight="bold" color={c.roseInk}>flyer</T></Pressable>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: loud }} onPress={() => setLoud(!loud)} style={{ height: 30, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: loud ? c.ink : "transparent", borderWidth: 1, borderColor: loud ? c.ink : c.div }}><Icon name="megaphone" size={13} color={loud ? c.bg : c.ink} /><T size={12.5} weight="bold" color={loud ? c.bg : c.ink}>announcement</T></Pressable>
          <View style={{ flex: 1 }} />
          <Pressable accessibilityLabel="Pin it" disabled={(!draft.trim() && !flyer) || busy} onPress={send} style={{ height: 36, paddingHorizontal: 14, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: draft.trim() || flyer ? c.ink : c.div }}><T size={13.5} weight="bold" color={draft.trim() || flyer ? c.bg : c.muted}>{busy ? "pinning…" : "pin it"}</T></Pressable>
        </Row>
      </View>
      {posts.isLoading ? <Loading /> : !(posts.data ?? []).length ? <Empty title="nothing on the board yet" sub="housing questions, class picks, who's going to what" /> : (
        <View style={[{ marginHorizontal: -8, padding: 10, borderRadius: rad.lg, backgroundColor: "#D8B88A", borderWidth: 5, borderColor: "#A9825A", flexDirection: "row", gap: 10 }, Platform.OS === "web" ? ({ backgroundImage: "radial-gradient(rgba(120,84,48,0.22) 1px, transparent 1.4px), radial-gradient(rgba(255,236,200,0.28) 1px, transparent 1.4px)", backgroundSize: "9px 9px, 13px 13px", backgroundPosition: "0 0, 4px 6px" } as object) : null]}>
          {[0, 1].map((col) => (
            <View key={col} style={{ flex: 1, gap: 12 }}>
              {(posts.data ?? []).filter((_, n) => n % 2 === col).map((p, n) => {
                const tilt = ((p.id.charCodeAt(0) + p.id.charCodeAt(1)) % 5 - 2) * 0.7;
                const note = NOTE_COLORS[(p.id.charCodeAt(2) + n) % NOTE_COLORS.length];
                const pic = p.image_path ? (/^https?:/.test(p.image_path) ? p.image_path : publicUrl("media", p.image_path)) : null;
                const paper = p.kind === "announcement" ? "#FFFDF6" : pic ? "#FFFDF6" : note;
                return (
                  <Pressable key={p.id} accessibilityLabel={`${p.kind === "announcement" ? "Announcement" : pic ? "Flyer" : "Note"} from ${p.author?.full_name ?? "a classmate"}. Hold for more`} onPress={() => setPick(p)} onLongPress={() => setPick(p)} delayLongPress={200}
                    style={({ pressed }) => ({ backgroundColor: paper, borderRadius: pic || p.kind === "announcement" ? 6 : 3, transform: [{ rotate: `${tilt}deg` }, { scale: pressed ? 0.98 : 1 }], shadowColor: "#3A2A1C", shadowOpacity: 0.28, shadowRadius: 5, shadowOffset: { width: 0, height: 3 } })}>
                    {/* the pin */}
                    <View style={{ position: "absolute", top: -6, left: "50%", marginLeft: -7, width: 14, height: 14, borderRadius: 7, backgroundColor: p.pinned || p.kind === "announcement" ? "#D2445C" : PIN_COLORS[(p.id.charCodeAt(3) + n) % PIN_COLORS.length], borderWidth: 1.5, borderColor: "rgba(255,255,255,0.55)", zIndex: 2, shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } }} />
                    {p.kind === "announcement" ? <View style={{ height: 22, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: "#D2445C", justifyContent: "center", paddingHorizontal: 10 }}><T size={10.5} weight="black" color="#fff" style={{ lineHeight: 13 }}>{p.pinned ? "pinned · announcement" : "announcement"}</T></View> : null}
                    {pic ? <Image source={{ uri: pic! }} style={{ margin: 6, marginBottom: 0, height: 124, borderRadius: 3, backgroundColor: "#EDE6DA" }} contentFit="cover" /> : null}
                    <View style={{ padding: 10, paddingTop: p.kind === "announcement" || pic ? 8 : 14, gap: 6 }}>
                      {p.body ? <T size={p.body.length > 90 ? 13 : 14.5} weight={p.kind === "announcement" ? "bold" : "semi"} color="#3B2F2A" asis style={{ lineHeight: p.body.length > 90 ? 17 : 19 }}>{p.body}</T> : null}
                      <Row gap={6}>
                        <T size={11} weight="bold" color="rgba(59,47,42,0.6)" asis lines={1} style={{ flex: 1 }}>{p.author?.full_name?.split(" ")[0]} · {ago(p.created_at)}</T>
                        <Pressable accessibilityLabel="Upvote" accessibilityState={{ selected: p.mine }} hitSlop={8} onPress={() => vote(p)} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                          <Icon name="heart" size={12} color={p.mine ? "#D2445C" : "rgba(59,47,42,0.5)"} fill={p.mine ? "#D2445C" : undefined} />{p.up ? <T size={11} weight="bold" color={p.mine ? "#D2445C" : "rgba(59,47,42,0.6)"} asis>{p.up}</T> : null}
                        </Pressable>
                      </Row>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      )}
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
