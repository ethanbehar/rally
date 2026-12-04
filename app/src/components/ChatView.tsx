import { swallowRelease } from "./gestures";
import { Image } from "expo-image";
import { thump } from "@/lib/haptics";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, FlatList, KeyboardAvoidingView, PanResponder, Linking, Modal, Platform, Pressable, Share, TextInput, View } from "react-native";
import { useEvent, useFriendLocations, useFriends, useMe, useMessages, usePoll } from "@/hooks/data";
import { useLive, whereText } from "@/lib/live";
import * as api from "@/lib/api";
import { clock, when } from "@/lib/format";
import { friendlyError, publicUrl, signedUrl, uploadImage } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { ReportSheet } from "./ReportSheet";
import { ActionList, Appear, Avatar, BOUNCE, Button, Field, IconButton, Row, Sheet, T, useToast, Left } from "./ui";

type Person = { id: string; full_name: string; avatar_path: string | null };
type Out = { id: string; body: string; reply: string | null; at: string; state: "sending" | "failed" };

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

/** set when the last chat was pulled away, so the next one slides in from above */
let cameByPull = false;

export function ChatView({ threadId, people, top, bottom, placeholder, canPhoto = true, canPoll = true, onPullNext, pullLabel, ras, tags, locked, intro }: { /** shown in a chat with nothing in it yet: who it's with and that this is the start */ intro?: ReactNode; ras?: Set<string>; tags?: Map<string, string>; locked?: string | null; onPullNext?: (() => void) | null; pullLabel?: string; threadId: string; people: Person[]; top?: ReactNode; bottom?: ReactNode; placeholder: string; canPhoto?: boolean; canPoll?: boolean }) {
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
  const [person, setPerson] = useState<Person | null>(null);
  const [add, setAdd] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [pq, setPq] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const list = useRef<FlatList>(null);
  // drag the little bar above the box down to slide this chat away and open the next one, like the prototype
  const pullY = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const nextRef = useRef(onPullNext); nextRef.current = onPullNext;
  useEffect(() => {
    if (!cameByPull) return;
    cameByPull = false; pullY.setValue(-36); fade.setValue(0);
    Animated.parallel([Animated.timing(pullY, { toValue: 0, duration: 320, easing: Easing.bezier(0.2, 0.8, 0.3, 1), useNativeDriver: false }), Animated.timing(fade, { toValue: 1, duration: 320, useNativeDriver: false })]).start();
  }, [threadId]);   // eslint-disable-line react-hooks/exhaustive-deps
  const grab = useMemo(() => {
    let buzzed = false;
    const ease = (d: number) => (d < 90 ? d * 0.6 : 54 + (d - 90) * 0.25);   // it gives, then resists past the point where letting go works
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !!nextRef.current,
      onMoveShouldSetPanResponder: (_, g) => !!nextRef.current && g.dy > 3,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => { buzzed = false; pullY.stopAnimation(); },
      onPanResponderMove: (_, g) => {
        const d = Math.max(0, g.dy);
        pullY.setValue(ease(d));
        if (!buzzed && d >= 90) { buzzed = true; thump(); } else if (buzzed && d < 90) buzzed = false;
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy >= 90 && nextRef.current) {
          const go = nextRef.current;
          Animated.parallel([Animated.timing(pullY, { toValue: 420, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: false }), Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: false })])
            .start(() => { cameByPull = true; go(); });
        } else Animated.spring(pullY, { toValue: 0, useNativeDriver: false, speed: 16, bounciness: 6 }).start();
      },
      onPanResponderTerminate: () => Animated.spring(pullY, { toValue: 0, useNativeDriver: false }).start(),
    });
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const msgById = useMemo(() => new Map((msgs.data ?? []).map((m) => [m.id, m])), [msgs.data]);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["messages", threadId] }); qc.invalidateQueries({ queryKey: ["pins", threadId] }); };
  const pinsQ = useQuery({ queryKey: ["pins", threadId], queryFn: () => api.pinnedMessages(threadId) });
  const pins = pinsQ.data ?? [];
  const [pinsOpen, setPinsOpen] = useState(false);

  const [outbox, setOutbox] = useState<Out[]>([]);
  const rows = useMemo(() => {
    let prev: string | null = null;
    let lastDay = "";
    const waiting = outbox.map((o) => ({ id: o.id, thread_id: threadId, sender_id: myId, kind: "text", body: o.body, image_path: null, reply_to: o.reply, created_at: o.at, meta: {}, reactions: [], pending: o.state }) as unknown as api.Message);
    return [...(msgs.data ?? []), ...waiting].map((m) => {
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
  }, [msgs.data, outbox, threadId, myId]);

  useEffect(() => { setTimeout(() => list.current?.scrollToEnd({ animated: true }), 60); }, [rows.length]);

  const run = async (fn: () => Promise<unknown>) => { try { await fn(); refresh(); } catch (e) { toast(friendlyError(e)); } };
  // what you send shows up at once, greyed, while it's on its way. if the connection gives nothing back in 15
  // seconds it's marked "not sent" and a tap tries again; nothing you typed is ever lost to a bad signal.
  const deliver = async (o: Out) => {
    setOutbox((x) => x.map((i) => (i.id === o.id ? { ...i, state: "sending" } : i)));
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 15000);
    try {
      const row = await api.sendMessage(threadId, o.body, undefined, o.reply, stop.signal);
      if (row) qc.setQueryData<api.Message[]>(["messages", threadId], (old) => (old?.some((m) => m.id === row.id) ? old : [...(old ?? []), row]));
      setOutbox((x) => x.filter((i) => i.id !== o.id));
      qc.invalidateQueries({ queryKey: ["threads"] });
    } catch (e) {
      // the server said no (blocked, removed from the chat, a filtered word): say why and hand the words back
      const refused = !stop.signal.aborted && typeof navigator !== "undefined" && navigator.onLine !== false && !/fetch|network|abort|timeout/i.test(String((e as Error)?.message ?? e));
      if (refused) { toast(friendlyError(e)); setOutbox((x) => x.filter((i) => i.id !== o.id)); setDraft((d) => d || o.body); }
      else setOutbox((x) => x.map((i) => (i.id === o.id ? { ...i, state: "failed" } : i)));
    } finally { clearTimeout(timer); }
  };
  const send = async () => {
    const b = draft.trim();
    if (!b) return;
    const o: Out = { id: "out-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7), body: b, reply: replyTo?.id ?? null, at: new Date().toISOString(), state: "sending" };
    setDraft(""); setReplyTo(null);
    setOutbox((x) => [...x, o]);
    void deliver(o);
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
      {onPullNext ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: 10, left: 0, right: 0, zIndex: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
          opacity: pullY.interpolate({ inputRange: [0, 70], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ translateY: pullY.interpolate({ inputRange: [0, 84], outputRange: [-40, 10], extrapolate: "clamp" }) }] }}>
          <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={13} color={c.muted2} stroke={2.6} /></View>
          <T size={13} weight="semi" color={c.muted2} asis lines={1}>next: {pullLabel ?? "chat"}</T>
        </Animated.View>
      ) : null}
      <Animated.View style={{ flex: 1, zIndex: 1, backgroundColor: c.bg, opacity: fade, transform: [{ translateY: pullY }] }}>
      {top}
      {pins.length ? (
        <Pressable accessibilityLabel="Pinned messages" onPress={() => setPinsOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 9, marginHorizontal: 10, marginTop: 6, paddingHorizontal: 12, minHeight: 44, borderRadius: 12, backgroundColor: pressed ? c.press : c.soft })}>
          <View style={{ transform: [{ rotate: "45deg" }] }}><Icon name="pin" size={14} color={c.roseInk} /></View>
          <View style={{ flex: 1 }}>
            <T size={11.5} weight="black" color={c.roseInk}>pinned{pins.length > 1 ? ` · ${pins.length}` : ""}</T>
            <T size={13.5} weight="semi" asis lines={1}>{pins[0].body ?? (pins[0].image_path ? "photo" : "message")}</T>
          </View>
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
      <FlatList
        ref={list}
        alwaysBounceVertical
        overScrollMode="always"
        data={rows}
        keyExtractor={(r) => r.m.id}
        contentContainerStyle={[{ padding: 14, gap: 2 }, BOUNCE, !rows.length && intro ? { flexGrow: 1, justifyContent: "flex-end" } : null]}
        ListEmptyComponent={msgs.isSuccess && intro ? <View>{intro}</View> : null}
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
          const pend = (m as any).pending as undefined | "sending" | "failed";
          const fresh = !pend && Date.now() - new Date(m.created_at).getTime() < 4000;
          const Wrap = fresh ? Appear : View;
          return (
            <Wrap {...(fresh ? { from: 8 } : {})}>
            <View style={pend === "sending" ? { opacity: 0.45 } : undefined}>
            <Pressable disabled={!!pend} onLongPress={() => { swallowRelease(); thump(); setPicked(m); }} delayLongPress={280} accessibilityHint="Hold for reactions and more" style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: "flex-start", marginTop: first ? 10 : 2, marginHorizontal: -6, paddingHorizontal: 6, borderRadius: 10, backgroundColor: pressed || picked?.id === m.id ? c.press : "transparent", transform: [{ scale: picked?.id === m.id ? 1.015 : 1 }] })}>
              {first ? <Pressable accessibilityLabel={`About ${who.full_name}`} disabled={!who.id || who.id === myId} onPress={() => setPerson(who)}><Avatar name={who.full_name} path={who.avatar_path} size={38} /></Pressable> : <View style={{ width: 38 }} />}
              <View style={{ flex: 1, gap: 3 }}>
                {first ? <Row gap={8} style={{ alignItems: "baseline" }}><T size={15} weight="bold" asis onPress={who.id && who.id !== myId ? () => setPerson(who) : undefined}>{who.full_name}</T>{ras?.has(who.id) ? <View style={{ paddingHorizontal: 6, height: 17, borderRadius: 6, backgroundColor: c.pink, justifyContent: "center", alignSelf: "center" }}><T size={10.5} weight="black" color={c.pinkInk} asis>RA</T></View> : null}{tags?.get(who.id) ? <View style={{ paddingHorizontal: 7, height: 18, borderRadius: 9, backgroundColor: c.blue, justifyContent: "center", alignSelf: "center" }}><T size={10.5} weight="black" color={c.blueInk} asis>{tags.get(who.id)}</T></View> : null}<T size={11} color={c.faint}>{clock(new Date(m.created_at))}</T></Row> : null}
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
                  : m.body ? <Linked text={m.body} /> : null}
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
            </View>
            {pend === "failed" ? (
              <Pressable accessibilityLabel="Not sent. Try again" onPress={() => { const o = outbox.find((x) => x.id === m.id); if (o) void deliver(o); }} hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 10, marginLeft: 50, marginTop: 2, marginBottom: 4 }}>
                <T size={12.5} weight="bold" color={c.danger}>not sent · tap to try again</T>
                <T size={12.5} weight="bold" color={c.muted2} onPress={() => setOutbox((x) => x.filter((i) => i.id !== m.id))}>delete</T>
              </Pressable>
            ) : null}
            </Wrap>
          );
        }}
      />
      </View>
      <View style={{ paddingHorizontal: 10, paddingTop: 8, paddingBottom: 26, gap: 8, borderTopWidth: 1, borderTopColor: c.div, backgroundColor: c.bg }}>
        {bottom}
        {replyTo ? (
          <Row gap={8} style={{ paddingHorizontal: 6 }}>
            <Icon name="reply" size={14} color={c.muted2} />
            <T size={12.5} color={c.muted2} asis lines={1} style={{ flex: 1 }}>replying to <T size={12.5} weight="bold" color={c.muted2} asis>{nameOf(replyTo.sender_id)}</T>{replyTo.body ? "  " + replyTo.body : ""}</T>
            <IconButton name="close" label="Cancel reply" size={14} onPress={() => setReplyTo(null)} />
          </Row>
        ) : null}
        <View {...grab.panHandlers} accessibilityRole={onPullNext ? "button" : undefined} accessibilityLabel={onPullNext ? `Pull down for the next chat, ${pullLabel ?? ""}` : undefined}
          onAccessibilityTap={() => onPullNext?.()} style={[{ alignSelf: "stretch", height: 22, marginTop: -8, alignItems: "center", justifyContent: "center" }, Platform.OS === "web" ? ({ touchAction: "none", cursor: onPullNext ? "grab" : "default" } as object) : null]}>
          <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: c.line }} />
        </View>
      <Left value={draft} max={4000} style={{ marginRight: 12, marginBottom: 2 }} />
        {locked ? <View style={{ minHeight: 54, borderRadius: 16, backgroundColor: c.soft, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 }}><T size={13.5} color={c.muted2} center>{locked}</T></View> : (
        <Row gap={2} style={{ minHeight: 54, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 16, backgroundColor: c.soft, alignItems: "center" }}>
          {canPhoto ? <Pressable accessibilityLabel="Stickers, photos and more" hitSlop={8} onPress={() => (canPoll ? setAdd(true) : photo())} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}><View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.8, borderColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={12} color={c.ink} stroke={2.6} /></View></Pressable> : null}
          <TextInput value={draft} onChangeText={setDraft} maxLength={4000} placeholder={placeholder} placeholderTextColor={c.ph} multiline style={{ flex: 1, minHeight: 42, maxHeight: 120, paddingHorizontal: 6, paddingTop: 11, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
          <Pressable accessibilityLabel="Send message" hitSlop={8} onPress={send} style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: draft.trim() ? c.ink : "transparent" }}><View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="back" size={16} color={draft.trim() ? c.bg : c.muted} stroke={2.4} /></View></Pressable>
        </Row>
        )}
      </View>

      <Sheet open={pinsOpen} onClose={() => setPinsOpen(false)} title="pinned">
        {pins.map((m) => (
          <View key={m.id} style={{ padding: 12, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 4 }}>
            <Row><T size={12.5} weight="black" style={{ flex: 1 }} asis>{nameOf(m.sender_id)}</T><T size={11.5} color={c.muted2}>{new Date(m.created_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}</T></Row>
            {m.body ? <Linked text={m.body} /> : <T size={13.5} color={c.muted2}>photo</T>}
            <T size={12.5} weight="bold" color={c.muted2} onPress={() => run(() => api.pinMessage(m.id, false))}>unpin</T>
          </View>
        ))}
      </Sheet>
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
          { label: picked?.pinned_at ? "unpin" : "pin to the top", icon: "pin" as IconName, onPress: () => { const m = picked!; setPicked(null); run(() => api.pinMessage(m.id, !m.pinned_at)); } },
          ...(picked?.body ? [{ label: "copy text", icon: "share" as IconName, onPress: async () => { const b = picked!.body!; setPicked(null); try { if (Platform.OS === "web") await navigator.clipboard.writeText(b); else await Share.share({ message: b }); toast("copied"); } catch { toast("couldn't copy"); } } }] : []),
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
      <PersonSheet person={person} onClose={() => setPerson(null)} />
      </Animated.View>
    </KeyboardAvoidingView>
  );
}


