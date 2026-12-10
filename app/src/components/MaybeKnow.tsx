// People you may know: friends of your friends first, named by the friend you're closest to. It lives where your
// friends and chats are (the social tab), goes away for good once you close it, and isn't there at all when there's
// nobody to suggest. The full list (and anyone at school) is on the friends screen.
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "./Icon";
import { Avatar, Row, T, useToast } from "./ui";
import { useSuggestions } from "@/hooks/data";
import { shortName } from "@/lib/names";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";


export function MaybeKnow({ pad = 16 }: { pad?: number }) {
  const c = useColors();
  const toast = useToast();
  const sugg = useSuggestions();
  const [asked, setAsked] = useState<Record<string, boolean>>({});
  const [off, setOff] = useState(() => { try { return typeof localStorage !== "undefined" && localStorage.getItem("rally.maybeOff") === "1"; } catch { return false; } });
  const maybe = ((sugg.data ?? []) as any[]).filter((u) => u.mutual > 0).slice(0, 8);
  if (!maybe.length || off) return null;
  return (
    <View style={{ gap: 8, paddingVertical: 6 }}>
      <Row style={{ paddingHorizontal: 2 }}>
        <T size={13} weight="black" style={{ flex: 1 }}>people you may know</T>
        <Pressable hitSlop={8} onPress={() => router.push("/friends")}><T size={12.5} weight="bold" color={c.muted2}>see all  </T></Pressable>
        <Pressable accessibilityLabel="Hide suggestions" hitSlop={10} onPress={() => { setOff(true); try { localStorage.setItem("rally.maybeOff", "1"); } catch { /* fine */ } }}><Icon name="close" size={13} color={c.muted2} /></Pressable>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -pad }} contentContainerStyle={{ paddingHorizontal: pad, gap: 8 }}>
        {maybe.map((u: any) => (
          <Pressable key={u.id} onPress={() => router.push(`/u/${u.id}`)} style={({ pressed }) => ({ width: 120, padding: 10, gap: 5, alignItems: "center", borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={48} />
            <T size={13.5} weight="bold" asis lines={1}>{shortName(u.full_name)}</T>
            <T size={11} color={c.muted2} asis lines={2} center style={{ minHeight: 28 }}>{u.why ?? u.major ?? (u.class_year ? `class of '${String(u.class_year).slice(2)}` : "at your school")}</T>
            <Pressable accessibilityLabel={`Add ${u.full_name}`} disabled={!!asked[u.id]} onPress={async () => { setAsked((a) => ({ ...a, [u.id]: true })); try { await api.requestFriend(u.id); toast("request sent"); } catch (e) { setAsked((a) => ({ ...a, [u.id]: false })); toast(friendlyError(e)); } }}
              style={{ alignSelf: "stretch", height: 30, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: asked[u.id] ? c.soft : c.ink }}>
              <T size={12.5} weight="bold" color={asked[u.id] ? c.muted : c.bg}>{asked[u.id] ? "requested" : "add"}</T>
            </Pressable>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
