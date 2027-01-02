import { FriendsHome, FriendsSide } from "@/components/FriendsHome";
// Social on a computer: the chat (or an org's board) you picked, open beside the list, and on a big enough window who's
// in it down the right side. The chat is the same page a phone opens, drawn without its back arrow.
import { Shade, shaded } from "@/lib/shade";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import ChatPage from "../../app/chat/[id]";
import BoardPage from "../../app/board/[id]";
import { PhotoAlbums } from "./PhotoAlbums";
import { OrgEventsPane } from "./OrgEventsPane";
import PhotosPage from "../../app/org/photos/[id]";
import { isSpaceKey } from "@/components/SpacePane";
import { T } from "@/components/ui";
import { byNow, DotAvatar, MyNote, usePeopleNow } from "@/components/Notes";
import { useFriends, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { polished } from "@/lib/frost";
import { Icon } from "@/components/Icon";
import { openPerson, PersonCard } from "@/components/PersonCard";
import { useQuery } from "@tanstack/react-query";
import { PeekCtx } from "@/lib/peek";
import { rad, useColors } from "@/lib/theme";

type Person = { id: string; full_name: string; avatar_path: string | null; title?: string | null };

export function ChatBeside({ map, onChat, channel, space, id, people, person, ready, onSearch }: { /** the map, small, beside your friends */ map: React.ReactNode; onChat: (id: string) => void; /** your chats have loaded, so "none" really means none */ ready: boolean; /** the channel that's open, which decides who's listed */ channel?: api.ThreadRow | null; space: string | null; id: string | null; people?: Person[]; /** who a chat with one person is with */ person?: string | null; onSearch: (from: { x: number; y: number; w: number; h: number }) => void }) {
  const c = useColors(), side = shaded(c, "panel"), friends = !space && (id === "friends" || (!id && ready));
  const room = useWindowDimensions().width >= SIDE_FROM && (friends || !!space || (people?.length ?? 0) > 1);   // one person: their face is already at the top of the chat
  const board = id === "board" && !!space, photos = id === "photos" && !!space, shown = board || photos ? space! : id ?? "";
  // one steady object per chat: a new one every draw would run the page's effects every draw
  const ctx = useMemo(() => ({ docked: true, params: { id: shown, via: "swipe" } }), [shown]);
  return (
    <>
      <View style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
        {friends ? <FriendsHome onChat={onChat} /> : id ? <PeekCtx.Provider key={board || photos || id === "events" ? `${id}:${space}` : id} value={ctx}>{id === "events" && space ? <OrgEventsPane id={space} /> : board ? <BoardPage /> : photos ? <PhotosPage /> : <ChatPage />}</PeekCtx.Provider> : null}
      </View>
      {/* the right side: search at the top, then who you're talking to */}
      {room ? (
        <Shade depth="panel"><View style={{ width: 300, borderLeftWidth: 1, borderLeftColor: side.div, backgroundColor: side.bg }}>
          <View style={{ height: 68, paddingHorizontal: 14, justifyContent: "center" }}>
            <Pressable accessibilityRole="search" accessibilityLabel="Search chats, friends and orgs" onPress={(e) => { const b = (e.currentTarget as unknown as HTMLElement).getBoundingClientRect(); onSearch({ x: b.left, y: b.top, w: b.width, h: b.height }); }} style={(st) => ({ height: 42, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 13, ...polished(c), ...(st.pressed ? { backgroundColor: c.press } : null) })}>
              <Icon name="search" size={16} color={c.muted2} /><T size={15} color={c.ph}>search</T>
            </Pressable>
          </View>
          {friends ? <FriendsSide map={map} /> : space && (photos || channel?.photos) ? <AlbumSide orgId={space} /> : board ? <BoardSide orgId={space!} /> : space && !isSpaceKey(space) ? <OrgPeople id={space} channel={channel ?? null} /> : person ? <ScrollView showsVerticalScrollIndicator={false}><View style={{ marginHorizontal: 14, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}><PersonCard id={person} /></View></ScrollView> : people && people.length > 1 ? <People groups={[["in this chat", people]]} /> : null}
        </View></Shade>
      ) : null}
    </>
  );
}
/** beside a board: what's on it that still matters. dates coming up, polls still open, and what people liked most */
function BoardSide({ orgId }: { orgId: string }) {
  const c = useColors(), org = useOrg(orgId), q = useQuery({ queryKey: ["boardPosts", orgId], queryFn: () => api.boardPosts(orgId) }), posts = q.data ?? [], now = Date.now();
  const see = (id: string) => { const el = document.querySelector(`[data-post="${id}"]`); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); else router.push(`/board/${orgId}?post=${id}` as never); };
  const day = (d: string) => { const x = new Date(d.length === 10 ? d + "T12:00:00" : d); return [x.toLocaleDateString("en", { month: "short" }).toLowerCase(), String(x.getDate())]; };
  const dates = [...((org.data?.events ?? []) as { id: string; title: string; starts_at: string; location_name?: string | null }[]).filter((e) => +new Date(e.starts_at) > now - 36e5).map((e) => ({ id: e.id, at: e.starts_at, title: e.title, sub: e.location_name ?? "", go: () => router.push(`/event/${e.id}` as never) })),
    ...posts.filter((p) => p.meta?.date && !(p as { event_id?: string | null }).event_id && +new Date(p.meta.date.length === 10 ? p.meta.date + "T23:59:00" : p.meta.date) > now).map((p) => ({ id: p.id, at: p.meta!.date!, title: p.title ?? p.body ?? "", sub: p.meta?.where ?? "save the date", go: () => see(p.id) }))].sort((a, b) => a.at.localeCompare(b.at)).slice(0, 6);
  const X = (p: api.BoardPost) => p as unknown as { poll_options?: string[] | null; votes?: unknown[]; reactions?: { emoji: string }[] };
  const polls = posts.filter((p) => X(p).poll_options?.length && now - +new Date(p.created_at) < 21 * 864e5).slice(0, 3), liked = posts.filter((p) => (X(p).reactions?.length ?? 0) > 1).sort((a, b) => X(b).reactions!.length - X(a).reactions!.length).slice(0, 3);
  const head = (t: string, kids: React.ReactNode) => <View key={t} style={{ gap: 2 }}><T size={14} weight="bold" color={c.muted2} style={{ paddingHorizontal: 8, paddingBottom: 4 }}>{t}</T>{kids}</View>;
  const row = (key: string, left: React.ReactNode, title: string, sub: string, go: () => void) => <Pressable key={key} accessibilityRole="button" onPress={go} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 50, paddingHorizontal: 8, borderRadius: rad.md, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>{left}<View style={{ flex: 1, minWidth: 0 }}><T size={14.5} weight="bold" asis lines={1}>{title}</T>{sub ? <T size={12.5} color={c.muted2} asis lines={1}>{sub}</T> : null}</View></Pressable>;
  const mark = (icon: "poll" | "heart", bg: string) => <View style={{ width: 36, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: bg }}><Icon name={icon} size={16} color={c.ink} /></View>;
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 24, gap: 18 }}>
      {dates.length ? head("coming up", dates.map((d) => { const [m, n] = day(d.at); return row(d.id, <View style={{ width: 36, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}><T size={10.5} weight="bold" color={c.roseInk} style={{ lineHeight: 12 }}>{m}</T><T size={14.5} weight="black" style={{ lineHeight: 16 }}>{n}</T></View>, d.title, d.sub, d.go); })) : null}
      {polls.length ? head("vote", polls.map((p) => row(p.id, mark("poll", c.blue), p.title ?? p.body ?? "a poll", `${X(p).votes?.length ?? 0} ${X(p).votes?.length === 1 ? "vote" : "votes"}`, () => see(p.id)))) : null}
      {liked.length ? head("what people liked", liked.map((p) => row(p.id, mark("heart", c.pink), p.title ?? p.body ?? "", [...new Set(X(p).reactions!.map((r) => r.emoji))].slice(0, 4).join(" ") + " " + X(p).reactions!.length, () => see(p.id)))) : null}
      {!dates.length && !polls.length && !liked.length && q.isFetched ? <T size={14} color={c.muted2} style={{ paddingHorizontal: 8 }}>dates, polls and what people liked most show up here</T> : null}
    </ScrollView>);
}
/** in the photos channel the right side is its albums */
function AlbumSide({ orgId }: { orgId: string }) {
  const room = useQuery({ queryKey: ["orgPhotosRoom", orgId], queryFn: () => api.orgPhotosChannel(orgId), staleTime: Infinity });
  return room.data ? <PhotoAlbums side threadId={room.data} orgId={orgId} /> : null;
}
/** a window this wide has room for the right side (and with it, the search) */
export const SIDE_FROM = 1240;

