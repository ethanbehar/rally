import { useQuery, useQueryClient } from "@tanstack/react-query";
import { polished } from "@/lib/frost";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useComments, useMe } from "@/hooks/data";
import { FlagSheet, type FlagTarget } from "./FlagSheet";
import * as api from "@/lib/api";
import { ago, firstName } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, Row, T, useToast, Left } from "./ui";

/** With `children` it hands back the list and the box separately, so a sheet can scroll one and pin the other. */
export function Comments({ type, id, quick, children }: { type: "event" | "post" | "task" | "pin"; id: string; quick?: boolean; children?: (parts: { list: React.ReactNode; box: React.ReactNode; count: number }) => React.ReactNode }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const list = useComments(type, id);
  const all = (list.data ?? []) as any[];
  const ids = all.map((m) => m.id);
  const likes = useQuery({ queryKey: ["commentLikes", type, id, ids.length], queryFn: () => api.commentLikes(ids), enabled: ids.length > 0 });
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<any | null>(null);
  const [flag, setFlag] = useState<FlagTarget>(null);
  const me = useMe();
  const send = async () => {
    const b = draft.trim();
    if (!b) return;
    const parent = replyTo?.id;
    setDraft(""); setReplyTo(null);
    try { await api.addComment(type, id, b, parent); list.refetch(); } catch (e) { toast(friendlyError(e)); setDraft(b); }
  };
  const like = async (m: any) => {
    const key = ["commentLikes", type, id, ids.length];
    const cur = likes.data?.[m.id] ?? { count: 0, mine: false };
    qc.setQueryData(key, { ...(likes.data ?? {}), [m.id]: { count: cur.count + (cur.mine ? -1 : 1), mine: !cur.mine } });
    try { await api.likeComment(m.id, !cur.mine); } catch (e) { likes.refetch(); toast(friendlyError(e)); }
  };
  const one = (m: any, small?: boolean) => {
    const l = likes.data?.[m.id] ?? { count: 0, mine: false };
    return (
      <Pressable key={m.id} delayLongPress={320} onLongPress={() => (m.author_id === me.data?.id ? null : setFlag({ type: "comment", id: m.id, userId: m.author_id, name: m.author?.full_name }))} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        <Avatar name={m.author?.full_name ?? "?"} path={m.author?.avatar_path} id={m.author?.id} size={small ? 24 : 32} />
        <View style={{ flex: 1, gap: 2 }}>
          <Row gap={8} style={{ alignItems: "baseline" }}><T size={small ? 13 : 14} weight="bold" asis>{m.author?.full_name}</T><T size={11} color={c.faint}>{ago(m.created_at)}</T></Row>
          <T size={small ? 14 : 14.5} asis>{m.body}</T>
          <Pressable accessibilityLabel="Reply" hitSlop={8} onPress={() => setReplyTo(m.parent_id ? all.find((x) => x.id === m.parent_id) ?? m : m)} style={{ alignSelf: "flex-start", paddingVertical: 3 }}><T size={12} weight="bold" color={c.muted2}>reply</T></Pressable>
        </View>
        <Pressable accessibilityLabel="Like comment" accessibilityState={{ selected: l.mine }} hitSlop={10} onPress={() => like(m)} style={{ alignItems: "center", minWidth: 28, paddingTop: 4, gap: 1 }}>
          <Icon name="heart" size={15} color={l.mine ? c.rose : c.muted} fill={l.mine ? c.rose : "none"} />
          {l.count ? <T size={10.5} weight="bold" color={l.mine ? c.roseInk : c.muted}>{l.count}</T> : null}
        </Pressable>
        {m.author_id === me.data?.id ? null : <Pressable accessibilityLabel="Report or block" hitSlop={8} onPress={() => setFlag({ type: "comment", id: m.id, userId: m.author_id, name: m.author?.full_name })} style={{ paddingTop: 5, paddingLeft: 2 }}><Icon name="more" size={15} color={c.muted} /></Pressable>}
      </Pressable>
    );
  };
  const tops = all.filter((m) => !m.parent_id);
  const listEl = (
    <View style={{ gap: 14 }}>
      {quick ? null : <T size={13} weight="black" color={c.muted2}>comments{all.length ? ` · ${all.length}` : ""}</T>}
      {tops.map((m) => (
        <View key={m.id} style={{ gap: 10 }}>
          {one(m)}
          {all.filter((r) => r.parent_id === m.id).map((r) => <View key={r.id} style={{ paddingLeft: 42 }}>{one(r, true)}</View>)}
        </View>
      ))}
      <FlagSheet target={flag} onClose={() => setFlag(null)} extra={flag ? [{ label: "reply", icon: "reply", onPress: () => { const m = all.find((x) => x.id === flag.id); if (m) setReplyTo(m.parent_id ? all.find((x) => x.id === m.parent_id) ?? m : m); } }] : []} />
      {!all.length ? <T size={13.5} color={c.muted2} center={quick} style={quick ? { paddingVertical: 24 } : undefined}>{quick ? "no comments yet. say something nice" : "no comments yet"}</T> : null}
    </View>
  );
  const boxEl = (
    <View style={{ gap: 8 }}>
      {replyTo ? (
        <Row gap={8} style={{ paddingHorizontal: 4 }}>
          <T size={12.5} color={c.muted2} asis style={{ flex: 1 }}>replying to {firstName(replyTo.author?.full_name)}</T>
          <Pressable accessibilityLabel="Cancel reply" hitSlop={10} onPress={() => setReplyTo(null)}><Icon name="close" size={14} color={c.muted2} /></Pressable>
        </Row>
      ) : null}
      {quick ? (
        <Row style={{ justifyContent: "space-between" }}>
          {["❤️", "🙌", "🔥", "👏", "😂", "😍", "😮"].map((e) => <Pressable key={e} accessibilityLabel={`Add ${e}`} hitSlop={4} onPress={() => setDraft((d) => d + e)} style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", ...(pressed ? { backgroundColor: c.press } : polished(c)) })}><T size={20}>{e}</T></Pressable>)}
        </Row>
      ) : null}
      <Left value={draft} max={1000} style={{ marginRight: 12, marginBottom: 2 }} />
      {/* the same box as a chat's: soft pill, text, and the round dark arrow once there's something to send */}
      <Row gap={2} style={{ minHeight: 52, paddingVertical: 4, paddingLeft: 12, paddingRight: 7, borderRadius: 24, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, shadowColor: fx.shadow, shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 3 }, alignItems: "center" }}>
        <TextInput maxFontSizeMultiplier={1.3} value={draft} onChangeText={setDraft} maxLength={1000} placeholder={replyTo ? "write a reply" : "add a comment"} placeholderTextColor={c.ph} multiline numberOfLines={1} style={{ flex: 1, minHeight: 42, maxHeight: 120, paddingHorizontal: 6, paddingTop: 10, paddingBottom: 10, lineHeight: 22, fontSize: 16, color: c.ink, fontFamily: fonts.body, textAlignVertical: "center" } as object} />
        <Pressable accessibilityLabel="Send comment" hitSlop={8} onPress={send} style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: draft.trim() ? c.ink : c.soft }}><View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="back" size={16} color={draft.trim() ? c.bg : c.muted} stroke={2.4} /></View></Pressable>
      </Row>
    </View>
  );
  if (children) return <>{children({ list: listEl, box: boxEl, count: all.length })}</>;
  return <View style={{ gap: 12 }}>{listEl}{boxEl}</View>;
}
