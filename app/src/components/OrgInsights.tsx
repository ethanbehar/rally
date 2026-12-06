// Club numbers for officers, as pictures: who your members are, who's interested, who actually shows up, and what works.
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Loading, Row, T } from "@/components/ui";
import { Bars, Columns, Meter, Panel, Split, Stat } from "@/components/Viz";
import * as api from "@/lib/api";
import { publicUrl } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

const DAY = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function OrgInsightsView({ orgId, onAnnounce }: { orgId: string; onAnnounce: () => void }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["orgInsights", orgId], queryFn: () => api.orgInsights(orgId) });
  const share = useQuery({ queryKey: ["orgShare", orgId], queryFn: () => api.orgShareStats(orgId) });
  const d = q.data;
  if (q.isLoading) return <Loading />;
  if (!d) return <T size={13.5} color={c.muted2}>numbers show up once people join and come to things</T>;
  const past = d.events.filter((e) => new Date(e.at).getTime() < Date.now());
  const bestDay = [...d.by_day].filter((x) => x.n > 0).sort((a, b) => b.avg - a.avg)[0];
  const bestTime = [...d.by_time].filter((x) => x.n > 0).sort((a, b) => b.avg - a.avg)[0];
  // the things worth doing next, from the numbers
  const ideas: { icon: IconName; title: string; body: string; act?: { label: string; go: () => void } }[] = [];
  if (d.drifting > 0) ideas.push({ icon: "people", title: `${d.drifting} members haven't come to anything in 6 weeks`, body: "a short, personal invite to your next event brings people back more than a general post.", act: { label: "send an announcement", go: onAnnounce } });
  if (d.saved_not_going > 0) ideas.push({ icon: "save", title: `${d.saved_not_going} people saved an upcoming event but haven't said they're going`, body: "a reminder the day before turns saves into turnout.", act: { label: "remind them", go: onAnnounce } });
  if (d.interest.viewers_not_members > 0) ideas.push({ icon: "eye", title: `${d.interest.viewers_not_members} people looked at your page this month and didn't join`, body: "put your next event and a clear 'what we do' line at the top of your page so lookers have a reason to come once.", act: { label: "edit your page", go: () => router.push(`/org/tools/${orgId}?tab=page` as never) } });
  if (bestDay && past.length >= 3) ideas.push({ icon: "cal", title: `${DAY[bestDay.d]}s get your best turnout`, body: `about ${bestDay.avg} people come on average${bestTime ? `, and ${bestTime.k} events do best` : ""}. try putting your next big one there.` });
  if (d.never_came > 0) ideas.push({ icon: "smile", title: `${d.never_came} members joined but never came`, body: "new members who come once in their first two weeks usually stick. invite them to something low-key." });
  return (
    <View style={{ gap: 12 }}>
      <Row gap={8}>
        <Stat n={d.members} label="members" sub={`+${d.joined_30} this month`} />
        <Stat n={d.show_rate} suffix="%" label="show up" before={d.show_rate_prev} sub="of people who said going" />
        <Stat n={d.active_members_pct} suffix="%" label="active" sub="came in the last 6 weeks" />
      </Row>

      {ideas.length ? (
        <Panel title="ways to grow" sub="from how your club is doing right now">
          {ideas.map((x) => (
            <View key={x.title} style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.pink, alignItems: "center", justifyContent: "center" }}><Icon name={x.icon} size={16} color={c.pinkInk} /></View>
              <View style={{ flex: 1, gap: 3 }}>
                <T size={14} weight="black" asis>{x.title}</T>
                <T size={12.5} color={c.muted2}>{x.body}</T>
                {x.act ? <Pressable onPress={x.act.go} style={{ alignSelf: "flex-start", marginTop: 3, height: 30, paddingHorizontal: 11, borderRadius: rad.sm, borderWidth: 1.5, borderColor: c.ink, justifyContent: "center" }}><T size={12.5} weight="bold">{x.act.label}</T></Pressable> : null}
              </View>
            </View>
          ))}
        </Panel>
      ) : null}

      <Panel title="members over time" sub="last 12 weeks">
        <Columns values={d.growth.map((g) => g.total)} labels={[d.growth[0], d.growth[d.growth.length - 1]].map((g) => new Date(g.week).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase())} />
        <T size={12.5} color={c.muted2}>{d.joined_30} joined in the last 30 days{d.joined_prev_30 ? `, ${d.joined_prev_30} the 30 before` : ""}</T>
      </Panel>

      <Panel title="who shows up" sub="your last events: said going, then actually came">
        {past.length ? past.slice(0, 8).map((e) => (
          <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} style={{ gap: 5 }}>
            <Row gap={10}>
              <View style={{ width: 36, height: 36, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft }}>{e.cover ? <Image source={{ uri: publicUrl("media", e.cover)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
              <View style={{ flex: 1 }}><T size={13.5} weight="bold" asis lines={1}>{e.title}</T><T size={11.5} color={c.muted2}>{new Date(e.at).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()}{e.new ? ` · ${e.new} non-members came` : ""}</T></View>
              <T size={13} weight="black">{e.came}<T size={12} color={c.muted2}>/{e.going}</T></T>
            </Row>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: "hidden", marginLeft: 46 }}>
              <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "100%", backgroundColor: "#E9D8D3" }} />
              <View style={{ width: `${e.going ? Math.min(100, (e.came / e.going) * 100) : 0}%`, height: 8, borderRadius: 4, backgroundColor: fx.roseDusk }} />
            </View>
          </Pressable>
        )) : <T size={13} color={c.muted2}>once you've had an event, you'll see turnout here</T>}
      </Panel>

      {d.by_day.some((x) => x.n) ? (
        <Panel title="what works" sub="average turnout by day and time">
          <Bars rows={[1, 2, 3, 4, 5, 6, 0].map((dw) => { const x = d.by_day.find((y) => y.d === dw); return { label: DAY[dw], value: x?.avg ?? 0, note: x?.n ? `${x.n} events` : undefined, color: bestDay?.d === dw ? fx.roseDusk : "#D9CBC4" }; })} />
          {d.by_time.length > 1 ? <Bars rows={["morning", "afternoon", "evening", "late"].map((k) => ({ label: k, value: d.by_time.find((t) => t.k === k)?.avg ?? 0, color: bestTime?.k === k ? "#7FA7B2" : "#CBD9DC" }))} /> : null}
        </Panel>
      ) : null}

      <Panel title="your members" sub={`${d.members} people`}>
        <T size={12.5} weight="bold" color={c.muted2}>class year</T>
        <Split parts={d.years.map((y) => ({ label: y.k === "not set" ? "not set" : `'${y.k.slice(2)}`, value: y.n }))} />
        {d.majors.length ? <><T size={12.5} weight="bold" color={c.muted2}>majors</T><Bars rows={d.majors.map((m) => ({ label: m.k, value: m.n }))} total={d.members} /></> : null}
        <View style={{ gap: 10 }}>
          <Meter pct={d.members ? Math.round((d.regulars / d.members) * 100) : 0} label={`regulars · ${d.regulars} came 3+ times`} />
          <Meter pct={d.members ? Math.round((d.never_came / d.members) * 100) : 0} label={`joined but never came · ${d.never_came}`} />
        </View>
      </Panel>

      <Panel title="who's interested" sub="last 30 days">
        <Row gap={8}>
          <Stat n={d.interest.viewers_30} label="looked at you" sub={`${d.interest.page_views_30} views`} />
          <Stat n={d.interest.viewers_not_members} label="not members yet" />
          <Stat n={d.interest.followers} label="follow you" />
        </Row>
        {share.data ? (
          <Row gap={8}>
            <Stat n={share.data.opens} label="opened your link" sub={`${share.data.week} this week`} />
            <Stat n={share.data.joined} label="joined after" sub={share.data.sharers[0] ? `top sharer: ${share.data.sharers[0].full_name.split(" ")[0]}` : "share your link to see who it brings"} />
          </Row>
        ) : null}
      </Panel>

      {d.top.length ? (
        <Panel title="your regulars" sub="came to the most events">
          {d.top.map((p) => (
            <Pressable key={p.id} onPress={() => router.push(`/u/${p.id}`)}><Row gap={10}><Avatar name={p.full_name || "?"} path={p.avatar_path} size={34} /><T size={14} weight="bold" asis style={{ flex: 1 }}>{p.full_name}</T><T size={12.5} color={c.muted2}>{p.n} events</T></Row></Pressable>
          ))}
        </Panel>
      ) : null}
    </View>
  );
}
