// What sits either side of the feed on a computer, where a phone has nothing: your orgs and what you've missed on
// their boards on the left; what's new for you and people you may know on the right. They scroll up with the banner
// and then stay put while the feed goes by.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Animated, Pressable, View } from "react-native";
import { Avatar, Button, Row, T, useToast } from "@/components/ui";
import { useFriendLocations, useMyOrgs, useNotifications, useSuggestions, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { useBoardNew } from "@/lib/boardSeen";
import { ago } from "@/lib/format";
import { whereText, useLive } from "@/lib/live";
import { openSpace } from "@/lib/openSpace";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

export const FEED_W = 640;
/** how wide each side panel can be in this much room; 0 = no room for them */
export const sideRoom = (area: number) => { const w = Math.floor((area - FEED_W) / 2) - 28; return w < 220 ? 0 : Math.min(w, 320); };

function Box({ title, all, children }: { title: string; all?: () => void; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, paddingVertical: 8 }}>
      <Row gap={8} style={{ paddingHorizontal: 14, minHeight: 34 }}><T size={14.5} weight="black" style={{ flex: 1 }}>{title}</T>{all ? <T size={13} weight="bold" color={c.muted2} onPress={all}>see all</T> : null}</Row>
      {children}
    </View>
  );
}
function Line({ pic, title, sub, right, onPress }: { pic: ReactNode; title: string; sub?: string | null; right?: ReactNode; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, marginHorizontal: 6, paddingHorizontal: 8, paddingVertical: 6, borderRadius: rad.md, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
      {pic}
      <View style={{ flex: 1, minWidth: 0 }}><T size={14} weight="bold" asis lines={2} style={{ lineHeight: 18 }}>{title}</T>{sub ? <T size={12.5} color={c.muted2} asis lines={1}>{sub}</T> : null}</View>
      {right}
    </Pressable>
  );
}

export function HomeSides({ y, room, top }: { y: Animated.Value; room: number; /** where they start, under the banner */ top: number }) {
  // up with the page until they reach the top, then they hold
  const move = y.interpolate({ inputRange: [0, top - 16], outputRange: [0, -(top - 16)], extrapolate: "clamp" });
  const side = (at: "left" | "right", kids: ReactNode) => (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", top, [at]: "50%", width: room, zIndex: 4, gap: 12, transform: [{ translateX: at === "left" ? -(FEED_W / 2 + 14 + room) : FEED_W / 2 + 14 + room }, { translateY: move }] }}>{kids}</Animated.View>
  );
  return <>{side("left", <Left />)}{side("right", <Right />)}</>;
}

function Left() {
  const c = useColors();
  const orgs = useMyOrgs();
  const threads = useThreads();
  const boardNew = useBoardNew();
  const locs = useFriendLocations();
  const out = useLive(locs.data as any[] | undefined) as any[];
  const mine = ((orgs.data ?? []) as any[]).filter((m) => m?.org).map((m) => ({ org: m.org, board: boardNew(m.org.id), chats: (threads.data ?? []).filter((t) => t.org_id === m.org.id && t.unread).length }))
    .sort((a, b) => Number(!!b.board) - Number(!!a.board) || b.chats - a.chats);
  return (
    <>
      <Box title="your orgs" all={mine.length > 6 ? () => router.navigate("/social") : undefined}>
        {mine.slice(0, 6).map(({ org: o, board, chats }) => (
          <Line key={o.id} pic={<Avatar name={o.name} path={o.logo_path} id={o.id} size={34} square bg={o.color} />} title={o.name}
            sub={board ? `${board} new on the board` : chats ? `${chats} unread ${chats === 1 ? "channel" : "channels"}` : null}
            right={board ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.rose }} /> : null}
            onPress={() => { if (board) router.push(`/board/${o.id}` as never); else { openSpace(o.id); router.navigate("/social"); } }} />
        ))}
        {orgs.isSuccess && !mine.length ? <View style={{ padding: 14, paddingTop: 4, gap: 10 }}><T size={13.5} color={c.muted2}>no orgs yet. the duck joined nine.</T><Button small kind="soft" label="find one" onPress={() => router.navigate("/campus")} /></View> : null}
      </Box>
      {out.length ? (
        <Box title="friends out now" all={() => router.push("/map")}>
          {out.slice(0, 4).map((l) => <Line key={l.user_id} pic={<Avatar name={l.user?.full_name ?? ""} path={l.user?.avatar_path} id={l.user_id} size={34} />} title={(l.user?.full_name ?? "").split(" ")[0]} sub={whereText(l)} onPress={() => router.push("/map")} />)}
        </Box>
      ) : null}
    </>
  );
}

function Right() {
  const c = useColors();
  const toast = useToast();
  const notes = useNotifications();
  const reqs = useQuery({ queryKey: ["friendRequests"], queryFn: api.friendRequests });
  const sugg = useSuggestions();
  const [asked, setAsked] = useState<Record<string, boolean>>({});
  const list = ((notes.data ?? []) as any[]).filter((n) => n.kind !== "message"), fresh = list.filter((n) => !n.read_at);
  const people = ((sugg.data ?? []) as any[]).filter((u) => u.mutual > 0 || u.joined || u.why).slice(0, 4);
  const nReq = ((reqs.data ?? []) as any[]).length;
  return (
    <>
      <Box title={fresh.length ? "new for you" : "lately"} all={() => router.push("/notifications")}>
        {nReq ? <Line pic={<View style={{ width: 9, height: 9, borderRadius: 5, marginHorizontal: 4, backgroundColor: c.alert }} />} title={`${nReq} friend ${nReq === 1 ? "request" : "requests"}`} onPress={() => router.push("/notifications")} /> : null}
        {(fresh.length ? fresh : list).slice(0, nReq ? 3 : 4).map((n) => (
          <Line key={n.id} pic={<View style={{ width: 9, height: 9, borderRadius: 5, marginHorizontal: 4, backgroundColor: n.read_at ? c.grey1 : c.rose }} />} title={n.title} sub={ago(n.created_at)} onPress={() => router.push((n.link || "/notifications") as never)} />
        ))}
        {notes.isSuccess && !list.length && !nReq ? <T size={13.5} color={c.muted2} style={{ paddingHorizontal: 14, paddingBottom: 8 }}>nothing yet. enjoy the quiet.</T> : null}
      </Box>
      {people.length ? (
        <Box title="people you may know" all={() => router.push("/friends")}>
          {people.map((u) => (
            <Line key={u.id} pic={<Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={34} />} title={u.full_name} sub={u.why ?? (u.mutual ? `${u.mutual} mutual` : null)} onPress={() => router.push(`/u/${u.id}` as never)}
              right={<Button small kind="soft" label={asked[u.id] ? "asked" : "add"} disabled={!!asked[u.id]} onPress={async () => { setAsked((a) => ({ ...a, [u.id]: true })); try { await api.requestFriend(u.id); } catch (e) { setAsked((a) => ({ ...a, [u.id]: false })); toast(friendlyError(e)); } }} />} />
          ))}
        </Box>
      ) : null}
    </>
  );
}
