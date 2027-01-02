import { pol, polished } from "@/lib/frost";
// The bell's panel: one place for what needs you, what you have out, and everything else. Nobody opens a
// notifications page, so the bell opens this instead, and its count is only for things that are waiting on you.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, T, useToast } from "@/components/ui";
import { YourStuffList } from "@/components/YourStuff";
import { useNotifications } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { track } from "@/lib/track";
import { useColors, rad } from "@/lib/theme";

// one tile per kind of thing, like the prototype's left column
export function tileFor(kind: string, c: ReturnType<typeof useColors>): { icon: IconName; bg: string } {
  if (kind === "message") return { icon: "chat", bg: c.blue };
  if (kind === "plan") return { icon: "cal", bg: c.butter };
  if (kind === "ask") return { icon: "check", bg: c.pinkLight };
  if (kind === "game") return { icon: "people", bg: c.blue };
  if (kind === "drawing") return { icon: "edit", bg: c.butter };
  if (kind === "founding") return { icon: "star", bg: c.butter };
  if (kind.startsWith("friend")) return { icon: "addfriend", bg: c.pinkLight };
  if (kind.startsWith("task")) return { icon: "dollar", bg: c.tan };
  if (kind === "creator_invite") return { icon: "addfriend", bg: c.pinkLight };
  if (kind === "creator_post") return { icon: "megaphone", bg: c.butter };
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


/** Kinds that are waiting on you to do something (answer, check, show up): these, and friend requests, are the
 *  bell's number. Everything else is just news, and only gets a dot. */
// a task that is already paid or finished is news, not something waiting on you (Dec 22)
export const NEEDS_YOU = (kind: string) => (kind.startsWith("task") && !/paid|done|confirmed|thanks|review_left/.test(kind)) || kind === "ask" || kind === "plan" || kind === "guest" || kind === "booking" || kind === "bid" || kind === "game";

/** The bell's count: friend requests plus unread things that need you. `dot`: there's other unread news. */
export function useBellCount() {
  const q = useNotifications();
  const reqs = useQuery({ queryKey: ["friendRequests"], queryFn: api.friendRequests });
  const unread = ((q.data ?? []) as any[]).filter((n) => !n.read_at && n.kind !== "message");
  const need = unread.filter((n) => NEEDS_YOU(n.kind)).length + (reqs.data ?? []).length;
  return { need, dot: unread.length > 0 };
}

function Head({ label, right }: { label: string; right?: React.ReactNode }) {
  const c = useColors();
  return <View style={{ flexDirection: "row", alignItems: "center", paddingTop: 6, paddingBottom: 2 }}><T size={13} weight="semi" color={c.roseInk} style={{ flex: 1 }}>{label}</T>{right}</View>;
}

export function YouPanel({ go }: { go: (to: string) => void }) {
  const out = useQuery({ queryKey: ["myOut"], queryFn: api.myOut, staleTime: 30_000 });
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useNotifications();
  const reqs = useQuery({ queryKey: ["friendRequests"], queryFn: api.friendRequests });
  // what was unread when the panel opened stays "new" while it's open; opening it marks everything read
  const fresh = useRef<Set<string> | null>(null);
  const [, bump] = useState(0);
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!q.data || fresh.current) return;
    fresh.current = new Set((q.data as any[]).filter((n) => !n.read_at).map((n) => n.id));
    bump(1);
    api.markNotificationsRead().then(() => qc.invalidateQueries({ queryKey: ["notifications"] })).catch(() => {});
  }, [q.data, qc]);
  const all = ((q.data ?? []) as any[]).filter((n) => n.kind !== "message");   // chats live in social
  const isNew = (n: any) => !!fresh.current?.has(n.id);
  const need = all.filter((n) => isNew(n) && NEEDS_YOU(n.kind));
  const news = all.filter((n) => isNew(n) && !NEEDS_YOU(n.kind));
  const earlier = all.filter((n) => !isNew(n));
  const answer = async (id: string, yes: boolean) => {
    try { await (yes ? api.requestFriend(id) : api.removeFriend(id)); toast(yes ? "you're friends now" : "request removed"); reqs.refetch(); qc.invalidateQueries({ queryKey: ["friends"] }); } catch (e) { toast(friendlyError(e)); }
  };
  const row = (n: any) => {
    const tile = tileFor(n.kind, c);
    const bubble = n.kind === "comment" || n.kind === "event_update" || n.kind === "org_announce";
    return (
      <Pressable key={n.id} onPress={() => { track("notification_open", { kind: n.kind }); if (n.link) go(n.link); }} style={({ pressed }) => ({ flexDirection: "row", gap: 12, alignItems: n.body ? "flex-start" : "center", paddingVertical: 8, paddingHorizontal: 8, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
        {n.image_path ? <Avatar name={n.title} path={n.image_path} size={36} square={!n.kind.startsWith("friend")} />
          : <View style={{ width: 36, height: 36, borderRadius: rad.md, backgroundColor: n.tag === "FREE" ? c.butter : n.tag ? c.tan : tile.bg, alignItems: "center", justifyContent: "center" }}>{n.tag ? <T size={10.5} weight="semi" color={c.ink}>{n.tag}</T> : <Icon name={tile.icon} size={17} color={c.ink} />}</View>}
        <View style={{ flex: 1, gap: 4 }}>
          <T size={14} weight="semi" asis lines={2} style={{ lineHeight: 18 }}>{n.title}</T>
          {n.body ? bubble ? (
            <View style={{ alignSelf: "flex-start", maxWidth: "100%", paddingVertical: 8, paddingHorizontal: 11, borderRadius: rad.md, borderTopLeftRadius: 5, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}><T size={13.5} asis lines={2} style={{ lineHeight: 18 }}>{n.body}</T></View>
          ) : <T size={13.5} color={c.muted2} asis lines={2} style={{ lineHeight: 18 }}>{n.body}</T> : null}
        </View>
        <View style={{ alignItems: "flex-end", gap: 7, minWidth: 26 }}>
          <T size={11.5} color={c.faint}>{ago(n.created_at)}</T>
          {isNew(n) ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.rose }} /> : null}
        </View>
      </Pressable>
    );
  };
  const requests = (reqs.data ?? []) as any[];
  const o = out.data, outN = o ? o.tasks.length + o.events.length + o.pins.length + o.posts.length : 0;
  return (
    <View style={{ gap: 6 }}>
      {/* waiting on you: friend requests and anything you need to answer or check */}
      {requests.length || need.length ? (
        <>
          <Head label="needs you" />
          {requests.slice(0, 3).map((r) => (
            <View key={r.requester_id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
              <Pressable onPress={() => go(`/u/${r.requester_id}`)}><Avatar name={r.requester?.full_name} path={r.requester?.avatar_path} id={r.requester?.id} size={40} /></Pressable>
              <View style={{ flex: 1 }}><T size={14.5} weight="semi" asis lines={1}>{r.requester?.full_name}</T><T size={12.5} color={c.muted2}>wants to be friends</T></View>
              <Pressable accessibilityLabel="Decline" onPress={() => answer(r.requester_id, false)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}><T size={13} weight="semi">not now</T></Pressable>
              <Pressable accessibilityLabel="Accept" onPress={() => answer(r.requester_id, true)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 14, borderRadius: rad.sm, ...pol(c, c.ink), justifyContent: "center", opacity: pressed ? 0.8 : 1 })}><T size={13} weight="semi" color={c.bg}>accept</T></Pressable>
            </View>
          ))}
          {requests.length > 3 ? <Pressable onPress={() => go("/friends")} style={{ paddingVertical: 8, paddingHorizontal: 8 }}><T size={13.5} weight="semi" color={c.muted2}>{requests.length - 3} more friend {requests.length - 3 === 1 ? "request" : "requests"} ›</T></Pressable> : null}
          {need.map(row)}
        </>
      ) : null}
      {outN ? <><Head label="what you have out" /><YourStuffList go={go} /></> : null}
      {news.length ? <><Head label="new" />{news.map(row)}</> : null}
      {earlier.length ? (
        <>
          <Head label="earlier" right={earlier.length > 4 ? <Pressable onPress={() => setMore(!more)} hitSlop={8}><T size={12.5} weight="semi" color={c.muted2}>{more ? "less" : `all ${earlier.length}`}</T></Pressable> : null} />
          {(more ? earlier : earlier.slice(0, 4)).map(row)}
        </>
      ) : null}
    </View>
  );
}
