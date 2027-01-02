import { openPerson } from "@/components/PersonCard";
import { useWide } from "@/lib/wide";
import { nameAmong } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import Svg, { Path } from "react-native-svg";
import { queueAlbumPhotos } from "@/lib/albumQueue";
import { aboutMins } from "@/lib/format";
import { Tag } from "@/components/Tag";
import { FreeGrid } from "./FreeGrid";
import { polished, pol, polishedInk } from "@/lib/frost";
import { swallowRelease } from "./gestures";
import { Image } from "expo-image";
import { thump } from "@/lib/haptics";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, memo } from "react";
import { Alert, Animated, Easing, FlatList, KeyboardAvoidingView, PanResponder, Linking, Modal, Platform, Pressable, type PressableProps, Share, Text, TextInput, View, ScrollView, useWindowDimensions } from "react-native";
import { useChecklist, useEvent, useFriendLocations, useFriends, useMe, useMessages, useTyping, useOrgLive, usePoll, useTask } from "@/hooks/data";
import { costBits, urgency } from "@/lib/eventFacts";
import { LiftMenu } from "@/components/LiftMenu";
import { PopMenu } from "@/components/PopMenu";
import { BookRequestCard, type BookMeta } from "@/components/BookRequestCard";
import { openPhoto } from "@/components/PhotoViewer";
import { publicEventFacts } from "@/lib/eventFactsApi";
import { useLive, whereText } from "@/lib/live";
import * as api from "@/lib/api";
import { clock, when } from "@/lib/format";
import { friendlyError, publicUrl, signedUrl, uploadImage } from "@/lib/supabase";
import { fonts, useColors, rad, fx, isDark } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { useVisibleArea } from "@/lib/keyboard";
import { AlbumPic, NewAlbum, useRoomAlbums } from "@/components/PhotoAlbums";
import { GooseNote, gooseKind } from "@/components/GooseNote";
import { ReportSheet } from "./ReportSheet";
import { DUCK_STICKERS, duckSticker } from "@/lib/duck";
import { AskBar, AskMakeSheet, CatchUp, useThreadAsks } from "./Asks";
import { GameCard, GameStartSheet } from "./Games";
import { ActionList, Appear, Avatar, BOUNCE, Button, Field, IconButton, Row, Sheet, T, useToast, Left } from "./ui";

type Person = { id: string; full_name: string; avatar_path: string | null };
type Out = { id: string; body: string; reply: string | null; at: string; state: "sending" | "failed"; /** typed as "everyone: …": made an ask once it's sent */ ask?: boolean };

