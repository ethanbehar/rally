import { PhotoHero } from "@/components/PhotoHero";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Button, Empty, Field, Loading, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

/** Campus guide: visitors and admitted students ask, you answer. Answers show on the school's public page. */
export default function Guide() {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["guestQuestions"], queryFn: api.guestQuestions });
  const [tab, setTab] = useState<"open" | "answered">("open");
  const [pick, setPick] = useState<any | null>(null);
  const [reply, setReply] = useState("");
  const rows = (q.data ?? []).filter((r) => (tab === "open" ? !r.answer : !!r.answer));
  return (
    <Screen hero={<PhotoHero photo="river.jpg" title="campus guide" />}>
      <T size={14} color={c.muted2}>answer visitors' questions. shows your first name.</T>
      <Segmented look="tabs" options={[["open", "waiting"], ["answered", "answered"]]} value={tab} onChange={(v) => setTab(v as "open" | "answered")} />
      {q.isLoading ? <Loading /> : !rows.length ? <Empty title={tab === "open" ? "no questions waiting" : "nothing answered yet"} sub={tab === "open" ? "new ones show up here" : undefined} /> : rows.map((r) => (
        <View key={r.id} style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 8 }}>
          <T size={11.5} weight="bold" color={c.faint} asis>{r.asker_name ?? "a visitor"} · {ago(r.created_at)} ago</T>
          <T size={16} weight="bold" asis>{r.body}</T>
          {r.answer ? (
            <View style={{ padding: 11, borderRadius: rad.md, borderTopLeftRadius: 5, backgroundColor: c.soft }}><T size={11.5} weight="black" color={c.muted2} asis>{r.answerer?.full_name?.split(" ")[0] ?? "a student"} answered</T><T size={14.5} asis>{r.answer}</T></View>
          ) : (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button small label="answer" style={{ flex: 1 }} onPress={() => { setReply(""); setPick(r); }} />
              <Pressable accessibilityLabel="Hide this question" onPress={() => Alert.alert("hide this question?", "it disappears for everyone", [{ text: "cancel", style: "cancel" }, { text: "hide", style: "destructive", onPress: async () => { try { await api.hideGuest(r.id); q.refetch(); toast("hidden"); } catch (e) { toast(friendlyError(e)); } } }])} style={{ height: 38, paddingHorizontal: 14, borderRadius: rad.md, borderWidth: 1, borderColor: c.line, justifyContent: "center" }}><T size={13} weight="bold" color={c.muted2}>hide</T></Pressable>
            </View>
          )}
        </View>
      ))}
      <Sheet open={!!pick} onClose={() => setPick(null)} title="your answer" sub={pick?.body}>
        <Field value={reply} onChangeText={setReply} placeholder="what would you tell a friend?" maxLength={600} multiline />
        <Button label="post answer" disabled={reply.trim().length < 2} onPress={async () => { try { await api.answerGuest(pick.id, reply); setPick(null); q.refetch(); toast("answered · it's on the public page now"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
    </Screen>
  );
}
