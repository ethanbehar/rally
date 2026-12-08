// Asks in chats: a message that needs an answer from everyone. People who show up late never scroll back, so an ask
// sits at the top of the chat (and on home) until they answer it: done, can't, or a reply. Whoever asked sees who has
// answered and can nudge the rest. It ends when everyone has answered or at the time they picked.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const first = (n: string) => n.split(" ")[0];
const time = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", "");
/** "ends tonight 11:59 pm", "ends tomorrow 6 pm", "ends sat 6 pm", or with the date when it's a week or more away. */
export function askEnds(iso: string) {
  const d = new Date(iso), now = new Date();
  const days = Math.round((new Date(d.toDateString()).getTime() - new Date(now.toDateString()).getTime()) / 864e5);
  if (days <= 0) return `ends ${d.getHours() >= 17 ? "tonight" : "today"} ${time(d)}`;
  if (days === 1) return `ends tomorrow ${time(d)}`;
  if (days < 7) return `ends ${d.toLocaleDateString("en-US", { weekday: "short" }).toLowerCase()} ${time(d)}`;
  return `ends ${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()} · ${time(d)}`;
}
/** "waiting on Maya, Sam and 2 more" */
export function waitingLine(a: api.Ask) {
  const w = a.waiting.map((p) => first(p.full_name));
  return w.length <= 3 ? w.join(", ") : `${w.slice(0, 2).join(", ")} and ${w.length - 2} more`;
}

export const useAsksWaiting = () => useQuery({ queryKey: ["asksWaiting"], queryFn: api.asksWaiting, staleTime: 30_000, refetchInterval: 90_000 });
export const useThreadAsks = (threadId: string) => useQuery({ queryKey: ["asks", threadId], queryFn: () => api.threadAsks(threadId), refetchInterval: 60_000 });

function useAnswer() {
  const qc = useQueryClient();
  const toast = useToast();
  return async (a: api.Ask, ans: "done" | "cant") => {
    try {
      await api.askAnswer(a.id, ans);
      toast(ans === "done" ? `done · ${first(a.asker.full_name)} can see that` : `got it · ${first(a.asker.full_name)} will know you can't`);
    } catch (e) { toast(friendlyError(e)); }
    qc.invalidateQueries({ queryKey: ["asks", a.thread_id] }); qc.invalidateQueries({ queryKey: ["asksWaiting"] });
  };
}

/** The three answers, as one row of buttons. */
function Answers({ a, onReply }: { a: api.Ask; onReply: () => void }) {
  const c = useColors();
  const answer = useAnswer();
  const btn = (label: string, onPress: () => void, main?: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flex: 1, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: main ? c.ink : c.soft, opacity: pressed ? 0.75 : 1 })}>
      <T size={13.5} weight="bold" color={main ? c.bg : c.ink}>{label}</T>
    </Pressable>
  );
  return <Row gap={8}>{btn("can't", () => answer(a, "cant"))}{btn("reply", onReply)}{btn("done", () => answer(a, "done"), true)}</Row>;
}

/** On home, in the today strip: an ask waiting on you, the same shape as a plan's card. */
export function AskCard({ a, style }: { a: api.Ask; style?: any }) {
  const c = useColors();
  const open = () => router.push(`/chat/${a.thread_id}` as never);
  return (
    <Pressable accessibilityLabel={`${a.asker.full_name} asked: ${a.body ?? ""}`} onPress={open} style={({ pressed }) => [{ padding: 12, gap: 10, justifyContent: "center", borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.edge }, style]}>
      <Row gap={10}>
        <Avatar name={a.asker.full_name} path={a.asker.avatar_path} id={a.asker.id} size={38} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={12} weight="bold" color={c.muted2} asis lines={1}>{first(a.asker.full_name)} asked in {a.thread_name ?? "a group chat"}</T>
          <T size={15.5} weight="black" asis lines={2}>{api.plainMentions(a.body ?? "", [])}</T>
          <T size={12.5} color={c.muted2} lines={1}>{askEnds(a.ends_at)}</T>
        </View>
      </Row>
      <Answers a={a} onReply={() => router.push(`/chat/${a.thread_id}?reply=${a.message_id}` as never)} />
    </Pressable>
  );
}

