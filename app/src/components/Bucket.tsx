import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { TOWN, TOWN_INK } from "@/components/Local";
import { Row, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toLowerCase();

/** Things you want to do while you're here, and the ones you've done. Add your own, or take an idea from a place. */
export function BucketList() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["bucket"], queryFn: api.bucket });
  const ideas = useQuery({ queryKey: ["bucketIdeas"], queryFn: api.bucketIdeas });
  const [text, setText] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["bucket"] }); qc.invalidateQueries({ queryKey: ["bucketIdeas"] }); };
  const add = async (label: string, place?: string | null) => { if (label.trim().length < 2) return; try { await api.addBucket(label, place); setText(""); refresh(); } catch (e) { toast(friendlyError(e)); } };
  const todo = (list.data ?? []).filter((b) => !b.done_at), done = (list.data ?? []).filter((b) => b.done_at);
  const row = (b: api.BucketItem) => (
    <View key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingHorizontal: 12, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!b.done_at }} accessibilityLabel={b.label} onPress={async () => { try { await api.tickBucket(b.id, !b.done_at); refresh(); if (!b.done_at) toast("crossed off"); } catch (e) { toast(friendlyError(e)); } }}
        style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: b.done_at ? TOWN : c.line, backgroundColor: b.done_at ? TOWN : "transparent", alignItems: "center", justifyContent: "center" }}>
        {b.done_at ? <Icon name="check" size={13} color="#fffdf6" stroke={3} /> : null}
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight="bold" asis lines={2} style={b.done_at ? { textDecorationLine: "line-through", opacity: 0.6 } : undefined}>{b.label}</T>
        {b.done_at ? <T size={12} color={c.muted2}>done {day(b.done_at)}</T> : null}
      </View>
      <Pressable accessibilityLabel="Remove" hitSlop={8} onPress={async () => { try { await api.dropBucket(b.id); refresh(); } catch (e) { toast(friendlyError(e)); } }}><Icon name="close" size={12} color={c.muted} stroke={2.6} /></Pressable>
    </View>
  );
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingLeft: 14, paddingRight: 6, borderRadius: 14, backgroundColor: c.card, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line }}>
        <Icon name="plus" size={16} color={c.muted2} />
        <TextInput accessibilityLabel="Add to your bucket list" value={text} onChangeText={(v) => setText(v.slice(0, 60))} onSubmitEditing={() => add(text)} placeholder="add your own · e.g. go skydiving" placeholderTextColor={c.ph} returnKeyType="done"
          style={{ flex: 1, minHeight: 44, fontSize: 16, fontFamily: fonts.bodySemi, color: c.ink }} />
        {text.trim().length > 1 ? <Pressable onPress={() => add(text)} style={{ height: 36, paddingHorizontal: 14, borderRadius: 10, backgroundColor: c.ink, justifyContent: "center" }}><T size={13} weight="bold" color={c.bg}>add</T></Pressable> : null}
      </View>
      {todo.map(row)}
      {!todo.length && !done.length ? <T size={13.5} color={c.muted2} style={{ paddingHorizontal: 4 }}>nothing on it yet · add your own or grab an idea below</T> : null}
      {ideas.data?.length ? (
        <View style={{ gap: 8, marginTop: 6 }}>
          <T size={15} weight="display">ideas from around here</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {ideas.data.map((i) => (
              <Pressable key={i.label} onPress={() => add(i.label, i.place_id)} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
                <T size={13} weight="bold" asis>{i.label}</T><T size={12} weight="bold" color={TOWN_INK}>+</T>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {done.length ? (
        <View style={{ gap: 8, marginTop: 6 }}>
          <T size={15} weight="display">done · {done.length}</T>
          {done.map(row)}
        </View>
      ) : null}
    </View>
  );
}

/** The bucket list on a profile: what they've done (and, on your own, what's next). Replaces recommendations. */
export function BucketCard({ userId, own, boxed }: { userId: string; own?: boolean; boxed?: boolean }) {
  const c = useColors();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: own ? ["bucket"] : ["bucketOf", userId], queryFn: () => (own ? api.bucket() : api.bucketOf(userId)) });
  const list = q.data ?? [];
  const done = list.filter((b) => b.done_at), todo = list.filter((b) => !b.done_at);
  if (!own && !done.length) return null;
  const shown = own ? [...todo.slice(0, 3), ...done.slice(0, 3)] : done.slice(0, 6);
  return (
    <View style={[{ gap: 8 }, boxed ? { padding: 14, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div } : null]}>
      <Row style={{ justifyContent: "space-between" }}>
        <T size={13} weight="black">{own ? "your list" : "crossed off"}{list.length ? ` · ${done.length} done` : ""}</T>
        {own ? <Pressable hitSlop={10} onPress={() => router.push("/list")}><T size={12} weight="bold" color={c.muted2}>{list.length ? "see all" : "start one"}</T></Pressable> : null}
      </Row>
      {shown.length ? shown.map((b) => (
        <Row key={b.id} gap={10} style={{ minHeight: 30 }}>
          <Pressable disabled={!own} accessibilityRole="checkbox" accessibilityState={{ checked: !!b.done_at }} accessibilityLabel={b.label}
            onPress={async () => { try { await api.tickBucket(b.id, !b.done_at); qc.invalidateQueries({ queryKey: ["bucket"] }); if (!b.done_at) toast("crossed off"); } catch (e) { toast(friendlyError(e)); } }}
            style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: b.done_at ? TOWN : c.line, backgroundColor: b.done_at ? TOWN : "transparent", alignItems: "center", justifyContent: "center" }}>
            {b.done_at ? <Icon name="check" size={11} color="#fffdf6" stroke={3} /> : null}
          </Pressable>
          <T size={14} weight="semi" asis lines={1} style={{ flex: 1 }}>{b.label}</T>
          {b.done_at ? <T size={11.5} color={TOWN_INK}>{day(b.done_at)}</T> : null}
        </Row>
      )) : <T size={13.5} color={c.muted2}>places and things you want to do while you're here. add some</T>}
    </View>
  );
}
