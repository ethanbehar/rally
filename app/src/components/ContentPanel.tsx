// What people respond to, for rally's team: the daily drop's questions, the photo of the week, and what gets posted
// (events, tasks, posts): which kinds, the words that keep coming up, and what drew the most interest. Same one-colour
// style as the numbers tab.
import { useQuery } from "@tanstack/react-query";
import { polished } from "@/lib/frost";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Empty, Loading, Row, Segmented, T } from "@/components/ui";
import { Bars, Columns, Panel, Section, Stat, StatGrid, Sub } from "@/components/Viz";
import * as api from "@/lib/api";
import { useColors, rad } from "@/lib/theme";

const short = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();

function Words({ words }: { words: { w: string; n: number }[] }) {
  const c = useColors();
  if (!words.length) return <T size={12.5} color={c.muted2}>not enough yet</T>;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {words.map((w) => <View key={w.w} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 28, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: c.soft }}><T size={12.5} weight="bold" asis>{w.w}</T><T size={11.5} color={c.muted2}>{w.n}</T></View>)}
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
  const rx = useQuery({ queryKey: ["contentReactions", days, school ?? null], queryFn: () => api.contentReactions(Number(days), school ?? null) });
  const X = rx.data;
  const range = `last ${days} days`;
  return (
    <View style={{ gap: 10 }}>
      <Segmented options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} value={days} onChange={setDays} />
      {q.isLoading ? <Loading /> : !d ? <Empty quiet title="no numbers yet" sub="they show up as people post and answer" /> : (() => {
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

            {X ? (
              <Section title="how people react" sub={range} pages={[
                { key: "fb", label: "\"how was it\"", node: (
                  <View style={{ gap: 8 }}>
                    <StatGrid per={2}>{[
                      <Stat key="a" bare n={X.feedback.answered} label="answered" sub={`${X.feedback.skipped} skipped`} />,
                      <Stat key="l" bare n={X.feedback.answered ? Math.round((X.feedback.loved / X.feedback.answered) * 100) : null} suffix="%" label="loved it" />,
                    ]}</StatGrid>
                    <Bars rows={[{ label: "loved it", value: X.feedback.loved }, { label: "it was ok", value: X.feedback.ok }, { label: "not for me", value: X.feedback.not }]} total={X.feedback.answered} />
                  </View>
                ) },
                { key: "loved", label: "most loved events", node: X.feedback.events.length ? <TopList rows={X.feedback.events.map((e) => ({ key: e.id, title: e.title, meta: `${e.loved_pct}% loved · ${e.n}`, go: `/event/${e.id}` }))} /> : <T size={12.5} color={c.muted2}>needs 2+ answers an event</T> },
                { key: "kinds", label: "by kind of event", node: X.feedback.kinds.length ? <Bars rows={X.feedback.kinds.map((k) => ({ label: `${k.k} · ${k.n} answers`, value: k.loved_pct }))} max={100} /> : <T size={12.5} color={c.muted2}>nothing yet</T> },
                { key: "posts", label: "posts", node: X.posts.length ? (
                  <View>{X.posts.map((p2, i) => (
                    <Row key={p2.k} gap={8} style={{ minHeight: 36, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
                      <T size={13} weight="bold" style={{ flex: 1 }}>{p2.k === "text" ? "updates" : p2.k === "new_org" ? "new orgs" : p2.k} · {p2.n}</T>
                      <T size={12} color={c.muted2}>{p2.reactions} reactions · {p2.comments} comments each</T>
                    </Row>
                  ))}</View>
                ) : <T size={12.5} color={c.muted2}>nothing yet</T> },
                { key: "emoji", label: "reactions used", node: X.emoji.length ? <Bars rows={X.emoji.map((e) => ({ label: e.k, value: e.n }))} total={X.emoji.reduce((a2, e) => a2 + e.n, 0)} /> : <T size={12.5} color={c.muted2}>nothing yet</T> },
                { key: "shares", label: "shares", node: X.shares.length ? <Bars rows={X.shares.map((e) => ({ label: `${e.k} · ${e.people} people`, value: e.n }))} /> : <T size={12.5} color={c.muted2}>tracking from now on</T> },
                { key: "dropk", label: "drop by kind", node: X.drop_kinds.length ? <Bars rows={X.drop_kinds.map((k) => ({ label: `${k.k === "text" ? "typed" : k.k === "scale" ? "1 to 10" : "pick one"} · ${k.days} days`, value: Number(k.avg) }))} /> : <T size={12.5} color={c.muted2}>nothing yet</T> },
                { key: "themes", label: "photo themes", node: X.potw_themes.length ? <Bars rows={X.potw_themes.map((k) => ({ label: `${k.k} · ${k.entries} photos`, value: k.voters }))} /> : <T size={12.5} color={c.muted2}>nothing yet</T> },
              ]} />
            ) : null}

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
      <Pressable onPress={onOpen} style={({ pressed }) => ({ height: 40, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)), alignItems: "center", justifyContent: "center" })}><T size={13.5} weight="bold">see all of it</T></Pressable>
    </Panel>
  );
}
