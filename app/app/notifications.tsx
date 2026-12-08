import { track } from "@/lib/track";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Empty, Loading, Logo, Row, Screen, T, useToast } from "@/components/ui";
import { LinearGradient } from "expo-linear-gradient";
import { useNotifications } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

// one tile per kind of thing, like the prototype's left column
function tileFor(kind: string, c: ReturnType<typeof useColors>): { icon: IconName; bg: string } {
  if (kind === "message") return { icon: "chat", bg: c.blue };
  if (kind === "plan") return { icon: "cal", bg: c.butter };
  if (kind === "ask") return { icon: "check", bg: c.pinkLight };
  if (kind === "game") return { icon: "people", bg: c.blue };
  if (kind === "drawing") return { icon: "edit", bg: c.butter };
  if (kind === "founding") return { icon: "star", bg: c.butter };
  if (kind.startsWith("friend")) return { icon: "addfriend", bg: c.pinkLight };
  if (kind.startsWith("task")) return { icon: "dollar", bg: c.tan };
  if (kind === "booking") return { icon: "clock", bg: c.tan };
  if (kind === "comment") return { icon: "reply", bg: c.lav };
  if (kind === "event_update") return { icon: "megaphone", bg: c.pinkLight };
  if (kind === "election") return { icon: "poll", bg: c.tan };
  if (kind === "rush" || kind === "bid") return { icon: "star", bg: c.lav };
  if (kind.startsWith("org")) return { icon: "people", bg: c.blue };
  if (kind === "guest") return { icon: "addfriend", bg: c.pinkLight };
  if (kind === "event") return { icon: "cal", bg: c.pinkLight };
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
  const all = ((q.data ?? []) as any[]).filter((n) => n.kind !== "message");   // chats live in social, not here
  const groups = [{ label: "new", rows: all.filter(isNew) }, { label: "earlier", rows: all.filter((n) => !isNew(n)) }].filter((g) => g.rows.length);
  const answer = async (id: string, yes: boolean) => {
    try { await (yes ? api.requestFriend(id) : api.removeFriend(id)); toast(yes ? "you're friends now" : "request removed"); reqs.refetch(); qc.invalidateQueries({ queryKey: ["friends"] }); } catch (e) { toast(friendlyError(e)); }
  };

  const [openFolds, setOpenFolds] = useState<Set<string>>(new Set());
  return (
    <Screen title="notifications" right={fresh.current?.size ? (
      <Pressable accessibilityLabel="Mark all read" hitSlop={10} onPress={() => { fresh.current = new Set(); bump((n) => n + 1); }} style={{ paddingHorizontal: 10 }}><T size={13} weight="bold" color={c.muted2}>mark read</T></Pressable>
    ) : undefined}>
      {/* the soft wash behind the page, and today's drop at the top, as in the prototype */}
      <LinearGradient pointerEvents="none" colors={["rgba(245,184,189,0.34)", "rgba(250,246,238,0)", "rgba(185,240,249,0.22)", "rgba(250,246,238,0)"]} locations={[0, 0.3, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: -70, left: -16, right: -16, height: 760 }} />
      <Pressable onPress={() => router.push("/drop")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.glassBarPress : c.glassBar, borderWidth: 1, borderColor: c.glassLine })}>
        <View style={{ width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: c.pink, alignItems: "center", justifyContent: "center", backgroundColor: c.card }}><Logo height={30} /></View>
        <View style={{ flex: 1 }}>
          <T size={15} weight="bold">today's drop</T>
          <T size={12.5} color={c.muted2} lines={1}>one question for your campus · answer to see your friends'</T>
        </View>
        <T size={12} weight="bold" color={c.muted2}>new</T>
      </Pressable>
      {((reqs.data ?? []) as any[]).slice(0, 2).map((r) => (
        <View key={r.requester_id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <Pressable onPress={() => router.push(`/u/${r.requester_id}`)}><Avatar name={r.requester?.full_name} path={r.requester?.avatar_path} id={r.requester?.id} size={44} /></Pressable>
          <View style={{ flex: 1 }}>
            <T size={14.5} weight="bold" asis lines={1}>{r.requester?.full_name}</T>
            <T size={12.5} color={c.muted2}>wants to be friends</T>
          </View>
          <Pressable accessibilityLabel="Decline" onPress={() => answer(r.requester_id, false)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}><T size={13} weight="bold" color={c.muted2}>decline</T></Pressable>
          <Pressable accessibilityLabel="Accept" onPress={() => answer(r.requester_id, true)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 14, borderRadius: rad.sm, backgroundColor: c.ink, justifyContent: "center", opacity: pressed ? 0.8 : 1 })}><T size={13} weight="bold" color={c.bg}>accept</T></Pressable>
        </View>
      ))}
      {/* more than two waiting: one row for the rest, so requests don't push everything else off the page */}
      {(reqs.data ?? []).length > 2 ? (
        <Pressable onPress={() => router.push("/friends")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><T size={14} weight="black">+{(reqs.data ?? []).length - 2}</T></View>
          <T size={14.5} weight="bold" style={{ flex: 1 }}>{(reqs.data ?? []).length - 2} more friend {(reqs.data ?? []).length - 2 === 1 ? "request" : "requests"}</T>
          <Icon name="chevron" size={14} color={c.muted} />
        </Pressable>
      ) : null}
      {q.isLoading ? <Loading /> : !all.length && !reqs.data?.length ? <Empty title="nothing yet" sub="replies, friend requests and task updates land here" /> : groups.map((g) => (
        <View key={g.label} style={{ gap: 4 }}>
          <T size={13} weight="bold" color={c.roseInk} style={{ paddingHorizontal: 2, paddingBottom: 4 }}>{g.label}</T>
          {(() => {
            // lots of "you're friends now" in a row read as a wall: the first two, then the rest folded into one line
            const fr = g.rows.filter((n) => n.kind.startsWith("friend"));
            const fold = fr.length > 3 && !openFolds.has(g.label);
            const hidden = fold ? new Set(fr.slice(2).map((n) => n.id)) : new Set<string>();
            const rows = g.rows.filter((n) => !hidden.has(n.id));
            const at = rows.indexOf(fr[1]);
            const out: any[] = rows.map((n) => ({ n }));
            if (fold) out.splice(at + 1, 0, { more: fr.slice(2) });
            return out;
          })().map(({ n, more }: { n?: any; more?: any[] }) => {
            if (more) return (
              <Pressable key={g.label + "more"} onPress={() => setOpenFolds((x) => new Set([...x, g.label]))} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
                <View style={{ width: 38, flexDirection: "row" }}>{more.slice(0, 2).map((m, i) => <View key={m.id} style={{ marginLeft: i ? -18 : 0, borderRadius: rad.md, borderWidth: 2, borderColor: c.bg }}><Avatar name={m.title} path={m.image_path} size={26} /></View>)}</View>
                <T size={13.5} weight="bold" color={c.muted2} style={{ flex: 1 }}>+{more.length} more new {more.length === 1 ? "friend" : "friends"}</T>
              </Pressable>
            );
            const tile = tileFor(n.kind, c);
            const bubble = n.kind === "message" || n.kind === "comment" || n.kind === "event_update" || n.kind === "org_announce";
            return (
              <Pressable key={n.id} onPress={() => { track("notification_open", { kind: n.kind }); if (n.link) router.push(n.link); }} style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: n.body ? "flex-start" : "center", paddingVertical: 7, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
                {/* the tile: the person or org it's from when there is one, a short label for votes and free food, otherwise an icon */}
                {n.image_path ? <Avatar name={n.title} path={n.image_path} size={38} square={n.kind !== "message" && !n.kind.startsWith("friend")} />
                  : <View style={{ width: 38, height: 38, borderRadius: rad.md, backgroundColor: n.tag === "FREE" ? c.butter : n.tag ? c.tan : tile.bg, alignItems: "center", justifyContent: "center" }}>{n.tag ? <T size={10.5} weight="black" color={c.ink}>{n.tag}</T> : <Icon name={tile.icon} size={19} color={c.ink} />}</View>}
                <View style={{ flex: 1, gap: 4 }}>
                  <T size={13.5} weight="bold" asis lines={2} style={{ lineHeight: 17 }}>{n.title}</T>
                  {n.body ? bubble ? (
                    <View style={{ alignSelf: "flex-start", maxWidth: "100%", paddingVertical: 9, paddingHorizontal: 12, borderRadius: rad.md, borderTopLeftRadius: 5, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}><T size={14} asis lines={2} style={{ lineHeight: 19 }}>{n.body}</T></View>
                  ) : <T size={14} asis lines={2} style={{ lineHeight: 19 }}>{n.body}</T> : null}
                </View>
                <View style={{ alignItems: "flex-end", gap: 7, paddingTop: n.body ? 1 : 0, minWidth: 26 }}>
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
