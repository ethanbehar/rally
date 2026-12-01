import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Empty, Loading, Row, Screen, T, useToast } from "@/components/ui";
import { useNotifications } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

// one tile per kind of thing, like the prototype's left column
function tileFor(kind: string, c: ReturnType<typeof useColors>): { icon: IconName; bg: string } {
  if (kind === "message") return { icon: "chat", bg: c.blue };
  if (kind.startsWith("friend")) return { icon: "addfriend", bg: c.pink };
  if (kind.startsWith("task")) return { icon: "dollar", bg: c.tan };
  if (kind === "booking") return { icon: "clock", bg: c.tan };
  if (kind === "comment") return { icon: "reply", bg: c.lav };
  if (kind === "event_update") return { icon: "megaphone", bg: c.pink };
  if (kind === "election") return { icon: "poll", bg: c.tan };
  if (kind === "rush" || kind === "bid") return { icon: "star", bg: c.lav };
  if (kind.startsWith("org")) return { icon: "people", bg: c.blue };
  return { icon: "bell", bg: c.soft };
}

export default function Notifications() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useNotifications();
  const reqs = useQuery({ queryKey: ["friendRequests"], queryFn: api.friendRequests });
  // opening the screen clears the badge, but what was new stays under "new" until you leave or tap mark read
  const fresh = useRef<Set<string> | null>(null);
  const [, bump] = useState(0);
  useEffect(() => {
    if (!q.data || fresh.current) return;
    fresh.current = new Set((q.data as any[]).filter((n) => !n.read_at).map((n) => n.id));
    bump(1);
    api.markNotificationsRead().then(() => qc.invalidateQueries({ queryKey: ["notifications"] })).catch(() => {});
  }, [q.data, qc]);
  const isNew = (n: any) => !!fresh.current?.has(n.id);
  const all = (q.data ?? []) as any[];
  const groups = [{ label: "new", rows: all.filter(isNew) }, { label: "earlier", rows: all.filter((n) => !isNew(n)) }].filter((g) => g.rows.length);
  const answer = async (id: string, yes: boolean) => {
    try { await (yes ? api.requestFriend(id) : api.removeFriend(id)); toast(yes ? "you're friends now" : "request removed"); reqs.refetch(); qc.invalidateQueries({ queryKey: ["friends"] }); } catch (e) { toast(friendlyError(e)); }
  };

  return (
    <Screen title="notifications" right={fresh.current?.size ? (
      <Pressable accessibilityLabel="Mark all read" hitSlop={10} onPress={() => { fresh.current = new Set(); bump((n) => n + 1); }} style={{ paddingHorizontal: 10 }}><T size={13} weight="bold" color={c.muted2}>mark read</T></Pressable>
    ) : undefined}>
      {((reqs.data ?? []) as any[]).map((r) => (
        <View key={r.requester_id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <Pressable onPress={() => router.push(`/u/${r.requester_id}`)}><Avatar name={r.requester?.full_name} path={r.requester?.avatar_path} size={44} /></Pressable>
          <View style={{ flex: 1 }}>
            <T size={14.5} weight="bold" asis lines={1}>{r.requester?.full_name}</T>
            <T size={12.5} color={c.muted2}>wants to be friends</T>
          </View>
          <Pressable accessibilityLabel="Decline" onPress={() => answer(r.requester_id, false)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: c.line, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}><T size={13} weight="bold" color={c.muted2}>not now</T></Pressable>
          <Pressable accessibilityLabel="Accept" onPress={() => answer(r.requester_id, true)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: c.ink, justifyContent: "center", opacity: pressed ? 0.8 : 1 })}><T size={13} weight="bold" color={c.bg}>accept</T></Pressable>
        </View>
      ))}
      {q.isLoading ? <Loading /> : !all.length && !reqs.data?.length ? <Empty title="nothing yet" sub="replies, friend requests and task updates land here" /> : groups.map((g) => (
        <View key={g.label} style={{ gap: 4 }}>
          <T size={13} weight="bold" color={c.roseInk} style={{ paddingHorizontal: 2, paddingBottom: 4 }}>{g.label}</T>
          {g.rows.map((n) => {
            const tile = tileFor(n.kind, c);
            const bubble = n.kind === "message" || n.kind === "comment" || n.kind === "event_update";
            return (
              <Pressable key={n.id} onPress={() => n.link && router.push(n.link)} style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 9, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: 14, backgroundColor: pressed ? c.press : "transparent" })}>
                <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: tile.bg, alignItems: "center", justifyContent: "center" }}><Icon name={tile.icon} size={19} color={c.ink} /></View>
                <View style={{ flex: 1, gap: 4 }}>
                  <T size={13.5} weight="bold" asis lines={2} style={{ lineHeight: 17 }}>{n.title}</T>
                  {n.body ? bubble ? (
                    <View style={{ alignSelf: "flex-start", maxWidth: "100%", paddingVertical: 9, paddingHorizontal: 12, borderRadius: 14, borderTopLeftRadius: 5, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}><T size={14} asis lines={2} style={{ lineHeight: 19 }}>{n.body}</T></View>
                  ) : <T size={14} asis lines={2} style={{ lineHeight: 19 }}>{n.body}</T> : null}
                </View>
                <View style={{ alignItems: "flex-end", gap: 7, paddingTop: 1, minWidth: 26 }}>
                  <T size={11.5} color={c.faint}>{ago(n.created_at)}</T>
                  {isNew(n) ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.rose }} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </Screen>
  );
}
