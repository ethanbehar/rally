// The team's side of campus life: open and close moment albums, set a goal the whole school moves, and pick which
// quest new people see in their first week. (Traditions are edited on their own page.)
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Button, Field, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const KINDS: [api.Goal["kind"], string, string][] = [["visits", "been-there posts", "counts every \"been there\" post that names the place"], ["checkins", "event check-ins", "counts everyone checked in at any event"], ["manual", "a number you enter", "for things rally can't count, like cans in a food drive"]];
const MOMENT_STARTS = ["first snow", "move-in day", "finals week", "spring fling", "graduation"];

export function LifePanel() {
  const c = useColors();
  const toast = useToast();
  const moments = useQuery({ queryKey: ["moments"], queryFn: api.momentsList });
  const goals = useQuery({ queryKey: ["goals"], queryFn: api.goalsList });
  const quests = useQuery({ queryKey: ["quests"], queryFn: api.quests });
  const fw = useQuery({ queryKey: ["firstWeekQuest"], queryFn: api.firstWeekQuest });
  const [m, setM] = useState<{ id?: string; title: string; blurb: string } | null>(null);
  const [g, setG] = useState<{ id?: string; title: string; reward: string; blurb: string; kind: api.Goal["kind"]; place: string; target: string; manual: string } | null>(null);
  const run = async (fn: () => Promise<unknown>, said: string, after: () => void) => { try { await fn(); after(); toast(said); } catch (e) { toast(friendlyError(e)); } };
  const card = { padding: 12, gap: 6, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge } as const;
  const chip = (on: boolean) => ({ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center" as const, backgroundColor: on ? c.ink : c.soft });
  return (
    <View style={{ gap: 14 }}>
      <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>moment albums</T><Button small label="open one" onPress={() => setM({ title: "", blurb: "" })} /></Row>
      <T size={13} color={c.muted2}>one shared album for a day everyone had. while it's open it shows on home and anyone can add up to six photos.</T>
      {moments.isLoading ? <Loading /> : (moments.data ?? []).map((x) => (
        <View key={x.id} style={card}>
          <Row gap={8}><T size={15.5} weight="black" asis style={{ flex: 1 }}>{x.title}</T><T size={12} weight="bold" color={c.muted2}>{x.open ? "open" : "closed"} · {x.n} photos</T></Row>
          <Row gap={8}>
            <Button small kind="soft" label="see it" onPress={() => router.push(`/moment/${x.id}` as never)} />
            <Button small kind="soft" label={x.open ? "close it" : "reopen"} onPress={() => run(() => api.momentSave({ id: x.id, title: x.title, blurb: x.blurb, live: true, closes_at: x.open ? new Date().toISOString() : null }), x.open ? "closed · it stays to look back on" : "open again", () => moments.refetch())} />
            <Button small kind="outline" label="delete" onPress={() => run(() => api.momentDelete(x.id), "deleted, with its photos", () => moments.refetch())} />
          </Row>
        </View>
      ))}

      <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>campus goals</T><Button small label="set one" onPress={() => setG({ title: "", reward: "", blurb: "", kind: "visits", place: "", target: "1000", manual: "0" })} /></Row>
      <T size={13} color={c.muted2}>one number the whole school moves, shown as a bar on home. rally counts only what people post on purpose, never where their phones are.</T>
      {goals.isLoading ? <Loading /> : (goals.data ?? []).map((x) => (
        <View key={x.id} style={card}>
          <T size={15.5} weight="black" asis>{x.title}</T>
          <T size={12.5} color={c.muted2} asis>{x.count.toLocaleString()} of {x.target.toLocaleString()} · {KINDS.find((k) => k[0] === x.kind)?.[1]}{x.place ? ` at ${x.place}` : ""}</T>
          <Row gap={8}>
            <Button small kind="soft" label="change" onPress={() => setG({ id: x.id, title: x.title, reward: x.reward ?? "", blurb: x.blurb ?? "", kind: x.kind, place: x.place ?? "", target: String(x.target), manual: String(x.manual_count) })} />
            <Button small kind="outline" label="delete" onPress={() => run(() => api.goalDelete(x.id), "deleted", () => goals.refetch())} />
          </Row>
        </View>
      ))}

      <T size={13} weight="black" color={c.muted2}>first-week quest</T>
      <T size={13} color={c.muted2}>one of this school's quests, shown to people in their first days as the thing to start with. make the quest itself under quests.</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {((quests.data ?? []) as any[]).map((q) => { const on = fw.data?.id === q.id; return <Pressable key={q.id} accessibilityState={{ selected: on }} onPress={() => run(() => api.questFirstWeek(q.id, !on), on ? "no first-week quest now" : "that's the first-week quest", () => fw.refetch())} style={chip(on)}><T size={13} weight="bold" color={on ? c.bg : c.ink} asis>{q.title}</T></Pressable>; })}
        {!(quests.data ?? []).length ? <T size={13.5} color={c.muted2}>no quests at this school yet.</T> : null}
      </View>
      <Row gap={8}><Button small kind="soft" label="edit traditions" onPress={() => router.push("/traditions" as never)} /><Button small kind="soft" label="see shoutouts" onPress={() => router.push("/shoutouts" as never)} /></Row>

      <Sheet open={!!m} onClose={() => setM(null)} title="open a moment album">
        {m ? (<>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{MOMENT_STARTS.map((s) => <Pressable key={s} onPress={() => setM({ ...m, title: s })} style={chip(m.title === s)}><T size={13} weight="bold" color={m.title === s ? c.bg : c.ink}>{s}</T></Pressable>)}</View>
          <Field value={m.title} onChangeText={(v) => setM({ ...m, title: v })} placeholder="what the day was" maxLength={60} />
          <Field value={m.blurb} onChangeText={(v) => setM({ ...m, blurb: v })} placeholder="one line asking for photos (optional)" maxLength={200} />
          <Button label="open it" onPress={() => { if (m.title.trim().length < 2) { toast("give it a name"); return; } run(() => api.momentSave({ title: m.title.trim(), blurb: m.blurb.trim() || null }), "open · it's on home now", () => { setM(null); moments.refetch(); }); }} />
        </>) : null}
      </Sheet>
      <Sheet open={!!g} onClose={() => setG(null)} title={g?.id ? "change this goal" : "set a campus goal"}>
        {g ? (<>
          <Field value={g.title} onChangeText={(v) => setG({ ...g, title: v })} placeholder="1,000 visits to prospect park this fall" maxLength={80} />
          <Field value={g.reward} onChangeText={(v) => setG({ ...g, reward: v })} placeholder="what everyone gets when it's hit · free pizza on the quad" maxLength={80} />
          {g.reward.trim() ? null : <T size={12.5} color={c.muted2}>without a reward it won't show on home</T>}
          <Field value={g.blurb} onChangeText={(v) => setG({ ...g, blurb: v })} placeholder="one line under it (optional)" maxLength={200} />
          <T size={13} weight="bold" color={c.muted2}>what counts</T>
          {KINDS.map(([k, label, sub]) => <Pressable key={k} accessibilityState={{ selected: g.kind === k }} onPress={() => setG({ ...g, kind: k })} style={{ padding: 10, borderRadius: rad.md, borderWidth: 1.5, borderColor: g.kind === k ? c.ink : c.edge, backgroundColor: c.card }}><T size={14} weight="bold">{label}</T><T size={12} color={c.muted2}>{sub}</T></Pressable>)}
          {g.kind === "visits" ? <Field value={g.place} onChangeText={(v) => setG({ ...g, place: v })} placeholder="the place's name, as people write it" maxLength={60} /> : null}
          <Row gap={8}>
            <View style={{ flex: 1 }}><T size={12} weight="bold" color={c.muted2}>the target</T><Field value={g.target} onChangeText={(v) => setG({ ...g, target: v.replace(/[^0-9]/g, "") })} placeholder="1000" keyboardType="number-pad" /></View>
            {g.kind === "manual" ? <View style={{ flex: 1 }}><T size={12} weight="bold" color={c.muted2}>where it stands</T><Field value={g.manual} onChangeText={(v) => setG({ ...g, manual: v.replace(/[^0-9]/g, "") })} placeholder="0" keyboardType="number-pad" /></View> : null}
          </Row>
          <Button label="save" onPress={() => { const target = parseInt(g.target, 10); if (g.title.trim().length < 3 || !target) { toast("it needs a name and a target"); return; } run(() => api.goalSave({ id: g.id, title: g.title.trim(), blurb: g.blurb.trim() || null, reward: g.reward.trim() || null, kind: g.kind, place: g.place.trim() || null, target, manual_count: parseInt(g.manual, 10) || 0 } as never), "saved", () => { setG(null); goals.refetch(); }); }} />
        </>) : null}
      </Sheet>
    </View>
  );
}

/** For an org's officers: one goal the org is working toward (a food drive, a fundraiser, hours of service) and
 *  where it stands. It shows on everyone's home as a bar with the org's name on it. */
export function OrgGoalEditor({ orgId }: { orgId: string }) {
  const c = useColors();
  const toast = useToast();
  const goals = useQuery({ queryKey: ["goals"], queryFn: api.goalsList });
  const cur = (goals.data ?? []).find((g) => g.org_id === orgId && g.live);
  const [title, setTitle] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [count, setCount] = useState<string | null>(null);
  const t = title ?? cur?.title ?? "", tg = target ?? (cur ? String(cur.target) : ""), ct = count ?? (cur ? String(cur.manual_count) : "0");
  const save = async (done = false) => {
    const n = parseInt(tg, 10);
    if (t.trim().length < 3 || !n) { toast("it needs a name and a target"); return; }
    try { await api.orgGoalSave(orgId, { title: t.trim(), target: n, count: parseInt(ct, 10) || 0, done }); setTitle(null); setTarget(null); setCount(null); goals.refetch(); toast(done ? "goal closed" : "saved · it's on everyone's home"); } catch (e) { toast(friendlyError(e)); }
  };
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
      <T size={15} weight="black">a goal for the whole school to see</T>
      <T size={12.5} color={c.muted2}>a food drive, a fundraiser, hours of service. you keep the number current; everyone sees the bar on home with your org's name.</T>
      <Field value={t} onChangeText={setTitle} placeholder="1,000 cans for the food drive" maxLength={80} />
      <Row gap={8}>
        <View style={{ flex: 1 }}><T size={12} weight="bold" color={c.muted2}>target</T><Field value={tg} onChangeText={(v) => setTarget(v.replace(/[^0-9]/g, ""))} placeholder="1000" keyboardType="number-pad" /></View>
        <View style={{ flex: 1 }}><T size={12} weight="bold" color={c.muted2}>so far</T><Field value={ct} onChangeText={(v) => setCount(v.replace(/[^0-9]/g, ""))} placeholder="0" keyboardType="number-pad" /></View>
      </Row>
      <Row gap={8}><View style={{ flex: 1 }}><Button small label={cur ? "update" : "start it"} onPress={() => save(false)} /></View>{cur ? <Button small kind="outline" label="close it" onPress={() => save(true)} /> : null}</Row>
    </View>
  );
}
