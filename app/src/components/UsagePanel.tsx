import { useQuery } from "@tanstack/react-query";
import { polished } from "@/lib/frost";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { ActionList, Empty, Loading, Row, Segmented, Sheet, T } from "@/components/ui";
import { Bars, Change, DayBars, FunnelChart, Grid, Heat, LineChart, Section, Shares, Split, Stat, StatGrid } from "@/components/Viz";
import { ContentSummary } from "@/components/ContentPanel";
import { setTapView } from "@/components/TapMap";
import * as api from "@/lib/api";
import { useColors, rad } from "@/lib/theme";
import { BANNER_SCENES } from "@/components/ProfileBanner";

const FEATURE_ICON: Record<string, IconName> = {
  "home feed": "home", "chats & friends": "chat", campus: "compass", map: "map", profiles: "smile", events: "cal", orgs: "people", "tasks & money": "dollar",
  posting: "edit", "places & passport": "pin", "housing & market": "box", services: "tool", deals: "star", "halls & class": "cap", schedule: "clock", notifications: "bell", other: "more",
};
const USE_ICON: Record<string, IconName> = {
  messages: "chat", "asks in chats": "ask", "games in chats": "smile", plans: "walk", "going to events": "cal", "checking in at events": "check", comments: "reply",
  polls: "poll", "daily drop": "camera", drawings: "edit", "photo of the week": "camera", shoutouts: "megaphone", challenges: "fist", quests: "map", "egg hunt": "search",
  tasks: "dollar", places: "pin", "study spots": "cap", deals: "star", reviews: "thumb", market: "box", "following orgs": "flag",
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

const pctN = (n: number | null | undefined, of: number | null | undefined) => (n == null || !of ? "–%" : `${Math.round((n / of) * 100)}%`);
const topTwo = (U: api.Overview) => { const f = U.features.filter((x) => x.name !== "other"); return f.length >= 2 ? `${f[0].name} and ${f[1].name} lead` : f.length ? `${f[0].name} leads` : "nothing yet"; };
const madeLine = (x: api.DeepNumbers | undefined, range: string) => {
  if (!x) return "loading";
  const t = x.made.reduce((a, r) => ({ m: a.m + r.messages, e: a.e + r.events, p: a.p + r.posts }), { m: 0, e: 0, p: 0 });
  return `${t.m} messages · ${t.e} events · ${t.p} posts ${range}`;
};
type Health = "good" | "ok" | "low" | null;
const grade = (v: number | null | undefined, good: number, ok: number, lowerIsBetter = false): Health =>
  v == null ? null : lowerIsBetter ? (v <= good ? "good" : v <= ok ? "ok" : "low") : v >= good ? "good" : v >= ok ? "ok" : "low";
const trend = (now: number, before: number | null | undefined): Health => (!before ? null : now >= before ? "good" : now >= before * 0.9 ? "ok" : "low");

/** The six numbers that say whether rally is working, each with a dot (good / watch / low), and one plain sentence. */
function Glance({ days, range, d, R, x, f, errs }: { days: string; range: string; d: api.Overview; R?: api.Retention; x?: api.DeepNumbers; f?: api.FirstVisits; errs?: { people_hit: number; people_active: number } }) {
  const c = useColors();
  const dot = { good: c.sageInk, ok: c.butterInk, low: c.danger } as const;
  const got = f && f.opened && f.activated != null ? Math.round((f.activated / f.opened) * 100) : null;
  const sticky = x && x.mau ? Math.round((x.dau / x.mau) * 100) : null;
  const errPct = errs && errs.people_active ? Math.round((errs.people_hit / errs.people_active) * 1000) / 10 : null;
  const tiles: { n: number | null | undefined; suffix?: string; label: string; sub: string; h: Health; before?: number }[] = [
    { n: d.people, label: "active people", sub: range, h: trend(d.people, d.people_before), before: d.people_before },
    { n: d.signups, label: "new sign-ups", sub: range, h: trend(d.signups, d.signups_before), before: d.signups_before },
    { n: got, suffix: "%", label: "new people got going", sub: "did something real in 3 visits", h: grade(got, 50, 30) },
    { n: R?.day_n.w2, suffix: "%", label: "back in week 2", sub: "of people who signed up", h: grade(R?.day_n.w2, 30, 15) },
    { n: sticky, suffix: "%", label: "daily habit", sub: "of the month's people, on a day", h: grade(sticky, 25, 12) },
    { n: errPct, suffix: "%", label: "hit an error", sub: errs ? `of active people · ${range}` : "counted across all schools", h: grade(errPct, 2, 5, true) },
  ];
  // the one-line read: the worst thing first, otherwise the best
  const lows = tiles.filter((t) => t.h === "low").map((t) => t.label);
  const read = lows.length ? `watch: ${lows.join(", ")}.` : tiles.every((t) => t.h !== "ok") ? "the main numbers look healthy." : `mostly fine · keep an eye on ${tiles.filter((t) => t.h === "ok").map((t) => t.label).join(", ")}.`;
  return (
    <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
      <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 }}>
        <T size={12} weight="black" color={c.muted2}>at a glance · {days === "1" ? "today" : `${days} days`}</T>
        <T size={14.5} weight="bold" asis style={{ marginTop: 2 }}>{read}</T>
      </View>
      {[0, 1, 2].map((r) => (
        <View key={r} style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.div, marginTop: r ? 0 : 8 }}>
          {tiles.slice(r * 2, r * 2 + 2).map((t, j) => (
            <View key={t.label} style={{ flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 12, gap: 1, borderLeftWidth: j ? 1 : 0, borderLeftColor: c.div }}>
              <Row gap={6} style={{ alignItems: "baseline" }}>
                <T size={24} weight="display">{t.n == null ? "–" : `${t.n}${t.suffix ?? ""}`}</T>
                {t.before != null && t.n != null ? <Change now={t.n} before={t.before} /> : null}
                <View style={{ flex: 1 }} />
                {t.h ? <View accessibilityLabel={t.h === "good" ? "healthy" : t.h === "ok" ? "watch" : "low"} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: dot[t.h] }} /> : null}
              </Row>
              <T size={12.5} weight="bold" lines={1}>{t.label}</T>
              <T size={11} color={c.muted2} lines={1}>{t.sub}</T>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Only what crossed a line: the few things worth doing something about, each a tap from the detail. Nothing here
 *  when all's well. */
function NeedsLook({ d, R, f, F, FN, errs, mod, range }: { d: api.Overview; R?: api.Retention; f?: api.FirstVisits; F?: api.Flow; FN?: api.FeatureNumbers; errs?: { people_hit: number; people_active: number }; mod?: boolean; range: string }) {
  const c = useColors();
  const items: { text: string; go?: () => void }[] = [];
  if (errs && errs.people_hit >= 3) items.push({ text: `${errs.people_hit} people hit an error ${range}`, go: mod ? undefined : () => router.push("/admin?tab=errors" as never) });
  if (d.funnel.signed_up >= 10 && d.funnel.set_up / d.funnel.signed_up < 0.75) items.push({ text: `${100 - Math.round((d.funnel.set_up / d.funnel.signed_up) * 100)}% of sign-ups never finished setting up` });
  const stop = f?.stopped[0];
  if (stop && stop.n >= 3) items.push({ text: `${stop.n} new people left from ${stop.k} on their first visit and never came back` });
  for (const t of f?.tried ?? []) {
    const tried = f!.opened ? t.new / f!.opened : 0, kept = f!.regulars ? t.reg / f!.regulars : 0;
    if (f!.opened >= 10 && tried >= 0.4 && kept < tried / 4) { items.push({ text: `${t.k}: ${Math.round(tried * 100)}% of new people try it, ${Math.round(kept * 100)}% keep using it` }); break; }
  }
  if (R && R.slipping >= 5) items.push({ text: `${R.slipping} people were here last month and haven't been in 2 weeks` });
  // a feature that lost a big share of its people since the period before
  const fell = (FN?.features ?? []).find((x2) => x2.before >= 10 && x2.people < x2.before * 0.6);
  if (fell) items.push({ text: `${fell.k}: ${fell.people} people ${range}, down from ${fell.before} the period before` });
  if (FN && FN.orgs.quiet_count >= 3) items.push({ text: `${FN.orgs.quiet_count} orgs with 5+ members haven't had an event in a month` });
  if (FN && FN.events.going_checked >= 20 && FN.events.came / FN.events.going_checked < 0.4) items.push({ text: `only ${Math.round((FN.events.came / FN.events.going_checked) * 100)}% of people going to events with check-in turned up` });
  for (const n of F?.notes ?? []) if (n.people >= 20 && n.opened_people / n.people < 0.1) { items.push({ text: `"${n.kind.replace(/_/g, " ")}" notifications: ${Math.round((n.opened_people / n.people) * 100)}% open them` }); break; }
  if (!items.length) return null;
  return (
    <View style={{ borderRadius: rad.lg, backgroundColor: c.pinkTint, borderWidth: 1, borderColor: c.dimPink, paddingHorizontal: 14, paddingVertical: 10, gap: 2 }}>
      <T size={12} weight="black" color={c.roseInk}>worth a look</T>
      {items.slice(0, 4).map((it, i) => (
        <Pressable key={i} disabled={!it.go} onPress={it.go} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 34 }}>
          <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c.roseInk }} />
          <T size={13.5} weight="bold" asis style={{ flex: 1 }}>{it.text}</T>
          {it.go ? <Icon name="chevron" size={11} color={c.muted2} stroke={2.6} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

/** One part, two bars: the share of new people who tried it while learning, and the share of people past that who use it. */
function TwoBars({ label, icon, a, b }: { label: string; icon: IconName; a: number; b: number }) {
  const c = useColors();
  const bar = (v: number, color: string) => (
    <Row gap={6}>
      <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.max(2, Math.min(100, v * 100))}%`, height: 6, borderRadius: 3, backgroundColor: color }} /></View>
      <T size={11.5} weight="black" style={{ width: 34, textAlign: "right" }}>{Math.round(v * 100)}%</T>
    </Row>
  );
  return (
    <Row gap={8} style={{ paddingVertical: 4 }}>
      <Icon name={icon} size={14} color={c.muted2} />
      <T size={13} weight="bold" asis lines={1} style={{ width: 120 }}>{label}</T>
      <View style={{ flex: 1, gap: 3 }}>{bar(a, c.roseInk)}{bar(b, c.ink)}</View>
    </Row>
  );
}

/** What people are doing in rally, as pictures: who's here, what they use, who they are, when. Admins only. */
export function UsagePanel({ onContent, mod }: { onContent?: () => void; /** a moderator: their own school only, no school pickers */ mod?: boolean }) {
  const c = useColors();
  const [days, setDays] = useState<"1" | "7" | "30" | "90">("7");
  const [school, setSchool] = useState<string | null>(null);
  const [pickSchool, setPickSchool] = useState(false);
  const q = useQuery({ queryKey: ["overview", days, school], queryFn: () => api.analyticsOverview(Number(days), school) });
  // how people use it, split from how they explore it: "settled" leaves out everyone's first 3 visits and anyone's
  // first time on a page or button, so poking around while learning doesn't skew what looks popular
  const [phase, setPhase] = useState<"settled" | "learning" | "all">("settled");
  const qp = useQuery({ queryKey: ["overview", days, school, phase], queryFn: () => api.analyticsOverview(Number(days), school, phase === "all" ? null : phase) });
  const fv = useQuery({ queryKey: ["firstVisits", days, school], queryFn: () => api.analyticsFirstVisits(Math.max(7, Number(days)), school) });
  const deep = useQuery({ queryKey: ["deepNumbers", days, school], queryFn: () => api.analyticsDeep(Math.max(7, Number(days)), school) });
  const x = deep.data;
  // the day-by-day charts always have three months behind them, to swipe back through
  const long = useQuery({ queryKey: ["deepNumbers", "90", school], queryFn: () => api.analyticsDeep(90, school) });
  const L = long.data ? { ...long.data, new_vs_back: everyDay(long.data.new_vs_back, (day) => ({ day, new: 0, back: 0 })) } : undefined;
  const d = q.data;
  const ret = useQuery({ queryKey: ["retention", school], queryFn: () => api.analyticsRetention(school) });
  const R = ret.data;
  const [page, setPage] = useState<string | null>(null);
  const [pickPage, setPickPage] = useState(false);
  const [openWhat, setOpenWhat] = useState<"all" | "first">("all");
  const flow = useQuery({ queryKey: ["flow", days, school, page], queryFn: () => api.analyticsFlow(Math.max(7, Number(days)), school, page) });
  const F = flow.data;
  const hold = useQuery({ queryKey: ["holdings", school], queryFn: () => api.analyticsHoldings(school) });
  const [holdK, setHoldK] = useState("friends");
  const [pickHold, setPickHold] = useState(false);
  const dev = useQuery({ queryKey: ["devices", days, school], queryFn: () => api.analyticsDevices(Math.max(7, Number(days)), school) });
  // the growth cards have their own school choice, above them
  const [gSchool, setGSchool] = useState<string | null>(null);
  const gRet = useQuery({ queryKey: ["retention", gSchool], queryFn: () => api.analyticsRetention(gSchool) });
  const gLong = useQuery({ queryKey: ["deepNumbers", "90", gSchool], queryFn: () => api.analyticsDeep(90, gSchool) });
  const G = gRet.data;
  const GL = gLong.data ? everyDay(gLong.data.new_vs_back, (day) => ({ day, new: 0, back: 0 })) : undefined;
  const feat = useQuery({ queryKey: ["featureNumbers", days, school], queryFn: () => api.analyticsFeatures(Math.max(7, Number(days)), school) });
  const FN = feat.data;
  const schools = useQuery({ queryKey: ["schoolNumbers", days], queryFn: () => api.analyticsSchools(Math.max(7, Number(days))), enabled: !mod });
  const SC = schools.data;
  const errs = useQuery({ queryKey: ["errorsOverview", days], queryFn: () => api.errorsOverview(Math.max(1, Number(days))), enabled: !mod });
  const range = days === "1" ? "today" : `last ${days} days`;
  return (
    <View style={{ gap: 10 }}>
      {/* the period, and which school: one row */}
      <Row gap={8}>
        <View style={{ flex: 1 }}><Segmented options={[["1", "today"], ["7", "7d"], ["30", "30d"], ["90", "90d"]]} value={days} onChange={setDays} /></View>
      </Row>
      <Row gap={8}>
        <View style={{ flex: 1 }} />
        {!mod && d?.schools && d.schools.length > 1 ? (
          <Pressable accessibilityLabel="Pick a school" onPress={() => setPickSchool(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 36, paddingHorizontal: 12, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
            <T size={13} weight="bold" asis>{school ? d.schools.find((x) => x.id === school)?.name ?? "school" : "all schools"}</T>
            <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} stroke={2.6} /></View>
          </Pressable>
        ) : null}
        {/* the numbers on the app itself: every button and text box shows how much it's used (web only) */}
        {!mod && Platform.OS === "web" ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Analytics view: taps on every button, on the app" onPress={() => { setTapView(true); router.dismissAll?.(); router.navigate("/" as never); }}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 36, paddingHorizontal: 11, borderRadius: rad.md, borderWidth: 1.5, borderColor: c.ink, backgroundColor: pressed ? c.press : "transparent" })}>
            <Icon name="eye" size={14} color={c.ink} /><T size={12.5} weight="bold">on the app</T>
          </Pressable>
        ) : null}
      </Row>
      <Sheet open={pickSchool} onClose={() => setPickSchool(false)} title="whose numbers">
        <ActionList items={[{ label: "all schools", icon: school ? undefined : "check", onPress: () => { setSchool(null); setPickSchool(false); } }, ...(d?.schools ?? []).map((x) => ({ label: x.name, icon: (school === x.id ? "check" : undefined) as IconName | undefined, onPress: () => { setSchool(x.id); setPickSchool(false); } }))] as never} />
      </Sheet>
      {q.isLoading ? <Loading /> : !d ? <Empty quiet title="no numbers yet" sub="they show up as people use rally" /> : (() => {
        // a habit: on an average day, what share of this period's people opened rally
        const avgDay = d.daily.length ? d.daily.reduce((a, x) => a + x.people, 0) / d.daily.length : 0;
        const habit = d.people && days !== "1" ? Math.round((avgDay / d.people) * 100) : null;
        const U = qp.data ?? d;   // the "using it" numbers, split by phase
        const pctOfActive = (n: number) => Math.round((n / Math.max(1, d.people)) * 100);
        return (
        <>
          <Glance days={days} range={range} d={d} R={R} x={x} f={fv.data} errs={school ? undefined : errs.data} />
          <NeedsLook d={d} R={R} f={fv.data} F={F} FN={FN} errs={school ? undefined : errs.data} mod={mod} range={range} />

          <Section icon="chart" summary={`${d.users} accounts · ${d.signups} new ${range}`} title="growth" sub="how many people rally has, and how fast it's adding them" top={!mod && R && R.schools.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {[null, ...R.schools].map((sc) => { const on = (sc?.id ?? null) === gSchool; return (
                <Pressable key={sc?.id ?? "all"} onPress={() => setGSchool(sc?.id ?? null)} style={{ height: 30, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", borderWidth: 1.5, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent" }}>
                  <T size={12.5} weight="bold" asis color={on ? c.bg : c.ink}>{sc?.short ?? "all schools"}</T>
                </Pressable>
              ); })}
            </ScrollView>
          ) : null} pages={[
            { key: "accounts", label: "accounts", node: G ? <LineChart points={G.growth.map((g) => ({ label: `week of ${sh(g.week)}`, value: g.total }))} fmt={(n) => `${n} accounts`} /> : <Loading /> },
            { key: "signups", label: "sign-ups a week", node: G ? <LineChart points={G.growth.map((g) => ({ label: `week of ${sh(g.week)}`, value: g.signups }))} fmt={(n) => `${n} joined`} /> : <Loading /> },
            { key: "weekly", label: "active a week", node: G ? <LineChart points={G.weekly.map((g) => ({ label: `week of ${sh(g.week)}`, value: g.active }))} fmt={(n) => `${n} people`} /> : <Loading /> },
            { key: "daily", label: "each day", node: GL ? <DayBars days={GL.map((r) => ({ day: r.day, a: r.new, b: r.back }))} detail={(i) => { const r = GL[i]; return `${r.new + r.back} people · ${r.new} new`; }} /> : <Loading /> },
          ]} />

          <Section icon="heart" summary={R ? `${R.day_n.w2 ?? "–"}% back in their 2nd week · ${R.slipping} slipping away` : "loading"} title="keeping people" sub="do people keep coming back, and what makes them" pages={[
            { key: "dayn", label: "come back after", node: R ? (
              <View style={{ gap: 10 }}>
                <StatGrid per={2}>{[
                  <Stat key="1" bare n={R.day_n.d1} suffix="%" label="the next day" />,
                  <Stat key="7" bare n={R.day_n.d7} suffix="%" label="a week later" />,
                  <Stat key="30" bare n={R.day_n.d30} suffix="%" label="a month later" />,
                  <Stat key="w2" bare n={R.day_n.w2} suffix="%" label="in their 2nd week" sub={`of ${R.day_n.people} people`} />,
                ]}</StatGrid>
                <T size={12} color={c.muted2}>of people who signed up, the share who opened rally again on that day after joining.</T>
              </View>
            ) : <Loading /> },
            { key: "cohorts", label: "by week joined", node: x?.cohorts.length ? <Grid cols={["wk 1", "wk 2", "wk 3", "wk 4"]} rows={x.cohorts.map((k) => ({ label: sh(k.week), sub: `${k.size} joined`, cells: [k.w1, k.w2, k.w3, k.w4] }))} /> : <T size={13} color={c.muted2}>nobody's joined lately</T> },
            { key: "habit", label: "daily habit", node: R ? <LineChart points={R.weekly.map((g) => ({ label: `week of ${sh(g.week)}`, value: g.active ? Math.round(((g.avg_day ?? 0) / g.active) * 100) : 0 }))} fmt={(n) => `${n}% on a given day`} /> : <Loading /> },
            { key: "drift", label: "drifting", node: R ? (
              <StatGrid per={2}>{[
                <Stat key="s" bare n={R.slipping} label="slipping away" sub="here last month, not in 2 weeks" />,
                <Stat key="b" bare n={R.came_back} label="came back" sub="quiet 2+ weeks, back this week" />,
              ]}</StatGrid>
            ) : <Loading /> },
            { key: "drivers", label: "what keeps them", node: R?.drivers.length ? (
              <View>
                {R.drivers.map((k, i) => (
                  <View key={k.label} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, gap: 4 }}>
                    <Row gap={8}><T size={13.5} weight="bold" style={{ flex: 1 }}>{k.label}</T><T size={12.5} weight="black">{k.gap == null ? "–" : `${k.gap > 0 ? "+" : ""}${k.gap} pts`}</T></Row>
                    <Shares rows={[{ label: `did it · ${k.did}`, pct: k.did_pct }, { label: `didn't · ${k.didnt}`, pct: k.didnt_pct }]} />
                  </View>
                ))}
                <T size={11.5} color={c.muted2} style={{ marginTop: 4 }}>the share back in their second week. a big gap means it's worth nudging new people toward it.</T>
              </View>
            ) : <T size={13} color={c.muted2}>shows once people have been here two weeks</T> },
          ]} />


          {(() => {
            const f = fv.data;
            if (!f) return null;
            const back = f.came_back;
            return (
              <Section icon="star" summary={`${pctN(f.activated, f.opened)} got going · ${pctN(back.second, back.of)} came back · ${f.first_visit.mins ?? "–"}m first visit`} title="new people" sub={`the ${f.people} who signed up ${days === "1" || days === "7" ? "in the last 7 days" : range}, while they're learning it (their first 3 visits)`} pages={[
                { key: "first", label: "the first visit", node: (
                  <View style={{ gap: 10 }}>
                    <StatGrid per={3}>{[
                      <Stat key="m" bare n={f.first_visit.mins} suffix="m" label="long" sub="the middle one" />,
                      <Stat key="s" bare n={f.first_visit.screens} label="pages" sub="opened" />,
                      <Stat key="t" bare n={f.first_visit.taps} label="taps" sub="on buttons" />,
                    ]}</StatGrid>
                    <Shares rows={[
                      { label: `opened it · ${f.opened} of ${f.people}`, pct: f.people ? Math.round((f.opened / f.people) * 100) : null },
                      { label: "came back again", pct: back.of ? Math.round((back.second / back.of) * 100) : null },
                      { label: "past 3 visits", pct: back.of ? Math.round((back.fourth / back.of) * 100) : null },
                    ]} />
                    <T size={12} weight="bold" color={c.muted2}>the way they went, first four pages</T>
                    {f.paths.length ? <Bars rows={f.paths.map((x2) => ({ label: x2.k, value: x2.n }))} total={f.opened} /> : <T size={12.5} color={c.muted2}>nothing yet</T>}
                  </View>
                ) },
                { key: "tried", label: "what they try", node: (
                  <View style={{ gap: 8 }}>
                    <T size={12} color={c.muted2}>share of new people who opened each part while learning, next to the share of people who know the app and keep using it</T>
                    {f.tried.length ? f.tried.slice(0, 12).map((x2) => <TwoBars key={x2.k} label={x2.k} icon={FEATURE_ICON[x2.k] ?? "more"} a={f.opened ? x2.new / f.opened : 0} b={f.regulars ? x2.reg / f.regulars : 0} />) : <T size={12.5} color={c.muted2}>nothing yet</T>}
                    <Row gap={14}><Row gap={5}><View style={{ width: 10, height: 6, borderRadius: 3, backgroundColor: c.roseInk }} /><T size={11.5} color={c.muted2}>learning</T></Row><Row gap={5}><View style={{ width: 10, height: 6, borderRadius: 3, backgroundColor: c.ink }} /><T size={11.5} color={c.muted2}>using it</T></Row></Row>
                  </View>
                ) },
                { key: "firsts", label: "first things they do", node: f.firsts.length ? (
                  <View style={{ gap: 4 }}>
                    <Bars rows={f.firsts.map((x2) => ({ label: `${x2.k} · ${x2.visit <= 1 ? "first visit" : `visit ${x2.visit}`}`, value: x2.n }))} total={f.opened} />
                    <T size={11.5} color={c.muted2}>how many did it before their 4th visit, and the visit it usually happened on</T>
                  </View>
                ) : <T size={13} color={c.muted2}>nothing yet</T> },
                { key: "stopped", label: "where they stop", node: f.stopped.length ? (
                  <View style={{ gap: 4 }}>
                    <Bars rows={f.stopped.map((x2) => ({ label: x2.k, value: x2.n }))} />
                    <T size={11.5} color={c.muted2}>the last page of the first visit, for people who never came back</T>
                  </View>
                ) : <T size={13} color={c.muted2}>nobody's dropped off yet</T> },
                { key: "taps", label: "what they tap", node: f.taps.length ? (
                  <View style={{ gap: 4 }}>
                    <Bars rows={f.taps.map((x2) => ({ label: x2.k, value: x2.n }))} total={f.opened} />
                    <T size={11.5} color={c.muted2}>buttons people tried on their first visit · see them on the app in the analytics view, under "exploring"</T>
                  </View>
                ) : <T size={13} color={c.muted2}>nothing yet</T> },
              ]} />
            );
          })()}

          <Section icon="eye" summary={`${topTwo(U)}${x?.session_min != null ? ` · ${x.session_min}m a visit` : ""}`} title="how it's used" sub={phase === "settled" ? `${range} · leaving out first visits and first tries` : phase === "learning" ? `${range} · only first visits and first tries` : range}
            top={<Segmented options={[["settled", "using it"], ["learning", "exploring"], ["all", "everything"]]} value={phase} onChange={setPhase} />} pages={[
            { key: "open", label: "what they open", node: (
              <View style={{ gap: 8 }}>
                <Segmented options={[["all", "anywhere"], ["first", "first page of a visit"]]} value={openWhat} onChange={setOpenWhat} />
                {openWhat === "all"
                  ? <Bars rows={U.features.filter((f) => f.name !== "other").slice(0, 12).map((f) => ({ label: f.name, value: f.people, icon: FEATURE_ICON[f.name] ?? "more", before: f.before }))} total={d.people} />
                  : R?.first_opened.length ? <Bars rows={R.first_opened.map((f) => ({ label: f.k, value: f.n, icon: FEATURE_ICON[f.k] ?? "more" }))} total={R.first_opened.reduce((a2, f) => a2 + f.n, 0)} /> : <T size={13} color={c.muted2}>nothing yet</T>}
                <T size={11.5} color={c.muted2}>{openWhat === "all" ? "people who opened each part, and the share of everyone active" : "what returning people open first when they come back"}</T>
              </View>
            ) },
            { key: "page", label: "page by page", node: (
              <View style={{ gap: 10 }}>
                <Pressable onPress={() => setPickPage(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 40, paddingHorizontal: 12, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
                  <T size={13.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{page ?? "pick a page"}</T>
                  <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} stroke={2.6} /></View>
                </Pressable>
                {page && F?.page ? (
                  <>
                    <T size={12.5} color={c.muted2}>{F.page.views} views by {F.page.people} people</T>
                    <T size={12} weight="bold" color={c.muted2}>came from</T>
                    <Bars rows={F.page.from.map((x2) => ({ label: x2.k, value: x2.n }))} total={F.page.views} />
                    <T size={12} weight="bold" color={c.muted2}>tapped</T>
                    {F.page.taps.length ? <Bars rows={F.page.taps.map((x2) => ({ label: x2.k, value: x2.people }))} total={F.page.people} /> : <T size={12.5} color={c.muted2}>no taps recorded yet</T>}
                    <T size={12} weight="bold" color={c.muted2}>went next</T>
                    <Bars rows={F.page.next.map((x2) => ({ label: x2.k, value: x2.n }))} total={F.page.views} />
                  </>
                ) : <T size={12.5} color={c.muted2}>pick a page to see where people came from, what they tapped and where they went next</T>}
              </View>
            ) },
            { key: "funnel", label: "how far they get", node: <FunnelChart steps={[{ label: "signed up", n: d.funnel.signed_up }, { label: "set up", n: d.funnel.set_up }, { label: "an org", n: d.funnel.joined_org }, { label: "an event", n: d.funnel.went_to_event }, { label: "a message", n: d.funnel.messaged }]} /> },
            { key: "visits", label: "visits", node: (
              <View style={{ gap: 10 }}>
                {x ? (
                  <StatGrid per={3}>{[
                    <Stat key="s" bare n={x.session_min} suffix="m" label="a visit" sub="the middle one" />,
                    <Stat key="p" bare n={x.screens_per_session} label="pages" sub="a visit" />,
                    <Stat key="v" bare n={x.sessions_per_person} label="visits" sub="each" />,
                  ]}</StatGrid>
                ) : null}
                <T size={12} weight="bold" color={c.muted2}>where visits start</T>
                {F?.sources.length ? <Bars rows={F.sources.map((x2) => ({ label: x2.k, value: x2.visits }))} total={F.sources.reduce((a2, x2) => a2 + x2.visits, 0)} /> : <T size={12.5} color={c.muted2}>tracking from now on</T>}
                {F?.entries.length ? <><T size={12} weight="bold" color={c.muted2}>links people opened</T><Bars rows={F.entries.map((x2) => ({ label: x2.k, value: x2.n }))} /></> : null}
                {F?.sites.length ? <><T size={12} weight="bold" color={c.muted2}>sites that sent them</T><Bars rows={F.sites.map((x2) => ({ label: x2.k, value: x2.n }))} /></> : null}
                <T size={12} weight="bold" color={c.muted2}>how often people come</T>
                <Split parts={[{ label: "once", value: U.regulars.once }, { label: "2–3 visits", value: U.regulars.few }, { label: "4–9 visits", value: U.regulars.often }, { label: "10+ visits", value: U.regulars.daily }]} />
              </View>
            ) },
            { key: "when", label: "when", node: <Heat cells={U.when} /> },
            { key: "do", label: "what they do", node: (
              <View style={{ gap: 4 }}>
                <Bars rows={U.actions.filter((a2) => a2.count).map((a2) => ({ label: a2.name, value: a2.people, icon: ACTION_ICON[a2.name] ?? "more" }))} total={U.people} />
                <T size={11.5} color={c.muted2}>people who did each{phase === "settled" ? ", counting only what they did after their first 3 visits" : phase === "learning" ? ", counting only what they did in their first 3 visits" : ""}</T>
              </View>
            ) },
          ]} />
          <Sheet open={pickHold} onClose={() => setPickHold(false)} title="how many">
            <ActionList items={(hold.data ?? []).map((h2) => ({ label: `${h2.k} · ${h2.avg} on average`, icon: (holdK === h2.k ? "check" : undefined) as IconName | undefined, onPress: () => { setHoldK(h2.k); setPickHold(false); } })) as never} />
          </Sheet>
          <Sheet open={pickPage} onClose={() => setPickPage(false)} title="which page">
            <ActionList items={(F?.pages ?? []).map((p2) => ({ label: `${p2.k} · ${p2.views} views`, icon: (page === p2.k ? "check" : undefined) as IconName | undefined, onPress: () => { setPage(p2.k); setPickPage(false); } })) as never} />
          </Sheet>

          <Section icon="megaphone" summary={madeLine(x, range)} title="what's happening" sub={range} pages={[
            ...(L ? [{ key: "made", label: "made each day", node: <DayBars days={L.made.map((r) => ({ day: r.day, a: r.messages }))} height={70} detail={(i) => { const r = L.made[i]; return `${r.messages} messages · ${r.comments} comments · ${r.events} events · ${r.posts} posts · ${r.tasks} tasks`; }} /> }] : []),
            ...(x?.orgs.length ? [{ key: "orgs", label: "busiest orgs", node: (
              <View>
                {x.orgs.map((o, i) => (
                  <Pressable key={o.id} onPress={() => router.push(`/org/${o.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 38, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.6 : 1 })}>
                    <T size={12} weight="black" color={c.muted2} style={{ width: 16 }}>{i + 1}</T>
                    <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
                    <T size={12} color={c.muted2}>{o.messages} msgs · +{o.joined} · {o.events} ev</T>
                  </Pressable>
                ))}
              </View>
            ) }] : []),
            ...(d.searches.length ? [{ key: "search", label: "searches", node: (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {d.searches.map((q2) => <View key={q2.q} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 28, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: c.soft }}><T size={12.5} weight="bold" asis>{q2.q}</T><T size={11.5} color={c.muted2}>{q2.count}</T></View>)}
              </View>
            ) }] : []),
            ...(F?.notes.length ? [{ key: "notes", label: "notifications", node: F?.notes.length ? (
              <View>
                {F.notes.map((n, i) => (
                  <View key={n.kind} style={{ paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, gap: 3 }}>
                    <Row gap={8}><T size={13.5} weight="bold" style={{ flex: 1 }}>{n.kind.replace(/_/g, " ")}</T><T size={12.5} weight="black">{n.people ? Math.round((n.opened_people / n.people) * 100) : 0}%</T></Row>
                    <T size={12} color={c.muted2}>{n.sent} sent to {n.people} {n.people === 1 ? "person" : "people"} · {n.opened_people} opened one ({n.opened} opens)</T>
                  </View>
                ))}
              </View>
            ) : <T size={13} color={c.muted2}>nothing yet</T> }] : []),
          ]} />

          {FN ? (() => {
            const top = FN.features.filter((x2) => x2.people);
            const E = FN.events, O = FN.orgs;
            const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();
            return (
              <>
                <Section icon="tool" summary={top.length ? `${top[0].k} leads · ${top.length} features in use` : "nothing used yet"} title="features" sub={`people who used each ${range}, next to the period before`} pages={[
                  { key: "people", label: "people using each", node: top.length ? (
                    <View style={{ gap: 4 }}>
                      <Bars rows={top.slice(0, 14).map((x2) => ({ label: x2.k, value: x2.people, icon: USE_ICON[x2.k] ?? "more", before: x2.before }))} total={d.people} />
                      <T size={11.5} color={c.muted2}>the arrow compares with the {days === "1" ? "day" : `${Math.max(7, Number(days))} days`} before</T>
                    </View>
                  ) : <T size={13} color={c.muted2}>nothing yet</T> },
                  { key: "count", label: "how much", node: top.length ? <Bars rows={[...top].sort((a2, b2) => b2.n - a2.n).slice(0, 14).map((x2) => ({ label: x2.k, value: x2.n, icon: USE_ICON[x2.k] ?? "more", note: x2.people ? `${Math.round((x2.n / x2.people) * 10) / 10} each` : undefined }))} /> : <T size={13} color={c.muted2}>nothing yet</T> },
                  { key: "unused", label: "barely used", node: (() => {
                    const low = FN.features.filter((x2) => x2.people <= Math.max(2, Math.round(d.people * 0.02)));
                    return low.length ? (
                      <View style={{ gap: 6 }}>
                        <T size={12} color={c.muted2}>used by 2% of active people or fewer. worth a nudge, a better spot, or less space.</T>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                          {low.map((x2) => <View key={x2.k} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 28, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: c.soft }}><T size={12.5} weight="bold" asis>{x2.k}</T><T size={11.5} color={c.muted2}>{x2.people}</T></View>)}
                        </View>
                      </View>
                    ) : <T size={13} color={c.muted2}>every feature has a few people</T>;
                  })() },
                ]} />

                <Section icon="cal" summary={E.going_checked ? `${E.going} going · ${Math.round((E.came / E.going_checked) * 100)}% turned up where there was a check-in` : `${E.count} events · ${E.going} going`} title="events" sub={`events ${range} and the next 7 days`} pages={[
                  { key: "funnel", label: "opened to turned up", node: (
                    <View style={{ gap: 8 }}>
                      <FunnelChart steps={[{ label: "opened", n: E.opened }, { label: "saved", n: E.saved + E.going }, { label: "going", n: E.going }, ...(E.going_checked ? [{ label: "checked in", n: E.came }] : [])]} />
                      <T size={11.5} color={c.muted2}>{E.count} events happened and {E.upcoming} are coming up. people who opened an event, saved or said going, and checked in (only events that opened a check-in count for the last step).</T>
                    </View>
                  ) },
                  { key: "top", label: "biggest events", node: E.top.length ? (
                    <View>
                      {E.top.map((e, i) => (
                        <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}` as never)} style={({ pressed }) => ({ paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.6 : 1, gap: 2 })}>
                          <Row gap={8}><T size={13.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{e.title}</T><T size={12.5} weight="black">{e.going} going</T></Row>
                          <T size={12} color={c.muted2} asis lines={1}>{fmtDay(e.starts_at)}{e.org ? ` · ${e.org}` : ""} · {e.opened} opened · {e.saved} saved{e.came != null ? ` · ${e.came} came (${e.going ? Math.round((e.came / e.going) * 100) : 0}%)` : ""}</T>
                        </Pressable>
                      ))}
                    </View>
                  ) : <T size={13} color={c.muted2}>no events in this period</T> },
                ]} />

                <Section icon="flag" summary={`${O.active_pct ?? "–"}% of members active · ${O.quiet_count} quiet ${O.quiet_count === 1 ? "org" : "orgs"}`} title="orgs" sub={`the ${O.count} orgs with 3 or more members`} pages={[
                  { key: "active", label: "most active", node: O.top.length ? (
                    <View>
                      {O.top.map((o, i) => (
                        <Pressable key={o.id} onPress={() => router.push(`/org/${o.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.6 : 1 })}>
                          <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
                          <T size={12} color={c.muted2}>{o.members} · +{o.joined} · {o.events} ev</T>
                          <T size={12.5} weight="black" style={{ width: 40, textAlign: "right" }}>{o.pct ?? 0}%</T>
                        </Pressable>
                      ))}
                      <T size={11.5} color={c.muted2} style={{ marginTop: 4 }}>members · joined {range} · events · share of members who opened rally {range}</T>
                    </View>
                  ) : <T size={13} color={c.muted2}>no orgs with 3+ members yet</T> },
                  { key: "quiet", label: "gone quiet", node: O.quiet.length ? (
                    <View>
                      {O.quiet.map((o, i) => (
                        <Pressable key={o.id} onPress={() => router.push(`/org/${o.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.6 : 1 })}>
                          <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
                          <T size={12} color={c.muted2}>{o.members} members · {o.last_event ? `last event ${sh(o.last_event.slice(0, 10))}` : "no events yet"}</T>
                        </Pressable>
                      ))}
                      <T size={11.5} color={c.muted2} style={{ marginTop: 4 }}>5+ members, nothing in the last month and nothing coming up. a message to the officers can help.</T>
                    </View>
                  ) : <T size={13} color={c.muted2}>every org with 5+ members has something on</T> },
                ]} />
              </>
            );
          })() : null}

          {!mod && SC && SC.length > 1 ? (
            <Section icon="globe" summary={`${SC.length} schools · ${SC[0].short} most active`} title="schools" sub={`each school side by side, ${range === "today" ? "last 7 days" : range}`} pages={[
              { key: "active", label: "who came", node: (
                <View>
                  {SC.map((s, i) => {
                    const ch = s.active - s.active_before;
                    return (
                      <View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
                        <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{s.short}</T>
                        <T size={12} color={c.muted2}>{s.people} people · +{s.new}</T>
                        <T size={12.5} weight="black" style={{ width: 44, textAlign: "right" }}>{s.active}</T>
                        <T size={11.5} weight="bold" color={ch > 0 ? c.pinkInk : c.muted2} style={{ width: 36, textAlign: "right" }}>{ch > 0 ? `+${ch}` : ch}</T>
                      </View>
                    );
                  })}
                  <T size={11.5} color={c.muted2} style={{ marginTop: 4 }}>people · new · came · change from the period before</T>
                </View>
              ) },
              { key: "health", label: "how it's going", node: (
                <View>
                  {SC.map((s, i) => (
                    <View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
                      <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{s.short}</T>
                      <T size={12} color={c.muted2}>{s.back_w2 != null ? `${s.back_w2}% wk 2` : "wk 2 –"}</T>
                      <T size={12} color={c.muted2}>{s.events} ev · {s.going ? `${Math.round((s.came / s.going) * 100)}%` : "–"}</T>
                      <T size={12.5} weight="black" style={{ width: 44, textAlign: "right" }}>{s.active_orgs}/{s.orgs}</T>
                    </View>
                  ))}
                  <T size={11.5} color={c.muted2} style={{ marginTop: 4 }}>back in their 2nd week · events and how many going turned up · orgs with events of all orgs</T>
                </View>
              ) },
            ]} />
          ) : null}

          {onContent ? <ContentSummary school={school} onOpen={onContent} /> : null}

          <Section icon="people" summary={`${d.kinds.in_an_org ?? "–"}% in an org · ${d.kinds.has_friends ?? "–"}% have a friend here`} title="who's here" sub={`the ${d.people} people active ${range}`} pages={[
            { key: "has", label: "how much they have", node: (() => {
              const h = (hold.data ?? []).find((x2) => x2.k === holdK) ?? hold.data?.[0];
              if (!h) return hold.isLoading ? <Loading /> : <T size={13} color={c.muted2}>nothing yet</T>;
              return (
                <View style={{ gap: 10 }}>
                  <Pressable onPress={() => setPickHold(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 40, paddingHorizontal: 12, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
                    <T size={14} weight="bold" style={{ flex: 1 }}>{h.k}</T>
                    <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} stroke={2.6} /></View>
                  </Pressable>
                  <StatGrid per={3}>{[
                    <Stat key="a" bare n={h.avg} label="average" />,
                    <Stat key="m" bare n={Math.round(h.median * 10) / 10} label="the middle person" />,
                    <Stat key="x" bare n={h.max} label="the most" />,
                  ]}</StatGrid>
                  <Bars rows={["none", "1", "2 to 4", "5 to 9", "10 or more"].map((label, i) => ({ label, value: h.buckets[i] ?? 0 }))} total={h.people} />
                  <T size={11.5} color={c.muted2}>how many of the {h.people} people with an account have that many</T>
                </View>
              );
            })() },
            { key: "done", label: "on rally", node: <Shares rows={[{ label: "in an org", pct: d.kinds.in_an_org }, { label: "run an org", pct: d.kinds.officers }, { label: "have a friend here", pct: d.kinds.has_friends }, { label: "share where they are", pct: d.kinds.shares_location }, { label: "posted or did a task", pct: d.kinds.did_task }]} /> },
            { key: "years", label: "class year", node: <Split parts={d.years.map((y) => ({ label: y.k === "not set" ? "not set" : `class of '${y.k.slice(2)}`, value: y.n }))} /> },
            ...(d.majors.length ? [{ key: "majors", label: "majors", node: <Shares rows={d.majors.map((m) => ({ label: m.k, pct: pctOfActive(m.n) }))} /> }] : []),
            { key: "on", label: "devices", node: dev.data?.devices.length ? (
              <View style={{ gap: 8 }}>
                <Bars rows={dev.data.devices.map((x2) => ({ label: x2.k, value: x2.n }))} total={dev.data.devices.reduce((a2, x2) => a2 + x2.n, 0)} />
                <T size={12} weight="bold" color={c.muted2}>how they open it</T>
                <Bars rows={dev.data.how.map((x2) => ({ label: x2.k, value: x2.n }))} total={dev.data.how.reduce((a2, x2) => a2 + x2.n, 0)} />
              </View>
            ) : <Split parts={d.platforms.map((p) => ({ label: p.k === "ios" ? "iphone app" : p.k === "android" ? "android" : p.k === "web" ? "web / home screen" : p.k, value: p.n }))} /> },
            ...(x?.versions.length ? [{ key: "ver", label: "app versions", node: <Bars rows={x.versions.map((v) => ({ label: v.k, value: v.n }))} total={x.versions.reduce((a, v) => a + v.n, 0)} /> }] : []),
            ...(!school && d.schools.length ? [{ key: "schools", label: "by school", node: <Bars rows={[...d.schools].sort((a, b) => b.active - a.active).map((s2) => ({ label: s2.name, value: s2.active }))} /> }] : []),
          ]} />
        </>
        );
      })()}
      {mod ? null : <BannerSection days={Number(days)} school={school} />}
    </View>
  );
}

