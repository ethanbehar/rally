import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { type IconName } from "@/components/Icon";
import { Empty, Loading, Row, Segmented, T } from "@/components/ui";
import { Bars, Columns, Funnel, Heat, Meter, Panel, Split, Stat } from "@/components/Viz";
import { AppMap } from "@/components/AppMap";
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

/** What people are doing in rally, as pictures: who's here, what they use, who they are, when. Admins only. */
export function UsagePanel() {
  const c = useColors();
  const [days, setDays] = useState<"1" | "7" | "30" | "90">("7");
  const [school, setSchool] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["overview", days, school], queryFn: () => api.analyticsOverview(Number(days), school) });
  const d = q.data;
  const chip = (on: boolean) => ({ height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1.5, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", justifyContent: "center" as const });
  const range = days === "1" ? "today" : `last ${days} days`;
  return (
    <View style={{ gap: 12 }}>
      <Segmented options={[["1", "today"], ["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} value={days} onChange={setDays} />
      {d?.schools && d.schools.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Pressable onPress={() => setSchool(null)} style={chip(!school)}><T size={13} weight="bold" color={!school ? c.bg : c.ink}>every school</T></Pressable>
          {d.schools.map((s) => <Pressable key={s.id} onPress={() => setSchool(s.id)} style={chip(school === s.id)}><T size={13} weight="bold" asis color={school === s.id ? c.bg : c.ink}>{s.name}</T></Pressable>)}
        </ScrollView>
      ) : null}
      {q.isLoading ? <Loading /> : !d ? <Empty title="no numbers yet" sub="they show up as people use rally" /> : (
        <>
          <Row gap={8}>
            <Stat n={d.people} before={d.people_before} label="people used it" />
            <Stat n={d.today} label="today" sub={`${d.sessions} visits ${range}`} />
          </Row>
          <Row gap={8}>
            <Stat n={d.signups} before={d.signups_before} label="new sign-ups" />
            <Stat n={d.came_back_pct} suffix="%" label="came back" sub="of last period's people" />
            <Stat n={d.users} label="accounts" sub={`${d.verified_pct ?? 0}% verified`} />
          </Row>

          <Panel title="where people go" sub={`the app as a phone: share of active people who opened each part, ${range}`}>
            <AppMap features={d.features} people={d.people} />
          </Panel>

          <Panel title="people each day" sub={range}>
            {d.daily.length ? <Columns values={d.daily.map((x) => x.people)} labels={[d.daily[0].day, d.daily[d.daily.length - 1].day].map((x) => new Date(x + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase())} /> : <T size={13} color={c.muted2}>nothing yet</T>}
          </Panel>

          <Panel title="what people use" sub="share of people who opened each part of the app">
            {d.features.length ? <Bars total={d.people} rows={d.features.filter((f) => f.name !== "other").slice(0, 12).map((f) => ({ label: f.name, value: f.people, icon: FEATURE_ICON[f.name] ?? "more", note: f.before ? `${f.views} views · ${f.people >= f.before ? "up" : "down"} from ${f.before} people before` : `${f.views} views` }))} /> : <T size={13} color={c.muted2}>nothing yet</T>}
          </Panel>

          <Panel title="what people did" sub="from what actually happened, not just taps">
            <Bars rows={d.actions.filter((a) => a.count > 0).sort((a, b) => b.people - a.people).map((a) => ({ label: a.name, value: a.people, icon: ACTION_ICON[a.name] ?? "star", note: `${a.count} times` }))} total={d.people} />
          </Panel>

          <Panel title="how far people get" sub="everyone who's signed up, all time">
            <Funnel steps={[{ label: "signed up", n: d.funnel.signed_up }, { label: "finished setup", n: d.funnel.set_up }, { label: "joined an org", n: d.funnel.joined_org }, { label: "went to an event", n: d.funnel.went_to_event }, { label: "sent a message", n: d.funnel.messaged }]} />
          </Panel>

          <Panel title="who's using it" sub={`the ${d.people} people active ${range}`}>
            <T size={12.5} weight="bold" color={c.muted2}>class year</T>
            <Split parts={d.years.map((y) => ({ label: y.k === "not set" ? "not set" : `'${y.k.slice(2)}`, value: y.n }))} />
            <T size={12.5} weight="bold" color={c.muted2}>how often they come</T>
            <Split parts={[{ label: "once", value: d.regulars.once }, { label: "2–3 visits", value: d.regulars.few }, { label: "4–9", value: d.regulars.often }, { label: "10+", value: d.regulars.daily }]} />
            <T size={12.5} weight="bold" color={c.muted2}>on</T>
            <Split parts={d.platforms.map((p) => ({ label: p.k === "ios" ? "iphone app" : p.k === "android" ? "android" : p.k === "web" ? "web / home screen" : p.k, value: p.n }))} />
            <View style={{ gap: 10, marginTop: 4 }}>
              <Meter pct={d.kinds.in_an_org} label="are in an org" />
              <Meter pct={d.kinds.officers} label="run an org" />
              <Meter pct={d.kinds.has_friends} label="have a friend on rally" />
              <Meter pct={d.kinds.shares_location} label="share where they are" />
              <Meter pct={d.kinds.did_task} label="posted or did a task" />
            </View>
            {d.majors.length ? <><T size={12.5} weight="bold" color={c.muted2}>top majors</T><Bars rows={d.majors.map((m) => ({ label: m.k, value: m.n }))} total={d.people} /></> : null}
          </Panel>

          <Panel title="when people use it" sub="visits by day and hour, new york time">
            <Heat cells={d.when} />
          </Panel>

          {!school && d.schools.length ? (
            <Panel title="by school">
              <Bars rows={[...d.schools].sort((a, b) => b.active - a.active).map((s) => ({ label: s.name, value: s.active, note: `${s.users} accounts · ${s.orgs} orgs on rally` }))} />
            </Panel>
          ) : null}

          {d.searches.length ? (
            <Panel title="what people search for" sub="things to add if nothing comes up">
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {d.searches.map((s) => <View key={s.q} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 30, paddingHorizontal: 10, borderRadius: 9, backgroundColor: c.soft }}><T size={13} weight="bold" asis>{s.q}</T><T size={12} color={c.muted2}>{s.count}</T></View>)}
              </View>
            </Panel>
          ) : null}
        </>
      )}
    </View>
  );
}
