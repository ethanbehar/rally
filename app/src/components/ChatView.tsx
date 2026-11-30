import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FlatList, KeyboardAvoidingView, Platform, TextInput, View } from "react-native";
import { useMessages } from "@/hooks/data";
import * as api from "@/lib/api";
import { clock } from "@/lib/format";
import { friendlyError, signedUrl, uploadImage } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, IconButton, Row, T, useToast } from "./ui";

type Person = { id: string; full_name: string; avatar_path: string | null };

function PhotoMsg({ path, caption }: { path: string; caption?: string }) {
  const c = useColors();
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => { signedUrl(path).then(setUri); }, [path]);
  return (
    <View style={{ gap: 4 }}>
      <View style={{ width: 220, height: 160, borderRadius: 14, overflow: "hidden", backgroundColor: c.soft, borderWidth: 1, borderColor: c.div }}>
        {uri ? <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" /> : null}
      </View>
      {caption ? <T size={11} weight="bold" color={c.faint}>{caption}</T> : null}
    </View>
  );
}

/** Chat in the regular Rally style: avatar + name + plain text rows, grouped by sender.
 *  System messages (task steps, payments) are centered lines with a small icon. */
export function ChatView({ threadId, people, top, bottom, placeholder, canPhoto = true }: { threadId: string; people: Person[]; top?: ReactNode; bottom?: ReactNode; placeholder: string; canPhoto?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const msgs = useMessages(threadId);
  const [draft, setDraft] = useState("");
  const list = useRef<FlatList>(null);
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);

  const rows = useMemo(() => {
    let prev: string | null = null;
    return (msgs.data ?? []).map((m) => {
      if (m.kind === "system") { prev = null; return { m, first: false }; }
      const first = prev !== m.sender_id;
      prev = m.sender_id;
      return { m, first };
    });
  }, [msgs.data]);

  useEffect(() => { setTimeout(() => list.current?.scrollToEnd({ animated: true }), 60); }, [rows.length]);

  const send = async () => {
    const b = draft.trim();
    if (!b) return;
    setDraft("");
    try { await api.sendMessage(threadId, b); } catch (e) { toast(friendlyError(e)); setDraft(b); }
  };
  const photo = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (r.canceled) return;
    try { const path = await uploadImage("chat", r.assets[0].uri, threadId); await api.sendMessage(threadId, "", path); } catch (e) { toast(friendlyError(e)); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={8}>
      {top}
      <FlatList
        ref={list}
        data={rows}
        keyExtractor={(r) => r.m.id}
        contentContainerStyle={{ padding: 14, gap: 2 }}
        ListHeaderComponent={<T size={11.5} weight="black" color={c.faint} center style={{ paddingVertical: 4 }}>today</T>}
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
          return (
            <Row gap={12} style={{ alignItems: "flex-start", marginTop: first ? 10 : 2 }}>
              {first ? <Avatar name={who.full_name} path={who.avatar_path} size={38} /> : <View style={{ width: 38 }} />}
              <View style={{ flex: 1, gap: 2 }}>
                {first ? <Row gap={8} style={{ alignItems: "baseline" }}><T size={15} weight="bold" asis>{who.full_name}</T><T size={11} color={c.faint}>{clock(new Date(m.created_at))}</T></Row> : null}
                {m.kind === "photo" && m.image_path ? <PhotoMsg path={m.image_path} caption={(m.meta as any)?.proof ? "proof photo" : undefined} /> : null}
                {m.body ? <T size={15} asis>{m.body}</T> : null}
              </View>
            </Row>
          );
        }}
      />
      <View style={{ paddingHorizontal: 10, paddingTop: 8, paddingBottom: 26, gap: 8, borderTopWidth: 1, borderTopColor: c.div, backgroundColor: c.bg }}>
        {bottom}
        <Row gap={2} style={{ minHeight: 52, padding: 4, borderRadius: 14, backgroundColor: c.soft, borderWidth: 1, borderColor: c.div, alignItems: "flex-end" }}>
          {canPhoto ? <IconButton name="plus" label="Add a photo" onPress={photo} size={20} /> : null}
          <TextInput value={draft} onChangeText={setDraft} placeholder={placeholder} placeholderTextColor={c.faint} multiline style={{ flex: 1, minHeight: 42, maxHeight: 120, paddingHorizontal: 6, paddingTop: 11, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
          <IconButton name="send" label="Send message" onPress={send} size={18} bg={draft.trim() ? c.blue : "transparent"} />
        </Row>
      </View>
    </KeyboardAvoidingView>
  );
}
