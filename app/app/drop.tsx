import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Loading, Screen, T, useToast } from "@/components/ui";
import { useDailyDrop } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";

/** Today's question, everyone's answers once you've given yours, and the week behind it. */
export default function Drop() {
  const c = useColors();
  const toast = useToast();
  const drop = useDailyDrop();
  const week = useQuery({ queryKey: ["dropWeek"], queryFn: api.dropWeek });
  const [text, setText] = useState("");
  const d = drop.data;
  return (
    <Screen title="daily drop">
      {!d ? <Loading /> : (
        <View style={{ padding: 18, borderRadius: 22, backgroundColor: c.lav, gap: 12 }}>
          <T size={11.5} weight="black" color={c.muted2} style={{ letterSpacing: 1 }}>today</T>
          <T size={24} weight="display" asis style={{ lineHeight: 29 }}>{d.prompt}</T>
          {d.mine ? (
            <View style={{ padding: 12, borderRadius: 14, backgroundColor: c.card }}><T size={11.5} weight="black" color={c.muted2}>you said</T><T size={15} asis>{d.mine}</T></View>
          ) : (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: c.card, justifyContent: "center", paddingHorizontal: 12 }}>
                <TextInput value={text} onChangeText={setText} placeholder="answer to see your friends'" placeholderTextColor={c.ph} maxLength={200} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
              </View>
              <Pressable accessibilityLabel="Post your answer" disabled={!text.trim()} onPress={async () => { try { await api.answerDrop(text.trim()); setText(""); drop.refetch(); } catch (e) { toast(friendlyError(e)); } }} style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: text.trim() ? c.ink : c.card, alignItems: "center", justifyContent: "center" }}><Icon name="send" size={18} color={text.trim() ? c.bg : c.muted} /></Pressable>
            </View>
          )}
        </View>
      )}
      {d?.mine ? (
        <View style={{ gap: 10 }}>
          <T size={13} weight="bold" color={c.muted2}>friends · {d.friends.length}</T>
          {d.friends.filter((f) => f.user).map((f) => (
            <Pressable key={f.user_id} onPress={() => router.push(`/u/${f.user_id}`)} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
              <Avatar name={f.user.full_name} path={f.user.avatar_path} id={f.user.id} size={36} />
              <View style={{ flex: 1, padding: 11, borderRadius: 14, borderTopLeftRadius: 5, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}><T size={13} weight="bold" asis>{f.user.full_name}</T><T size={14.5} asis>{f.body}</T></View>
            </Pressable>
          ))}
          {!d.friends.length ? <T size={14} color={c.muted2}>you're first today · answers show up here as friends post</T> : null}
        </View>
      ) : d ? <T size={13.5} color={c.muted2}>answers stay hidden until you post yours</T> : null}
      <T size={13} weight="bold" color={c.muted2} style={{ marginTop: 6 }}>this week</T>
      {(week.data ?? []).map((w) => (
        <View key={w.day} style={{ padding: 12, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 3 }}>
          <T size={11.5} weight="bold" color={c.faint}>{new Date(w.date).toLocaleDateString("en", { weekday: "long" }).toLowerCase()}{w.others ? ` · ${w.others} friend${w.others > 1 ? "s" : ""} answered` : ""}</T>
          <T size={15} weight="bold" asis>{w.prompt}</T>
          <T size={14} color={w.mine ? c.ink : c.muted2} asis>{w.mine ?? "you skipped this one"}</T>
        </View>
      ))}
    </Screen>
  );
}
