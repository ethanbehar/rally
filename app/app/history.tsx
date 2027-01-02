// "your history": only you see this. the tasks you posted and did, the events you saved or went to, and what
// you've posted, including things that have left the feed.
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Platform, Pressable, Share, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Empty, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { useMe } from "@/hooks/data";
import { EventCard, PostCard, TaskCard } from "@/components/FeedCards";
import { ago } from "@/lib/format";
import { friendlyError, supabase } from "@/lib/supabase";
import { taskPay } from "@/lib/taskFlow";
import { useColors, rad } from "@/lib/theme";
import { PhotoHero } from "@/components/PhotoHero";

type Tab = "tasks" | "events" | "posts";

export default function History() {
  const c = useColors();
  const me = useMe();
  const id = me.data?.id;
  const [tab, setTab] = useState<Tab>("tasks");
  const card = "id, full_name, avatar_path", orgCard = "id, name, initials, logo_path, color, kind";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const get = async (r: PromiseLike<{ data: any; error: unknown }>) => { const { data, error } = await r; if (error) throw error; return (data ?? []) as any[]; };
  const tasks = useQuery({ queryKey: ["history", "tasks", id], enabled: !!id && tab === "tasks", queryFn: () => get(supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card}), claimer:profiles!tasks_claimer_id_fkey(${card})`).or(`poster_id.eq.${id},claimer_id.eq.${id}`).order("created_at", { ascending: false }).limit(40)) });
  const events = useQuery({ queryKey: ["history", "events", id], enabled: !!id && tab === "events", queryFn: async () => (await get(supabase.from("event_rsvps").select(`status, checked_in_at, event:events(*, org:orgs(${orgCard}), host:profiles!events_host_user_id_fkey(${card}), dates:event_dates(*))`).eq("user_id", id!).neq("status", "not_going").limit(60))).filter((r) => r.event).sort((a, b) => b.event.starts_at.localeCompare(a.event.starts_at)) });
  const posts = useQuery({ queryKey: ["history", "posts", id], enabled: !!id && tab === "posts", queryFn: () => get(supabase.from("posts").select(`*, author:profiles!posts_author_id_fkey(${card}), org:orgs(${orgCard})`).eq("author_id", id!).is("deleted_at", null).order("created_at", { ascending: false }).limit(40)) });
  const q = tab === "tasks" ? tasks : tab === "events" ? events : posts;
  // each as it was in the feed, with what came of it over the top
  const shown = (key: string, said: string, node: React.ReactNode) => <View key={key} style={{ gap: 6 }}><T size={13} weight="bold" color={c.muted2} style={{ paddingLeft: 2 }}>{said}</T>{node}</View>;
  const taskSaid = (t: any) => `${t.poster_id === id ? "you posted it" : "you did it"} · ${t.status === "completed" ? "done" : t.status === "cancelled" ? (t.expired ? "came down" : "cancelled") : t.status === "open" ? "still open" : "in progress"} · ${ago(t.created_at)}`;   // eslint-disable-line @typescript-eslint/no-explicit-any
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
      <Segmented look="tabs" options={[["tasks", "tasks"], ["events", "events"], ["posts", "posts"]]} value={tab} onChange={setTab} />
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? (
        <Empty title={tab === "tasks" ? "no tasks yet" : tab === "events" ? "no events yet" : "no posts yet"} sub={tab === "tasks" ? "tasks you post or do show up here" : tab === "events" ? "events you save or go to show up here" : "what you post stays here after it leaves the feed"} />
      ) : (
        <View style={{ gap: 18 }}>
          {tab === "tasks" ? (tasks.data ?? []).map((t) => shown(t.id, taskSaid(t), <TaskCard task={t} bigOK={false} />))
            : tab === "events" ? (events.data ?? []).map((r) => { const past = new Date(r.event.starts_at).getTime() < now; return shown(r.event.id, r.checked_in_at ? "you were there" : past ? (r.status === "going" ? "you went" : "you saved it") : r.status === "going" ? "you're going" : "you saved it", <EventCard compact item={{ type: "event", at: r.event.created_at, event: r.event, saved: [], total: 0, mine: r.status === "going" ? "going" : "saved" }} onSave={async (e, next) => { try { await api.rsvp(e.id, next ?? "not_going"); void events.refetch(); } catch (x) { toast(friendlyError(x)); } }} />); })
            : (posts.data ?? []).map((p) => shown(p.id, `${now - new Date(p.created_at).getTime() > 7 * 86400e3 ? "off the feed" : "in the feed"} · ${ago(p.created_at)}`, <PostCard post={p} />))}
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
