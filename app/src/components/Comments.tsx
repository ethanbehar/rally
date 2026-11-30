import { useState } from "react";
import { TextInput, View } from "react-native";
import { useComments } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, IconButton, Row, T, useToast } from "./ui";

export function Comments({ type, id }: { type: "event" | "post" | "task" | "pin"; id: string }) {
  const c = useColors();
  const toast = useToast();
  const list = useComments(type, id);
  const [draft, setDraft] = useState("");
  const send = async () => {
    const b = draft.trim();
    if (!b) return;
    setDraft("");
    try { await api.addComment(type, id, b); list.refetch(); } catch (e) { toast(friendlyError(e)); setDraft(b); }
  };
  return (
    <View style={{ gap: 12 }}>
      <T size={13} weight="black" color={c.muted2}>comments</T>
      {(list.data ?? []).map((m: any) => (
        <Row key={m.id} style={{ alignItems: "flex-start" }}>
          <Avatar name={m.author?.full_name ?? "?"} path={m.author?.avatar_path} size={32} />
          <View style={{ flex: 1 }}>
            <Row gap={8} style={{ alignItems: "baseline" }}><T size={14} weight="bold" asis>{m.author?.full_name}</T><T size={11} color={c.faint}>{ago(m.created_at)}</T></Row>
            <T size={14.5} asis>{m.body}</T>
          </View>
        </Row>
      ))}
      {!list.data?.length ? <T size={13.5} color={c.muted2}>no comments yet</T> : null}
      <Row gap={4} style={{ minHeight: 50, padding: 4, borderRadius: 14, backgroundColor: c.soft, borderWidth: 1, borderColor: c.div }}>
        <TextInput value={draft} onChangeText={setDraft} placeholder="add a comment" placeholderTextColor={c.faint} style={{ flex: 1, minHeight: 42, paddingHorizontal: 10, fontSize: 16, color: c.ink, fontFamily: fonts.body }} onSubmitEditing={send} returnKeyType="send" />
        <IconButton name="send" label="Send" onPress={send} size={18} bg={draft.trim() ? c.blue : "transparent"} />
      </Row>
    </View>
  );
}
