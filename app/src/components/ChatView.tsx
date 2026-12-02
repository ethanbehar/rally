import { Image } from "expo-image";
import { thump } from "@/lib/haptics";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FlatList, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, TextInput, View } from "react-native";
import { useEvent, useMe, useMessages, usePoll } from "@/hooks/data";
import * as api from "@/lib/api";
import { clock, when } from "@/lib/format";
import { friendlyError, signedUrl, uploadImage } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { ReportSheet } from "./ReportSheet";
import { ActionList, Appear, Avatar, Button, Field, IconButton, Row, Sheet, T, useToast } from "./ui";

type Person = { id: string; full_name: string; avatar_path: string | null };

const REACTIONS: [api.Reaction, IconName, string][] = [["like", "thumb", "Like"], ["love", "heart", "Love"], ["laugh", "smile", "Funny"], ["yes", "check", "Yes"], ["no", "close", "No"]];
const reactionIcon = (r: api.Reaction): IconName => REACTIONS.find((x) => x[0] === r)?.[1] ?? "thumb";

function PhotoMsg({ path, caption }: { path: string; caption?: string }) {
  const c = useColors();
  const [uri, setUri] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  useEffect(() => { signedUrl(path).then(setUri); }, [path]);
  return (
    <View style={{ gap: 4 }}>
      <Pressable accessibilityLabel="View photo" onPress={() => uri && setFull(true)} style={{ width: 220, maxWidth: "100%", height: 160, borderRadius: 14, overflow: "hidden", backgroundColor: c.soft, borderWidth: 1, borderColor: c.div }}>
        {uri ? <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" /> : null}
      </Pressable>
      {caption ? <T size={11} weight="bold" color={c.faint}>{caption}</T> : null}
      <Modal visible={full} transparent animationType="fade" onRequestClose={() => setFull(false)}>
        <Pressable accessibilityLabel="Close photo" onPress={() => setFull(false)} style={{ flex: 1, backgroundColor: "rgba(20,12,8,0.94)", justifyContent: "center" }}>
          {uri ? <Image source={{ uri }} style={{ width: "100%", height: "80%" }} contentFit="contain" /> : null}
        </Pressable>
      </Modal>
    </View>
  );
}

/** A poll inside a chat: tap an option to vote, tap again to take it back. */
function PollCard({ id, myId }: { id: string; myId: string }) {
  const c = useColors();
  const toast = useToast();
  const q = usePoll(id);
  const p = q.data;
  if (!p) return <View style={{ height: 80, borderRadius: 14, backgroundColor: c.soft }} />;
  const voters = new Set(p.votes.map((v) => v.user_id)).size;
  const vote = async (i: number) => { try { await api.votePoll(p.id, i); q.refetch(); } catch (e) { toast(friendlyError(e)); } };
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: c.card, maxWidth: 300 }}>
      <T size={15} weight="black" asis>{p.question}</T>
      {p.options.map((o, i) => {
        const n = p.votes.filter((v) => v.option_idx === i).length;
        const mine = p.votes.some((v) => v.option_idx === i && v.user_id === myId);
        return (
          <Pressable key={i} disabled={!!p.closed_at} onPress={() => vote(i)} accessibilityRole="button" accessibilityLabel={`Vote for ${o}`} style={{ minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: mine ? c.ink : c.line, overflow: "hidden", justifyContent: "center" }}>
            <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${voters ? (n / voters) * 100 : 0}%`, backgroundColor: mine ? c.blue : c.soft }} />
            <Row style={{ paddingHorizontal: 10 }}><T size={14} weight={mine ? "black" : "bold"} asis style={{ flex: 1 }}>{o}</T><T size={13} weight="bold" color={c.muted2}>{n}</T></Row>
          </Pressable>
        );
      })}
      <Row>
        <T size={12} color={c.muted2} style={{ flex: 1 }}>{voters} {voters === 1 ? "vote" : "votes"}{p.closed_at ? " · closed" : p.multi ? " · pick any" : ""}</T>
        {!p.closed_at && p.created_by === myId ? <T size={12} weight="bold" color={c.muted2} onPress={async () => { try { await api.closePoll(p.id); q.refetch(); } catch (e) { toast(friendlyError(e)); } }}>close poll</T> : null}
      </Row>
    </View>
  );
}

/** An event someone shared into the chat. */
function EventShare({ id }: { id: string }) {
  const c = useColors();
  const q = useEvent(id);
  const e = q.data;
  if (!e) return <View style={{ height: 60, borderRadius: 14, backgroundColor: c.soft }} />;
  return (
    <Pressable onPress={() => router.push(`/event/${e.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 14, backgroundColor: c.card, maxWidth: 300 }}>
      <View style={{ width: 42, height: 46, borderRadius: 10, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}>
        <T size={10.5} weight="black" color={c.roseInk}>{new Date(e.starts_at).toLocaleString("en", { month: "short" })}</T>
        <T size={17} weight="display">{new Date(e.starts_at).getDate()}</T>
      </View>
      <View style={{ flex: 1 }}>
        <T size={14.5} weight="black" asis lines={1}>{e.title}</T>
        <T size={12} color={c.muted2} asis lines={1}>{when(e.starts_at)}{e.location_name ? " · " + e.location_name : ""}</T>
      </View>
      <Icon name="chevron" size={14} color={c.muted} />
    </Pressable>
  );
}

/** Chat in the regular Rally style: avatar + name + plain text rows, grouped by sender.
 *  System messages (task steps, payments) are centered lines with a small icon.
 *  Hold a message to react, reply, unsend or report. */
// word stickers in the app's own colors. sent as [[word]] so older builds still show readable text.
const STICKERS = [["on my way", "blue"], ["running late", "tan"], ["yes!", "pink"], ["nope", "lav"], ["where are you", "blue"], ["food?", "tan"], ["study?", "lav"], ["good game", "pink"], ["congrats", "tan"], ["thank you", "pink"], ["same", "blue"], ["free tonight?", "lav"]] as const;
const stickerOf = (body?: string | null) => body?.match(/^\[\[([^\]]{1,24})\]\]$/)?.[1] ?? null;

export function ChatView({ threadId, people, top, bottom, placeholder, canPhoto = true, canPoll = true }: { threadId: string; people: Person[]; top?: ReactNode; bottom?: ReactNode; placeholder: string; canPhoto?: boolean; canPoll?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const myId = me.data?.id ?? "";
  const msgs = useMessages(threadId);
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState<api.Message | null>(null);
  const [replyTo, setReplyTo] = useState<api.Message | null>(null);
  const [rep, setRep] = useState<api.Message | null>(null);
  const [add, setAdd] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [pq, setPq] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const list = useRef<FlatList>(null);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const msgById = useMemo(() => new Map((msgs.data ?? []).map((m) => [m.id, m])), [msgs.data]);
  const refresh = () => qc.invalidateQueries({ queryKey: ["messages", threadId] });

  const rows = useMemo(() => {
    let prev: string | null = null;
    let lastDay = "";
    return (msgs.data ?? []).map((m) => {
      // a divider whenever the day changes: today, yesterday, then the date
      const d = new Date(m.created_at), key = d.toDateString();
      const gap = Math.round((new Date(new Date().toDateString()).getTime() - new Date(key).getTime()) / 864e5);
      const day = key !== lastDay ? (gap === 0 ? "today" : gap === 1 ? "yesterday" : d.toLocaleDateString("en", gap < 7 ? { weekday: "long" } : { month: "short", day: "numeric" }).toLowerCase()) : undefined;
      if (day) prev = null;
      lastDay = key;
      if (m.kind === "system") { prev = null; return { m, first: false, day }; }
      const first = prev !== m.sender_id || !!m.reply_to;
      prev = m.sender_id;
      return { m, first, day };
    });
  }, [msgs.data]);

  useEffect(() => { setTimeout(() => list.current?.scrollToEnd({ animated: true }), 60); }, [rows.length]);

  const run = async (fn: () => Promise<unknown>) => { try { await fn(); refresh(); } catch (e) { toast(friendlyError(e)); } };
  const send = async () => {
    const b = draft.trim();
    if (!b) return;
    const r = replyTo;
    setDraft(""); setReplyTo(null);
    try { await api.sendMessage(threadId, b, undefined, r?.id); } catch (e) { toast(friendlyError(e)); setDraft(b); setReplyTo(r); }
  };
  const photo = async () => {
    setAdd(false);
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (r.canceled) return;
    try { const path = await uploadImage("chat", r.assets[0].uri, threadId); await api.sendMessage(threadId, "", path); } catch (e) { toast(friendlyError(e)); }
  };
  const makePoll = async () => {
    const clean = opts.map((o) => o.trim()).filter(Boolean);
    if (pq.trim().length < 2 || clean.length < 2) { toast("add a question and at least two options"); return; }
    try { await api.createPoll(threadId, pq.trim(), clean); setPollOpen(false); setPq(""); setOpts(["", ""]); } catch (e) { toast(friendlyError(e)); }
  };
  const nameOf = (id: string | null) => byId.get(id ?? "")?.full_name ?? "someone";

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={8}>
      {top}
      <FlatList
        ref={list}
        data={rows}
        keyExtractor={(r) => r.m.id}
        contentContainerStyle={{ padding: 14, gap: 2 }}
        CellRendererComponent={({ item, children, index: _i, ...rest }: any) => (
          <View {...rest}>
            {item?.day ? <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 14, paddingBottom: 10 }}><View style={{ flex: 1, height: 1, backgroundColor: c.div }} /><T size={11.5} weight="bold" color={c.muted2}>{item.day}</T><View style={{ flex: 1, height: 1, backgroundColor: c.div }} /></View> : null}
            {children}
          </View>
        )}
        renderItem={({ item: { m, first } }) => {
          if (m.kind === "system") {
            const money = !!(m.meta as any)?.money;
            return (
              <Row gap={8} style={{ marginTop: 12, marginBottom: 4 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: c.div }} />
                <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: money ? c.money : c.rose, alignItems: "center", justifyContent: "center" }}>
                  <Icon name={money ? "dollar" : "check"} size={9} color="#fffdf6" stroke={3.4} />
                </View>
                <T size={12} weight={money ? "black" : "bold"} color={money ? c.money : c.muted2} asis style={{ maxWidth: "70%" }} center>
                  {m.body}<T size={12} color={c.faint}> · {clock(new Date(m.created_at))}</T>
                </T>
                <View style={{ flex: 1, height: 1, backgroundColor: c.div }} />
              </Row>
            );
          }
          const who = byId.get(m.sender_id ?? "") ?? { id: "", full_name: "someone", avatar_path: null };
          const meta = m.meta as { type?: string; poll_id?: string; event_id?: string; proof?: boolean };
          const parent = m.reply_to ? msgById.get(m.reply_to) : null;
          const counts = new Map<api.Reaction, { n: number; mine: boolean }>();
          (m.reactions ?? []).forEach((r) => { const x = counts.get(r.reaction) ?? { n: 0, mine: false }; counts.set(r.reaction, { n: x.n + 1, mine: x.mine || r.user_id === myId }); });
          // a message that just arrived rises into place; older ones are simply there
          const fresh = Date.now() - new Date(m.created_at).getTime() < 4000;
          const Wrap = fresh ? Appear : View;
          return (
            <Wrap {...(fresh ? { from: 8 } : {})}>
            <Pressable onLongPress={() => { thump(); setPicked(m); }} delayLongPress={280} accessibilityHint="Hold for reactions and more" style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: "flex-start", marginTop: first ? 10 : 2, marginHorizontal: -6, paddingHorizontal: 6, borderRadius: 10, backgroundColor: pressed || picked?.id === m.id ? c.press : "transparent", transform: [{ scale: picked?.id === m.id ? 1.015 : 1 }] })}>
              {first ? <Avatar name={who.full_name} path={who.avatar_path} size={38} /> : <View style={{ width: 38 }} />}
              <View style={{ flex: 1, gap: 3 }}>
                {first ? <Row gap={8} style={{ alignItems: "baseline" }}><T size={15} weight="bold" asis>{who.full_name}</T><T size={11} color={c.faint}>{clock(new Date(m.created_at))}</T></Row> : null}
                {m.reply_to ? (
                  <Row gap={6} style={{ paddingLeft: 8, borderLeftWidth: 2, borderLeftColor: c.line }}>
                    <T size={12.5} color={c.muted2} asis lines={1} style={{ flex: 1 }}><T size={12.5} weight="bold" color={c.muted2} asis>{parent ? nameOf(parent.sender_id) : "earlier message"}</T>{parent?.body ? "  " + parent.body : parent?.image_path ? "  photo" : ""}</T>
                  </Row>
                ) : null}
                {m.body && /https:\/\/\S+/.test(m.body) ? <LinkPreview url={m.body.match(/https:\/\/\S+/)![0].replace(/[),.!?]+$/, "")} /> : null}
                {m.kind === "photo" && m.image_path ? <PhotoMsg path={m.image_path} caption={meta.proof ? "proof photo" : undefined} /> : null}
                {m.kind === "share" && meta.type === "poll" && meta.poll_id ? <PollCard id={meta.poll_id} myId={myId} />
                  : m.kind === "share" && meta.type === "event" && meta.event_id ? <EventShare id={meta.event_id} />
                  : stickerOf(m.body) ? <View style={{ alignSelf: "flex-start", paddingHorizontal: 18, height: 52, borderRadius: 26, justifyContent: "center", backgroundColor: c[(STICKERS.find((x) => x[0] === stickerOf(m.body))?.[1] ?? "pink") as "pink"] as string, transform: [{ rotate: "-3deg" }], marginVertical: 4 }}><T size={20} weight="display">{stickerOf(m.body)}</T></View>
                  : m.body ? <T size={15} asis>{m.body}</T> : null}
                {counts.size ? (
                  <Row gap={6} style={{ flexWrap: "wrap" }}>
                    {[...counts.entries()].map(([r, x]) => (
                      <Pressable key={r} onPress={() => run(() => api.react(m.id, r))} accessibilityLabel={`${r}, ${x.n}`} style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 26, paddingHorizontal: 8, borderRadius: 13, backgroundColor: x.mine ? c.blue : c.soft }}>
                        <Icon name={reactionIcon(r)} size={13} color={x.mine ? c.blueInk : c.muted2} />
                        <T size={12} weight="black" color={x.mine ? c.blueInk : c.muted2}>{x.n}</T>
                      </Pressable>
                    ))}
                  </Row>
                ) : null}
              </View>
            </Pressable>
            </Wrap>
          );
        }}
      />
      <View style={{ paddingHorizontal: 10, paddingTop: 8, paddingBottom: 26, gap: 8, borderTopWidth: 1, borderTopColor: c.div, backgroundColor: c.bg }}>
        {bottom}
        {replyTo ? (
          <Row gap={8} style={{ paddingHorizontal: 6 }}>
            <Icon name="reply" size={14} color={c.muted2} />
            <T size={12.5} color={c.muted2} asis lines={1} style={{ flex: 1 }}>replying to <T size={12.5} weight="bold" color={c.muted2} asis>{nameOf(replyTo.sender_id)}</T>{replyTo.body ? "  " + replyTo.body : ""}</T>
            <IconButton name="close" label="Cancel reply" size={14} onPress={() => setReplyTo(null)} />
          </Row>
        ) : null}
        <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: c.line, marginBottom: 8 }} />
        <Row gap={2} style={{ minHeight: 54, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 16, backgroundColor: c.soft, alignItems: "center" }}>
          {canPhoto ? <Pressable accessibilityLabel="Stickers, photos and more" hitSlop={8} onPress={() => (canPoll ? setAdd(true) : photo())} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}><View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.8, borderColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={12} color={c.ink} stroke={2.6} /></View></Pressable> : null}
          <TextInput value={draft} onChangeText={setDraft} placeholder={placeholder} placeholderTextColor={c.ph} multiline style={{ flex: 1, minHeight: 42, maxHeight: 120, paddingHorizontal: 6, paddingTop: 11, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
          <Pressable accessibilityLabel="Send message" hitSlop={8} onPress={send} style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: draft.trim() ? c.ink : "transparent" }}><View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="back" size={16} color={draft.trim() ? c.bg : c.muted} stroke={2.4} /></View></Pressable>
        </Row>
      </View>

      <Sheet open={!!picked} onClose={() => setPicked(null)}>
        <Row gap={8} style={{ justifyContent: "center" }}>
          {REACTIONS.map(([r, icon, label]) => {
            const on = picked?.reactions?.some((x) => x.user_id === myId && x.reaction === r);
            return (
              <Pressable key={r} accessibilityRole="button" accessibilityLabel={label} onPress={() => { const m = picked!; setPicked(null); run(() => api.react(m.id, r)); }} style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.blue : c.card }}>
                <Icon name={icon} size={22} color={on ? c.blueInk : c.ink} />
              </Pressable>
            );
          })}
        </Row>
        <ActionList items={[
          { label: "reply", icon: "reply" as IconName, onPress: () => { setReplyTo(picked); setPicked(null); } },
          ...(picked?.sender_id === myId
            ? [{ label: "unsend", icon: "trash" as IconName, danger: true, onPress: () => { const m = picked!; setPicked(null); run(() => api.unsendMessage(m.id)); } }]
            : [{ label: "report", icon: "flag" as IconName, danger: true, onPress: () => { setRep(picked); setPicked(null); } }]),
        ]} />
      </Sheet>

      <Sheet open={add} onClose={() => setAdd(false)}>
        <ActionList items={[
          { label: "photo", icon: "camera", onPress: photo },
          { label: "poll", icon: "poll", onPress: () => { setAdd(false); setPollOpen(true); } },
        ]} />
        <T size={13} weight="black" color={c.muted2}>stickers</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {STICKERS.map(([word, tint]) => (
            <Pressable key={word} accessibilityLabel={`Sticker ${word}`} onPress={async () => { setAdd(false); try { await api.sendMessage(threadId, `[[${word}]]`); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => ({ paddingHorizontal: 14, height: 40, borderRadius: 20, justifyContent: "center", backgroundColor: c[tint] as string, transform: [{ rotate: pressed ? "0deg" : "-2deg" }, { scale: pressed ? 0.94 : 1 }] })}>
              <T size={15} weight="display">{word}</T>
            </Pressable>
          ))}
        </View>
      </Sheet>

      <Sheet open={pollOpen} onClose={() => setPollOpen(false)} title="new poll">
        <Field value={pq} onChangeText={setPq} placeholder="ask something" maxLength={140} />
        {opts.map((o, i) => <Field key={i} value={o} onChangeText={(v) => setOpts(opts.map((x, j) => (j === i ? v : x)))} placeholder={`option ${i + 1}`} maxLength={60} />)}
        {opts.length < 6 ? <T size={13} weight="bold" color={c.muted2} onPress={() => setOpts([...opts, ""])}>add an option</T> : null}
        <Button label="send poll" onPress={makePoll} />
      </Sheet>

      <ReportSheet target={rep ? { type: "message", id: rep.id } : null} onClose={() => setRep(null)} />
    </KeyboardAvoidingView>
  );
}