/** Every photo sent in a chat, newest first: the prototype's "shared in this chat". */
/** Tap someone in a chat: who they are, where they are if they share it with you, and the quick things to do. */
function PersonSheet({ person, onClose }: { person: Person | null; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const prof = useQuery({ queryKey: ["profile", person?.id], queryFn: () => api.profile(person!.id), enabled: !!person?.id });
  const friends = useFriends();
  const locs = useLive(useFriendLocations().data as any[] | undefined);
  if (!person) return <Sheet open={false} onClose={onClose}><View /></Sheet>;
  const p = prof.data as any;
  const isFriend = (friends.data ?? []).some((f) => f.id === person.id);
  const loc = (locs as any[]).find((l) => l.user_id === person.id);
  const first = person.full_name.split(" ")[0];
  const bits = [p?.class_year ? `class of '${String(p.class_year).slice(2)}` : null, p?.major].filter(Boolean).join(" · ");
  const say = async (text: string, ok: string) => {
    try { const th = await api.startDm(person.id); await api.sendMessage(th, text); qc.invalidateQueries({ queryKey: ["threads"] }); qc.invalidateQueries({ queryKey: ["messages", th] }); toast(ok); onClose(); }
    catch (e) { toast(friendlyError(e)); }
  };
  const tile = { flex: 1, height: 62, borderRadius: 14, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, alignItems: "center", justifyContent: "center", gap: 4 } as const;
  return (
    <Sheet open onClose={onClose}>
      <Row gap={14}>
        <View style={{ borderRadius: 40, borderWidth: 3, borderColor: loc ? c.rose : c.div }}><Avatar name={person.full_name} path={person.avatar_path} size={66} /></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Row gap={7}>
            <T size={21} weight="display" asis lines={1} style={{ flexShrink: 1 }}>{person.full_name}</T>
            {isFriend ? <View style={{ height: 20, paddingHorizontal: 8, borderRadius: 10, justifyContent: "center", backgroundColor: c.soft }}><T size={11} weight="bold" color={c.muted2}>friend</T></View> : null}
          </Row>
          {bits ? <T size={13.5} color={c.muted2} asis lines={1}>{bits}</T> : null}
          {loc ? <Row gap={5}><Icon name={loc.heading ? "walk" : "pin"} size={12} color={c.roseInk} stroke={2.4} /><T size={13.5} weight="bold" color={c.roseInk} asis lines={1}>{whereText(loc)}</T></Row> : null}
        </View>
      </Row>
      <Row gap={8}>
        <Pressable onPress={async () => { try { const th = await api.startDm(person.id); onClose(); router.push(`/chat/${th}`); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => [tile, { opacity: pressed ? 0.6 : 1 }]}><Icon name="chat" size={18} color={c.ink} /><T size={12.5} weight="bold">message</T></Pressable>
        <Pressable onPress={() => { onClose(); router.push(`/u/${person.id}`); }} style={({ pressed }) => [tile, { opacity: pressed ? 0.6 : 1 }]}><Icon name="people" size={18} color={c.ink} /><T size={12.5} weight="bold">profile</T></Pressable>
        {loc ? <Pressable onPress={() => { onClose(); router.push("/map"); }} style={({ pressed }) => [tile, { opacity: pressed ? 0.6 : 1 }]}><Icon name="map" size={18} color={c.ink} /><T size={12.5} weight="bold">on the map</T></Pressable>
          : !isFriend ? <Pressable onPress={async () => { try { await api.requestFriend(person.id); toast("friend request sent"); qc.invalidateQueries({ queryKey: ["friends"] }); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => [tile, { opacity: pressed ? 0.6 : 1 }]}><Icon name="addfriend" size={18} color={c.ink} /><T size={12.5} weight="bold">add friend</T></Pressable> : null}
      </Row>
      {loc ? (
        <Row gap={8}>
          <Button small style={{ flex: 1 }} label="omw now" onPress={() => say("omw now", `sent · ${first} knows you're on the way`)} />
          <Button small kind="soft" style={{ flex: 1 }} label="there in 30" onPress={() => say("i'll be there in 30", `sent · ${first} knows you're coming in 30`)} />
        </Row>
      ) : null}
    </Sheet>
  );
}

/** Events that people have sent into this chat. */
export function SharedEvents({ threadId, onOpen }: { threadId: string; onOpen?: () => void }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["threadEvents", threadId], queryFn: () => api.threadEvents(threadId) });
  if (q.isLoading) return <T size={14} color={c.muted2}>looking…</T>;
  const evs = q.data ?? [];
  if (!evs.length) return <T size={14} color={c.muted2}>events sent in this chat show up here. share one from its page, or make a plan below.</T>;
  const now = Date.now();
  return (
    <View style={{ gap: 6 }}>
      {evs.map((e) => (
        <Pressable key={e.id} onPress={() => { onOpen?.(); router.push(`/event/${e.id}`); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 14, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div, opacity: new Date(e.starts_at).getTime() < now - 3 * 3600e3 ? 0.55 : 1 })}>
          <View style={{ width: 52, height: 52, borderRadius: 12, overflow: "hidden", backgroundColor: c.blue }}>{e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
          <View style={{ flex: 1 }}>
            <T size={15} weight="bold" asis lines={1}>{e.title}</T>
            <T size={12.5} weight="bold" color={c.roseInk}>{when(e.starts_at)}</T>
            {e.location_name ? <T size={12.5} color={c.muted2} asis lines={1}>{e.location_name}</T> : null}
          </View>
          <Icon name="chevron" size={14} color={c.muted2} />
        </Pressable>
      ))}
    </View>
  );
}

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

/** Message text with its links tappable. */
function Linked({ text }: { text: string }) {
  const c = useColors();
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return (
    <T size={15} asis>
      {parts.map((p, i) => /^https?:\/\//.test(p)
        ? <T key={i} size={15} asis color={c.blueInk} style={{ textDecorationLine: "underline" }} onPress={() => Linking.openURL(p.replace(/[),.!?]+$/, ""))}>{p}</T>
        : p)}
    </T>
  );
}
