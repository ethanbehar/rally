// Someone's answer to the daily drop, as an index card (Dec 22): tap a face on the drop and you get their name, what
// they answered and a way to message them, instead of jumping to their whole profile. The name and picture open that.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Avatar, Button, Sheet, T, useToast } from "./ui";

export type DropCardOf = { user: { id: string; full_name: string; avatar_path: string | null }; body: string; /** the day's question */ prompt?: string | null; /** how to show the answer ("7 / 10") */ shown?: string };
let open_: ((c: DropCardOf) => void) | null = null;
/** Show the card. Falls back to the profile if the host isn't on screen. */
/** today's question, set by whichever screen is showing the drop */
export const dropPrompt = { now: "" };
export function showDropCard(card: DropCardOf) { card = { ...card, prompt: card.prompt ?? (dropPrompt.now || null) }; if (open_) open_(card); else router.push(`/u/${card.user.id}`); }

const INK = "#3B2F2A", RULE = "rgba(96,140,190,0.28)";
export function DropCardHost() {
  const c = useColors();
  const toast = useToast();
  const [card, setCard] = useState<DropCardOf | null>(null);
  const [last, setLast] = useState<DropCardOf | null>(null);
  useEffect(() => { open_ = (x) => { setLast(x); setCard(x); }; return () => { open_ = null; }; }, []);
  const k = card ?? last;
  const close = () => setCard(null);
  const profile = () => { if (!k) return; close(); router.push(`/u/${k.user.id}`); };
  const answer = k ? (k.shown ?? k.body) : "";
  return (
    <Sheet open={!!card} onClose={close}>
      {k ? (
        <View style={{ gap: 14 }}>
          <View style={{ borderRadius: 6, backgroundColor: "#FFFDF6", overflow: "hidden", transform: [{ rotate: "-0.6deg" }], shadowColor: "#3A2A1C", shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, borderWidth: 1, borderColor: "rgba(120,95,75,0.16)" }}>
            <Pressable accessibilityRole="link" accessibilityLabel={`${k.user.full_name}. Open profile`} onPress={profile} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, opacity: pressed ? 0.7 : 1 })}>
              <Avatar name={k.user.full_name} path={k.user.avatar_path} id={k.user.id} size={40} />
              <T size={19} weight="display" color={INK} asis lines={1} style={{ flex: 1 }}>{k.user.full_name}</T>
            </Pressable>
            {/* the red rule under the heading, then ruled lines, like a real index card */}
            <View style={{ height: 1.5, backgroundColor: "rgba(214,90,90,0.55)" }} />
            <View style={{ paddingHorizontal: 16, paddingBottom: 18 }}>
              {k.prompt ? <View style={{ minHeight: 34, justifyContent: "flex-end", paddingBottom: 5, borderBottomWidth: 1, borderBottomColor: RULE }}><T size={12.5} weight="bold" color="rgba(59,47,42,0.6)" asis lines={2}>{k.prompt}</T></View> : null}
              <View style={{ minHeight: 68, justifyContent: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: RULE }}>
                <T size={answer.length > 60 ? 17 : 23} weight="display" color={INK} asis style={{ lineHeight: answer.length > 60 ? 23 : 29 }}>{answer}</T>
              </View>
              <View style={{ height: 26, borderBottomWidth: 1, borderBottomColor: RULE }} />
            </View>
          </View>
          <Button icon="dm" label={`message ${k.user.full_name.split(" ")[0].toLowerCase()}`} onPress={async () => { try { const th = await api.startDm(k.user.id); close(); router.push(`/chat/${th}`); } catch (e) { toast(friendlyError(e)); } }} />
          <T size={13} weight="bold" color={c.muted2} center onPress={profile}>see their profile</T>
        </View>
      ) : null}
    </Sheet>
  );
}