/** Every photo sent in a chat, newest first: the prototype's "shared in this chat". */
export function SharedPhotos({ threadId }: { threadId: string }) {
  const c = useColors();
  const msgs = useMessages(threadId);
  const photos = (msgs.data ?? []).filter((m) => m.kind === "photo" && m.image_path).reverse();
  if (!photos.length) return <T size={14} color={c.muted2}>photos sent here show up in this list</T>;
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{photos.map((m) => <View key={m.id} style={{ width: "47%" }}><PhotoMsg path={m.image_path!} /></View>)}</View>;
}


/** A small card for the first link in a message: the page's own title, blurb and picture. */
function LinkPreview({ url }: { url: string }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["linkPreview", url], queryFn: () => api.linkPreview(url), staleTime: 3600_000, retry: false });
  if (!q.data?.ok) return null;
  return (
    <Pressable accessibilityLabel={`Open ${q.data.title}`} onPress={() => Linking.openURL(url).catch(() => {})} style={({ pressed }) => ({ marginTop: 6, maxWidth: 280, borderRadius: 14, overflow: "hidden", backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
      {q.data.image ? <Image source={{ uri: q.data.image }} style={{ height: 130, backgroundColor: c.soft }} contentFit="cover" /> : null}
      <View style={{ padding: 10, gap: 2 }}>
        <T size={11} weight="bold" color={c.muted2} asis lines={1}>{q.data.site}</T>
        <T size={14} weight="bold" asis lines={2}>{q.data.title}</T>
        {q.data.description ? <T size={12.5} color={c.muted2} asis lines={2}>{q.data.description}</T> : null}
      </View>
    </Pressable>
  );
}