// reactions are emoji, like Discord: the picker offers these six; older ones still show as their emoji
const EMOJI: Record<api.Reaction, string> = { like: "👍", love: "❤️", laugh: "😂", fire: "🔥", party: "🎉", wow: "😮", sad: "😢", eyes: "👀", yes: "✅", no: "❌" };
function BarButton({ label, onPress, children }: { label: string; onPress: (e: unknown) => void; children: React.ReactNode }) {
  const c = useColors();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={(st) => ({ width: 32, height: 30, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>{children}</Pressable>;
}
/** One row of the chat with its day line above it. It lives out here on purpose: written inline it was a brand new
 *  component on every draw, so every message and face was thrown away and rebuilt (the faces blinked, Jan 1). */
function DayCell({ item, children, index: _i, ...rest }: any) {
  const c = useColors();
  return (
          <View {...rest}>
            {/* the day, on a thin line across the chat (not a pill) */}
            {item?.day ? <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 16, paddingBottom: 10, paddingHorizontal: 14 }}><View style={{ flex: 1, height: 1, backgroundColor: c.div }} /><T size={12} weight="bold" color={c.muted2}>{item.day} {clock(new Date(item.m.created_at))}</T><View style={{ flex: 1, height: 1, backgroundColor: c.div }} /></View> : null}
            {children}
          </View>
  );
}
const REACTIONS: [api.Reaction, string][] = [["like", "Like"], ["love", "Love"], ["laugh", "Funny"], ["fire", "Fire"], ["party", "Party"], ["wow", "Wow"]];

// bubble colours (Dec 22): yours is a fuller tan-brown, everyone else's a neutral warm grey, so the two sides read apart
const MINE_BG = "#EBD3AE", THEIR_BG = "#F0E7D8";
// the same two bubbles in dark mode: yours a deep wheat, theirs a warm charcoal, both dark enough for the light text
const MINE_BG_DARK = "#5C4630", THEIR_BG_DARK = "#3B342E";
/** every photo in the open chat, in order, so tapping one lets you swipe through the rest */
let PHOTO_PATHS: string[] = [];
const MAX_BOX = 140;   // about six lines, then the box scrolls
/** Photos sent together: two side by side, three as one tall and two small, four or more as a 2x2 with "+n" on the
 *  last. Each opens large on a tap. */
/** pictures drawn large: the photos channel */
const BigPics = createContext(false);
/** somebody added to one of the club's albums: what went in, and the way to it */
function AlbumNote({ m, title }: { m: { album_id: string; title: string; n: number; pics?: string[] }; title?: string }) {
  return <View style={{ gap: 7 }}>
    {m.pics?.length ? (m.pics.length > 1 ? <PhotoStack paths={m.pics} /> : <PhotoMsgM path={m.pics[0]} />) : null}
    <Pressable accessibilityRole="link" onPress={() => router.push(`/album/${m.album_id}` as never)} hitSlop={4} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", opacity: pressed ? 0.6 : 1 })}><Icon name="album" size={15} /><T size={14.5} weight="bold" asis>added {m.n} {m.n === 1 ? "photo" : "photos"} to {title ?? m.title}</T><Icon name="chevron" size={10} stroke={2.6} /></Pressable>
  </View>;
}
function PhotoStack({ paths }: { paths: string[] }) {
  const c = useColors();
  const [uris, setUris] = useState<(string | null)[]>([]);
  useEffect(() => { let on = true; Promise.all(paths.map((p) => signedUrl(p))).then((u) => { if (on) setUris(u); }); return () => { on = false; }; }, [paths.join("|")]);   // eslint-disable-line react-hooks/exhaustive-deps
  const room = useWindowDimensions().width, W = useContext(BigPics) ? Math.min(340, room - 84) : 232, G = 3, n = paths.length, shown = Math.min(n, 4);
  const cell = (i: number, w: number, h: number) => (
    <Pressable key={i} accessibilityLabel={`Photo ${i + 1} of ${n}`} onPress={() => uris[i] && openPhoto(uris.filter(Boolean) as string[], uris.slice(0, i).filter(Boolean).length)} style={{ width: w, height: h, backgroundColor: c.soft }}>
      {uris[i] ? <Image source={{ uri: uris[i]! }} style={{ flex: 1 }} contentFit="cover" /> : null}
      {i === 3 && n > 4 ? <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(40,28,22,0.5)", alignItems: "center", justifyContent: "center" }}><T size={20} weight="display" color="#fff" asis>+{n - 4}</T></View> : null}
    </Pressable>
  );
  const half = (W - G) / 2;
  return (
    <View style={{ width: W, maxWidth: "100%", borderRadius: 16, overflow: "hidden", flexDirection: "row", flexWrap: "wrap", gap: G }}>
      {shown === 2 ? [cell(0, half, half * 1.3), cell(1, half, half * 1.3)]
        : shown === 3 ? [cell(0, half, half * 1.75 + G), <View key="r" style={{ gap: G }}>{cell(1, half, half * 0.875)}{cell(2, half, half * 0.875)}</View>]
        : [0, 1, 2, 3].map((i) => cell(i, half, half))}
    </View>
  );
}
/** A timer sent into a chat: `[[timer:<when it ends, ISO>|<minutes>]]`. Everyone in the chat sees the same countdown.
 *  Anyone can stop it or start it again: that sends a new timer message (or `[[timer:stop]]`), and only the newest
 *  one in the chat counts down. Tap it to fill the screen (for studying together). */
export const timerOf = (body?: string | null) => { const m = body?.match(/^\[\[timer:(stop|[^|\]]+)(?:\|(\d+))?\]\]$/); return m ? (m[1] === "stop" ? { stop: true as const } : { stop: false as const, end: new Date(m[1]).getTime(), mins: Number(m[2] ?? 25) }) : null; };
function TimerNote({ body, live, mine, onSend }: { body: string; live: boolean; mine: boolean; onSend: (b: string) => void }) {
  const c = useColors();
  const t = timerOf(body)!;
  const [now, setNow] = useState(Date.now());
  const [big, setBig] = useState(false);
  const running = !t.stop && live && t.end > now;
  useEffect(() => { if (!running) return; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, [running]);
  if (t.stop) return <T size={12.5} color={c.faint} style={{ alignSelf: mine ? "flex-end" : "flex-start", paddingVertical: 4 }}>timer stopped</T>;
  const left = Math.max(0, Math.round((t.end - now) / 1000)), mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, "0");
  const face = !live ? `${t.mins} min` : left ? `${mm}:${ss}` : "time's up";
  const start = (m: number) => onSend(`[[timer:${new Date(Date.now() + m * 60000).toISOString()}|${m}]]`);
  return (
    <>
      <Pressable accessibilityLabel={`Timer, ${face}. Open full screen`} onPress={() => setBig(true)} style={{ alignSelf: mine ? "flex-end" : "flex-start", width: 168, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: running ? c.ink : c.div, gap: 2 }}>
        <Row gap={6}><Icon name="clock" size={13} color={running ? c.bg : c.muted2} /><T size={12} weight="bold" color={running ? c.bg : c.muted2}>{live ? (left ? `${t.mins} min timer` : "timer") : "earlier timer"}</T></Row>
        <T size={30} weight="display" color={running ? c.bg : c.ink} asis style={{ fontVariant: ["tabular-nums"] }}>{face}</T>
      </Pressable>
      <Sheet open={big} onClose={() => setBig(false)}>
        <View style={{ alignItems: "center", gap: 18, paddingVertical: 26 }}>
          <T size={76} weight="display" asis style={{ fontVariant: ["tabular-nums"], lineHeight: 84 }}>{face}</T>
          <Row gap={8}>
            {running ? <Button kind="soft" label="stop" onPress={() => onSend("[[timer:stop]]")} /> : null}
            <Button kind="soft" label={`${t.mins} min again`} onPress={() => start(t.mins)} />
            {t.mins !== 5 ? <Button kind="soft" label="5 min break" onPress={() => start(5)} /> : null}
          </Row>
          <T size={12.5} color={c.muted2}>everyone in the chat sees this timer and can stop or restart it</T>
        </View>
      </Sheet>
    </>
  );
}
function PhotoMsg({ path, caption }: { path: string; caption?: string }) {
  const c = useColors(), big = useContext(BigPics);
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => { signedUrl(path).then(setUri); }, [path]);
  // full screen, and you can swipe to the chat's other photos (ten either side of this one)
  const open = async () => {
    if (!uri) return;
    const i = PHOTO_PATHS.indexOf(path);
    if (i < 0 || PHOTO_PATHS.length < 2) { openPhoto(uri); return; }
    const from = Math.max(0, i - 10), set = PHOTO_PATHS.slice(from, from + 21);
    const urls = (await Promise.all(set.map((p) => (p === path ? uri : signedUrl(p).catch(() => null))))).filter(Boolean) as string[];
    openPhoto(urls, Math.max(0, urls.indexOf(uri)));
  };
  return (
    <View style={{ gap: 4 }}>
      <Pressable accessibilityLabel="View photo" onPress={open} style={{ width: big ? 340 : 200, maxWidth: "100%", ...(big ? { aspectRatio: 1 } : { height: 200 }), borderRadius: 16, overflow: "hidden", backgroundColor: c.soft }}>
        {uri ? <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" /> : null}
      </Pressable>
      {caption ? <T size={11} weight="bold" color={c.faint}>{caption}</T> : null}
    </View>
  );
}

/** A poll inside a chat: tap an option to vote, tap again to take it back. */
function PollCard({ id, myId }: { id: string; myId: string }) {
  const c = useColors();
  const toast = useToast();
  const q = usePoll(id);
  const p = q.data;
  if (!p) return <View style={{ height: 80, borderRadius: rad.md, backgroundColor: c.soft }} />;
  const voters = new Set(p.votes.map((v) => v.user_id)).size;
  const vote = async (i: number) => { try { await api.votePoll(p.id, i); q.refetch(); } catch (e) { toast(friendlyError(e)); } };
  return (
    <View style={{ gap: 8, padding: 10, borderRadius: 16, backgroundColor: c.card, maxWidth: 232 }}>
      <T size={15} weight="black" asis>{p.question}</T>
      {p.options.map((o, i) => {
        const n = p.votes.filter((v) => v.option_idx === i).length;
        const mine = p.votes.some((v) => v.option_idx === i && v.user_id === myId);
        return (
          <Pressable key={i} disabled={!!p.closed_at} onPress={() => vote(i)} accessibilityRole="button" accessibilityLabel={`Vote for ${o}`} style={{ minHeight: 40, borderRadius: rad.sm, borderWidth: 1, borderColor: mine ? c.ink : c.line, overflow: "hidden", justifyContent: "center" }}>
            <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${voters ? (n / voters) * 100 : 0}%`, ...pol(c, mine ? c.blue : c.soft)}} />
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

/** A to-do list in a chat: tap a thing to tick it off (or back on), hold it to hand it to someone or take it off. */
function ChecklistCard({ id, myId, people }: { id: string; myId: string; people: Person[] }) {
  const c = useColors();
  const toast = useToast();
  const q = useChecklist(id);
  const [adding, setAdding] = useState("");
  const [held, setHeld] = useState<api.ChecklistItem | null>(null);
  const [assign, setAssign] = useState(false);
  const l = q.data;
  if (!l) return <View style={{ height: 120, borderRadius: rad.md, backgroundColor: c.soft, maxWidth: 320 }} />;
  const done = l.items.filter((x) => x.done_at).length;
  const byId = new Map(people.map((p) => [p.id, p]));
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); q.refetch(); } catch (e) { toast(friendlyError(e)); } };
  const add = () => { const b = adding.trim(); if (!b) return; setAdding(""); void act(() => api.checklistAdd(l.id, b)); };
  return (
    <View style={{ padding: 12, paddingBottom: 8, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, maxWidth: 320, gap: 2 }}>
      <Row gap={8} style={{ marginBottom: 4 }}>
        <Icon name="list" size={15} color={c.ink} />
        <T size={15} weight="black" asis style={{ flex: 1 }} lines={2}>{l.title}</T>
        <T size={12} weight="bold" color={done === l.items.length && done ? c.sageInk ?? c.muted2 : c.muted2}>{done}/{l.items.length}</T>
      </Row>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: c.soft, overflow: "hidden", marginBottom: 6 }}><View style={{ width: `${l.items.length ? (done / l.items.length) * 100 : 0}%`, height: 4, backgroundColor: c.ink }} /></View>
      {l.items.map((it) => {
        const who = it.assignee ? byId.get(it.assignee) : null;
        const by = it.done_by ? byId.get(it.done_by) : null;
        return (
          <Pressable key={it.id} accessibilityRole="checkbox" accessibilityState={{ checked: !!it.done_at }} accessibilityLabel={it.body} onPress={() => act(() => api.checklistToggle(it.id))} onLongPress={() => { swallowRelease(); thump(); setHeld(it); }} delayLongPress={200}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 38, paddingHorizontal: 4, marginHorizontal: -4, borderRadius: rad.sm, backgroundColor: pressed ? c.press : "transparent" })}>
            <View style={{ width: 20, height: 20, borderRadius: 6, ...(it.done_at ? polishedInk(c) : polished(c)), alignItems: "center", justifyContent: "center" }}>{it.done_at ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={14.5} asis color={it.done_at ? c.muted2 : c.ink} style={it.done_at ? { textDecorationLine: "line-through" } : undefined}>{it.body}</T>
              {it.done_at && by ? <T size={11.5} color={c.faint} asis>done by {by.id === myId ? "you" : by.full_name.split(" ")[0]}</T> : null}
            </View>
            {who && !it.done_at ? <View style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 22, paddingLeft: 2, paddingRight: 7, borderRadius: 11, backgroundColor: c.soft }}><Avatar name={who.full_name} path={who.avatar_path} id={who.id} size={18} /><T size={11.5} weight="bold" asis>{who.id === myId ? "you" : who.full_name.split(" ")[0]}</T></View> : null}
          </Pressable>
        );
      })}
      <Row gap={10} style={{ minHeight: 38 }}>
        <Icon name="plus" size={16} color={c.muted2} />
        <TextInput maxFontSizeMultiplier={1.3} value={adding} onChangeText={setAdding} onSubmitEditing={add} placeholder="add something" placeholderTextColor={c.ph} maxLength={120} returnKeyType="done" style={{ flex: 1, fontSize: 14.5, color: c.ink, fontFamily: fonts.body, paddingVertical: 6 }} />
        {adding.trim() ? <T size={13} weight="bold" onPress={add}>add</T> : null}
      </Row>
      <Sheet open={!!held && !assign} onClose={() => setHeld(null)} title={held?.body}>
        <ActionList items={[
          { label: "hand it to someone", icon: "people", onPress: () => setAssign(true) },
          ...(held?.assignee ? [{ label: "take the name off", icon: "close" as IconName, onPress: () => { const i = held!; setHeld(null); void act(() => api.checklistAssign(i.id, null)); } }] : []),
          { label: "remove", icon: "trash", danger: true, onPress: () => { const i = held!; setHeld(null); void act(() => api.checklistRemove(i.id)); } },
        ]} />
      </Sheet>
      <Sheet open={assign} onClose={() => { setAssign(false); setHeld(null); }} title="who's on it?">
        {people.filter((p) => p.id).map((p) => (
          <Pressable key={p.id} onPress={() => { const i = held!; setAssign(false); setHeld(null); void act(() => api.checklistAssign(i.id, p.id)); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 48, paddingHorizontal: 6, borderRadius: rad.sm, backgroundColor: pressed ? c.press : "transparent" })}>
            <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={32} />
            <T size={15} weight="bold" asis style={{ flex: 1 }}>{p.id === myId ? "you" : p.full_name}</T>
            {held?.assignee === p.id ? <Icon name="check" size={15} color={c.ink} /> : null}
          </Pressable>
        ))}
      </Sheet>
    </View>
  );
}

/** An event someone shared into the chat: the answers one per line (when, where, cost, why answer now), so nobody
 *  has to open it to decide. (Dec 20: was one line of title and time.) */
function EventShare({ id }: { id: string }) {
  const c = useColors();
  const q = useEvent(id);
  const facts = useQuery({ queryKey: ["publicEventFacts", id], queryFn: () => publicEventFacts(id), staleTime: 60_000 });
  const e = q.data;
  if (!e) return <View style={{ height: 60, borderRadius: rad.md, backgroundColor: c.soft }} />;
  const line = (icon: IconName, text: string, strong?: boolean) => <Row gap={7}><Icon name={icon} size={13} color={strong ? c.roseInk : c.muted2} /><T size={13} weight={strong ? "bold" : "semi"} color={strong ? c.roseInk : c.ink} asis lines={1} style={{ flex: 1 }}>{text}</T></Row>;
  const cost = costBits(facts.data), why = urgency(facts.data);
  return (
    <Pressable onPress={() => router.push(`/event/${e.id}`)} style={{ padding: 9, gap: 6, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, maxWidth: 232 }}>
      <Row gap={10}>
        <View style={{ width: 42, height: 46, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...polished(c) }}>
          <T size={10.5} weight="black" color={c.roseInk}>{new Date(e.starts_at).toLocaleString("en", { month: "short" })}</T>
          <T size={17} weight="display">{new Date(e.starts_at).getDate()}</T>
        </View>
        <T size={15} weight="black" asis lines={2} style={{ flex: 1 }}>{e.title}</T>
        <Icon name="chevron" size={14} color={c.muted} />
      </Row>
      <View style={{ gap: 5 }}>
        {line("clock", when(e.starts_at))}
        {e.location_name ? line("pin", e.location_name) : null}
        {cost.length ? line("dollar", cost.join(" · ")) : null}
        {why ? line("clock", why, true) : null}
      </View>
    </Pressable>
  );
}

/** A task or a post from rally sent into the chat: a small card with what it is, not a bare link. */
function TaskShare({ id }: { id: string }) {
  const c = useColors();
  const q = useTask(id);
  const t = q.data as any;
  if (!t) return null;
  const line = (icon: IconName, text: string) => <Row gap={7}><Icon name={icon} size={13} color={c.muted2} /><T size={13} weight="semi" asis lines={1} style={{ flex: 1 }}>{text}</T></Row>;
  const pay = (t.pay_cents ?? 0) > 0 ? `$${(t.pay_cents / 100).toFixed(t.pay_cents % 100 ? 2 : 0)}` : t.reward_text || null;
  return (
    <Pressable onPress={() => router.push(`/task/${id}`)} style={{ padding: 9, gap: 6, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, maxWidth: 232 }}>
      <Row gap={10}>
        {t.poster ? <Avatar name={t.poster.full_name ?? "someone"} path={t.poster.avatar_path} size={26} /> : null}
        <T size={15} weight="bold" asis lines={2} style={{ flex: 1 }}>{t.title}</T>
        {pay ? <T size={16} weight="display" color={c.money} asis>{pay}</T> : null}
      </Row>
      <View style={{ gap: 5 }}>
        {t.due_at ? line("cal", when(t.due_at)) : null}
        {t.location_name || t.from_name ? line("pin", t.from_name && t.to_name ? `${t.from_name} → ${t.to_name}` : t.location_name) : null}
        {t.est_minutes ? line("clock", aboutMins(t.est_minutes)) : null}
      </View>
    </Pressable>
  );
}
function PostShare({ id }: { id: string }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["post", id], queryFn: async () => (await supabase.from("posts").select("id, title, body, author:profiles!posts_author_id_fkey(id, full_name, avatar_path), org:orgs(id, name, logo_path)").eq("id", id).maybeSingle()).data, staleTime: 60_000, retry: false });
  const p = q.data as any;
  if (!p) return null;
  const name = p.org?.name ?? p.author?.full_name ?? "a post";
  return (
    <Pressable onPress={() => router.push(`/post/${id}`)} style={{ padding: 9, gap: 5, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, maxWidth: 232 }}>
      <Row gap={8}><Avatar name={name} path={p.org?.logo_path ?? p.author?.avatar_path} size={22} square={!!p.org} /><T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{name}</T><Icon name="chevron" size={13} color={c.muted} /></Row>
      {p.title ? <T size={15} weight="bold" asis lines={2}>{p.title}</T> : null}
      {p.body ? <T size={13.5} asis lines={3} color={c.muted2}>{p.body}</T> : null}
    </Pressable>
  );
}
/** A link to something on rally (an event, a task, a post) drawn as its card; anything else gets the web preview. */
const RALLY_LINK = new RegExp(`https://(?:www\\.)?${(process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app").replace(/\./g, "\\.")}/(?:[a-z0-9-]+/[a-z0-9-]+/)?(e|event|task|post)/([0-9a-f]{8}-[0-9a-f-]{27})`, "i");
/** For a message that carries a rally link: the words to show next to its card. The link itself is never shown (the
 *  card is the link), and neither is the thing's own title when that's all the sender "wrote". null = not a share. */
function sharedText(body: string): string | null {
  const m = body.match(RALLY_LINK);
  if (!m) return null;
  const rest = body.replace(/https:\/\/\S+/, "").trim();
  return rest.startsWith("\u200b") ? "" : rest;   // a share with no note of your own is sent with a marker in front of the title
}
/** The words sent with a shared post, task or event. Older shares put the thing's own title in front of the link, so
 *  the title showed twice (a bubble, then the card). Words that only repeat the title are left out. */
function ShareNote({ body, children }: { body: string; children: ReactNode }) {
  const m = body.match(RALLY_LINK), kind = m?.[1].toLowerCase() ?? "", id = m?.[2] ?? "";
  const task = useQuery<{ title?: string | null } | null>({ queryKey: ["task", id], enabled: false });   // reads what the card under it has already loaded
  const post = useQuery<{ title?: string | null } | null>({ queryKey: ["post", id], enabled: false });
  const ev = useQuery<{ title?: string | null } | null>({ queryKey: ["publicEventFacts", id], enabled: false });
  const title = (kind === "task" ? task.data?.title : kind === "post" ? post.data?.title : ev.data?.title) ?? "";
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const said = norm(sharedText(body) ?? "");
  if (said && title && (norm(title) === said || norm(title).startsWith(said))) return null;
  return <>{children}</>;
}
function SharedLink({ url }: { url: string }) {
  const m = url.match(RALLY_LINK);
  if (m) { const kind = m[1].toLowerCase(), id = m[2]; return kind === "task" ? <TaskShare id={id} /> : kind === "post" ? <PostShare id={id} /> : <EventShare id={id} />; }
  return <LinkPreview url={url} />;
}

/** Chat in the regular Rally style: avatar + name + plain text rows, grouped by sender.
 *  System messages (task steps, payments) are centered lines with a small icon.
 *  Hold a message to react, reply, unsend or report. */
// word stickers in the app's own colors. sent as [[word]] so older builds still show readable text.
const STICKERS = [["on my way", "blue"], ["running late", "tan"], ["yes!", "pink"], ["nope", "lav"], ["where are you", "blue"], ["food?", "tan"], ["study?", "lav"], ["good game", "pink"], ["congrats", "tan"], ["thank you", "pink"], ["same", "blue"], ["free tonight?", "lav"]] as const;
const stickerOf = (body?: string | null) => body?.match(/^\[\[([^\]]{1,24})\]\]$/)?.[1] ?? null;

/** set when the last chat was pulled away, so the next one slides in from above */
let cameByPull = false;

/** how long a hold takes before the menu comes up, everywhere */
const HOLD_MS = 190;
/** minutes of quiet before the same person's next message starts a new run, and before the time is shown again */
const RUN_GAP_MIN = 15, TIME_GAP_MIN = 30;
/** the words of a message: they can be picked out with a mouse */
const WORDS = { dataSet: { words: "1" } } as object;
/** One message. Under a thumb it's held for reactions; under a mouse it isn't a button at all, so pressing on it does nothing and
 *  dragging picks out the words (the small bar and a right click have everything). */
function MsgBox({ still, ...p }: { still: boolean } & PressableProps) {
  if (!still) return <Pressable {...p} />;
  const { style, children, onTouchStart, onTouchMove, onTouchEnd, onTouchCancel } = p;
  return <View {...{ onTouchStart, onTouchMove, onTouchEnd, onTouchCancel }} style={typeof style === "function" ? style({ pressed: false } as never) : style}>{children as ReactNode}</View>;
}

export function ChatView({ bubbles, canGame, planChat, canAsk, since, replyStart, canRemove, boardOf, roles, pinsTick = 0, threadId, people, top, bottom, placeholder, canPhoto = true, canPoll = true, onPullNext, pullLabel, ras, tags, locked, intro, photos }: { /** an org's photos channel: a chat where the pictures are the point. big ones, and adding them is the first button */ photos?: boolean; /** DMs and small groups: messages as bubbles, yours on the right */ bubbles?: boolean; /** games can be started here */ canGame?: boolean; /** this is a plan's chat (the duck race) */ planChat?: boolean; /** people here can turn their messages into asks */ canAsk?: boolean; /** when i last read this chat, before opening it now: for the "catch me up" line */ since?: string | null; /** opened from an ask's "reply" on home: start a reply to this message */ replyStart?: string | null; /** a moderator of this space's chat: can take down other people's messages */ canRemove?: boolean; /** the org whose board "posted to the board" lines open */ boardOf?: string | null; /** an org title (president) shown beside a name */ roles?: Map<string, string>; pinsTick?: number; /** shown in a chat with nothing in it yet: who it's with and that this is the start */ intro?: ReactNode; ras?: Set<string>; tags?: Map<string, string>; locked?: string | null; onPullNext?: (() => void) | null; pullLabel?: string; threadId: string; people: Person[]; top?: ReactNode; bottom?: ReactNode; placeholder: string; canPhoto?: boolean; canPoll?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const myId = me.data?.id ?? "";
  const msgs = useMessages(threadId);
  const typing = useTyping(threadId, myId);
  const [tools, setTools] = useState(false);   // the plus list is showing its tools
  const [boxPad, setBoxPad] = useState(96);   // how tall the floating message box is, so the list can leave room for it
  const holdT = useRef<ReturnType<typeof setTimeout> | null>(null), holdAt = useRef({ x: 0, y: 0 });
  const [draft, setDraft] = useState("");
  // a link you paste (or type and follow with a space or return) leaves the text and becomes its card inside the
  // message box, the way Messages does it. the x on the card turns it back into plain text. it's sent as the link.
  const [linkCard, setLinkCard] = useState<string | null>(null);
  const [noCard, setNoCard] = useState<string | null>(null);   // a link that was turned back into text: leave it alone
  const onType = (t: string) => {
    typing.ping(!t.trim());
    if (!linkCard && !editing) {
      const m = t.match(/https:\/\/\S{8,}/);
      if (m) {
        const at = m.index ?? 0, u = m[0].replace(/[),.!?]+$/, "");
        const pasted = t.length - draft.length >= 8, ended = /\s/.test(t.charAt(at + m[0].length));
        if ((pasted || ended) && u !== noCard) { setLinkCard(u); setDraft((t.slice(0, at) + t.slice(at + m[0].length)).replace(/[ \t]{2,}/g, " ").replace(/^\s+/, "")); return; }
      }
    }
    setDraft(t);
  };
  const [boxW, setBoxW] = useState(0);
  const [boxH, setBoxH] = useState(40);
  const kb = useVisibleArea();
  const box = useRef<import("react").ComponentRef<typeof TextInput>>(null);
  // the keyboard coming up keeps the newest message in view
  useEffect(() => { if (kb) setTimeout(() => list.current?.scrollToEnd({ animated: false }), 30); }, [kb?.height]);   // eslint-disable-line react-hooks/exhaustive-deps
  // @mentions: typing @ offers the people in this chat; the name goes into the box, and <@id> into the message
  const [tagged, setTagged] = useState<{ label: string; id: string }[]>([]);
  const [listOpen, setListOpen] = useState(false);
  const [lt, setLt] = useState("");
  const [litems, setLitems] = useState(["", "", ""]);
  const [picked, setPicked] = useState<api.Message | null>(null);
  const [replyTo, setReplyTo] = useState<api.Message | null>(null);
  // editing one of your messages (for 15 minutes after sending): the box holds its words, send saves them
  const [editing, setEditing] = useState<api.Message | null>(null);
  const [history, setHistory] = useState<api.Message | null>(null);
  const [rep, setRep] = useState<api.Message | null>(null);
  const [askFor, setAskFor] = useState<api.Message | null>(null);
  const [gaming, setGaming] = useState(false);
  const asks = useThreadAsks(threadId);
  const askOf = useMemo(() => new Map((asks.data ?? []).map((a) => [a.message_id, a])), [asks.data]);
  const [person, setPerson] = useState<Person | null>(null);
  const roomy = useWide();
  const pick = (x: Person) => (roomy && x.id ? openPerson(x.id) : setPerson(x));   // a computer: a card where you clicked
  const [add, setAdd] = useState(false);
  const plusY = useRef(0);   // where a finger went down on the plus row: pulling up opens the stickers
  const [stick, setStick] = useState(false);   // the stickers, under the plus row, only when asked for
  const [pollOpen, setPollOpen] = useState(false);
  const [freeOpen, setFreeOpen] = useState(false);
  const [pq, setPq] = useState("");
  const [opts, setOpts] = useState(["", ""]);
  const list = useRef<import("react").ComponentRef<typeof FlatList<any>>>(null);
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
  // people who wrote here but aren't in the chat any more (they left, or were taken off) still have their name on what
  // they wrote: their cards are looked up separately. someone whose account was deleted shows as "deleted account"
  const gone = useMemo(() => { const inIt = new Set(people.map((p) => p.id)); return [...new Set((msgs.data ?? []).map((m) => m.sender_id).filter((x): x is string => !!x && !inIt.has(x)))].sort(); }, [msgs.data, people]);
  const goneQ = useQuery({ queryKey: ["chatGone", threadId, gone.join(",")], queryFn: () => api.profilesMany(gone), enabled: gone.length > 0, staleTime: 10 * 60_000 });
  const byId = useMemo(() => new Map([...((goneQ.data ?? []) as Person[]).map((p) => [p.id, { id: p.id, full_name: p.full_name, avatar_path: p.avatar_path }] as const), ...people.map((p) => [p.id, p] as const)]), [people, goneQ.data]);
  const msgById = useMemo(() => new Map((msgs.data ?? []).map((m) => [m.id, m])), [msgs.data]);
  // only the newest timer message in the chat counts down; older ones show as "earlier timer"
  const lastTimer = useMemo(() => [...(msgs.data ?? [])].reverse().find((m) => timerOf(m.body))?.id ?? null, [msgs.data]);
  const [timerOpen, setTimerOpen] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["messages", threadId] }); qc.invalidateQueries({ queryKey: ["pins", threadId] }); };
  const pinsQ = useQuery({ queryKey: ["pins", threadId], queryFn: () => api.pinnedMessages(threadId) });
  const pins = pinsQ.data ?? [];
  const [pinsOpen, setPinsOpen] = useState(false);
  useEffect(() => { if (pinsTick) setPinsOpen(true); }, [pinsTick]);

  const [outbox, setOutbox] = useState<Out[]>([]);
  const rows = useMemo(() => {
    let prev: string | null = null;
    let lastDay = "";
    let prevAt = 0;
    const waiting = outbox.map((o) => ({ id: o.id, thread_id: threadId, sender_id: myId, kind: "text", body: o.body, image_path: null, reply_to: o.reply, created_at: o.at, meta: {}, reactions: [], pending: o.state }) as unknown as api.Message);
    return [...(msgs.data ?? []), ...waiting].map((m) => {
      // a divider whenever the day changes: today, yesterday, then the date
      const d = new Date(m.created_at), key = d.toDateString();
      const quiet = prevAt ? (d.getTime() - prevAt) / 60000 : 0; prevAt = d.getTime();
      const gap = Math.round((new Date(new Date().toDateString()).getTime() - new Date(key).getTime()) / 864e5);
      const day = key !== lastDay ? (gap === 0 ? "today" : gap === 1 ? "yesterday" : d.toLocaleDateString("en", gap < 7 ? { weekday: "long" } : { month: "short", day: "numeric" }).toLowerCase()) : undefined;
      if (day) prev = null;
      lastDay = key;
      if (m.kind === "system") { prev = null; return { m, first: false, day, last: true, quiet: 0 }; }
      const first = prev !== m.sender_id || !!m.reply_to || quiet >= RUN_GAP_MIN;
      prev = m.sender_id;
      return { m, first, day, last: true, quiet: day ? 0 : quiet };
    }).reduce<{ m: api.Message; first: boolean; day: string | null | undefined; last: boolean; quiet: number; pics?: string[] }[]>((acc, r) => {
      const p = acc[acc.length - 1];
      const bare = (x: api.Message) => x.kind === "photo" && !!x.image_path && !x.body && !x.reply_to && !(x.meta as { proof?: boolean } | null)?.proof;
      if (p && bare(r.m) && (bare(p.m) || (photos && p.m.kind === "photo" && !!p.m.image_path)) && p.m.sender_id === r.m.sender_id && !r.day && Math.abs(new Date(r.m.created_at).getTime() - new Date(p.m.created_at).getTime()) < 120_000 && (p.pics?.length ?? 1) < 10) {
        p.pics = [...(p.pics ?? [p.m.image_path!]), r.m.image_path!];
        return acc;
      }
      acc.push({ ...r });
      return acc;
    }, []).map((r, i, all) => ({ ...r, last: !all[i + 1] || all[i + 1].first || !!all[i + 1].day || all[i + 1].m.kind === "system" || all[i + 1].m.sender_id !== r.m.sender_id }));
  }, [msgs.data, outbox, threadId, myId]);
  PHOTO_PATHS = rows.flatMap((r) => r.pics ?? (r.m.kind === "photo" && r.m.image_path ? [r.m.image_path] : []));

  // opening: the list is placed at the bottom before it is shown (it used to appear at the oldest message and glide
  // down, Dec 22). after that: a new message glides in; and whenever the content grows while you are at the bottom
  // (a link card or photo finishing loading), it stays at the bottom without animating, so nothing jumps
  const placed = useRef(false), stuck = useRef(true);
  // to the newest message. on the web the list's own "scroll to end" can run before it has measured its rows and
  // land short, so the scroller is also told directly
  const toEnd = () => { list.current?.scrollToEnd({ animated: false }); const n = (list.current as unknown as { getScrollableNode?: () => { scrollHeight?: number; scrollTop?: number } } | null)?.getScrollableNode?.(); if (n && typeof n.scrollHeight === "number") n.scrollTop = n.scrollHeight; };
  const [shownList, setShownList] = useState(false);
  useEffect(() => {
    if (!rows.length) { if (msgs.isSuccess) setShownList(true); return; }
    if (!placed.current) {
      placed.current = true;
      const snap = toEnd;
      snap(); requestAnimationFrame(() => { snap(); setShownList(true); }); setTimeout(snap, 120); setTimeout(snap, 400);
      return;
    }
    if (stuck.current) setTimeout(() => list.current?.scrollToEnd({ animated: true }), 60);
  }, [rows.length, msgs.isSuccess]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (msgs.data) { qc.invalidateQueries({ queryKey: ["asks", threadId] }); qc.invalidateQueries({ queryKey: ["asksWaiting"] }); } }, [msgs.data?.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  // opened from an ask's "reply": the reply starts here, ready to type
  useEffect(() => { if (!replyStart || replyTo) return; const m = msgById.get(replyStart); if (m) { setReplyTo(m); setTimeout(() => box.current?.focus(), 300); } }, [replyStart, msgById]);   // eslint-disable-line react-hooks/exhaustive-deps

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
      if (row && o.ask) { try { await api.askMake(row.id, null); toast("it's an ask · everyone here sees it at the top until they answer"); } catch (e) { toast(friendlyError(e)); } qc.invalidateQueries({ queryKey: ["asks", threadId] }); }
      setOutbox((x) => x.filter((i) => i.id !== o.id));
      qc.invalidateQueries({ queryKey: ["threads"] });
    } catch (e) {
      // the server said no (blocked, removed from the chat, a filtered word): say why and hand the words back
      const refused = !stop.signal.aborted && typeof navigator !== "undefined" && navigator.onLine !== false && !/fetch|network|abort|timeout/i.test(String((e as Error)?.message ?? e));
      if (refused) { toast(friendlyError(e)); setOutbox((x) => x.filter((i) => i.id !== o.id)); setDraft((d) => d || api.plainMentions(o.body, people)); }
      else setOutbox((x) => x.map((i) => (i.id === o.id ? { ...i, state: "failed" } : i)));
    } finally { clearTimeout(timer); }
  };
  const others = people.filter((p) => p.id && p.id !== myId);
  const labelOf = (p: Person) => { const f = p.full_name.split(" ")[0]; return others.filter((o) => o.full_name.split(" ")[0] === f).length > 1 ? `${f} ${(p.full_name.split(" ")[1] ?? "")[0] ?? ""}.` : f; };
  const atQ = draft.match(/(?:^|\s)@([^\s@]*)$/)?.[1];
  const atList = atQ === undefined ? [] : others.filter((p) => p.full_name.toLowerCase().split(" ").some((w) => w.startsWith(atQ.toLowerCase())) || p.full_name.toLowerCase().startsWith(atQ.toLowerCase())).slice(0, 5);
  const tag = (p: Person) => { const l = labelOf(p); setDraft((d) => d.replace(/@([^\s@]*)$/, "@" + l + " ")); setTagged((t) => [...t.filter((x) => x.id !== p.id), { label: l, id: p.id }]); setTimeout(() => box.current?.focus(), 0); };
  const encode = (b: string) => tagged.reduce((acc, t) => acc.split("@" + t.label).join(`<@${t.id}>`), b);
  // with a keyboard and mouse: enter sends (shift + enter for a new line), pointing at a message brings up a small bar
  // of reactions and reply, and a right click opens everything else
  const wide = useWide();
  // the menu for a message opened with the mouse: a small one right by the pointer, not the lifted one a phone gets
  const [at, setAt] = useState<{ x: number; y: number; only?: "react" } | null>(null);
  const openAt = (m: api.Message, e: unknown, only?: "react") => { const n = ((e as { nativeEvent?: MouseEvent }).nativeEvent ?? e) as MouseEvent; setAt({ x: n.clientX ?? n.pageX, y: n.clientY ?? n.pageY, only }); setPicked(m); };
  const enterSends = wide ? { onKeyPress: (e: { nativeEvent: { key: string; shiftKey?: boolean; isComposing?: boolean }; preventDefault?: () => void }) => { if (e.nativeEvent.key !== "Enter" || e.nativeEvent.shiftKey || e.nativeEvent.isComposing) return; e.preventDefault?.(); void send(); } } : null;
  const send = async () => {
    typing.ping(true);
    if (editing) {
      const b = encode(draft.trim()), m = editing;
      if (!b) return;
      setEditing(null); setDraft(""); setTagged([]);
      qc.setQueryData<api.Message[]>(["messages", threadId], (old) => old?.map((x) => (x.id === m.id ? { ...x, body: b, edited_at: new Date().toISOString() } : x)));
      await run(() => api.editMessage(m.id, b));
      return;
    }
    let b = encode([draft.trim(), linkCard].filter(Boolean).join("\n"));
    setLinkCard(null); setNoCard(null);
    // "everyone: check in tonight" sends "check in tonight" as an ask
    const ask = !!canAsk && /^everyone\s*:\s*\S/i.test(b);
    if (ask) b = b.replace(/^everyone\s*:\s*/i, "");
    if (photos && staged.length) { void sendStaged(b); setDraft(""); setReplyTo(null); setTagged([]); return; }
    if (staged.length) void sendStaged();   // the photos go first, then the words under them
    if (!b) return;
    const o: Out = { id: "out-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7), body: b, reply: replyTo?.id ?? null, at: new Date().toISOString(), state: "sending", ask };
    setDraft(""); setReplyTo(null); setTagged([]);
    setOutbox((x) => [...x, o]);
    void deliver(o);
  };
  const [staged, setStaged] = useState<string[]>([]);   // photos picked but not sent yet: shown in the message box, each with an x
  // the photos channel: which album what you send also goes in
  const [album, setAlbum] = useState<{ id: string; title: string } | null>(null), [albumOpen, setAlbumOpen] = useState(false), [albumNew, setAlbumNew] = useState(false), rooms = useRoomAlbums(photos ? threadId : "");
  const [peek, setPeek] = useState<string | null>(null);   // a staged photo opened large
  /** `words` go up on the first picture, so the whole set and what you said are one message (the photos channel) */
  const sendStaged = async (words = "") => {
    const uris = staged; if (!uris.length) return;
    setStaged([]);
    let failed = 0, why = "";
    for (const uri of uris) { try { const path = await uploadImage("chat", uri, threadId), sent = await api.sendMessage(threadId, words, path); words = ""; if (album) { await api.addChatAlbumPhoto(album.id, path); if (sent) await api.messageAlbum(sent.id, album.id); } } catch (e) { failed++; why = why || friendlyError(e); } }
    if (album) { qc.invalidateQueries({ queryKey: ["chatAlbums"] }); setAlbum(null); }
    if (failed) toast(failed === uris.length ? `couldn't send: ${why}` : `${failed} didn't send: ${why}`);
  };
  const photo = async () => {
    setAdd(false);
    // several at once (Dec 20). a few go straight into the chat one after another; four or more and it offers to
    // make them an album for this chat instead, so the chat isn't buried and they're easy to find again
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsMultipleSelection: true, selectionLimit: 30 });
    if (r.canceled) return;
    const uris = r.assets.map((x) => x.uri);
    // nothing is sent yet: the photos go into the message box, where each can be opened or taken out
    const sendAll = async () => {
      const most = photos ? 30 : 10;
      setStaged((old) => [...old, ...uris].slice(0, most));
      if (staged.length + uris.length > most) toast(`${most} at a time`);
    };
    const asAlbum = async () => {
      try {
        const title = `photos · ${new Date().toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}`;
        const id = await api.createChatAlbum(threadId, title);
        queueAlbumPhotos(id, threadId, uris);
        await api.sendMessage(threadId, `made a photo album with ${uris.length} photos\nhttps://${process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app"}/album/${id}`);
        qc.invalidateQueries({ queryKey: ["chatAlbums"] });
      } catch (e) { toast(friendlyError(e)); }
    };
    if (!photos && uris.length >= 4) Alert.alert(`${uris.length} photos`, "send them into the chat, or make them an album everyone here can add to?", [{ text: "make an album", onPress: () => void asAlbum() }, { text: uris.length > 10 ? "send the first 10" : "send them", onPress: () => void sendAll() }, { text: "cancel", style: "cancel" }]);
    else await sendAll();
  };
  const makePoll = async () => {
    const clean = opts.map((o) => o.trim()).filter(Boolean);
    if (pq.trim().length < 2 || clean.length < 2) { toast("add a question and at least two options"); return; }
    try { await api.createPoll(threadId, pq.trim(), clean); setPollOpen(false); setPq(""); setOpts(["", ""]); } catch (e) { toast(friendlyError(e)); }
  };
  const nameOf = (id: string | null) => byId.get(id ?? "")?.full_name ?? "someone";

  const menuItems = picked ? [
          { label: "reply", icon: "reply" as IconName, onPress: () => { setReplyTo(picked); setPicked(null); } },
          ...(picked?.sender_id === myId && picked?.kind === "text" && picked?.body && !/^\[\[[^\]]{1,24}\]\]$/.test(picked.body) && Date.now() - new Date(picked.created_at).getTime() < 15 * 60_000
            ? [{ label: "edit", icon: "edit" as IconName, onPress: () => { const m = picked!; setPicked(null); setReplyTo(null); setEditing(m); { const t: { label: string; id: string }[] = []; const body = (m.body ?? "").replace(/<@([0-9a-f-]{36})>/g, (all: string, id: string) => { const who = people.find((x) => x.id === id); if (!who) return all; const l = labelOf(who); if (!t.some((x) => x.id === id)) t.push({ label: l, id }); return "@" + l; }); setTagged(t); setDraft(api.plainMentions(body, people)); } setTimeout(() => box.current?.focus(), 50); } }] : []),
          { label: picked?.pinned_at ? "unpin" : "pin", icon: "pushpin" as IconName, onPress: () => { const m = picked!; setPicked(null); run(() => api.pinMessage(m.id, !m.pinned_at)); } },
          ...(canAsk && picked?.sender_id === myId && picked?.kind === "text" && picked?.body && !askOf.has(picked.id) ? [{ label: "make it an ask", icon: "check" as IconName, onPress: () => { setAskFor(picked); setPicked(null); } }] : []),
          ...(picked?.body ? [{ label: "copy", icon: "copy" as IconName, onPress: async () => { const b = api.plainMentions(picked!.body!, people); setPicked(null); try { if (Platform.OS === "web") await navigator.clipboard.writeText(b); else await Share.share({ message: b }); toast("copied"); } catch { toast("couldn't copy"); } } }] : []),
          ...(picked?.sender_id === myId
            ? (Date.now() - new Date(picked.created_at).getTime() < 15 * 60_000 ? [{ label: "unsend", icon: "trash" as IconName, danger: true, onPress: () => { const m = picked!; setPicked(null); run(() => api.unsendMessage(m.id)); } }] : [])
            : [...((boardOf && roles?.has(myId ?? "")) || canRemove ? [{ label: boardOf ? "remove (officer)" : "remove (moderator)", icon: "trash" as IconName, danger: true, onPress: () => { const m = picked!; setPicked(null); run(() => api.removeMessage(m.id)); } }] : []),
               { label: "report", icon: "flag" as IconName, danger: true, onPress: () => { setRep(picked); setPicked(null); } }]),
        ] : [];
  return (
    <BigPics.Provider value={!!photos}>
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
      {boardOf ? <OrgLiveCard orgId={boardOf} /> : null}
      {pins.length ? (
        <Pressable accessibilityLabel="Pinned messages" onPress={() => setPinsOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 9, marginHorizontal: 10, marginTop: 8, paddingHorizontal: 12, minHeight: 46, borderRadius: rad.lg, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}>
          <View style={{ width: 28, height: 28, borderRadius: 14, ...pol(c, c.soft), alignItems: "center", justifyContent: "center", }}><Icon name="pushpin" solid size={13} color={c.ink} /></View>
          <View style={{ flex: 1 }}>
            <T size={11.5} weight="black" color={c.muted2}>pinned{pins.length > 1 ? ` · ${pins.length}` : ""}</T>
            <T size={13.5} weight="semi" asis lines={1}>{pins[0].body ? api.plainMentions(pins[0].body, people) : pins[0].image_path ? "photo" : "message"}</T>
          </View>
        </Pressable>
      ) : null}
      <CatchUp threadId={threadId} since={since} />
      <AskBar threadId={threadId} onReply={(a) => { const m = msgById.get(a.message_id) ?? ({ id: a.message_id, sender_id: a.asker.id, body: a.body } as api.Message); setReplyTo(m); setTimeout(() => box.current?.focus(), 50); }} />
      <View style={{ flex: 1 }}>
      <FlatList
        ref={list}
        style={{ opacity: shownList ? 1 : 0, ...(Platform.OS === "web" ? ({ transitionProperty: "opacity", transitionDuration: "140ms" } as object) : null) }}
        onScroll={(e) => { const n = e.nativeEvent; stuck.current = n.contentSize.height - n.layoutMeasurement.height - n.contentOffset.y < 90; }}
        scrollEventThrottle={32}
        onContentSizeChange={() => { if (stuck.current) toEnd(); }}
        alwaysBounceVertical
        overScrollMode="always"
        {...({ dataSet: { bars: "1" } } as object)}
        data={rows}
        keyExtractor={(r) => r.m.id}
        onScrollToIndexFailed={() => {}}
        contentContainerStyle={[{ padding: 14, gap: 2 }, BOUNCE, !rows.length && intro ? { flexGrow: 1, justifyContent: "flex-end" } : null, { paddingBottom: boxPad + 6 }]}
        ListEmptyComponent={msgs.isSuccess && intro ? <View>{intro}</View> : undefined}
        CellRendererComponent={DayCell}
        renderItem={({ item: { m, first, last, quiet, pics } }) => {
          if (m.kind === "system" && (m.meta)?.type === "board") {
            // something went up on the org's board: a quiet dashed card, tap to see it
            const bm = m.meta;
            return (
              <Pressable accessibilityLabel={`${m.body}: ${bm.title}`} onPress={() => boardOf && router.push(`/board/${boardOf}?post=${bm.post_id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14, marginBottom: 4, marginHorizontal: 6, padding: 12, borderRadius: rad.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.dimPink, backgroundColor: pressed ? c.press : "transparent" })}>
                <View style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.pink, alignItems: "center", justifyContent: "center" }}><Icon name="megaphone" size={15} color={c.pinkInk} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={12.5} color={c.muted2} asis lines={1}>{m.body}</T>
                  <T size={14.5} weight="black" asis lines={1}>{bm.title}</T>
                </View>
                <T size={13} weight="bold" color={c.tanInk}>view</T>
              </Pressable>
            );
          }
          if (m.kind === "system" && (m.meta)?.type === "book_request") return <BookRequestCard meta={m.meta as BookMeta} myId={myId} />;
          if (m.kind === "system") {
            const money = !!(m.meta)?.money;
            // "Ethan pinned a message" and "made an earlier message an ask" go to that message when tapped
            const to = (m.meta)?.message_id as string | undefined;
            const goTo = to ? () => { const i = rows.findIndex((r) => r.m.id === to); if (i >= 0) list.current?.scrollToIndex({ index: i, animated: true, viewPosition: 0.3 }); else if ((m.meta)?.type === "pin") setPinsOpen(true); else toast("that one's further up than this chat has loaded"); } : undefined;
            return (
              <Pressable disabled={!goTo} onPress={goTo} accessibilityRole={goTo ? "button" : undefined} accessibilityHint={goTo ? "Goes to the message" : undefined} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, marginBottom: 4 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: c.div }} />
                <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: money ? c.money : c.rose, alignItems: "center", justifyContent: "center" }}>
                  <Icon name={money ? "dollar" : "check"} size={9} color={fx.cream} stroke={3.4} />
                </View>
                <T size={12} weight={money ? "black" : "bold"} color={money ? c.money : c.muted2} asis style={{ maxWidth: "70%" }} center>
                  {m.body}<T size={12} color={c.faint}> · {clock(new Date(m.created_at))}</T>
                </T>
                <View style={{ flex: 1, height: 1, backgroundColor: c.div }} />
              </Pressable>
            );
          }
          if (m.deleted_at && (m.meta)?.unsent) {
            // unsent: a quiet line where it was, so replies to it still make sense
            const by = m.sender_id === myId ? "you" : (() => { const p = byId.get(m.sender_id ?? ""); return p ? labelOf(p) : "someone"; })();
            return <View style={{ flexDirection: "row", gap: 12, marginTop: first ? 10 : 2 }}><View style={{ width: 38 }} /><T size={13} color={c.faint} style={{ fontStyle: "italic" }} asis>{by} unsent a message</T></View>;
          }
          const who = byId.get(m.sender_id ?? "") ?? { id: "", full_name: m.sender_id ? "someone" : "deleted account", avatar_path: null };
          const meta = m.meta as { type?: string; poll_id?: string; event_id?: string; proof?: boolean };
          const parent = m.reply_to ? msgById.get(m.reply_to) : null;
          const counts = new Map<api.Reaction, { n: number; mine: boolean }>();
          (m.reactions ?? []).forEach((r: any) => { const x = counts.get(r.reaction) ?? { n: 0, mine: false }; counts.set(r.reaction, { n: x.n + 1, mine: x.mine || r.user_id === myId }); });
          // a message that just arrived rises into place; older ones are simply there
          const pend = (m).pending as undefined | "sending" | "failed";
          const fresh = !pend && Date.now() - new Date(m.created_at).getTime() < 4000;
          const BUBBLE = (mineMsg: boolean, dim: boolean) => ({ paddingVertical: 9, paddingHorizontal: 14, borderRadius: 20, backgroundColor: mineMsg ? (isDark() ? MINE_BG_DARK : MINE_BG) : (isDark() ? THEIR_BG_DARK : THEIR_BG),
            ...(mineMsg ? { borderTopRightRadius: first ? 20 : 6, borderBottomRightRadius: last ? 20 : 6 } : { borderTopLeftRadius: first ? 20 : 6, borderBottomLeftRadius: last ? 20 : 6 }), ...(dim ? { opacity: 0.6 } : null) }) as object;
          // the last bubble of a run carries a small tail on the sender's side (Dec 21)
          const tail = !!bubbles && last ? <View pointerEvents="none" style={{ position: "absolute", bottom: 0, ...(m.sender_id === myId ? { right: -5 } : { left: -5, transform: [{ scaleX: -1 }] }) }}><Svg width={13} height={15} viewBox="0 0 13 15"><Path d="M0 0v10.5c0 2.6 1.6 4.2 4.4 4.4 3.1.2 6-.1 8.6-.4-3.200-1-5.400-3.600-5.600-7.300L7.200 0z" fill={m.sender_id === myId ? (isDark() ? MINE_BG_DARK : MINE_BG) : (isDark() ? THEIR_BG_DARK : THEIR_BG)} /></Svg></View> : null;
          const Wrap = fresh ? Appear : View;
          // bubbles (DMs and small groups): yours on the right, theirs on the left, no name over every message. org
          // channels keep rows, where who said what matters more (Dec 20)
          const bub = !!bubbles, mineMsg = m.sender_id === myId;
          const firstUrl = m.body ? (m.body.match(/https:\/\/\S+/)?.[0] ?? null) : null;
          const wordsOnly = m.body ? (firstUrl ? m.body.replace(firstUrl, "").trim() : m.body) : "";
          const bubbleOf = bub ? BUBBLE(mineMsg, picked?.id === m.id) : null;
          const plainMsg = bub && m.kind === "text" && !!m.body && !duckSticker(m.body) && !gooseKind(m.body) && !stickerOf(m.body) && sharedText(m.body) === null;
          return (
            <Wrap {...(fresh ? { from: 8 } : {})}>
            <View style={pend === "sending" ? { opacity: 0.45 } : undefined} {...(wide && !pend ? ({ dataSet: { msgrow: bub ? "bubble" : "row" }, onContextMenu: (e: MouseEvent & { preventDefault: () => void }) => { if (String(document.getSelection() ?? "").trim()) return; e.preventDefault(); openAt(m, e); } } as object) : null)}>
            {/* a channel: a small bar on the top right of the row, the way Discord does it. a bubble has its own, beside it */}
            {wide && !pend && !bub ? (
              <View {...({ dataSet: { msgbar: "1" } } as object)} style={{ position: "absolute", zIndex: 20, top: -12, right: 10, flexDirection: "row", padding: 2, borderRadius: rad.sm, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
                {REACTIONS.slice(0, 3).map(([r, label]) => <BarButton key={r} label={label} onPress={() => run(() => api.react(m.id, r))}><Text style={{ fontSize: 15 }}>{EMOJI[r]}</Text></BarButton>)}
                <BarButton label="Reply" onPress={() => { setReplyTo(m); box.current?.focus(); }}><Icon name="reply" size={15} color={c.ink} /></BarButton>
                <BarButton label="More" onPress={(e) => openAt(m, e)}><Icon name="more" size={15} color={c.ink} /></BarButton>
              </View>
            ) : null}
            {/* in bubble chats the time sits centred above a run after a quiet half hour, not beside every name */}
            {bub && quiet >= TIME_GAP_MIN ? <T size={11.5} weight="semi" color={c.faint} center style={{ marginTop: 12 }}>{clock(new Date(m.created_at))}</T> : null}
            {m.reply_to ? (
              // Discord-style: a thin elbow from the avatar up to the message it answers
              <Pressable accessibilityLabel="Replying to" onPress={() => { const i = rows.findIndex((r) => r.m.id === m.reply_to); if (i >= 0) list.current?.scrollToIndex({ index: i, animated: true, viewPosition: 0.3 }); }} style={{ flexDirection: "row", alignItems: "center", marginTop: 10, marginBottom: -6, paddingLeft: 18 }}>
                {/* the elbow: a soft, shallow corner in the same faint tone as the quote it leads to */}
                <View style={{ width: 28, height: 11, marginTop: 10, borderLeftWidth: 1.6, borderTopWidth: 1.6, borderTopLeftRadius: 5, opacity: 0.75, ...polished(c) }} />
                <Row gap={5} style={{ flex: 1, minWidth: 0, marginLeft: 4, opacity: 0.85 }}>
                  {parent ? <Avatar name={nameOf(parent.sender_id)} path={byId.get(parent.sender_id ?? "")?.avatar_path} size={16} /> : null}
                  <T size={12.5} weight="semi" color={c.muted2} asis>{parent ? nameOf(parent.sender_id) : "earlier message"}</T>
                  <T size={12.5} color={c.muted} asis lines={1} style={{ flex: 1 }}>{parent?.body ? api.plainMentions(parent.body, people) : parent?.image_path ? "photo" : ""}</T>
                </Row>
              </Pressable>
            ) : null}
            <MsgBox still={wide} disabled={!!pend} onLongPress={() => { if (holdT.current) { clearTimeout(holdT.current); holdT.current = null; } if (picked?.id === m.id) return; swallowRelease(); thump(); setPicked(m); }} delayLongPress={HOLD_MS} accessibilityHint="Hold for reactions and more"
              onTouchStart={(e) => { if (pend) return; const t = e.nativeEvent.touches?.[0]; holdAt.current = { x: t?.pageX ?? 0, y: t?.pageY ?? 0 }; if (holdT.current) clearTimeout(holdT.current); holdT.current = setTimeout(() => { holdT.current = null; swallowRelease(); thump(); setPicked(m); }, HOLD_MS + 20); }}
              onTouchMove={(e) => { const t = e.nativeEvent.touches?.[0]; if (holdT.current && t && (Math.abs(t.pageX - holdAt.current.x) > 8 || Math.abs(t.pageY - holdAt.current.y) > 8)) { clearTimeout(holdT.current); holdT.current = null; } }}
              onTouchEnd={() => { if (holdT.current) { clearTimeout(holdT.current); holdT.current = null; } }} onTouchCancel={() => { if (holdT.current) { clearTimeout(holdT.current); holdT.current = null; } }} style={({ pressed }) => ({ flexDirection: bub ? (mineMsg ? "row-reverse" : "row") : "row", gap: bub ? 8 : 12, alignItems: bub ? "flex-end" : "flex-start", marginTop: first ? (bub ? (quiet >= TIME_GAP_MIN ? 4 : 9) : 10) : 2, marginHorizontal: -6, paddingHorizontal: 6, borderRadius: rad.sm, backgroundColor: bub ? "transparent" : pressed || picked?.id === m.id ? c.press : myId && m.body?.includes(`<@${myId}>`) ? c.butter : "transparent", transform: [{ scale: picked?.id === m.id ? 1.015 : 1 }] })}>
              {bub ? (mineMsg || people.length <= 2 ? null : first ? <Pressable accessibilityLabel={`About ${who.full_name}`} disabled={!who.id} onPress={() => pick(who)}><Avatar name={who.full_name} path={who.avatar_path} id={who.id} size={28} /></Pressable> : <View style={{ width: 28 }} />) : (first ? <Pressable accessibilityLabel={`About ${who.full_name}`} disabled={!who.id || who.id === myId} onPress={() => pick(who)}><Avatar name={who.full_name} path={who.avatar_path} id={who.id} size={38} /></Pressable> : <View style={{ width: 38 }} />)}
              <View style={bub ? [{ maxWidth: "80%", flexShrink: 1, minWidth: 0, gap: 3, alignItems: mineMsg ? "flex-end" : "flex-start" }, Platform.OS === "web" ? ({ overflowWrap: "anywhere", wordBreak: "break-word" } as object) : null] : { flex: 1, gap: 3 }}>
                {first && !(bub && (mineMsg || people.length <= 2)) ? <Row gap={8} style={{ alignItems: "baseline" }}><T size={bub ? 12.5 : 15} weight={bub ? "body" : "bold"} color={bub ? c.muted2 : c.ink} asis onPress={who.id && who.id !== myId ? () => setPerson(who) : undefined}>{bub ? who.full_name.split(" ")[0] : who.full_name}</T>{ras?.has(who.id) ? <View style={{ paddingHorizontal: 6, height: 17, borderRadius: 6, backgroundColor: c.pink, justifyContent: "center", alignSelf: "center" }}><T size={10.5} weight="black" color={c.pinkInk} asis>RA</T></View> : null}{tags?.get(who.id) ? <View style={{ paddingHorizontal: 7, height: 18, borderRadius: 9, backgroundColor: c.blue, justifyContent: "center", alignSelf: "center" }}><T size={10.5} weight="black" color={c.blueInk} asis>{tags.get(who.id)}</T></View> : null}{roles?.get(who.id) ? <View style={{ paddingHorizontal: 8, height: 19, borderRadius: 10, backgroundColor: c.pink, justifyContent: "center", alignSelf: "center" }}><T size={11} weight="bold" color={c.pinkInk}>{roles.get(who.id)}</T></View> : null}{bub ? null : <T size={11} color={c.faint}>{clock(new Date(m.created_at))}</T>}</Row> : null}
                {m.kind === "photo" && m.image_path ? (pics && pics.length > 1 ? <PhotoStack paths={pics} /> : <PhotoMsgM path={m.image_path} caption={meta.proof ? "proof photo" : undefined} />) : null}
                {(m.meta as { album?: { id: string; title: string } } | null)?.album ? (() => { const al = (m.meta as { album: { id: string; title: string } }).album; return <Pressable accessibilityRole="link" onPress={() => router.push(`/album/${al.id}` as never)} hitSlop={4} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", opacity: pressed ? 0.6 : 1 })}><Icon name="album" size={14} color={c.muted2} /><T size={13.5} weight="bold" color={c.muted2} asis>added to {rooms.data?.find((x) => x.id === al.id)?.title ?? al.title}</T></Pressable>; })() : null}
                {m.kind === "share" && meta.type === "album" ? <AlbumNote m={m.meta as never} title={rooms.data?.find((x) => x.id === (m.meta as { album_id: string }).album_id)?.title} />
                  : m.kind === "share" && meta.type === "poll" && meta.poll_id ? <PollCard id={meta.poll_id} myId={myId} />
                  : m.kind === "share" && meta.type === "checklist" && (meta as any).checklist_id ? <ChecklistCard id={(meta as any).checklist_id} myId={myId} people={people} />
                  : m.kind === "share" && meta.type === "event" && meta.event_id ? <EventShare id={meta.event_id} />
                  : m.kind === "share" && meta.type === "game" && (meta as any).game_id ? <GameCard id={(meta as any).game_id} v={Number((meta as any).v ?? 0)} myId={myId} />
                  : duckSticker(m.body) ? <Image source={duckSticker(m.body)![2]} accessibilityLabel={`Sticker: ${duckSticker(m.body)![1]}`} style={{ width: 140, height: 140, marginVertical: 2 }} contentFit="contain" />
                  : timerOf(m.body) ? <TimerNote body={m.body!} live={m.id === lastTimer} mine={m.sender_id === myId} onSend={(b) => { void api.sendMessage(threadId, b).catch((e) => toast(friendlyError(e))); }} />
                  : gooseKind(m.body) ? <GooseNote kind={gooseKind(m.body)!} mine={bub && m.sender_id === myId} />
                  : stickerOf(m.body) ? <View style={{ alignSelf: "flex-start", paddingHorizontal: 18, height: 52, borderRadius: 26, justifyContent: "center", backgroundColor: c[(STICKERS.find((x) => x[0] === stickerOf(m.body))?.[1] ?? "pink") as "pink"] as string, transform: [{ rotate: "-3deg" }], marginVertical: 4 }}><T size={20} weight="display">{stickerOf(m.body)}</T></View>
                  : m.body && sharedText(m.body) !== null ? (sharedText(m.body) ? <ShareNote body={m.body}><View {...WORDS} style={bubbleOf}><Linked text={sharedText(m.body)!} people={people} myId={myId} onPerson={pick} /></View></ShareNote> : null)
                  // a link turns into its card and the address itself isn't shown (Dec 21), the way iMessage does it;
                  // any words sent with it keep their own bubble
                  : m.body ? (wordsOnly ? <View {...WORDS} style={bubbleOf}>{firstUrl ? null : tail}<Linked text={wordsOnly} people={people} myId={myId} onPerson={pick} /></View> : null) : null}
                {/* the card for a link goes under the words, the way Messages does it */}
                {m.body && /https:\/\/\S+/.test(m.body) ? <SharedLinkM url={m.body.match(/https:\/\/\S+/)![0].replace(/[),.!?]+$/, "")} /> : null}
                {m.edited_at ? <T size={11.5} color={c.faint} onPress={() => setHistory(m)}>edited</T> : null}
                {askOf.get(m.id) ? (() => { const a = askOf.get(m.id)!; const n = a.answered.length + a.waiting.length; return (
                  <Row gap={6} style={{ marginTop: 2 }}>
                    <View style={{ height: 18, paddingHorizontal: 6, borderRadius: 5, backgroundColor: a.need_me ? c.alert : c.soft, justifyContent: "center" }}><T size={10.5} weight="black" color={a.need_me ? c.bg : c.muted2}>ask</T></View>
                    <T size={12} weight="bold" color={c.muted2}>{a.answered.length} of {n} answered{a.need_me ? " · waiting on you" : ""}</T>
                  </Row>
                ); })() : null}
                {counts.size ? (
                  <Row gap={6} style={{ flexWrap: "wrap" }}>
                    {[...counts.entries()].map(([r, x]) => (
                      <Pressable key={r} onPress={() => run(() => api.react(m.id, r))} accessibilityLabel={`${r}, ${x.n}`} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 30, paddingHorizontal: 10, borderRadius: rad.sm, borderWidth: 1.5, borderColor: x.mine ? c.rose : c.line, backgroundColor: x.mine ? c.pinkTint : c.card, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
                        <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 15 }}>{EMOJI[r] ?? "👍"}</Text>
                        <T size={12.5} weight="black" color={c.ink}>{x.n}</T>
                      </Pressable>
                    ))}
                  </Row>
                ) : null}
              </View>
              {wide && bub && !pend ? (
                <View {...({ dataSet: { msgbar: "1" } } as object)} style={{ flexDirection: mineMsg ? "row-reverse" : "row", alignSelf: "center", flexShrink: 0 }}>
                  <BarButton label="React" onPress={(e) => openAt(m, e, "react")}><Icon name="smile" size={17} color={c.muted2} /></BarButton>
                  <BarButton label="Reply" onPress={() => { setReplyTo(m); box.current?.focus(); }}><Icon name="reply" size={16} color={c.muted2} /></BarButton>
                  <BarButton label="More" onPress={(e) => openAt(m, e)}><Icon name="more" size={16} color={c.muted2} /></BarButton>
                </View>
              ) : null}
            </MsgBox>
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
      <View {...({ dataSet: { keyboard: "own" } } as object)} onLayout={(e) => { const h = Math.round(e.nativeEvent.layout.height); if (Math.abs(h - boxPad) > 1) { setBoxPad(h); if (stuck.current) setTimeout(toEnd, 0); } }}
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: kb ? 10 : 14, paddingTop: 14, paddingBottom: kb ? 6 : 26, gap: 6, zIndex: 2,
        ...(Platform.OS === "web" ? ({ backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", maskImage: "linear-gradient(to bottom, transparent 0, #000 14px)", WebkitMaskImage: "linear-gradient(to bottom, transparent 0, #000 14px)" } as object) : { backgroundColor: c.bg }) }}>
        {bottom}
        {editing ? (
          <Row gap={8} style={{ paddingHorizontal: 6 }}>
            <Icon name="edit" size={14} color={c.muted2} />
            <T size={12.5} weight="bold" color={c.muted2} style={{ flex: 1 }}>editing your message</T>
            <IconButton name="close" label="Cancel edit" size={14} onPress={() => { setEditing(null); setDraft(""); }} />
          </Row>
        ) : null}
        {replyTo ? (
          <Row gap={8} style={{ paddingHorizontal: 6 }}>
            <Icon name="reply" size={14} color={c.muted2} />
            <T size={12.5} color={c.muted2} asis lines={1} style={{ flex: 1 }}>replying to <T size={12.5} weight="bold" color={c.muted2} asis>{nameOf(replyTo.sender_id)}</T>{replyTo.body ? "  " + api.plainMentions(replyTo.body, people) : ""}</T>
            <IconButton name="close" label="Cancel reply" size={14} onPress={() => setReplyTo(null)} />
          </Row>
        ) : null}
        <View {...grab.panHandlers} accessibilityRole={onPullNext ? "button" : undefined} accessibilityLabel={onPullNext ? `Pull down for the next chat, ${pullLabel ?? ""}` : undefined}
          onAccessibilityTap={() => onPullNext?.()} style={[{ alignSelf: "stretch", height: 10, marginTop: -8, marginBottom: -6 }, Platform.OS === "web" ? ({ touchAction: "none" } as object) : null]} />
      {atList.length && !locked ? (
        <View style={{ borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, paddingVertical: 4, overflow: "hidden" }}>
          <T size={11.5} weight="bold" color={c.muted2} style={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 2 }}>people in this chat</T>
          {atList.map((p) => (
            <Pressable key={p.id} accessibilityLabel={`Mention ${p.full_name}`} onPress={() => tag(p)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 42, paddingHorizontal: 12, backgroundColor: pressed ? c.press : "transparent" })}>
              <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={26} />
              <T size={14.5} weight="bold" asis style={{ flex: 1 }} lines={1}>{p.full_name}</T>
              <T size={12.5} color={c.muted2} asis>@{labelOf(p)}</T>
            </Pressable>
          ))}
        </View>
      ) : null}
      {typing.ids.length && !locked ? (() => {
        const names = typing.ids.map((u) => { const p = people.find((x) => x.id === u); return p ? nameAmong(p, people) : null; }).filter(Boolean) as string[];
        return names.length ? <T size={12.5} weight="semi" color={c.muted2} asis lines={1} style={{ paddingLeft: 10, marginBottom: -2 }}>{names.length === 1 ? `${names[0]} is typing…` : names.length === 2 ? `${names[0]} and ${names[1]} are typing…` : "several people are typing…"}</T> : null;
      })() : null}
      <Left value={draft} max={4000} style={{ marginRight: 12, marginBottom: 2 }} />
        {locked ? <View style={{ minHeight: 54, borderRadius: rad.lg, backgroundColor: c.soft, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 }}><T size={13.5} color={c.muted2} center>{locked}</T></View> : (
        <View style={{ borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, shadowColor: fx.shadow, shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 2 } }}>
        {staged.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 10, paddingTop: 10, paddingBottom: 2 }}>
            {staged.map((u, i) => (
              <View key={u + i}>
                <Pressable accessibilityLabel={`Photo ${i + 1}, not sent yet. Open`} onPress={() => setPeek(u)}><Image source={{ uri: u }} style={{ width: photos ? 104 : 64, height: photos ? 104 : 64, borderRadius: 12 }} contentFit="cover" /></Pressable>
                <Pressable hitSlop={8} accessibilityLabel={`Remove photo ${i + 1}`} onPress={() => setStaged(staged.filter((_, k) => k !== i))} style={{ position: "absolute", right: -5, top: -5, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: c.card, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={8} color={c.bg} stroke={3} /></Pressable>
              </View>
            ))}
          </ScrollView>
        ) : null}
        {/* only once there are photos to put somewhere, and in words */}
        {photos && staged.length ? <Row gap={0} style={{ paddingHorizontal: 8, paddingTop: 6 }}><Pressable accessibilityRole="button" accessibilityLabel={album ? `Also going in the album ${album.title}. Change` : "Also put them in an album"} onPress={() => setAlbumOpen(true)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 36, paddingHorizontal: 9, borderRadius: rad.sm, maxWidth: "100%", backgroundColor: album ? c.edge : st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><Icon name="album" size={17} color={c.ink} /><T size={14.5} weight="bold" asis lines={1} style={{ flexShrink: 1 }}>{album ? `also in ${album.title}` : "also add to an album"}</T><View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} stroke={2.6} /></View></Pressable></Row> : null}
        <Row gap={4} style={{ minHeight: 54, paddingVertical: 7, paddingLeft: 8, paddingRight: 8, alignItems: "flex-end" }}>
          {photos ? <Pressable accessibilityLabel="Add photos" hitSlop={6} onPress={() => void photo()} style={({ pressed }) => ({ height: 40, paddingHorizontal: 13, marginRight: 4, flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 12, backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 })}><Icon name="camera" size={19} color={c.bg} />{draft ? null : <T size={15} weight="bold" color={c.bg}>{staged.length ? "more" : "photos"}</T>}</Pressable> : null}
          {canPhoto && !photos ? <Pressable accessibilityLabel="Stickers, photos and more" hitSlop={8} onPress={() => { if (!add && Platform.OS === "web") (document.activeElement as HTMLElement | null)?.blur?.(); setAdd(!add); setStick(false); }} style={({ pressed }) => ({ width: 38, height: 40, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.985 : 1 }] })}><View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: add ? c.ink : "transparent", alignItems: "center", justifyContent: "center", transform: [{ rotate: add ? "45deg" : "0deg" }], ...(Platform.OS === "web" ? ({ transitionProperty: "transform, background-color", transitionDuration: "180ms" } as object) : null) }}><Icon name="plus" size={add ? 16 : 22} color={add ? c.bg : c.ink} stroke={2.6} /></View></Pressable> : null}
          <View style={{ flex: 1 }} onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}>
            {linkCard ? (
              <View style={{ alignSelf: "flex-start", maxWidth: 232, marginTop: 6, marginLeft: 4, marginRight: 10 }}>
                <SharedLinkM url={linkCard} />
                <Pressable accessibilityLabel="Turn the card back into a plain link" hitSlop={8} onPress={() => { const u = linkCard; setNoCard(u); setLinkCard(null); setDraft((d) => (d ? d + " " : "") + u); }} style={{ position: "absolute", top: -4, right: -8, width: 22, height: 22, borderRadius: 11, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={10} color={c.bg} stroke={3} /></Pressable>
              </View>
            ) : null}
            {/* a hidden copy of the text at the box's width: its height is how tall the box should be */}
            <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: boxW || undefined, opacity: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text maxFontSizeMultiplier={1.3} onLayout={(e) => setBoxH(Math.min(MAX_BOX, Math.max(40, Math.ceil(e.nativeEvent.layout.height))))} style={{ paddingHorizontal: 6, paddingTop: 10, paddingBottom: 10, fontSize: 16, lineHeight: 20, fontFamily: fonts.body }}>{draft + "\u200b"}</Text>
            </View>
            <TextInput maxFontSizeMultiplier={1.3} ref={box} {...(enterSends as object)} value={draft} onChangeText={onType} maxLength={4000} placeholder={photos ? (staged.length ? "add a caption" : "or say something") : placeholder} placeholderTextColor={c.ph} multiline {...({ rows: 1 } as object)} style={[{ height: boxH, minHeight: 40, maxHeight: MAX_BOX, paddingHorizontal: 6, paddingTop: 10, paddingBottom: 10, fontSize: 16, lineHeight: 20, color: c.ink, fontFamily: fonts.body }, Platform.OS === "web" ? ({ outlineStyle: "none", resize: "none" } as object) : null]} />
          </View>
          {/* the arrow fills in, a warm brown, once there's something to send */}
          <Pressable accessibilityLabel="Send message" hitSlop={12} onPress={send} style={({ pressed }) => ({ width: 34, height: 34, marginRight: 3, marginBottom: 3, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: draft.trim() || linkCard || staged.length ? c.ink : "transparent", transform: [{ rotate: "-90deg" }, { scale: pressed && draft.trim() ? 0.9 : 1 }] })}>
            <Icon name="arrow" size={draft.trim() || linkCard || staged.length ? 18 : 22} color={draft.trim() || linkCard || staged.length ? c.bg : c.muted} stroke={2.8} />
          </Pressable>
        </Row>
        </View>
        )}
      </View>

      {photos ? <>
        <Sheet open={albumOpen} onClose={() => setAlbumOpen(false)} title={`add ${staged.length === 1 ? "it" : `all ${staged.length}`} to`}>
          <View>{([[null, "just the channel", 0, null], ...(rooms.data ?? []).filter((x) => !x.link || x.count).map((x) => [x.id, x.title, x.count, x.cover[0] ?? null])] as [string | null, string, number, string | null][]).map(([k, name, n, pic]) => { const on = (album?.id ?? null) === k; return <Pressable key={k ?? "none"} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { setAlbum(k ? { id: k, title: name } : null); setAlbumOpen(false); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, opacity: pressed ? 0.7 : 1 })}><View style={{ width: 44, height: 44, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>{pic ? <AlbumPic path={pic} /> : <Icon name={k ? "album" : "hash"} size={18} color={c.muted2} />}</View><T size={15.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{name}</T>{k ? <T size={13} color={c.muted2}>{n}</T> : null}{on ? <Icon name="check" size={16} color={c.ink} stroke={2.6} /> : null}</Pressable>; })}
            <Pressable accessibilityRole="button" onPress={() => { setAlbumOpen(false); setAlbumNew(true); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, opacity: pressed ? 0.7 : 1 })}><View style={{ width: 44, height: 44, borderRadius: rad.sm, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={16} color={c.ink} stroke={2.4} /></View><T size={15.5} weight="bold">new album</T></Pressable></View>
        </Sheet>
        <NewAlbum threadId={threadId} open={albumNew} onClose={() => setAlbumNew(false)} onMade={(id, title) => setAlbum({ id, title })} />
      </> : null}
      {/* a photo that is waiting in the message box, opened large */}
      <Sheet open={!!peek} onClose={() => setPeek(null)}>{peek ? <Image source={{ uri: peek }} style={{ width: "100%", height: 420, borderRadius: rad.md }} contentFit="contain" /> : null}</Sheet>

      <Sheet open={!!history} onClose={() => setHistory(null)} title="edited" sub="what it said before, oldest first">
        {history ? <EditHistory m={history} people={people} myId={myId} /> : null}
      </Sheet>
      <Sheet open={pinsOpen} onClose={() => setPinsOpen(false)} title="pinned">
        {pins.map((m) => (
          <View key={m.id} style={{ padding: 12, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 4 }}>
            <Row><T size={12.5} weight="black" style={{ flex: 1 }} asis>{nameOf(m.sender_id)}</T><T size={11.5} color={c.muted2}>{new Date(m.created_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}</T></Row>
            {m.body ? <Linked text={m.body} people={people} myId={myId} /> : <T size={13.5} color={c.muted2}>photo</T>}
            <T size={12.5} weight="bold" color={c.muted2} onPress={() => run(() => api.pinMessage(m.id, false))}>unpin</T>
          </View>
        ))}
      </Sheet>
      {/* press and hold a message: it lifts out with the reactions and what you can do under it (Dec 20: was a sheet
          from the bottom), the same as holding a post or a chat */}
      <LiftMenu open={!!picked && !at} onClose={() => setPicked(null)}
        preview={picked ? (
          <View style={{ padding: 12, gap: 4, backgroundColor: c.card }}>
            <T size={13} weight="bold" color={c.muted2} asis lines={1}>{picked.sender_id === myId ? "you" : (people.find((p) => p.id === picked.sender_id)?.full_name ?? "")} · {new Date(picked.created_at).toDateString() === new Date().toDateString() ? "" : `${new Date(picked.created_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()} `}{clock(new Date(picked.created_at))}</T>
            <T size={15} asis lines={5}>{picked.body ? api.plainMentions(picked.body, people) : picked.kind === "photo" ? "photo" : ""}</T>
          </View>
        ) : null}
        top={(
          <View style={{ padding: 6, borderRadius: 30, backgroundColor: "rgba(255,253,246,0.94)" }}>
          <Row gap={8} style={{ justifyContent: "center" }}>
          {REACTIONS.map(([r, label]) => {
            const on = picked?.reactions?.some((x) => x.user_id === myId && x.reaction === r);
            return (
              <Pressable key={r} accessibilityRole="button" accessibilityLabel={label} onPress={() => { const m = picked!; setPicked(null); run(() => api.react(m.id, r)); }} style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.pink : c.card, borderWidth: on ? 1.5 : 0, borderColor: c.rose, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
                <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 24 }}>{EMOJI[r]}</Text>
              </Pressable>
            );
          })}
        </Row>
          </View>
        )}
        items={menuItems} />
      <PopMenu at={picked && at ? at : null} onClose={() => { setPicked(null); setAt(null); }} items={at?.only ? [] : menuItems}
        top={<Row gap={2}>{REACTIONS.map(([r, label]) => <BarButton key={r} label={label} onPress={() => { const m = picked; setPicked(null); setAt(null); if (m) run(() => api.react(m.id, r)); }}><Text style={{ fontSize: 19 }}>{EMOJI[r]}</Text></BarButton>)}</Row>} />

      <FreeGrid threadId={threadId} open={freeOpen} onClose={() => setFreeOpen(false)} />
      {/* the plus works the way Discord's does (Dec 22): it turns into an x and its choices slide up in the page, under
          the message box, in place of the keyboard. no popup over the chat. tap the x (or pick something) to put it
          away. stickers open underneath only when asked for */}
      {add ? <Pressable accessibilityLabel="Close the menu" onPress={() => { setAdd(false); setStick(false); setTools(false); }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, zIndex: 4 }} /> : null}
      {add ? <Appear from={14} style={{ position: "absolute", left: stick ? 10 : 12, ...(stick ? { right: 10 } : { width: 220 }), bottom: kb ? 68 : 90, maxHeight: stick ? 340 : 420, zIndex: 5, padding: stick ? 12 : 8, gap: 8, ...(stick && Platform.OS === "web" ? ({ overflowY: "auto" } as object) : null), borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, shadowColor: fx.shadow, shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, overflow: "hidden" }}>
        {/* the list (Dec 22): photos, stickers, tools, game. "tools" holds the poll, to-do list, who's free and timer, so
            the first list stays short. stickers open as their own wide panel in the same spot, not inside the list */}
        {stick ? null : <View>
          {((tools ? [
            { label: "back", icon: "back", onPress: () => setTools(false) },
            ...(canPoll ? [
              { label: "poll", icon: "poll", onPress: () => { setAdd(false); setTools(false); setPollOpen(true); } },
              { label: "to-do list", icon: "list", onPress: () => { setAdd(false); setTools(false); setListOpen(true); } },
              { label: "who's free", icon: "cal", onPress: () => { setAdd(false); setTools(false); setFreeOpen(true); } },
            ] : []),
            { label: "timer", icon: "clock", onPress: () => { setAdd(false); setTools(false); setTimerOpen(true); } },
          ] : [
            { label: "photos", icon: "image", onPress: () => { setAdd(false); setStick(false); void photo(); } },
            { label: "stickers", icon: "smile", onPress: () => setStick(true) },
            { label: "tools", icon: "tool", onPress: () => setTools(true) },
            ...(canGame ? [{ label: "game", icon: "people", onPress: () => { setAdd(false); setStick(false); setGaming(true); } }] : []),
          ]) as { label: string; icon: IconName; onPress: () => void; on?: boolean }[]).map((a) => (
            <Pressable key={a.label} accessibilityRole="menuitem" accessibilityLabel={a.label} onPress={a.onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, height: 46, paddingHorizontal: 10, borderRadius: 12, backgroundColor: pressed || a.on ? c.div : "transparent" })}>
              <Icon name={a.icon} size={20} color={c.ink} />
              <T size={16} weight="semi" asis lines={1} style={{ flex: 1 }}>{a.label}</T>
              {a.label === "tools" ? <Icon name="chevron" size={12} color={c.muted} /> : null}
            </Pressable>
          ))}
        </View>}
        {stick ? <>
        <T size={13} weight="black" color={c.muted2}>the duck</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {DUCK_STICKERS.map(([key, caption, img]) => (
            <Pressable key={key} accessibilityLabel={`Sticker ${caption}`} onPress={async () => { setAdd(false); try { await api.sendMessage(threadId, `[[duck:${key}]]`); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => ({ width: "23%", aspectRatio: 1, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)), alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.985 : 1 }] })}>
              <Image source={img} style={{ width: "92%", height: "92%" }} contentFit="contain" />
            </Pressable>
          ))}
        </View>
        <T size={13} weight="black" color={c.muted2}>word stickers</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {STICKERS.map(([word, tint]) => (
            <Pressable key={word} accessibilityLabel={`Sticker ${word}`} onPress={async () => { setAdd(false); try { await api.sendMessage(threadId, `[[${word}]]`); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => ({ paddingHorizontal: 14, height: 40, borderRadius: 20, justifyContent: "center", backgroundColor: c[tint] as string, transform: [{ rotate: pressed ? "0deg" : "-2deg" }, { scale: pressed ? 0.985 : 1 }] })}>
              <T size={15} weight="display">{word}</T>
            </Pressable>
          ))}
        </View>
        </> : null}
      </Appear> : null}

      <Sheet open={timerOpen} onClose={() => setTimerOpen(false)} title="a timer for this chat" sub="everyone here sees the same countdown">
        <Row gap={8} style={{ flexWrap: "wrap" }}>
          {[10, 25, 45, 60].map((m) => <Button key={m} kind="soft" label={`${m} min`} onPress={() => { setTimerOpen(false); void api.sendMessage(threadId, `[[timer:${new Date(Date.now() + m * 60000).toISOString()}|${m}]]`).catch((e) => toast(friendlyError(e))); }} />)}
        </Row>
      </Sheet>

      <Sheet open={pollOpen} onClose={() => setPollOpen(false)} title="new poll">
        <Field value={pq} onChangeText={setPq} placeholder="ask something" maxLength={140} />
        {opts.map((o, i) => <Field key={i} value={o} onChangeText={(v) => setOpts(opts.map((x, j) => (j === i ? v : x)))} placeholder={`option ${i + 1}`} maxLength={60} />)}
        {opts.length < 6 ? <T size={13} weight="bold" color={c.muted2} onPress={() => setOpts([...opts, ""])}>add an option</T> : null}
        <Button label="send poll" onPress={makePoll} />
      </Sheet>

      <Sheet open={listOpen} onClose={() => setListOpen(false)} title="new to-do list" sub="anyone in this chat can tick things off or add to it">
        <Field value={lt} onChangeText={setLt} placeholder="what's it for? e.g. spring fest setup" maxLength={80} />
        {litems.map((o, i) => <Field key={i} value={o} onChangeText={(v) => { const n = litems.map((x, j) => (j === i ? v : x)); setLitems(i === litems.length - 1 && v && litems.length < 40 ? [...n, ""] : n); }} placeholder={i === 0 ? "first thing to do" : "another thing"} maxLength={120} />)}
        <Button label="send list" disabled={!lt.trim()} onPress={async () => { try { await api.createChecklist(threadId, lt.trim(), litems.map((x) => x.trim()).filter(Boolean)); setListOpen(false); setLt(""); setLitems(["", "", ""]); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>

      <ReportSheet target={rep ? { type: "message", id: rep.id } : null} onClose={() => setRep(null)} />
      <GameStartSheet open={gaming} onClose={() => setGaming(false)} threadId={threadId} people={people} myId={myId} planChat={!!planChat} />
      <AskMakeSheet message={askFor} onClose={() => setAskFor(null)} onMade={() => { qc.invalidateQueries({ queryKey: ["asks", threadId] }); }} />
      <PersonSheet person={person} onClose={() => setPerson(null)} />
      </Animated.View>
    </KeyboardAvoidingView>
    </BigPics.Provider>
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
  const p = prof.data;
  const isFriend = (friends.data ?? []).some((f) => f.id === person.id);
  const loc = (locs as any[]).find((l) => l.user_id === person.id);
  const first = person.full_name.split(" ")[0];
  const bits = [p?.class_year ? `class of '${String(p.class_year).slice(2)}` : null, p?.major].filter(Boolean).join(" · ");
  const say = async (text: string, ok: string) => {
    try { const th = await api.startDm(person.id); await api.sendMessage(th, text); qc.invalidateQueries({ queryKey: ["threads"] }); qc.invalidateQueries({ queryKey: ["messages", th] }); toast(ok); onClose(); }
    catch (e) { toast(friendlyError(e)); }
  };
  const tile = { flex: 1, height: 62, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, alignItems: "center", justifyContent: "center", gap: 4 } as const;
  return (
    <Sheet open onClose={onClose}>
      <Pressable accessibilityRole="link" accessibilityLabel={`${person.full_name}. Open profile`} onPress={() => { onClose(); router.push(`/u/${person.id}`); }} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      <Row gap={14}>
        <View style={{ borderRadius: 40, borderWidth: 3, borderColor: loc ? c.rose : c.div }}><Avatar name={person.full_name} path={person.avatar_path} id={person.id} size={66} /></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Row gap={7}>
            <T size={21} weight="display" asis lines={1} style={{ flexShrink: 1 }}>{person.full_name}</T>
            {isFriend ? <Tag tone="neutral">friend</Tag> : null}
          </Row>
          {bits ? <T size={13.5} color={c.muted2} asis lines={1}>{bits}</T> : null}
          {loc ? <Row gap={5}><Icon name={loc.heading ? "walk" : "pin"} size={12} color={c.roseInk} stroke={2.4} /><T size={13.5} weight="bold" color={c.roseInk} asis lines={1}>{whereText(loc)}</T></Row> : null}
        </View>
        <Icon name="chevron" size={13} color={c.muted} />
      </Row>
      </Pressable>
      <Row gap={8}>
        <Pressable onPress={async () => { try { const th = await api.startDm(person.id); onClose(); router.push(`/chat/${th}`); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => [tile, { opacity: pressed ? 0.8 : 1 }]}><Icon name="dm" size={18} color={c.ink} /><T size={12.5} weight="bold">message</T></Pressable>
        {loc ? <Pressable onPress={() => { onClose(); router.push("/map"); }} style={({ pressed }) => [tile, { opacity: pressed ? 0.8 : 1 }]}><Icon name="map" size={18} color={c.ink} /><T size={12.5} weight="bold">on the map</T></Pressable>
          : !isFriend ? <Pressable onPress={async () => { try { await api.requestFriend(person.id); toast("friend request sent"); qc.invalidateQueries({ queryKey: ["friends"] }); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => [tile, { opacity: pressed ? 0.8 : 1 }]}><Icon name="addfriend" size={18} color={c.ink} /><T size={12.5} weight="bold">add friend</T></Pressable> : null}
      </Row>
    </Sheet>
  );
}

/** Events that people have sent into this chat. */
export function SharedEvents({ threadId, onOpen, heading }: { threadId: string; onOpen?: () => void; /** draw the "events shared here" heading with the list, and nothing at all when there are none */ heading?: boolean }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["threadEvents", threadId], queryFn: () => api.threadEvents(threadId) });
  if (q.isLoading) return <T size={14} color={c.muted2}>looking…</T>;
  const evs = q.data ?? [];
  if (!evs.length && heading) return null;
  if (!evs.length) return <T size={14} color={c.muted2}>events sent in this chat show up here. share one from its page, or make a plan below.</T>;
  const now = Date.now();
  return (
    <View style={{ gap: 6 }}>
      {heading ? <T size={13} weight="black" color={c.muted2}>events shared here</T> : null}
      {evs.map((e) => (
        <Pressable key={e.id} onPress={() => { onOpen?.(); router.push(`/event/${e.id}`); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div, opacity: new Date(e.starts_at).getTime() < now - 3 * 3600e3 ? 0.55 : 1 })}>
          <View style={{ width: 52, height: 52, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.blue }}>{e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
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
  const msgs = useMessages(threadId, false);
  const photos = (msgs.data ?? []).filter((m) => m.kind === "photo" && m.image_path).reverse();
  if (!photos.length) return <T size={14} color={c.muted2}>photos sent here show up in this list</T>;
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{photos.map((m) => <View key={m.id} style={{ width: "47%" }}><PhotoMsgM path={m.image_path!} /></View>)}</View>;
}


/** A small card for the first link in a message: the page's own title, blurb and picture. */
function LinkPreview({ url }: { url: string }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["linkPreview", url], queryFn: () => api.linkPreview(url), staleTime: 3600_000, retry: false });
  if (!q.data?.ok) {
    // a page we can't read (a google doc needs you signed in, say): still a card, with where it goes
    if (q.isLoading) return null;
    let host = ""; try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { return null; }
    const KNOWN: Record<string, string> = { "docs.google.com": /\/spreadsheets\//.test(url) ? "Google Sheets" : /\/presentation\//.test(url) ? "Google Slides" : /\/forms\//.test(url) ? "Google Forms" : "Google Docs", "drive.google.com": "Google Drive", "forms.gle": "Google Forms", "notion.so": "Notion", "canva.com": "Canva", "figma.com": "Figma", "zoom.us": "Zoom", "dropbox.com": "Dropbox" };
    const name = KNOWN[host] ?? KNOWN[host.split(".").slice(-2).join(".")] ?? host;
    return (
      <Pressable accessibilityLabel={`Open ${name}`} onPress={() => Linking.openURL(url).catch(() => {})} style={({ pressed }) => ({ marginTop: 6, maxWidth: 232, flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
        <View style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.denimSoft, alignItems: "center", justifyContent: "center" }}><Icon name="external" size={15} color={c.denim} /></View>
        <View style={{ flex: 1, minWidth: 0 }}><T size={14} weight="bold" asis lines={1}>{name}</T><T size={12} color={c.muted2} asis lines={1}>tap to open</T></View>
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityLabel={`Open ${q.data.title}`} onPress={() => Linking.openURL(url).catch(() => {})} style={({ pressed }) => ({ marginTop: 6, maxWidth: 232, borderRadius: rad.md, overflow: "hidden", backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
      {q.data.image ? <Image source={{ uri: q.data.image }} style={{ height: 130, ...pol(c, c.soft)}} contentFit="cover" /> : null}
      <View style={{ padding: 10, gap: 2 }}>
        <T size={11} weight="bold" color={c.muted2} asis lines={1}>{q.data.site}</T>
        <T size={14} weight="bold" asis lines={2}>{q.data.title}</T>
        {q.data.description ? <T size={12.5} color={c.muted2} asis lines={2}>{q.data.description}</T> : null}
      </View>
    </Pressable>
  );
}

/** Message text with its links tappable. */
function Linked({ text, people = [], myId, onPerson }: { text: string; people?: Person[]; myId?: string; onPerson?: (p: Person) => void }) {
  const c = useColors();
  const parts = text.split(/(<@[0-9a-f-]{36}>|https?:\/\/[^\s]+)/g);
  return (
    <T size={15} asis>
      {parts.map((p, i) => {
        const at = p.match(/^<@([0-9a-f-]{36})>$/);
        if (at) {
          const who = people.find((x) => x.id === at[1]);
          const me = at[1] === myId;
          return <T key={i} size={15} weight="bold" asis color={me ? c.pinkInk : c.blueInk} style={{ backgroundColor: me ? c.pink : c.blue, borderRadius: 4, paddingHorizontal: 2 }} onPress={who && !me && onPerson ? () => onPerson(who) : undefined}>@{(who?.full_name ?? "someone").split(" ")[0]}</T>;
        }
        return /^https?:\/\//.test(p)
          ? <T key={i} size={15} asis color={c.blueInk} style={{ textDecorationLine: "underline" }} onPress={() => Linking.openURL(p.replace(/[),.!?]+$/, ""))}>{p}</T>
          : p;
      })}
    </T>
  );
}

/** An org's chat, while one of its events starts within the hour or is on: the event pinned at the top, with the
 *  hosts' newest update on it (the "please don't do x while you're there"). Goes away when the event ends. */
function OrgLiveCard({ orgId }: { orgId: string }) {
  const c = useColors();
  const live = useOrgLive().data?.[orgId];
  if (!live) return null;
  const mins = Math.max(1, Math.round((new Date(live.event.starts_at).getTime() - Date.now()) / 6e4));
  return (
    <Pressable accessibilityLabel={`${live.event.title}, ${live.now ? "happening now" : `starting in ${mins} minutes`}`} onPress={() => router.push(`/event/${live.event.id}` as never)}
      style={({ pressed }) => ({ marginHorizontal: 10, marginTop: 6, padding: 11, gap: 6, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1.5, borderColor: live.now ? c.rose : c.line })}>
      <Row gap={8}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: live.now ? c.rose : "transparent", borderWidth: live.now ? 0 : 2, borderColor: c.rose }} />
        <T size={11.5} weight="black" color={c.roseInk}>{live.now ? "happening now" : `starting in ${mins} min`}</T>
        <T size={11.5} color={c.muted2} asis lines={1} style={{ flex: 1 }}>{[live.event.location_name, live.going ? `${live.going} going` : null].filter(Boolean).join(" · ")}</T>
        <Icon name="chevron" size={12} color={c.muted} />
      </Row>
      <T size={14.5} weight="bold" asis lines={1}>{live.event.title}</T>
      {live.update ? (
        <View style={{ flexDirection: "row", gap: 8, padding: 9, borderRadius: rad.sm, backgroundColor: c.soft }}>
          <Icon name="megaphone" size={13} color={c.ink} />
          <T size={13} asis style={{ flex: 1 }} lines={4}>{live.update.body}</T>
        </View>
      ) : null}
    </Pressable>
  );
}

/** A message's earlier versions, oldest first, then what it says now. */
function EditHistory({ m, people, myId }: { m: api.Message; people: Person[]; myId: string }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["messageEdits", m.id], queryFn: () => api.messageEdits(m.id) });
  const row = (body: string | null, at: string, now?: boolean) => (
    <View key={at} style={{ padding: 12, gap: 4, borderRadius: rad.md, backgroundColor: now ? c.card : c.soft, borderWidth: now ? 1 : 0, borderColor: c.edge }}>
      <T size={11.5} weight="bold" color={c.muted2}>{now ? "now" : clock(new Date(at))}</T>
      {body ? <Linked text={body} people={people} myId={myId} /> : null}
    </View>
  );
  return <View style={{ gap: 8 }}>{(q.data ?? []).map((e) => row(e.body, e.edited_at))}{row(m.body, m.edited_at ?? m.created_at, true)}</View>;
}

// embeds and photos keep still while you type (Dec 22): the whole chat redraws on every letter, and these redrew with
// it, so their pictures blinked. with the same link or photo they are now left exactly as they are
const SharedLinkM = memo(SharedLink);
const PhotoMsgM = memo(PhotoMsg);
