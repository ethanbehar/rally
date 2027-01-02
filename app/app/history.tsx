// "your history": only you see this. the tasks you posted and did, the events you saved or went to, and what
// you've posted, including things that have left the feed.
import { useWide } from "@/lib/wide";
import { Embedded } from "@/components/ui";
import { useContext } from "react";
import SettingsHost from "@/components/SettingsHost";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { Icon, type IconName } from "@/components/Icon";
import { DashBox, DashRow } from "@/components/DashRow";
import { DrawView } from "@/components/Draw";
import { Empty, Loading, ModOnly, PageTabs, Screen, T } from "@/components/ui";
import * as api from "@/lib/api";
import { useMe } from "@/hooks/data";
import { ago } from "@/lib/format";
import { publicUrl, supabase } from "@/lib/supabase";
import { taskPay } from "@/lib/taskFlow";
import { useColors, rad } from "@/lib/theme";
import { PhotoHero } from "@/components/PhotoHero";

type Tab = "tasks" | "events" | "posts" | "comments" | "drawn" | "photos" | "places" | "sent" | "mod";
const TABS: [Tab, string][] = [["events", "events"], ["tasks", "tasks"], ["posts", "posts"], ["comments", "comments"], ["drawn", "drawings and drops"], ["photos", "photos"], ["places", "places"], ["sent", "sent to rally"]];
const NONE: Record<Tab, string> = { tasks: "no tasks yet", events: "no events yet", posts: "no posts yet", comments: "no comments yet", drawn: "no drawings or drops yet", photos: "no photos yet", places: "nowhere yet", sent: "nothing sent yet", mod: "nothing yet" };

