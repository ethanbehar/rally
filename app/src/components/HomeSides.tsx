// Home on a computer is a bulletin board: everything is pinned up in columns (the photo, today, your orgs, what's new,
// people, then the feed), each a hair crooked, and straightens when you point at it. One page that scrolls, nothing
// stuck to the sides. A phone keeps the single feed.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Avatar, Button, Row, T, useToast } from "@/components/ui";
import { useMyOrgs, useNotifications, useSuggestions, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { useBoardNew } from "@/lib/boardSeen";
import { ago } from "@/lib/format";
import { openSpace } from "@/lib/openSpace";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { lean, rnd } from "@/lib/vibes";

/** how many columns fit, and how wide each is */
export const boardOf = (area: number) => { const all = Math.min(1320, area - 128), n = all >= 1020 ? 3 : 2, gap = 30; return { n, gap, all, col: Math.floor((all - gap * (n - 1)) / n) }; };

const PINS = ["#C2737B", "#566A7C", "#D89D3F", "#7C9A6B"];
/** Something on the board, held up by a pin (or tape, for a picture). `paper` gives it its own sheet; feed cards have one. */
export function Pinned({ id, paper, tape, children, onSeen }: { id: string; paper?: boolean; tape?: boolean; children: ReactNode; /** it's been on screen long enough to count as seen */ onSeen?: () => void }) {
  const c = useColors();
  const el = useRef<any>(null), seen = useRef(onSeen); seen.current = onSeen;
  const counts = !!onSeen;
  useEffect(() => {
    if (!counts || typeof IntersectionObserver === "undefined" || !el.current) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const o = new IntersectionObserver(([e]) => { clearTimeout(t); if (e.isIntersecting) t = setTimeout(() => { seen.current?.(); o.disconnect(); }, 700); }, { threshold: 0.5 });
    o.observe(el.current as Element); return () => { clearTimeout(t); o.disconnect(); };
  }, [counts]);
  const pin = PINS[Math.floor(rnd(id, 5) * PINS.length)];
  return (
    <View ref={el} {...({ dataSet: { pin: "1" } } as object)} style={{ transform: [{ rotate: `${lean(id, 1, paper ? 1.1 : 0.7)}deg` }] }}>
      <View style={paper ? { backgroundColor: c.card, borderRadius: 5, paddingTop: 16, paddingBottom: 10, shadowColor: "#3a2616", shadowOpacity: 0.13, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } } : tape ? { backgroundColor: "#FFFEFA", borderRadius: 3, padding: 10, paddingBottom: 12, shadowColor: "#3a2616", shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } } : undefined}>{children}</View>
      {tape ? [["12%", -28], ["74%", 24]].map(([left, turn]) => <View key={left} pointerEvents="none" style={{ position: "absolute", top: -8, left: left as "12%", width: 74, height: 22, backgroundColor: "rgba(216,157,63,0.38)", transform: [{ rotate: `${Number(turn) / 4}deg` }] }} />)
        : <View pointerEvents="none" style={{ position: "absolute", top: -8, left: `${Math.round(42 + rnd(id, 8) * 16)}%`, width: 17, height: 17, borderRadius: 9, backgroundColor: pin, shadowColor: "#2b1c10", shadowOpacity: 0.35, shadowRadius: 3, shadowOffset: { width: 1, height: 3 } }}><View style={{ position: "absolute", left: 4, top: 3, width: 5, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.6)" }} /></View>}
    </View>
  );
}
/** The board itself: things dealt into the column with the most room, so it fills evenly. */
export function Board({ area, items }: { area: number; items: { key: string; h: number; /** which column it has to be in (-1: the last) */ at?: number; node: ReactNode }[] }) {
  const { n, gap, all } = boardOf(area);
  const cols = Array.from({ length: n }, () => ({ h: 0, kids: [] as ReactNode[] }));
  for (const x of items) {
    const k = x.at === undefined ? cols.reduce((b, v, i) => (v.h < cols[b].h - 40 ? i : b), 0) : x.at < 0 ? n - 1 : Math.min(x.at, n - 1);
    cols[k].h += x.h + gap; cols[k].kids.push(<View key={x.key}>{x.node}</View>);
  }
  return <View style={{ width: all, alignSelf: "center", flexDirection: "row", gap, paddingTop: 34, paddingBottom: 150 }}>{cols.map((v, i) => <View key={i} style={{ flex: 1, minWidth: 0, gap: gap - 2, paddingTop: i % 2 ? 0 : 16 }}>{v.kids}</View>)}</View>;
}

function Box({ title, all, children }: { title: string; all?: () => void; children: ReactNode }) {
  const c = useColors();
  return (
    <Pinned id={title} paper>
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

export function OrgsNote() {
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

export function NewNote() {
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
export function PeopleNote() {
  const toast = useToast();
  const sugg = useSuggestions();
  const [asked, setAsked] = useState<Record<string, boolean>>({});
  const people = ((sugg.data ?? []) as any[]).filter((u) => u.mutual > 0 || u.joined || u.why).slice(0, 3);
  return (
    <>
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
