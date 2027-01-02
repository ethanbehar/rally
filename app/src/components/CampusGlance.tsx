// Under campus's categories, with some air over it: four things to glance at, each a card that opens into the whole thing. The wall with
// its real marks, people you may know, the newest opportunities, and a board from your interests (Jan 2). They were three bare rows.
import { useQueries, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { DrawView } from "@/components/Draw";
import { Icon } from "@/components/Icon";
import { Avatar, T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { useFiveToday, whyYou } from "@/lib/fiveToday";
import { openFriends } from "@/lib/friendsPop";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const rnd = (s: string, k: number) => { let h = 2166136261 ^ k; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
type Post = { id: string; title: string | null; body: string | null; replies?: number; author: { id: string; full_name: string; avatar_path: string | null } | null };

export function CampusGlance({ wide }: { wide: boolean }) {
  const c = useColors(), toast = useToast(), me = useMe(), [asked, setAsked] = useState<Record<string, boolean>>({}), [box, setBox] = useState({ w: 0, h: 0 });
  const wall = useQuery({ queryKey: ["drawField", null], queryFn: () => api.drawField(null), staleTime: 5 * 60_000 });
  const opps = useQuery({ queryKey: ["opportunities"], queryFn: api.opportunities, staleTime: 5 * 60_000 }), five = useFiveToday();
  const likes = (((me.data as { interests?: string[] } | undefined)?.interests) ?? []).slice(0, 8);
  // the interest of yours somebody posted in last
  const boards = useQueries({ queries: likes.map((n) => ({ queryKey: ["interestPosts", n], queryFn: () => api.interestPosts(n) as Promise<(Post & { created_at: string })[]>, staleTime: 5 * 60_000 })) });
  const board = likes.map((n, i) => ({ n, posts: boards[i].data ?? [] })).sort((a, b) => (b.posts[0]?.created_at ?? "").localeCompare(a.posts[0]?.created_at ?? ""))[0];
  const marks = (wall.data ?? []).filter((m) => m.kind !== "sticker" && (m.status === "approved" || m.mine)), jobs = (opps.data ?? []).slice(0, 4);

  const card = (key: string, title: string, open: () => void, kids: ReactNode, go?: string) => (
    <View key={key} style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden", minWidth: 0 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={open} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: wide ? 48 : 58, paddingHorizontal: 16, opacity: st.pressed || (st as { hovered?: boolean }).hovered ? 0.65 : 1 })}>
        <T size={wide ? 16 : 20} weight="display" asis style={{ flex: 1 }} lines={1}>{title}</T>{go ? <T size={13.5} weight="bold" color={c.muted2}>{go}</T> : null}<Icon name="expand" size={14} color={c.muted2} />
      </Pressable>
      {kids}
    </View>);
  const line = (key: string, press: () => void, face: ReactNode, title: string, said?: string | null, right?: ReactNode) => (
    <Pressable key={key} accessibilityRole="button" onPress={press} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 11, minHeight: wide ? 46 : 60, paddingHorizontal: 16, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
      {face}<T size={15} weight="bold" asis lines={1} style={{ flexShrink: said ? 1 : 0, flexGrow: said ? 0 : 1, maxWidth: said ? "62%" : undefined }}>{title}</T>{said ? <T size={13.5} color={c.muted2} asis lines={1} style={{ flex: 1, minWidth: 0 }}>{said}</T> : null}{right}
    </Pressable>);
  const add = async (id: string) => { setAsked((a) => ({ ...a, [id]: true })); try { await api.requestFriend(id); toast("request sent"); } catch (e) { setAsked((a) => ({ ...a, [id]: false })); toast(friendlyError(e)); } };

  // the newest marks, scattered over the card the way they are on the wall
  const H = wide ? 236 : 380, cell = wide ? 84 : 92, cols = Math.max(1, Math.floor((box.w - 16) / cell)), rows = Math.max(1, Math.floor((H - 8) / cell)), put = box.w ? [...marks].slice(0, cols * rows).sort((a, b) => rnd(a.id, 7) - rnd(b.id, 7)) : [];
  const cards = [
    card("wall", "the wall", () => router.push("/wall" as never),
      <Pressable accessibilityRole="button" accessibilityLabel="Open the wall" onPress={() => router.push("/wall" as never)} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: H })} style={{ height: H, ...({ backgroundImage: `radial-gradient(${c.ink}1F 1.2px, transparent 1.5px)`, backgroundSize: "22px 22px" } as object) }}>
        {put.map((m, i) => { const s = cell * (0.74 + rnd(m.id, 1) * 0.2), cw = (box.w - 16) / cols; return <View key={m.id} pointerEvents="none" style={{ position: "absolute", left: 8 + (i % cols) * cw + (cw - s) / 2 + (rnd(m.id, 2) - 0.5) * 16, top: 2 + Math.floor(i / cols) * cell + (cell - s) / 2 + (rnd(m.id, 3) - 0.5) * 10, transform: [{ rotate: `${(rnd(m.id, 4) - 0.5) * 26}deg` }] }}><DrawView strokes={m.strokes} size={s} /></View>; })}
        {!marks.length && !wall.isLoading ? <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><T size={15} weight="bold" color={c.muted2}>nobody's drawn yet. be first</T></View> : null}
      </Pressable>, marks.some((m) => m.mine) ? undefined : "leave yours"),
    five.length ? card("people", "people you may know", () => openFriends(), <View style={{ paddingBottom: 8 }}>{five.map((u) => line(u.id, () => router.push(`/u/${u.id}` as never), <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={wide ? 32 : 42} />, u.full_name, whyYou(u),
      asked[u.id] ? <T size={13.5} weight="bold" color={c.muted2}>asked</T> : <Pressable accessibilityRole="button" accessibilityLabel={`Add ${u.full_name}`} hitSlop={6} onPress={(e) => { e.stopPropagation(); void add(u.id); }} style={({ pressed }) => ({ width: 34, height: 30, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft })}><Icon name="plus" size={12} color={c.ink} stroke={2.8} /></Pressable>))}</View>) : null,
    jobs.length ? card("jobs", "opportunities", () => router.push("/opportunities" as never), <View style={{ paddingBottom: 8 }}>{jobs.map((o) => line(o.id, () => router.push("/opportunities" as never), <Icon name={o.kind === "research" ? "cap" : o.kind === "volunteer" ? "heart" : "briefcase"} size={17} color={c.ink} />, o.title, o.who, o.pay ? <T size={13.5} color={c.muted2} asis lines={1}>{o.pay}</T> : null))}</View>, (opps.data ?? []).length > 4 ? `${(opps.data ?? []).length}` : undefined) : null,
    board ? card("board", board.n, () => router.push(`/interest/${encodeURIComponent(board.n)}` as never), <View style={{ paddingBottom: 8 }}>{board.posts.slice(0, 4).map((x) => line(x.id, () => router.push(`/post/${x.id}` as never), <Avatar name={x.author?.full_name ?? "?"} path={x.author?.avatar_path ?? null} id={x.author?.id} size={wide ? 28 : 38} />, x.title ?? x.body ?? "a photo", x.title ? x.body : null, x.replies ? <T size={13.5} color={c.muted2}>{x.replies}</T> : null))}
      {!board.posts.length ? <T size={15} color={c.muted2} style={{ paddingHorizontal: 16, paddingBottom: 10 }}>nobody's posted here yet</T> : null}</View>, "post") : null].filter(Boolean) as ReactNode[];
  // two columns on a computer, each as tall as what's in it
  const gap = wide ? 16 : 12, cols2 = [cards.filter((_, i) => i % 2 === 0), cards.filter((_, i) => i % 2 === 1)];
  return <View style={{ marginTop: wide ? 34 : 24, gap, flexDirection: wide ? "row" : "column", alignItems: wide ? "flex-start" : "stretch" }}>{wide ? cols2.map((g, i) => <View key={i} style={{ flex: 1, minWidth: 0, gap }}>{g}</View>) : cards}</View>;
}
