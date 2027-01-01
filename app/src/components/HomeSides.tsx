// Home on a computer: the feed is the same feed as on a phone, in the middle. Either side of it, where a phone has
// nothing, a few notes are pinned up like a bulletin board: your orgs on the left, what's new and people you may know
// on the right. They hold still while the feed goes by.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Image } from "expo-image";
import { Animated, Pressable, View } from "react-native";
import { openPerson } from "@/components/PersonCard";
import { Avatar, Button, Row, T, useToast } from "@/components/ui";
import { useMyWeek, useNotifications, useSuggestions } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago, when } from "@/lib/format";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { bellDrawer } from "@/lib/wide";
import { mix } from "@/lib/vibes";

export const FEED_W = 640;
/** how wide the notes can be in this much room; 0 = no room for them */
export const sideRoom = (area: number) => { const w = Math.floor((area - FEED_W) / 2) - 52; return w < 200 ? 0 : Math.min(w, 290); };

/** The background's soft tints, in order. The page starts on the app's cream; once you've scrolled past the notes it drifts
 *  to the next one every few screens, slowly enough that you notice it has changed rather than see it change. */
const TINTS = ["#D9808A", "#6F93B4", "#8BA36B", "#DDA544", "#9A7FB8"];
export function HomeTint({ y, after }: { y: Animated.Value; /** how far down the notes and the top of the page go */ after: { current: number } }) {
  const c = useColors(), [n, setN] = useState(0);
  useEffect(() => { const id = y.addListener(({ value }) => { const past = value - after.current; setN(past < 0 ? 0 : 1 + Math.floor(past / 1700)); }); return () => y.removeListener(id); }, [y, after]);
  return <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: n ? mix(c.bg, TINTS[(n - 1) % TINTS.length], 0.17) : c.bg, transitionProperty: "background-color", transitionDuration: "1100ms" } as object} />;
}
/** They're part of the page: they scroll away with the top of the feed. */
export function HomeSides({ room, events }: { room: number; events: Soon[] }) {
  const side = (at: "left" | "right", kids: ReactNode) => (
    <View pointerEvents="box-none" style={{ position: "absolute", top: 20, [at]: -(30 + room), width: room, zIndex: 4, gap: 26 }}>{kids}</View>
  );
  return <>{side("left", <SoonNote events={events} />)}{side("right", <><NewNote /><PeopleNote /></>)}</>;
}

/** Just words on the page: no card, no pin. */
function Box({ title, all, children }: { title: string; all?: () => void; children: ReactNode }) {
  const c = useColors();
  return (
    <View>
      <Row gap={8} style={{ paddingHorizontal: 10, minHeight: 34 }}><T size={14} weight="black" color={c.muted2} style={{ flex: 1 }}>{title}</T>{all ? <T size={13} weight="bold" color={c.muted2} onPress={all}>see all</T> : null}</Row>
      {children}
    </View>
  );
}
function Line({ pic, title, sub, right, onPress }: { pic: ReactNode; title: string; sub?: string | null; right?: ReactNode; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 10, paddingVertical: 6, borderRadius: rad.md, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
      {pic}
      <View style={{ flex: 1, minWidth: 0 }}><T size={14} weight="bold" asis lines={2} style={{ lineHeight: 18 }}>{title}</T>{sub ? <T size={12.5} color={c.muted2} asis lines={1}>{sub}</T> : null}</View>
      {right}
    </Pressable>
  );
}

export type Soon = { id: string; title: string; at: string; cover: string | null; where?: string | null };
/** What's next: the things you're in first, then what's on. */
function SoonNote({ events }: { events: Soon[] }) {
  const c = useColors(), week = useMyWeek();
  const mine: Soon[] = ((week.data ?? []) as api.WeekItem[]).filter((i) => i.kind === "event" || i.kind === "hosting").map((i) => ({ id: i.id, title: i.title, at: i.at, cover: i.cover, where: i.where }));
  const list = [...mine, ...events.filter((e) => !mine.some((m) => m.id === e.id))].filter((e) => new Date(e.at).getTime() > Date.now() - 36e5).slice(0, 4).sort((a, b) => a.at.localeCompare(b.at));
  if (!list.length) return null;
  return (
    <Box title="coming up" all={() => router.push("/calendar" as never)}>
      {list.map((e) => { const d = new Date(e.at); return (
        <Line key={e.id} title={e.title} sub={when(e.at)} onPress={() => router.push(`/event/${e.id}` as never)}
          pic={e.cover ? <Image source={{ uri: publicUrl("media", e.cover)! }} style={{ width: 44, height: 44, borderRadius: rad.sm, backgroundColor: c.soft }} contentFit="cover" />
            : <View style={{ width: 44, height: 44, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><T size={17} weight="display">{d.getDate()}</T></View>} />
      ); })}
    </Box>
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
      <Box title={fresh.length ? "new for you" : "lately"} all={() => bellDrawer.set(true)}>
        {nReq ? <Line pic={<View style={{ width: 9, height: 9, borderRadius: 5, marginHorizontal: 4, backgroundColor: c.alert }} />} title={`${nReq} friend ${nReq === 1 ? "request" : "requests"}`} onPress={() => bellDrawer.set(true)} /> : null}
        {(fresh.length ? fresh : list).slice(0, nReq ? 2 : 3).map((n) => (
          <Line key={n.id} pic={<View style={{ width: 9, height: 9, borderRadius: 5, marginHorizontal: 4, backgroundColor: n.read_at ? c.grey1 : c.rose }} />} title={n.title} sub={ago(n.created_at)} onPress={() => (n.link ? router.push(n.link as never) : bellDrawer.set(true))} />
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
