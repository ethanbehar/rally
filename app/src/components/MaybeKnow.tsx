import { openFriends } from "@/lib/friendsPop";
// People you may know: friends of your friends first, named by the friend you're closest to. It lives where your
// friends and chats are (the social tab). Someone new (a new mutual friend, someone who just joined your club) goes
// first with a "new" tag; closing it hides it until there's someone new. It isn't there when there's nobody to suggest. The full list (and anyone at school) is on the friends screen.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "./Icon";
import { Avatar, Row, T, useToast } from "./ui";
import { useFriends, useSuggestions } from "@/hooks/data";
import { shortName } from "@/lib/names";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { cardFill } from "@/lib/frost";
import { Tag } from "./Tag";


export function MaybeKnow(_: { pad?: number }) {
  const c = useColors();
  const toast = useToast();
  const sugg = useSuggestions();
  const friends = useFriends();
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
  // it only takes room above your chats when there's someone new (or you've barely any friends yet): the rest live on
  // the friends screen. and it's one slim row, like stories, so the chats still start near the top
  const few = (friends.data ?? []).length < 5;
  if (!maybe.length || maybe.every((u) => closed[keyOf(u)]) || (!few && !maybe.some(isNew))) return null;
  return (
    // one tidy card: a title line, then the faces you slide through
    <View style={{ marginHorizontal: 8, marginTop: 2, marginBottom: 8, paddingTop: 10, paddingBottom: 10, borderRadius: rad.lg, overflow: "hidden", ...cardFill(c) }}>
      <Row gap={8} style={{ paddingHorizontal: 12, marginBottom: 8 }}>
        <T size={13.5} weight="black" style={{ flex: 1 }}>people you may know</T>
        {maybe.some(isNew) ? <Tag tone="matters">{`${maybe.filter(isNew).length} new`}</Tag> : null}
        <Pressable hitSlop={8} onPress={() => openFriends()}><T size={12.5} weight="bold" color={c.denim}>see all</T></Pressable>
        <Pressable accessibilityLabel="Hide suggestions" hitSlop={10} onPress={() => { const n = { ...closed }; maybe.forEach((u) => { n[keyOf(u)] = Date.now(); }); setClosed(n); save("rally.maybeClosed", n); }}><Icon name="close" size={12} color={c.muted2} /></Pressable>
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 12 }}>
        {maybe.map((u: any) => (
          <View key={u.id} style={{ width: 58, alignItems: "center", gap: 3 }}>
            <Pressable accessibilityLabel={`${u.full_name}${u.why ? `, ${u.why}` : ""}`} onPress={() => router.push(`/u/${u.id}`)} style={{ borderRadius: 26, borderWidth: 2, borderColor: isNew(u) ? c.oxblood : "transparent", padding: 1.5 }}>
              <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={44} />
            </Pressable>
            <Pressable accessibilityLabel={asked[u.id] ? `Requested ${u.full_name}` : `Add ${u.full_name}`} disabled={!!asked[u.id]} hitSlop={6} onPress={async () => { setAsked((a) => ({ ...a, [u.id]: true })); try { await api.requestFriend(u.id); toast(`asked ${shortName(u.full_name)}`); } catch (e) { setAsked((a) => ({ ...a, [u.id]: false })); toast(friendlyError(e)); } }}
              style={{ position: "absolute", top: 32, right: 2, width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: asked[u.id] ? c.denim : c.ink, borderWidth: 2, borderColor: c.card }}>
              <Icon name={asked[u.id] ? "check" : "plus"} size={10} color={c.bg} stroke={3} />
            </Pressable>
            <T size={11.5} weight="bold" asis lines={1}>{u.full_name.split(" ")[0]}</T>
          </View>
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
