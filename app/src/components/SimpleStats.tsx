// How rally's doing, in sentences. One number each, what it means, and whether it's up or down. Everything finer is in
// the full numbers (UsagePanel), one press away.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { PickButton } from "@/components/PickButton";
import { UsagePanel } from "@/components/UsagePanel";
import { Loading, Row, T } from "@/components/ui";
import { LineChart } from "@/components/Viz";
import * as api from "@/lib/api";
import { rad, useColors } from "@/lib/theme";

const ppl = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
export function SimpleStats({ mod, onContent, onErrors }: { mod?: boolean; onContent?: () => void; onErrors: () => void }) {
  const c = useColors(), [days, setDays] = useState<"7" | "30">("7"), [school, setSchool] = useState(""), [all, setAll] = useState(false);
  const sc = school || null, q = useQuery({ queryKey: ["overview", days, sc], queryFn: () => api.analyticsOverview(Number(days), sc) }), r = useQuery({ queryKey: ["retention", sc], queryFn: () => api.analyticsRetention(sc) }), e = useQuery({ queryKey: ["errorsOverview", days], queryFn: () => api.errorsOverview(Number(days)), enabled: !mod && !sc });
  const d = q.data, R = r.data, span = days === "7" ? "this week" : "this month", was = days === "7" ? "last week" : "last month";
  if (all) return <View style={{ gap: 10 }}><Pressable accessibilityRole="button" onPress={() => setAll(false)} style={{ flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", height: 30 }}><Icon name="back" size={14} color={c.muted2} /><T size={14} weight="bold" color={c.muted2}>the short version</T></Pressable><UsagePanel mod={mod} onContent={onContent} /></View>;
  if (!d) return <Loading />;
  const card = { borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, padding: 16 } as const;
  const vs = (now: number, then: number) => (then || now ? <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><View style={{ transform: [{ rotate: now >= then ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={10} color={now >= then ? c.money : c.danger} stroke={3} /></View><T size={13} weight="bold" color={now >= then ? c.money : c.danger}>{then} {was}</T></View> : null);
  const big = (n: string, say: string, extra?: React.ReactNode) => <View key={say} style={[card, { flexGrow: 1, flexBasis: 220, gap: 2 }]}><T size={34} weight="display" style={{ lineHeight: 38 }}>{n}</T><T size={15} weight="bold">{say}</T>{extra}</View>;
  const top = d.features.filter((f) => f.name !== "other" && f.people).slice(0, 5), most = Math.max(1, ...top.map((f) => f.people)), weeks = (R?.weekly ?? []).slice(-12);
  return (
    <View style={{ gap: 10 }}>
      <Row gap={8}><PickButton label="how long" value={days} onChange={setDays} options={[["7", "this week"], ["30", "this month"]] as const} />{!mod && d.schools.length > 1 ? <PickButton label="school" icon="cap" value={school} onChange={setSchool} options={[["", "all schools"], ...d.schools.map((s) => [s.id, s.name] as [string, string])] as [string, string][]} /> : null}</Row>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {big(String(d.people), `${d.people === 1 ? "person" : "people"} used rally ${span}`, vs(d.people, d.people_before))}
        {big(String(d.signups), `joined ${span}`, vs(d.signups, d.signups_before))}
        {big(String(d.users), d.users === 1 ? "account in all" : "accounts in all")}
      </View>
      {weeks.length > 1 ? <View style={[card, { gap: 8 }]}><T size={15} weight="bold">people using it, week by week</T><LineChart points={weeks.map((w) => ({ label: `week of ${new Date(w.week + (w.week.length === 10 ? "T12:00:00" : "")).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}`, value: w.active }))} fmt={ppl} /></View> : null}
      <View style={[card, { paddingVertical: 4 }]}>
        {([
          R?.day_n.w2 != null ? [`${R.day_n.w2}%`, "of new people came back in their second week", R.day_n.w2 >= 40 ? "that's good" : R.day_n.w2 >= 20 ? "okay, could be better" : "low: find out why they leave"] : null,
          R ? [String(R.slipping), `${R.slipping === 1 ? "person has" : "people have"} gone quiet`, "used it last month, not in two weeks"] : null,
        ].filter(Boolean) as [string, string, string][]).map(([n, a, b], i) => <View key={a} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 54, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}><T size={21} weight="display" style={{ width: 62 }}>{n}</T><View style={{ flex: 1 }}><T size={15} weight="bold">{a}</T><T size={13} color={c.muted2}>{b}</T></View></View>)}
        {e.data ? <Pressable accessibilityRole="button" onPress={onErrors} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 54, borderTopWidth: R ? 1 : 0, borderTopColor: c.div }}><T size={21} weight="display" color={e.data.people_hit ? c.danger : c.ink} style={{ width: 62 }}>{e.data.people_hit}</T><View style={{ flex: 1 }}><T size={15} weight="bold">{e.data.people_hit ? `${e.data.people_hit === 1 ? "person" : "people"} had something break` : "nothing broke for anyone"}</T>{e.data.people_hit ? <T size={13} color={c.muted2}>see what it was</T> : null}</View>{e.data.people_hit ? <Icon name="chevron" size={12} color={c.muted} /> : null}</Pressable> : null}
      </View>
      {top.length ? <View style={[card, { gap: 11 }]}><T size={15} weight="bold">what they use most</T>{top.map((f) => <View key={f.name} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}><T size={14} style={{ width: 130 }} lines={1}>{f.name}</T><View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${(f.people / most) * 100}%`, height: 10, borderRadius: 5, backgroundColor: c.rose }} /></View><T size={13.5} weight="bold" style={{ width: 70, textAlign: "right" }}>{ppl(f.people)}</T></View>)}</View> : null}
      <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={{ alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 2 }}><T size={13.5} weight="bold" color={c.muted2}>every number</T></Pressable>
    </View>);
}