const BANNER_LABEL: Record<string, string> = { ...Object.fromEntries(BANNER_SCENES), photo: "their own photo", plain: "plain colour" };
/** Which profile banners people use: own photo vs the duck scenes vs plain, and the favourite scenes. For deciding
 *  whether photo uploads stay (Dec 11). Admins only. */
function BannerSection({ days, school }: { days: number; school: string | null }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["bannerStats", days, school], queryFn: () => api.analyticsBanners(Math.max(7, days), school) });
  const b = q.data;
  if (!b || !b.people) return null;
  const n = (k: string) => b.now.find((r) => r.k === k)?.n ?? 0;
  const photo = n("photo"), plain = n("plain"), scenes = b.people - photo - plain;
  const sceneRows = b.now.filter((r) => r.k !== "photo" && r.k !== "plain");
  const pct = (v: number) => Math.round((v / b.people) * 100);
  return (
    <Section icon="smile" title="banners" sub={`what's on the ${b.people} profiles now, and what people picked in the last ${Math.max(7, days)} days`}
      summary={`${pct(scenes)}% use a scene · ${pct(photo)}% their own photo · ${pct(plain)}% plain`} pages={[
        { key: "kind", label: "photo or scene", node: (
          <View style={{ gap: 8 }}>
            <Split parts={[{ label: "a duck scene", value: scenes }, { label: "their own photo", value: photo }, { label: "plain colour", value: plain }]} />
            {/* new people start on a random scene: how many never changed it */}
            {b.given ? <T size={12.5} weight="bold" color={c.muted2}>{b.kept_given} of {b.given} new people still have the scene they were given ({Math.round((b.kept_given / b.given) * 100)}%)</T> : null}
          </View>
        ) },
        { key: "top", label: "favourite scenes", node: sceneRows.length ? <Bars rows={sceneRows.slice(0, 12).map((r) => ({ label: BANNER_LABEL[r.k] ?? r.k, value: r.n }))} total={scenes} /> : <T size={13} color={c.muted2}>nobody has picked a scene yet</T> },
        { key: "picks", label: "picked lately", node: b.picks.length ? (
          <View style={{ gap: 6 }}>
            <T size={12} weight="bold" color={c.muted2}>{b.changed} {b.changed === 1 ? "person" : "people"} changed their banner</T>
            <Bars rows={b.picks.slice(0, 12).map((r) => ({ label: BANNER_LABEL[r.k] ?? r.k, value: r.n }))} total={b.picks.reduce((a, r) => a + r.n, 0)} />
          </View>
        ) : <T size={13} color={c.muted2}>no banner changes in this period</T> },
      ]} />
  );
}
