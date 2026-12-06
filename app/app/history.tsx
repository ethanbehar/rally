// "your history": only you see this. the tasks you posted and did, the events you saved or went to, and what
// you've posted, including things that have left the feed.
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Empty, Loading, Row, Screen, Segmented, T } from "@/components/ui";
import { useMe } from "@/hooks/data";
import { ago, when } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { taskPay } from "@/lib/taskFlow";
import { useColors, rad } from "@/lib/theme";

type Tab = "tasks" | "events" | "posts";

export default function History() {
  const c = useColors();
  const me = useMe();
  const id = me.data?.id;
  const [tab, setTab] = useState<Tab>("tasks");
  const tasks = useQuery({ queryKey: ["history", "tasks", id], enabled: !!id, queryFn: async () => ((await supabase.from("tasks").select("id, title, status, expired, pay_cents, reward_text, poster_id, claimer_id, created_at, completed_at").or(`poster_id.eq.${id},claimer_id.eq.${id}`).order("created_at", { ascending: false }).limit(80)).data ?? []) as any[] });
  const events = useQuery({ queryKey: ["history", "events", id], enabled: !!id, queryFn: async () => (((await supabase.from("event_rsvps").select("status, checked_in_at, event:events(id, title, starts_at, location_name)").eq("user_id", id!).neq("status", "not_going").limit(200)).data ?? []) as any[]).filter((r) => r.event).sort((a, b) => b.event.starts_at.localeCompare(a.event.starts_at)) });
  const posts = useQuery({ queryKey: ["history", "posts", id], enabled: !!id, queryFn: async () => ((await supabase.from("posts").select("id, title, body, kind, created_at").eq("author_id", id!).is("deleted_at", null).order("created_at", { ascending: false }).limit(80)).data ?? []) as any[] });
  const q = tab === "tasks" ? tasks : tab === "events" ? events : posts;
  const row = (key: string, title: string, sub: string, tag: string, tagInk: string, go: () => void, first: boolean) => (
    <Pressable key={key} onPress={go} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 58, paddingHorizontal: 14, paddingVertical: 9, borderTopWidth: first ? 0 : 1, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
      <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis lines={1}>{title}</T><T size={12.5} color={c.muted2} asis lines={1}>{sub}</T></View>
      <T size={12} weight="black" color={tagInk}>{tag}</T>
      <Icon name="chevron" size={12} color={c.muted} />
    </Pressable>
  );
  const taskTag = (t: any): [string, string] => t.status === "completed" ? ["done", c.money] : t.status === "cancelled" ? [t.expired ? "came down" : "cancelled", c.muted2] : t.status === "open" ? ["open", c.roseInk] : ["in progress", c.roseInk];
  const now = Date.now();
  return (
    <Screen title="your history">
      <Row gap={6}><Icon name="eyeoff" size={13} color={c.muted2} /><T size={12.5} color={c.muted2}>only you can see this</T></Row>
      <Segmented look="tabs" options={[["tasks", "tasks"], ["events", "events"], ["posts", "posts"]]} value={tab} onChange={setTab} />
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? (
        <Empty title={tab === "tasks" ? "no tasks yet" : tab === "events" ? "no events yet" : "no posts yet"} sub={tab === "tasks" ? "tasks you post or do show up here" : tab === "events" ? "events you save or go to show up here" : "what you post stays here after it leaves the feed"} />
      ) : (
        <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
          {tab === "tasks" ? (tasks.data ?? []).map((t, i) => { const [tag, ink] = taskTag(t); return row(t.id, t.title, `${t.poster_id === id ? "you posted" : "you did"} · ${taskPay(t)} · ${ago(t.created_at)}`, tag, ink, () => router.push(`/task/${t.id}`), !i); })
            : tab === "events" ? (events.data ?? []).map((r, i) => { const past = new Date(r.event.starts_at).getTime() < now; return row(r.event.id, r.event.title, `${when(r.event.starts_at)}${r.event.location_name ? " · " + r.event.location_name : ""}`, r.checked_in_at ? "checked in" : past ? (r.status === "going" ? "went" : "saved") : r.status === "going" ? "going" : "saved", r.checked_in_at || (past && r.status === "going") ? c.money : c.muted2, () => router.push(`/event/${r.event.id}`), !i); })
            : (posts.data ?? []).map((p, i) => row(p.id, p.title ?? (p.body ?? "").slice(0, 60) ?? "post", `${p.kind === "recap" ? "recap" : "post"} · ${ago(p.created_at)}`, now - new Date(p.created_at).getTime() > 7 * 86400e3 ? "off the feed" : "in the feed", c.muted2, () => router.push(`/post/${p.id}`), !i))}
        </View>
      )}
    </Screen>
  );
}
