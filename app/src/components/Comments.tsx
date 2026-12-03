import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { useComments } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago, firstName } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, IconButton, Row, T, useToast } from "./ui";

export function Comments({ type, id, quick }: { type: "event" | "post" | "task" | "pin"; id: string; quick?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const list = useComments(type, id);
  const all = (list.data ?? []) as any[];
  const ids = all.map((m) => m.id);
  const likes = useQuery({ queryKey: ["commentLikes", type, id, ids.length], queryFn: () => api.commentLikes(ids), enabled: ids.length > 0 });
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<any | null>(null);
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
      <Row key={m.id} style={{ alignItems: "flex-start" }}>
        <Avatar name={m.author?.full_name ?? "?"} path={m.author?.avatar_path} size={small ? 24 : 32} />
        <View style={{ flex: 1, gap: 2 }}>
          <Row gap={8} style={{ alignItems: "baseline" }}><T size={small ? 13 : 14} weight="bold" asis>{m.author?.full_name}</T><T size={11} color={c.faint}>{ago(m.created_at)}</T></Row>
          <T size={small ? 14 : 14.5} asis>{m.body}</T>
          <Pressable accessibilityLabel="Reply" hitSlop={8} onPress={() => setReplyTo(m.parent_id ? all.find((x) => x.id === m.parent_id) ?? m : m)} style={{ alignSelf: "flex-start", paddingVertical: 3 }}><T size={12} weight="bold" color={c.muted2}>reply</T></Pressable>
        </View>
        <Pressable accessibilityLabel="Like comment" accessibilityState={{ selected: l.mine }} hitSlop={10} onPress={() => like(m)} style={{ alignItems: "center", minWidth: 28, paddingTop: 4, gap: 1 }}>
          <Icon name="heart" size={15} color={l.mine ? c.rose : c.muted} fill={l.mine ? c.rose : "none"} />
          {l.count ? <T size={10.5} weight="bold" color={l.mine ? c.roseInk : c.muted}>{l.count}</T> : null}
        </Pressable>
      </Row>
    );
  };
  const tops = all.filter((m) => !m.parent_id);
  return (
    <View style={{ gap: 12 }}>
      {quick ? null : <T size={13} weight="black" color={c.muted2}>comments{all.length ? ` · ${all.length}` : ""}</T>}
      {tops.map((m) => (
        <View key={m.id} style={{ gap: 10 }}>
          {one(m)}
          {all.filter((r) => r.parent_id === m.id).map((r) => <View key={r.id} style={{ paddingLeft: 42 }}>{one(r, true)}</View>)}
        </View>
      ))}
      {!all.length ? <T size={13.5} color={c.muted2} center={quick} style={quick ? { paddingVertical: 24 } : undefined}>{quick ? "no comments yet. say something nice" : "no comments yet"}</T> : null}
      {replyTo ? (
        <Row gap={8} style={{ paddingHorizontal: 4 }}>
          <T size={12.5} color={c.muted2} asis style={{ flex: 1 }}>replying to {firstName(replyTo.author?.full_name)}</T>
          <Pressable accessibilityLabel="Cancel reply" hitSlop={10} onPress={() => setReplyTo(null)}><Icon name="close" size={14} color={c.muted2} /></Pressable>
        </Row>
      ) : null}
      {quick ? (
        <Row style={{ justifyContent: "space-between", paddingHorizontal: 6 }}>
          {["❤️", "🙌", "🔥", "👏", "😂", "😍", "😮"].map((e) => <Pressable key={e} accessibilityLabel={`Add ${e}`} hitSlop={6} onPress={() => setDraft((d) => d + e)}><T size={24}>{e}</T></Pressable>)}
        </Row>
      ) : null}
      <Row gap={4} style={{ minHeight: 50, padding: 4, borderRadius: 14, backgroundColor: c.soft, borderWidth: 1, borderColor: c.div }}>
        <TextInput value={draft} onChangeText={setDraft} placeholder={replyTo ? "write a reply" : "add a comment"} placeholderTextColor={c.ph} style={{ flex: 1, minHeight: 42, paddingHorizontal: 10, fontSize: 16, color: c.ink, fontFamily: fonts.body }} onSubmitEditing={send} returnKeyType="send" />
        <IconButton name="send" label="Send" onPress={send} size={18} bg={draft.trim() ? c.blue : "transparent"} />
      </Row>
    </View>
  );
}
