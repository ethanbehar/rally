// "your history": only you see this. the tasks you posted and did, the events you saved or went to, and what
// you've posted, including things that have left the feed.
import { useWide } from "@/lib/wide";
import { Embedded } from "@/components/ui";
import { useContext } from "react";
import SettingsHost from "@/components/SettingsHost";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Platform, Pressable, Share, View } from "react-native";
import { Image } from "expo-image";
import { Icon, type IconName } from "@/components/Icon";
import { Button, Empty, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { useMe } from "@/hooks/data";
import { ago } from "@/lib/format";
import { friendlyError, publicUrl, supabase } from "@/lib/supabase";
import { taskPay } from "@/lib/taskFlow";
import { useColors, rad } from "@/lib/theme";
import { PhotoHero } from "@/components/PhotoHero";

type Tab = "tasks" | "events" | "posts";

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
  const q = tab === "tasks" ? tasks : tab === "events" ? events : posts;
  // small, with its picture, and one line on what came of it
  const shown = (key: string, to: string, title: string, said: string, pic: string | null | undefined, icon: IconName, tint: string) => (
    <Pressable key={key} accessibilityRole="button" onPress={() => router.push(to as never)} style={(st) => ({ borderRadius: rad.md, overflow: "hidden", borderWidth: 1, borderColor: c.div, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : c.card })}>
      <View style={{ height: 92, alignItems: "center", justifyContent: "center", backgroundColor: tint }}>{pic ? <Image source={{ uri: publicUrl("media", pic)! }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name={icon} size={22} color={c.ink} />}</View>
      <View style={{ paddingHorizontal: 10, paddingVertical: 8 }}><T size={14} weight="bold" asis lines={1}>{title}</T><T size={12.5} color={c.muted2} lines={1}>{said}</T></View>
    </Pressable>);
  const taskSaid = (t: any) => `${t.poster_id === id ? "posted" : "did it"} · ${t.status === "completed" ? "done" : t.status === "cancelled" ? (t.expired ? "came down" : "cancelled") : t.status === "open" ? "still open" : "in progress"} · ${ago(t.created_at)}`;   // eslint-disable-line @typescript-eslint/no-explicit-any
  const now = Date.now();
  const toast = useToast();
  const [data, setData] = useState(false);
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const body = JSON.stringify(await api.exportMyData(), null, 2);
      if (Platform.OS === "web") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([body], { type: "application/json" })); a.download = "my-rally-data.json"; a.click(); toast("downloaded · my-rally-data.json"); }
      else await Share.share({ message: body }).catch(() => {});
      setData(false);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Screen hero={<PhotoHero photo="ev/film2.jpg" title="your history" sub="only you can see this" />}>
      <Segmented look="tabs" options={[["events", "events"], ["tasks", "tasks"], ["posts", "posted"]]} value={tab} onChange={setTab} />
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? (
        <Empty title={tab === "tasks" ? "no tasks yet" : tab === "events" ? "no events yet" : "no posts yet"} sub={tab === "tasks" ? "tasks you post or do show up here" : tab === "events" ? "events you save or go to show up here" : "what you post stays here after it leaves the feed"} />
      ) : (
        <View style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(158px, 1fr))", gap: 10 } as object}>
          {tab === "tasks" ? (tasks.data ?? []).map((t) => shown(t.id, `/task/${t.id}`, t.title, taskSaid(t), t.photo_path, "dollar", c.blue))
            : tab === "events" ? (events.data ?? []).map((r) => { const past = new Date(r.event.starts_at).getTime() < now, day = new Date(r.event.starts_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase(); return shown(r.event.id, `/event/${r.event.id}`, r.event.title, `${r.checked_in_at ? "were there" : r.status === "going" ? (past ? "went" : "going") : "saved"} · ${day}`, r.event.cover_path, "cal", c.pink); })
            : (posts.data ?? []).map((p) => shown(p.id, `/post/${p.id}`, p.title || p.body || "a post", ago(p.created_at), p.image_paths?.[0], "chat", c.butter))}
        </View>
      )}
      <Row gap={8} style={{ marginTop: 6 }}>
        <Button kind="soft" icon="edit" label="my wall mark" style={{ flex: 1 }} onPress={() => router.push("/wall" as never)} />
        <Button kind="soft" icon="download" label="my data" style={{ flex: 1 }} onPress={() => setData(true)} />
      </Row>
      <Sheet open={data} onClose={() => setData(false)} title="download your data" sub="one file with everything rally holds that you made or that is about you">
        <Button label="download" icon="download" loading={busy} onPress={download} />
      </Sheet>
    </Screen>
  );
}