/** on a computer it's a part of the settings popup, wherever you opened it from */
export default function History() { const wide = useWide(), inside = useContext(Embedded); return wide && !inside ? <SettingsHost start={{ open: "history" }} /> : <HistoryIn />; }
function HistoryIn() {
  const c = useColors();
  const me = useMe();
  const id = me.data?.id;
  const [tab, setTab] = useState<Tab>("events");
  const card = "id, full_name, avatar_path", orgCard = "id, name, initials, logo_path, color, kind";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const get = async (r: PromiseLike<{ data: any; error: unknown }>) => { const { data, error } = await r; if (error) throw error; return (data ?? []) as any[]; };
  const tasks = useQuery({ queryKey: ["history", "tasks", id], enabled: !!id && tab === "tasks", queryFn: () => get(supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card}), claimer:profiles!tasks_claimer_id_fkey(${card})`).or(`poster_id.eq.${id},claimer_id.eq.${id}`).order("created_at", { ascending: false }).limit(40)) });
  const events = useQuery({ queryKey: ["history", "events", id], enabled: !!id && tab === "events", queryFn: async () => (await get(supabase.from("event_rsvps").select(`status, checked_in_at, event:events(*, org:orgs(${orgCard}), host:profiles!events_host_user_id_fkey(${card}), dates:event_dates(*))`).eq("user_id", id!).neq("status", "not_going").limit(60))).filter((r) => r.event).sort((a, b) => b.event.starts_at.localeCompare(a.event.starts_at)) });
  const posts = useQuery({ queryKey: ["history", "posts", id], enabled: !!id && tab === "posts", queryFn: () => get(supabase.from("posts").select(`*, author:profiles!posts_author_id_fkey(${card}), org:orgs(${orgCard})`).eq("author_id", id!).is("deleted_at", null).order("created_at", { ascending: false }).limit(40)) });
  const own = tab === "events" || tab === "tasks" || tab === "posts", role = useQuery({ queryKey: ["myRole"], queryFn: api.myRole, staleTime: 600_000 }), team = role.data === "admin" || role.data === "mod";
  const did = useQuery({ queryKey: ["history", tab, id], enabled: !!id && !own, queryFn: () => api.myHistory(tab as "comments") });
  const q = own ? (tab === "tasks" ? tasks : tab === "events" ? events : posts) : did, rows = did.data ?? [], cards = own || tab === "drawn" || tab === "photos" || tab === "places";
  // small, with its picture, and one line on what came of it
  const shown = (key: string, to: string | null, title: string, said: string, pic: string | null | undefined, icon: IconName, tint: string, top?: React.ReactNode) => (
    <Pressable key={key} accessibilityRole={to ? "button" : undefined} disabled={!to} onPress={() => router.push(to as never)} style={(st) => ({ borderRadius: rad.md, overflow: "hidden", borderWidth: 1, borderColor: c.div, backgroundColor: to && st.pressed || to && (st as { hovered?: boolean }).hovered ? c.soft : c.card })}>
      <View style={{ height: 92, alignItems: "center", justifyContent: "center", backgroundColor: tint }}>{top ?? (pic ? <Image source={{ uri: publicUrl("media", pic)! }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name={icon} size={22} color={c.ink} />)}</View>
      <View style={{ paddingHorizontal: 10, paddingVertical: 8 }}><T size={14} weight="bold" asis lines={1}>{title}</T><T size={12.5} color={c.muted2} lines={1}>{said}</T></View>
    </Pressable>);
  const taskSaid = (t: any) => `${t.poster_id === id ? "posted" : "did it"} · ${t.status === "completed" ? "done" : t.status === "cancelled" ? (t.expired ? "came down" : "cancelled") : t.status === "open" ? "still open" : "in progress"} · ${ago(t.created_at)}`;   // eslint-disable-line @typescript-eslint/no-explicit-any
  const now = Date.now();
  const day = (at: string) => new Date(at).toLocaleDateString("en", { month: "short", day: "numeric", ...(new Date(at).getFullYear() === new Date().getFullYear() ? null : { year: "numeric" }) }).toLowerCase();
  const art = (x: api.Did) => shown(x.id, x.link, x.title, [x.said, day(x.at)].filter(Boolean).join(" · "), x.pic, tab === "photos" ? "camera" : "pin", x.words ? c.butter : tab === "drawn" ? c.card : c.blue,
    x.words ? <T size={15} weight="bold" asis lines={3} center style={{ paddingHorizontal: 12, lineHeight: 20 }}>{x.words}</T> : tab === "drawn" ? <DrawView strokes={x.strokes} sticker={x.sticker} color={x.color} size={80} /> : undefined);
  return (
    <Screen hero={<PhotoHero photo="ev/film2.jpg" title="your history" sub="only you can see this" />}>
      <PageTabs options={team ? [...TABS, ["mod", "mod actions"] as [Tab, string]] : TABS} value={tab} onChange={setTab} />
      {tab === "mod" ? <View style={{ flexDirection: "row" }}><ModOnly /></View> : null}
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? (
        tab === "drawn" ? <Empty title={NONE.drawn} action="leave your mark on the wall" onAction={() => router.push("/wall" as never)} /> : <Empty title={NONE[tab]} />
      ) : !cards ? (
        <DashBox>{rows.map((x, i) => <DashRow key={x.id} first={!i} title={x.title} more={[x.said]} at={day(x.at)} onPress={x.link ? () => router.push(x.link as never) : undefined} />)}</DashBox>
      ) : (
        <View style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(158px, 1fr))", gap: 10 } as object}>
          {!own ? rows.map(art) : tab === "tasks" ? (tasks.data ?? []).map((t) => shown(t.id, `/task/${t.id}`, t.title, taskSaid(t), t.photo_path, "dollar", c.blue))
            : tab === "events" ? (events.data ?? []).map((r) => { const past = new Date(r.event.starts_at).getTime() < now, day = new Date(r.event.starts_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase(); return shown(r.event.id, `/event/${r.event.id}`, r.event.title, `${r.checked_in_at ? "were there" : r.status === "going" ? (past ? "went" : "going") : "saved"} · ${day}`, r.event.cover_path, "cal", c.pink); })
            : (posts.data ?? []).map((p) => shown(p.id, `/post/${p.id}`, p.title || p.body || "a post", ago(p.created_at), p.image_paths?.[0], "chat", c.butter))}
        </View>
      )}
    </Screen>
  );
}