/** At the top of a chat: asks waiting on you (with the three answers), and your own open asks (who has answered,
 *  nudge, end). Asks you've already answered get out of the way. */
export function AskBar({ threadId, onReply }: { threadId: string; onReply: (a: api.Ask) => void }) {
  const c = useColors();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useThreadAsks(threadId);
  const [more, setMore] = useState(false);
  const [detail, setDetail] = useState<api.Ask | null>(null);
  const shown = (q.data ?? []).filter((a) => a.need_me || a.mine);
  if (!shown.length) return null;
  const list = more ? shown : shown.slice(0, 1);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["asks", threadId] }); qc.invalidateQueries({ queryKey: ["asksWaiting"] }); };
  const nudge = async (a: api.Ask) => { try { const n = await api.askNudge(a.id); toast(`nudged ${n === 1 ? first(a.waiting[0]?.full_name ?? "them") : n + " people"}`); refresh(); } catch (e) { toast(friendlyError(e)); } };
  const end = async (a: api.Ask) => { try { await api.askEnd(a.id); setDetail(null); toast("ask ended"); refresh(); } catch (e) { toast(friendlyError(e)); } };
  const total = (a: api.Ask) => a.answered.length + a.waiting.length;
  return (
    <View style={{ marginHorizontal: 10, marginTop: 8, marginBottom: 4, gap: 6 }}>
      {list.map((a) => (
        <View key={a.id} style={{ padding: 12, gap: 9, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: a.need_me ? c.ink : c.edge }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Who has answered" onPress={() => setDetail(a)} style={{ gap: 3 }}>
            <Row gap={6}>
              <View style={{ height: 18, paddingHorizontal: 6, borderRadius: 5, backgroundColor: a.need_me ? c.alert : c.soft, justifyContent: "center" }}><T size={10.5} weight="black" color={a.need_me ? c.bg : c.muted2}>ask</T></View>
              <T size={12} weight="bold" color={c.muted2} asis lines={1} style={{ flex: 1 }}>{a.mine ? `you asked · ${a.answered.length} of ${total(a)} answered` : `${first(a.asker.full_name)} asked`}</T>
              <T size={11.5} color={c.faint} lines={1}>{askEnds(a.ends_at)}</T>
            </Row>
            <T size={14.5} weight="bold" asis lines={3}>{api.plainMentions(a.body ?? "", [])}</T>
            {a.mine && a.waiting.length ? <T size={12.5} color={c.muted2} asis lines={1}>waiting on {waitingLine(a)}</T> : null}
          </Pressable>
          {a.need_me ? <Answers a={a} onReply={() => onReply(a)} /> : a.mine && a.waiting.length ? (
            <Row gap={8}>
              <Pressable accessibilityRole="button" onPress={() => setDetail(a)} style={({ pressed }) => ({ flex: 1, height: 34, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: c.soft, opacity: pressed ? 0.75 : 1 })}><T size={13} weight="bold">see answers</T></Pressable>
              {(() => { const done = !!a.nudged_at && Date.now() - new Date(a.nudged_at).getTime() < 3 * 3600e3; return (
                <Pressable accessibilityRole="button" disabled={done} onPress={() => nudge(a)} style={({ pressed }) => ({ flex: 1, height: 34, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: done ? c.soft : c.ink, opacity: pressed ? 0.75 : 1 })}>
                  <T size={13} weight="bold" color={done ? c.muted2 : c.bg} asis>{done ? "nudged" : `nudge ${a.waiting.length === 1 ? first(a.waiting[0].full_name) : "them"}`}</T>
                </Pressable>
              ); })()}
            </Row>
          ) : null}
        </View>
      ))}
      {shown.length > 1 ? <T size={12.5} weight="bold" color={c.muted2} onPress={() => setMore(!more)} style={{ paddingHorizontal: 4 }}>{more ? "show less" : `${shown.length - 1} more ask${shown.length > 2 ? "s" : ""}`}</T> : null}
      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.mine ? "your ask" : `${first(detail?.asker.full_name ?? "")}'s ask`} sub={detail ? askEnds(detail.ends_at) : undefined}>
        {detail ? (
          <>
            <T size={15} weight="bold" asis>{api.plainMentions(detail.body ?? "", [])}</T>
            {detail.answered.length ? <T size={12.5} weight="black" color={c.muted2}>answered · {detail.answered.length}</T> : null}
            {detail.answered.map((p) => (
              <Row key={p.id} gap={10} style={{ minHeight: 40 }}>
                <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={30} />
                <T size={14.5} weight="bold" asis style={{ flex: 1 }} lines={1}>{p.full_name}</T>
                <T size={13} weight="bold" color={p.answer === "cant" ? c.danger : c.muted2}>{p.answer === "cant" ? "can't" : p.answer === "replied" ? "replied" : "done"}</T>
              </Row>
            ))}
            {detail.waiting.length ? <T size={12.5} weight="black" color={c.muted2}>waiting on · {detail.waiting.length}</T> : null}
            {detail.waiting.map((p) => (
              <Row key={p.id} gap={10} style={{ minHeight: 40 }}>
                <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={30} />
                <T size={14.5} weight="bold" asis style={{ flex: 1 }} lines={1}>{p.full_name}</T>
              </Row>
            ))}
            {detail.mine ? <Button kind="outline" label="end this ask" onPress={() => end(detail)} /> : null}
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

/** Making one of your messages an ask: when it should end. */
export function AskMakeSheet({ message, onClose, onMade }: { message: api.Message | null; onClose: () => void; onMade?: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [pick, setPick] = useState(1);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (message) setPick(1); }, [message?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const at = (days: number, h = 23, m = 59) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d; };
  const opts: { label: string; at: Date | null }[] = [
    ...(at(0).getTime() - Date.now() > 2 * 3600e3 ? [{ label: "tonight", at: at(0) }] : []),
    { label: "end of tomorrow", at: null },
    { label: "in 3 days", at: at(3) },
    { label: "in a week", at: at(7) },
  ];
  const chosen = opts[Math.min(pick, opts.length - 1)];
  const make = async () => {
    if (!message) return;
    setBusy(true);
    try { await api.askMake(message.id, chosen.at ? chosen.at.toISOString() : null); toast("it's an ask · everyone here sees it at the top until they answer"); onMade?.(); onClose(); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={!!message} onClose={onClose} title="make it an ask" sub="everyone in this chat sees it at the top, with done, reply and can't, until they answer">
      {message?.body ? <View style={{ padding: 12, borderRadius: rad.md, backgroundColor: c.soft }}><T size={14.5} asis lines={4}>{api.plainMentions(message.body, [])}</T></View> : null}
      <T size={13} weight="bold" color={c.muted2}>it ends</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {opts.map((o, i) => { const on = chosen === o; return (
          <Pressable key={o.label} accessibilityState={{ selected: on }} onPress={() => setPick(i)} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: on ? c.ink : c.soft }}>
            <T size={13} weight="bold" color={on ? c.bg : c.ink}>{o.label}</T>
          </Pressable>
        ); })}
      </View>
      <T size={12.5} color={c.muted2}>or as soon as everyone has answered</T>
      <Button label="make it an ask" loading={busy} onPress={make} />
    </Sheet>
  );
}

/** Back in a busy chat after a while: what's waiting on you and how much went by. No summary of it. */
export function CatchUp({ threadId, since }: { threadId: string; since: string | null | undefined }) {
  const c = useColors();
  const [off, setOff] = useState(false);
  const q = useQuery({ queryKey: ["catchup", threadId, since], queryFn: () => api.threadCatchup(threadId, since!), enabled: !!since, staleTime: Infinity });
  const d = q.data;
  if (off || !d || d.messages < 15) return null;
  const line = d.asks ? `${d.asks} ask${d.asks === 1 ? "" : "s"} waiting on you · ${d.messages} other messages` : `${d.messages} messages since you were here · nothing waiting on you`;
  return (
    <Row gap={8} style={{ marginHorizontal: 10, marginTop: 8, paddingLeft: 12, paddingRight: 6, minHeight: 38, borderRadius: rad.md, backgroundColor: c.soft }}>
      <Icon name="eye" size={14} color={c.muted2} />
      <T size={13} weight="bold" color={c.muted2} style={{ flex: 1 }} lines={2}>{line}</T>
      <Pressable accessibilityLabel="Dismiss" hitSlop={8} onPress={() => setOff(true)} style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={11} color={c.muted2} stroke={2.6} /></Pressable>
    </Row>
  );
}
