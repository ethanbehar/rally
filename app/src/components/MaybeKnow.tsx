// People you may know: friends of your friends first, named by the friend you're closest to. It lives where your
// friends and chats are (the social tab). Someone new (a new mutual friend, someone who just joined your club) goes
// first with a "new" tag; closing it hides it until there's someone new. It isn't there when there's nobody to suggest. The full list (and anyone at school) is on the friends screen.
import { router } from "expo-router";
import { useEffect, useState } from "react";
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
  // what you've already been shown (a person and the reason): someone, or a reason, you haven't seen is "new" and goes
  // first. closing the strip hides it until there's someone new, not for good
  const [seen] = useState<Record<string, number>>(() => load("rally.maybeSeen"));
  const [closed, setClosed] = useState<Record<string, number>>(() => load("rally.maybeClosed"));
  const keyOf = (u: any) => `${u.id}|${u.why ?? ""}`;
  const pool = ((sugg.data ?? []) as any[]).filter((u) => u.mutual > 0 || u.joined);
  const canKeep = typeof localStorage !== "undefined";   // the phone apps have nowhere to remember it yet: no "new" tags there
  const isNew = (u: any) => canKeep && !seen[keyOf(u)];
  const maybe = [...pool.filter(isNew), ...pool.filter((u) => !isNew(u))].slice(0, 8);
  useEffect(() => {
    if (!maybe.length) return;
    const next = { ...load("rally.maybeSeen") }; let changed = false;
    for (const u of maybe) if (!next[keyOf(u)]) { next[keyOf(u)] = Date.now(); changed = true; }
    if (changed) save("rally.maybeSeen", next);
  }, [maybe.map(keyOf).join(",")]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!maybe.length || maybe.every((u) => closed[keyOf(u)])) return null;
  return (
    <View style={{ gap: 8, paddingVertical: 6 }}>
      <Row style={{ paddingHorizontal: 2 }}>
        <T size={13} weight="black" style={{ flex: 1 }}>people you may know</T>
        <Pressable hitSlop={8} onPress={() => router.push("/friends")}><T size={12.5} weight="bold" color={c.muted2}>see all  </T></Pressable>
        <Pressable accessibilityLabel="Hide suggestions" hitSlop={10} onPress={() => { const n = { ...closed }; maybe.forEach((u) => { n[keyOf(u)] = Date.now(); }); setClosed(n); save("rally.maybeClosed", n); }}><Icon name="close" size={13} color={c.muted2} /></Pressable>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -pad }} contentContainerStyle={{ paddingHorizontal: pad, gap: 8 }}>
        {maybe.map((u: any) => (
          <Pressable key={u.id} onPress={() => router.push(`/u/${u.id}`)} style={({ pressed }) => ({ width: 120, padding: 10, gap: 5, alignItems: "center", borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={48} />
            {isNew(u) ? <View style={{ position: "absolute", top: 6, right: 6, paddingHorizontal: 6, height: 17, borderRadius: 9, justifyContent: "center", backgroundColor: c.pink }}><T size={10} weight="black" color={c.pinkInk}>new</T></View> : null}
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

function load(k: string): Record<string, number> { try { return JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem(k)) || "{}"); } catch { return {}; } }
function save(k: string, v: Record<string, number>) {
  // keep the last 300, so it never grows forever
  const keep = Object.fromEntries(Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 300));
  try { localStorage.setItem(k, JSON.stringify(keep)); } catch { /* fine */ }
}
