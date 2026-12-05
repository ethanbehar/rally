// What people respond to, for rally's team: the daily drop's questions, the photo of the week, and what gets posted
// (events, tasks, posts): which kinds, the words that keep coming up, and what drew the most interest. Same one-colour
// style as the numbers tab.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Empty, Loading, Row, Segmented, T } from "@/components/ui";
import { Bars, Columns, Panel, Stat, StatGrid, Sub } from "@/components/Viz";
import * as api from "@/lib/api";
import { useColors } from "@/lib/theme";

const short = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();

function Words({ words }: { words: { w: string; n: number }[] }) {
  const c = useColors();
  if (!words.length) return <T size={12.5} color={c.muted2}>not enough yet</T>;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {words.map((w) => <View key={w.w} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 9, backgroundColor: c.soft }}><T size={12.5} weight="bold" asis>{w.w}</T><T size={11.5} color={c.muted2}>{w.n}</T></View>)}
    </View>
  );
}

/** A ranked list of things, each with its numbers written out; tap one to open it. */
function TopList({ rows }: { rows: { key: string; title: string; meta: string; go?: string }[] }) {
  const c = useColors();
  if (!rows.length) return <T size={12.5} color={c.muted2}>nothing yet</T>;
  return (
    <View>
      {rows.map((r, i) => (
        <Pressable key={r.key} disabled={!r.go} onPress={() => r.go && router.push(r.go as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.6 : 1 })}>
          <T size={12} weight="black" color={c.muted2} style={{ width: 16 }}>{i + 1}</T>
          <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{r.title}</T>
          <T size={12} color={c.muted2}>{r.meta}</T>
        </Pressable>
      ))}
    </View>
  );
}

