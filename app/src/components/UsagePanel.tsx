import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { ActionList, Empty, Loading, Row, Segmented, Sheet, T } from "@/components/ui";
import { Bars, Columns, DayBars, Funnel, Grid, Heat, Panel, Shares, Split, Stat, StatGrid, Sub } from "@/components/Viz";
import { AppMap } from "@/components/AppMap";
import { ContentSummary } from "@/components/ContentPanel";
import * as api from "@/lib/api";
import { useColors } from "@/lib/theme";

const FEATURE_ICON: Record<string, IconName> = {
  "home feed": "home", "chats & friends": "chat", campus: "compass", map: "map", profiles: "smile", events: "cal", orgs: "people", "tasks & money": "dollar",
  posting: "edit", "places & passport": "pin", "housing & market": "box", services: "tool", deals: "star", "halls & class": "cap", schedule: "clock", notifications: "bell", other: "more",
};
const ACTION_ICON: Record<string, IconName> = {
  "went to events": "cal", "checked in at events": "check", "joined orgs": "people", "sent messages": "chat", "posted tasks": "dollar", "claimed tasks": "thumb",
  "made events": "plus", "checked in at places": "pin", "added friends": "addfriend", posted: "megaphone",
};

/** Every day from the first to today, so quiet days show as gaps instead of disappearing. */
function everyDay<R extends { day: string }>(rows: R[], blank: (day: string) => R): R[] {
  if (!rows.length) return rows;
  const by = new Map(rows.map((r) => [r.day, r]));
  const out: R[] = [];
  const end = new Date(); end.setHours(12, 0, 0, 0);
  for (let d = new Date(rows[0].day + "T12:00:00"); d <= end; d = new Date(d.getTime() + 864e5)) {
    const k = new Intl.DateTimeFormat("en-CA").format(d);
    out.push(by.get(k) ?? blank(k));
  }
  return out;
}
const sh = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();
/** What people are doing in rally, as pictures: who's here, what they use, who they are, when. Admins only. */
export function UsagePanel({ onContent }: { onContent?: () => void }) {
  const c = useColors();
  const [days, setDays] = useState<"1" | "7" | "30" | "90">("7");
  const [school, setSchool] = useState<string | null>(null);
  const [pickSchool, setPickSchool] = useState(false);
  const q = useQuery({ queryKey: ["overview", days, school], queryFn: () => api.analyticsOverview(Number(days), school) });
  const deep = useQuery({ queryKey: ["deepNumbers", days, school], queryFn: () => api.analyticsDeep(Math.max(7, Number(days)), school) });
  const x = deep.data;
  // the day-by-day charts always have three months behind them, to swipe back through
  const long = useQuery({ queryKey: ["deepNumbers", "90", school], queryFn: () => api.analyticsDeep(90, school) });
  const L = long.data ? { ...long.data, new_vs_back: everyDay(long.data.new_vs_back, (day) => ({ day, new: 0, back: 0 })) } : undefined;
  const d = q.data;
  const range = days === "1" ? "today" : `last ${days} days`;
  return (
    <View style={{ gap: 10 }}>
      {/* the period, and which school: one row */}
      <Row gap={8}>
        <View style={{ flex: 1 }}><Segmented options={[["1", "today"], ["7", "7d"], ["30", "30d"], ["90", "90d"]]} value={days} onChange={setDays} /></View>
        {d?.schools && d.schools.length > 1 ? (
          <Pressable accessibilityLabel="Pick a school" onPress={() => setPickSchool(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: pressed ? c.press : c.soft })}>
            <T size={13} weight="bold" asis>{school ? d.schools.find((x) => x.id === school)?.name ?? "school" : "all schools"}</T>
            <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} stroke={2.6} /></View>
          </Pressable>
        ) : null}
      </Row>
      <Sheet open={pickSchool} onClose={() => setPickSchool(false)} title="whose numbers">
        <ActionList items={[{ label: "all schools", icon: school ? undefined : "check", onPress: () => { setSchool(null); setPickSchool(false); } }, ...(d?.schools ?? []).map((x) => ({ label: x.name, icon: (school === x.id ? "check" : undefined) as IconName | undefined, onPress: () => { setSchool(x.id); setPickSchool(false); } }))] as never} />
      </Sheet>
      {q.isLoading ? <Loading /> : !d ? <Empty title="no numbers yet" sub="they show up as people use rally" /> : (() => {
        // a habit: on an average day, what share of this period's people opened rally
        const avgDay = d.daily.length ? d.daily.reduce((a, x) => a + x.people, 0) / d.daily.length : 0;
        const habit = d.people && days !== "1" ? Math.round((avgDay / d.people) * 100) : null;
        const pctOfActive = (n: number) => Math.round((n / Math.max(1, d.people)) * 100);
        return (
        <>
          {/* the numbers that say whether it's working, all in one card */}
          <StatGrid per={3}>{[
            <Stat key="a" bare n={d.people} before={d.people_before} label="active people" sub={range} />,
            <Stat key="b" bare n={d.today} label="active today" sub={`${d.sessions} visits`} />,
            <Stat key="c" bare n={d.signups} before={d.signups_before} label="new sign-ups" sub={range} />,
            <Stat key="d" bare n={d.came_back_pct} suffix="%" label="came back" sub="from last period" />,
            <Stat key="e" bare n={habit} suffix="%" label="daily habit" sub="of them, any day" />,
            <Stat key="f" bare n={d.users} label="accounts" sub={`${d.verified_pct ?? 0}% verified`} />,
          ]}</StatGrid>

          <Panel title="people each day" sub="dark: there for the first time · light: coming back. tap a day, swipe back for earlier weeks">
            {L ? <DayBars days={L.new_vs_back.map((r) => ({ day: r.day, a: r.new, b: r.back }))} detail={(i) => { const r = L.new_vs_back[i]; return `${r.new + r.back} people · ${r.new} new`; }} />
              : d.daily.length ? <Columns values={d.daily.map((x) => x.people)} /> : <T size={13} color={c.muted2}>nothing yet</T>}
          </Panel>

          {x ? (
            <>
              <StatGrid per={3}>{[
                <Stat key="d" bare n={x.dau} label="today" sub="people" />,
                <Stat key="w" bare n={x.wau} label="this week" sub="people" />,
                <Stat key="m" bare n={x.mau} label="this month" sub="people" />,
                <Stat key="s" bare n={x.session_min} suffix="m" label="a visit lasts" sub="the middle one" />,
                <Stat key="p" bare n={x.screens_per_session} label="pages a visit" />,
                <Stat key="v" bare n={x.sessions_per_person} label="visits each" sub={range} />,
              ]}</StatGrid>

              <Panel title="do they stick around" sub="people who joined each week (by the monday), and the share still opening rally 1 to 4 weeks later">
                {x.cohorts.length ? <Grid cols={["wk 1", "wk 2", "wk 3", "wk 4"]} rows={x.cohorts.map((k) => ({ label: sh(k.week), sub: `${k.size} joined`, cells: [k.w1, k.w2, k.w3, k.w4] }))} /> : <T size={13} color={c.muted2}>nobody's joined in the last 8 weeks</T>}
              </Panel>

              <Panel title="accounts over time" sub="real accounts at the end of each week">
                {x.growth.length ? <Columns values={x.growth.map((g) => g.total)} labels={[sh(x.growth[0].week), sh(x.growth[x.growth.length - 1].week)]} /> : null}
              </Panel>
            </>
          ) : null}

          <Panel title="how far people get" sub="everyone who's signed up, all time · share of sign-ups">
            <Funnel steps={[{ label: "signed up", n: d.funnel.signed_up }, { label: "finished setup", n: d.funnel.set_up }, { label: "joined an org", n: d.funnel.joined_org }, { label: "went to an event", n: d.funnel.went_to_event }, { label: "sent a message", n: d.funnel.messaged }]} />
          </Panel>

          <Panel title="where people go" sub={`share of active people who opened each part, ${range}`}>
            <AppMap features={d.features} people={d.people} />
          </Panel>

          <Panel title="what people did" sub="real actions, not taps · people who did it">
            {d.actions.some((a) => a.count > 0)
              ? <Bars rows={d.actions.filter((a) => a.count > 0).sort((a, b) => b.people - a.people).map((a) => ({ label: a.name, value: a.people, icon: ACTION_ICON[a.name] ?? "star" }))} total={d.people} />
              : <T size={13} color={c.muted2}>nothing yet</T>}
          </Panel>

          {x && x.made.length ? (
            <Panel title="what got made" sub={range}>
              {(() => {
                const sum = (k: "messages" | "events" | "tasks" | "posts" | "comments") => x.made.reduce((a, r) => a + r[k], 0);
                return (
                  <>
                    {L ? <DayBars days={L.made.map((r) => ({ day: r.day, a: r.messages }))} height={60} detail={(i) => { const r = L.made[i]; return `${r.messages} messages · ${r.comments} comments · ${r.events} events · ${r.posts} posts · ${r.tasks} tasks`; }} /> : null}
                    <Bars rows={[{ label: "messages", value: sum("messages"), icon: "chat" }, { label: "comments", value: sum("comments"), icon: "reply" }, { label: "events", value: sum("events"), icon: "cal" }, { label: "posts", value: sum("posts"), icon: "megaphone" }, { label: "tasks", value: sum("tasks"), icon: "dollar" }]} />
                  </>
                );
              })()}
            </Panel>
          ) : null}

          {x && x.orgs.length ? (
            <Panel title="busiest orgs" sub={`messages in their chats, new members and events · ${range}`}>
              {x.orgs.map((o, i) => (
                <Pressable key={o.id} onPress={() => router.push(`/org/${o.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 38, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.6 : 1 })}>
                  <T size={12} weight="black" color={c.muted2} style={{ width: 16 }}>{i + 1}</T>
                  <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
                  <T size={12} color={c.muted2}>{o.messages} msgs · +{o.joined} · {o.events} events</T>
                </Pressable>
              ))}
            </Panel>
          ) : null}

          <Panel title="who's using it" sub={`the ${d.people} people active ${range}`}>
            <Sub>what they've done on rally</Sub>
            <Shares rows={[{ label: "in an org", pct: d.kinds.in_an_org }, { label: "run an org", pct: d.kinds.officers }, { label: "have a friend here", pct: d.kinds.has_friends }, { label: "share where they are", pct: d.kinds.shares_location }, { label: "posted or did a task", pct: d.kinds.did_task }]} />
            <Sub>how often they come</Sub>
            <Split parts={[{ label: "once", value: d.regulars.once }, { label: "2–3 visits", value: d.regulars.few }, { label: "4–9 visits", value: d.regulars.often }, { label: "10+ visits", value: d.regulars.daily }]} />
            <Sub>class year</Sub>
            <Split parts={d.years.map((y) => ({ label: y.k === "not set" ? "not set" : `class of '${y.k.slice(2)}`, value: y.n }))} />
            <Sub>on</Sub>
            <Split parts={d.platforms.map((p) => ({ label: p.k === "ios" ? "iphone app" : p.k === "android" ? "android" : p.k === "web" ? "web / home screen" : p.k, value: p.n }))} />
            {d.majors.length ? <><Sub>top majors</Sub><Shares rows={d.majors.map((m) => ({ label: m.k, pct: pctOfActive(m.n) }))} /></> : null}
          </Panel>

          {onContent ? <ContentSummary school={school} onOpen={onContent} /> : null}

          {x && x.notes.length ? (
            <Panel title="notifications" sub={`sent, and the share opened · ${range}`}>
              <Shares rows={x.notes.map((n) => ({ label: `${n.kind.replace(/_/g, " ")} · ${n.sent} sent`, pct: n.read_pct }))} />
            </Panel>
          ) : null}

          <Panel title="when people use it" sub="visits by day and hour, new york time">
            <Heat cells={d.when} />
          </Panel>

          {x && x.versions.length ? (
            <Panel title="app versions" sub="what people are running">
              <Bars rows={x.versions.map((v) => ({ label: v.k, value: v.n }))} total={x.versions.reduce((a, v) => a + v.n, 0)} />
            </Panel>
          ) : null}

          {!school && d.schools.length ? (
            <Panel title="by school" sub="active people">
              <Bars rows={[...d.schools].sort((a, b) => b.active - a.active).map((s) => ({ label: s.name, value: s.active }))} />
            </Panel>
          ) : null}

          {d.searches.length ? (
            <Panel title="what people search for" sub="things to add if nothing comes up">
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {d.searches.map((s) => <View key={s.q} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 9, backgroundColor: c.soft }}><T size={12.5} weight="bold" asis>{s.q}</T><T size={11.5} color={c.muted2}>{s.count}</T></View>)}
              </View>
            </Panel>
          ) : null}
        </>
        );
      })()}
    </View>
  );
}