/** Only who can open the channel you're in, like Discord: an officers' channel lists officers, a project the people on it. */
function OrgPeople({ id, channel }: { id: string; channel: api.ThreadRow | null }) {
  const q = useOrg(id);
  const all = ((q.data?.members ?? []) as { role: string; title?: string | null; user: Person | null }[]).filter((m) => m.user && (!channel?.officers_only || m.role !== "member"));
  if (channel?.project) return <People split groups={[["on this project", (channel.members ?? []).map((m) => m.user as Person)]]} />;
  const row = (m: (typeof all)[number]): Person => ({ ...m.user!, title: m.title ?? (m.role === "owner" ? "president" : null) });
  return <People split groups={[["officers", all.filter((m) => m.role !== "member").map(row)], ["members", all.filter((m) => m.role === "member").map(row)]]} />;
}

/** The friends you have in here first, then everyone else. In each: whoever dropped a note, then who's here now (friends
 *  only, and only if you both show it), then the rest by name with officers before members. Never when anyone was last on,
 *  and never where they are unless they wrote it. */
function People({ groups: given, split, word = "here" }: { /** your friends first, on their own */ split?: boolean; groups: [string, Person[]][]; word?: string }) {
  const c = useColors(), [more, setMore] = useState(false), friends = useFriends(), pals = new Set(((friends.data ?? []) as { id: string }[]).map((f) => f.id));
  const every = given.flatMap(([, p]) => p), now = usePeopleNow(every.map((u) => u.id).slice(0, 300));
  const friendly = split ? every.filter((u) => pals.has(u.id)) : [];
  const groups: [string, Person[]][] = friendly.length ? [[`friends ${word}`, friendly], ...given.map(([n, p]) => [n, p.filter((u) => !pals.has(u.id))] as [string, Person[]])] : given;
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 24 }}>
      <MyNote />
      {groups.filter(([, p]) => p.length).map(([name, p]) => { const list = byNow(p, now); return (
        <View key={name} style={{ marginTop: 14 }}>
          <T size={14} weight="bold" color={c.muted2} style={{ paddingHorizontal: 8, paddingBottom: 4 }}>{name} · {p.length}</T>
          {(more ? list : list.slice(0, 60)).map((u) => { const n = now.get(u.id), sub = n?.note || u.title; return (
            <Pressable key={u.id} accessibilityRole="button" accessibilityLabel={u.full_name} onPress={() => openPerson(u.id)}
              style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 42, paddingHorizontal: 8, borderRadius: rad.md, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
              <DotAvatar name={u.full_name} path={u.avatar_path} id={u.id} size={30} on={n?.on} />
              <T size={14.5} weight="bold" asis lines={1} style={{ flexShrink: 1 }}>{u.full_name}</T>
              {sub ? <T size={13} color={n?.note ? c.roseInk : c.muted2} weight={n?.note ? "bold" : "body"} asis lines={1} style={{ flex: 1, minWidth: 40 }}>{sub}</T> : null}
            </Pressable>); })}
          {!more && p.length > 60 ? <T size={13} weight="bold" color={c.muted2} onPress={() => setMore(true)} style={{ padding: 8 }}>show all</T> : null}
        </View>); })}
    </ScrollView>
  );
}