export function ContentPanel({ school, onTab }: { school?: string | null; onTab?: (t: "drop" | "potw") => void }) {
  const c = useColors();
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const q = useQuery({ queryKey: ["contentInsights", days, school ?? null], queryFn: () => api.contentInsights(Number(days), school ?? null) });
  const d = q.data;
  const range = `last ${days} days`;
  return (
    <View style={{ gap: 10 }}>
      <Segmented options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} value={days} onChange={setDays} />
      {q.isLoading ? <Loading /> : !d ? <Empty title="no numbers yet" sub="they show up as people post and answer" /> : (() => {
        const dropDays = [...d.drops.days].reverse();
        const avgDrop = dropDays.length ? Math.round((dropDays.reduce((a, x) => a + x.answers, 0) / dropDays.length) * 10) / 10 : null;
        const potw = d.potw;
        return (
          <>
            <StatGrid per={3}>{[
              <Stat key="a" bare n={avgDrop} label="drop answers" sub="a day, on average" />,
              <Stat key="b" bare n={potw[0]?.entries ?? 0} label="photo entries" sub="this week" />,
              <Stat key="c" bare n={potw[1]?.voters ?? potw[0]?.voters ?? 0} label="photo voters" sub="last full week" />,
              <Stat key="d" bare n={d.events.total} label="events posted" sub={range} />,
              <Stat key="e" bare n={d.tasks.total} label="tasks posted" sub={d.tasks.claimed_pct != null ? `${d.tasks.claimed_pct}% got claimed` : range} />,
              <Stat key="f" bare n={d.posts.total} label="posts" sub={range} />,
            ]}</StatGrid>

            <Panel title="daily drop" sub="how many answer each day's question">
              {dropDays.length ? <Columns values={dropDays.map((x) => x.answers)} labels={[short(dropDays[0].day), short(dropDays[dropDays.length - 1].day)]} /> : <T size={12.5} color={c.muted2}>nothing yet</T>}
              <Sub>questions that get the most answers</Sub>
              <Bars rows={d.drops.top.map((x) => ({ label: x.body, value: Number(x.avg) }))} />
              <Pressable onPress={() => (onTab ? onTab("drop") : router.push("/admin?tab=drop" as never))} style={({ pressed }) => ({ alignSelf: "flex-start", height: 30, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}><T size={13} weight="bold" color={c.muted2}>edit the questions ›</T></Pressable>
            </Panel>

            <Panel title="photo of the week" sub="entries and voters, week by week">
              {potw.length ? (
                <View>
                  {potw.map((w, i) => (
                    <Row key={w.week} gap={8} style={{ height: 34, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
                      <T size={13} weight="bold" style={{ flex: 1 }}>week of {short(w.week)}</T>
                      <T size={12} color={c.muted2}>{w.entries} photos{w.album ? ` (${w.album} from albums)` : ""}</T>
                      <T size={12.5} weight="black" style={{ width: 70, textAlign: "right" }}>{w.voters} voted</T>
                    </Row>
                  ))}
                </View>
              ) : <T size={12.5} color={c.muted2}>nothing yet</T>}
              <Pressable onPress={() => (onTab ? onTab("potw") : router.push("/admin?tab=potw" as never))} style={({ pressed }) => ({ alignSelf: "flex-start", height: 30, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}><T size={13} weight="bold" color={c.muted2}>this week's photos ›</T></Pressable>
            </Panel>

            <Panel title="events" sub={`what gets posted, and what people go to · ${range}`}>
              <Sub>most interest (going, saved, comments)</Sub>
              <TopList rows={d.events.top.map((e) => ({ key: e.id, title: e.title, meta: `${e.going} going · ${e.saved} saved`, go: `/event/${e.id}` }))} />
              <Sub>by kind of org</Sub>
              <Bars rows={d.events.kinds.map((k) => ({ label: k.k, value: k.n }))} />
              <Sub>words that come up</Sub>
              <Words words={d.events.words} />
            </Panel>

            <Panel title="tasks" sub={`what people ask for help with · ${range}`}>
              <View style={{ flexDirection: "row", gap: 16 }}>
                <View><T size={18} weight="display">{d.tasks.avg_pay != null ? `$${d.tasks.avg_pay}` : "–"}</T><T size={11.5} color={c.muted2}>average pay</T></View>
                <View><T size={18} weight="display">{d.tasks.hours_to_claim != null ? `${d.tasks.hours_to_claim}h` : "–"}</T><T size={11.5} color={c.muted2}>to get claimed</T></View>
                <View><T size={18} weight="display">{d.tasks.claimed_pct != null ? `${d.tasks.claimed_pct}%` : "–"}</T><T size={11.5} color={c.muted2}>claimed</T></View>
              </View>
              <Sub>by kind</Sub>
              <Bars rows={d.tasks.kinds.map((k) => ({ label: `${k.k} · ${k.claimed_pct ?? 0}% claimed`, value: k.n }))} />
              <Sub>words that come up</Sub>
              <Words words={d.tasks.words} />
            </Panel>

            <Panel title="posts" sub={`updates, news and recaps · ${range}`}>
              <Sub>most reacted to</Sub>
              <TopList rows={d.posts.top.map((p) => ({ key: p.id, title: p.title || p.kind, meta: `${p.reactions} reactions · ${p.comments} comments`, go: `/post/${p.id}` }))} />
              <Sub>by kind</Sub>
              <Bars rows={d.posts.kinds.map((k) => ({ label: k.k === "text" ? "updates" : k.k === "new_org" ? "new orgs" : k.k, value: k.n }))} />
              <Sub>words that come up</Sub>
              <Words words={d.posts.words} />
            </Panel>
          </>
        );
      })()}
    </View>
  );
}

/** The short version for the numbers tab, with a way over to the full one. */
export function ContentSummary({ school, onOpen }: { school?: string | null; onOpen: () => void }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["contentInsights", "30", school ?? null], queryFn: () => api.contentInsights(30, school ?? null) });
  const d = q.data;
  if (!d) return null;
  const bestDrop = d.drops.top[0];
  const bestEvent = d.events.top[0];
  const topWord = d.tasks.words[0] ?? d.events.words[0];
  return (
    <Panel title="what people respond to" sub="last 30 days">
      {[
        bestDrop ? ["best drop question", `${bestDrop.body} · ${bestDrop.avg} answers`] : null,
        bestEvent ? ["most interest", `${bestEvent.title} · ${bestEvent.going} going`] : null,
        d.tasks.claimed_pct != null ? ["tasks claimed", `${d.tasks.claimed_pct}% · $${d.tasks.avg_pay ?? 0} average`] : null,
        topWord ? ["word that keeps coming up", topWord.w] : null,
      ].filter(Boolean).map((r, i) => (
        <Row key={i} gap={8} style={{ minHeight: 30 }}>
          <T size={12.5} color={c.muted2} style={{ width: 120 }}>{r![0]}</T>
          <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{r![1]}</T>
        </Row>
      ))}
      <Pressable onPress={onOpen} style={({ pressed }) => ({ height: 40, borderRadius: 12, backgroundColor: pressed ? c.press : c.soft, alignItems: "center", justifyContent: "center" })}><T size={13.5} weight="bold">see all of it</T></Pressable>
    </Panel>
  );
}
