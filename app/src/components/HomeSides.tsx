// Home on a computer: the feed is the same feed as on a phone, in the middle. Either side of it, where a phone has
// nothing, a few notes are pinned up like a bulletin board: your orgs on the left, what's new and people you may know
// on the right. They hold still while the feed goes by.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { openPerson } from "@/components/PersonCard";
import { Avatar, Button, Row, T, useToast } from "@/components/ui";
import { useMyOrgs, useNotifications, useSuggestions, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { useBoardNew } from "@/lib/boardSeen";
import { ago } from "@/lib/format";
import { openSpace } from "@/lib/openSpace";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { lean, rnd } from "@/lib/vibes";

export const FEED_W = 640;
/** how wide the notes can be in this much room; 0 = no room for them */
export const sideRoom = (area: number) => { const w = Math.floor((area - FEED_W) / 2) - 52; return w < 200 ? 0 : Math.min(w, 290); };

const PINS = ["#C2737B", "#566A7C", "#D89D3F", "#7C9A6B"];
/** A note held up by a pin, a hair crooked. */
function Pinned({ id, children }: { id: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View {...({ dataSet: { pin: "1" } } as object)} style={{ transform: [{ rotate: `${lean(id, 1, 1.6)}deg` }], backgroundColor: c.card, borderRadius: 5, paddingTop: 16, paddingBottom: 10, shadowColor: "#3a2616", shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } }}>
      {children}
      <View pointerEvents="none" style={{ position: "absolute", top: -8, left: `${Math.round(42 + rnd(id, 8) * 16)}%`, width: 17, height: 17, borderRadius: 9, backgroundColor: PINS[Math.floor(rnd(id, 5) * PINS.length)], shadowColor: "#2b1c10", shadowOpacity: 0.35, shadowRadius: 3, shadowOffset: { width: 1, height: 3 } }}><View style={{ position: "absolute", left: 4, top: 3, width: 5, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.6)" }} /></View>
    </View>
  );
}
export function HomeSides({ room }: { room: number }) {
  const side = (at: "left" | "right", kids: ReactNode) => (
    <View pointerEvents="box-none" style={{ position: "absolute", top: 34, [at]: "50%", width: room, zIndex: 4, gap: 30, transform: [{ translateX: at === "left" ? -(FEED_W / 2 + 26 + room) : FEED_W / 2 + 26 + room }] }}>{kids}</View>
  );
  return <>{side("left", <OrgsNote />)}{side("right", <><NewNote /><PeopleNote /></>)}</>;
}

function Box({ title, all, children }: { title: string; all?: () => void; children: ReactNode }) {
  const c = useColors();
  return (
    <Pinned id={title}>
      <Row gap={8} style={{ paddingHorizontal: 16, minHeight: 32 }}><T size={18} weight="display" style={{ flex: 1 }}>{title}</T>{all ? <T size={13} weight="bold" color={c.muted2} onPress={all}>see all</T> : null}</Row>
      {children}
    </Pinned>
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

function OrgsNote() {
  const c = useColors();
  const orgs = useMyOrgs();
  const threads = useThreads();
  const boardNew = useBoardNew();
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
    </>
  );
}

function NewNote() {
  const c = useColors();
  const notes = useNotifications();
  const reqs = useQuery({ queryKey: ["friendRequests"], queryFn: api.friendRequests });
  const list = ((notes.data ?? []) as any[]).filter((n) => n.kind !== "message"), fresh = list.filter((n) => !n.read_at);
  const nReq = ((reqs.data ?? []) as any[]).length;
  return (
    <>
      <Box title={fresh.length ? "new for you" : "lately"} all={() => router.push("/notifications")}>
        {nReq ? <Line pic={<View style={{ width: 9, height: 9, borderRadius: 5, marginHorizontal: 4, backgroundColor: c.alert }} />} title={`${nReq} friend ${nReq === 1 ? "request" : "requests"}`} onPress={() => router.push("/notifications")} /> : null}
        {(fresh.length ? fresh : list).slice(0, nReq ? 2 : 3).map((n) => (
          <Line key={n.id} pic={<View style={{ width: 9, height: 9, borderRadius: 5, marginHorizontal: 4, backgroundColor: n.read_at ? c.grey1 : c.rose }} />} title={n.title} sub={ago(n.created_at)} onPress={() => router.push((n.link || "/notifications") as never)} />
        ))}
        {notes.isSuccess && !list.length && !nReq ? <T size={13.5} color={c.muted2} style={{ paddingHorizontal: 14, paddingBottom: 8 }}>nothing yet. enjoy the quiet.</T> : null}
      </Box>
    </>
  );
}

/** People you may know. Nothing at all when there's nobody to suggest. */
function PeopleNote() {
  const toast = useToast();
  const sugg = useSuggestions();
  const [asked, setAsked] = useState<Record<string, boolean>>({});
  const people = ((sugg.data ?? []) as any[]).filter((u) => u.mutual > 0 || u.joined || u.why).slice(0, 3);
  return (
    <>
      {people.length ? (
        <Box title="people you may know" all={() => router.push("/friends")}>
          {people.map((u) => (
            <Line key={u.id} pic={<Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={34} />} title={u.full_name} sub={u.why ?? (u.mutual ? `${u.mutual} mutual` : null)} onPress={() => openPerson(u.id)}
              right={<Button small kind="soft" label={asked[u.id] ? "asked" : "add"} disabled={!!asked[u.id]} onPress={async () => { setAsked((a) => ({ ...a, [u.id]: true })); try { await api.requestFriend(u.id); } catch (e) { setAsked((a) => ({ ...a, [u.id]: false })); toast(friendlyError(e)); } }} />} />
          ))}
        </Box>
      ) : null}
    </>
  );
}
