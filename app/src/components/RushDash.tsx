import { pol } from "@/lib/frost";
// The rush chair's dashboard: everyone on the chapter's rush list, which rush nights each of them came to (a dot per
// event: filled = came, ringed = said they're going), where they stand, and the buttons to move them along.
// Above it: the numbers that matter this week, a few ways to stand out, and the chapter facts people compare.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

type Filter = "all" | "every" | "some" | "none" | "invited" | "bid";
const short = (iso: string) => new Date(iso).toLocaleDateString("en", { month: "numeric", day: "numeric" });

export function RushDash({ org, titles }: { org: api.Org & { page?: api.OrgPage | null }; titles: string[] }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["org", org.id, "rushBoard"], queryFn: () => api.rushBoard(org.id) });
  const stats = useQuery({ queryKey: ["orgPageStats", org.id], queryFn: () => api.orgPageStats(org.id), staleTime: 10 * 60_000 });
  const [filter, setFilter] = useState<Filter>("all");
  const [facts, setFacts] = useState(false);
  const b = q.data;
  if (q.isLoading || !b) return <Loading />;
  const past = b.events.filter((e) => new Date(e.starts_at) < new Date());
  const next = b.events.find((e) => new Date(e.starts_at) >= new Date(Date.now() - 3 * 36e5));
  const live = b.people.filter((p) => p.status !== "declined" && p.status !== "accepted");
  const cameN = (p: api.RushBoard["people"][number]) => p.came.length;
  const groups: Record<Filter, (p: api.RushBoard["people"][number]) => boolean> = {
    all: () => true, every: (p) => past.length > 0 && past.every((e) => p.came.includes(e.id)), some: (p) => cameN(p) > 0,
    none: (p) => cameN(p) === 0, invited: (p) => p.status === "invited", bid: (p) => p.status === "bid" || p.status === "accepted",
  };
  const shown = b.people.filter(groups[filter]).sort((x, y) => cameN(y) - cameN(x) || +new Date(x.at) - +new Date(y.at));
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); qc.invalidateQueries({ queryKey: ["org", org.id, "rushBoard"] }); if (ok) toast(ok); } catch (e) { toast(friendlyError(e)); } };
  // ways to stand out, from what's missing on the chapter's page
  const g = org.page?.greek ?? {};
  const tips = [
    !b.events.some((e) => new Date(e.starts_at) > new Date()) ? { t: "post your next rush event", go: () => router.push(`/compose?kind=event&org=${org.id}&rush=1` as never) } : null,
    (g.quotes ?? []).length < 3 ? { t: "add 3 quotes from members about life in the house", go: () => setFacts(true) } : null,
    !g.founded ? { t: "add when you were founded and your council", go: () => setFacts(true) } : null,
    !titles.some((t) => /rush|recruit/i.test(t)) ? { t: "give someone the title \"rush chair\" so people can message them", go: () => router.setParams({ tab: "people" } as never) } : null,
    !org.page?.banner_path ? { t: "add a banner photo of the chapter", go: () => router.push(`/org/setup/${org.id}` as never) } : null,
  ].filter(Boolean) as { t: string; go: () => void }[];
  const views = stats.data ? stats.data.app_views + stats.data.web_views : null;
  const pill = (n: number | string, label: string, tone?: [string, string]) => (
    <View style={{ flex: 1, minWidth: 92, padding: 10, borderRadius: rad.md, backgroundColor: tone?.[0] ?? c.card, borderWidth: tone ? 0 : 1, borderColor: c.div, gap: 1 }}>
      <T size={22} weight="display" color={tone?.[1] ?? c.ink}>{n}</T><T size={12} weight="bold" color={tone?.[1] ?? c.muted2}>{label}</T>
    </View>
  );
  return (
    <View style={{ gap: 14 }}>
      <Row gap={8} style={{ flexWrap: "wrap" }}>
        {pill(live.length, b.week.new ? `interested · +${b.week.new} this week` : "interested")}
        {pill(b.people.filter(groups.some).length, "came to 1+")}
        {pill(b.people.filter(groups.every).length, past.length ? `came to all ${past.length}` : "came to all", [c.sage, c.sageInk])}
        {pill(b.people.filter((p) => p.status === "bid").length, "bids out", [c.pink, c.pinkInk])}
      </Row>

      {/* stand out this week */}
      <View style={{ padding: 14, gap: 8, borderRadius: rad.lg, backgroundColor: c.butter }}>
        <T size={15} weight="black" color={c.butterInk}>stand out this week</T>
        <T size={13.5} color={c.butterInk}>{views != null ? `your page got ${views} views this week${stats.data!.prev_views ? ` (${stats.data!.prev_views} the week before)` : ""}. ` : ""}chapters with a banner, house photos and 3+ member quotes get more people tapping interested.</T>
        {tips.slice(0, 3).map((t) => <Pressable key={t.t} onPress={t.go} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name="plus" size={12} color={c.butterInk} stroke={2.6} /><T size={13.5} weight="bold" color={c.butterInk} style={{ flex: 1 }}>{t.t}</T></Pressable>)}
        {!tips.length ? <T size={13.5} weight="bold" color={c.butterInk}>your page has everything. nice.</T> : null}
      </View>

      <Row gap={8}>
        <View style={{ flex: 1 }}><Button kind="soft" icon="cal" label="+ rush event" onPress={() => router.push(`/compose?kind=event&org=${org.id}&rush=1` as never)} /></View>
        <View style={{ flex: 1 }}><Button kind="soft" icon="edit" label="chapter info" onPress={() => setFacts(true)} /></View>
      </Row>
      {next ? <Pressable onPress={() => router.push(`/event/${next.id}` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
        <Icon name="check" size={15} color={c.ink} /><T size={14} weight="bold" style={{ flex: 1 }} asis lines={1}>next up: {next.title} · open check-in at the door</T><Icon name="chevron" size={12} color={c.muted2} />
      </Pressable> : null}

      {/* the rush nights, left to right, then everyone with a dot for each */}
      {b.events.length ? (
        <View style={{ gap: 6 }}>
          <T size={13} weight="black" color={c.muted2}>rush events · {b.events.length}</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {b.events.map((e, i) => (
              <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}` as never)} style={{ width: 132, padding: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 2 }}>
                <T size={11.5} weight="black" color={c.roseInk}>{i + 1} · {short(e.starts_at)}</T>
                <T size={13} weight="black" asis lines={2}>{e.title}</T>
                <T size={11.5} color={c.muted2}>{new Date(e.starts_at) < new Date() ? `${e.came} came` : `${e.going} going`}{e.visibility !== "campus" ? " · members only" : ""}</T>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {([["all", "everyone"], ["every", "came to all"], ["some", "came to 1+"], ["none", "haven't come"], ["invited", "invited"], ["bid", "bids"]] as [Filter, string][]).map(([k, label]) => (
          <Pressable key={k} onPress={() => setFilter(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", ...pol(c, filter === k ? c.ink : c.soft)}}><T size={13} weight="bold" color={filter === k ? c.bg : c.ink}>{label} · {b.people.filter(groups[k]).length}</T></Pressable>
        ))}
      </ScrollView>
      <T size={12} color={c.muted2}>only people who tapped interested or checked in at a rush event show up here. dots are your rush events in order: filled came, ringed said they're going.</T>

      {!shown.length ? <Empty quiet title={b.people.length ? "nobody in this group" : "nobody yet"} sub={b.people.length ? undefined : "people tap interested on your chapter, or check in at a rush event"} /> : shown.map((p) => (
        <View key={p.user_id} style={{ padding: 12, gap: 10, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: p.status === "declined" ? 0.55 : 1 }}>
          <Pressable onPress={() => router.push(`/u/${p.user_id}` as never)}>
            <Row gap={10}>
              <Avatar name={p.full_name} path={p.avatar_path} id={p.user_id} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight="black" asis lines={1}>{p.full_name}</T>
                <T size={12} color={c.muted2} asis lines={1}>{[p.class_year ? `'${String(p.class_year).slice(2)}` : null, p.major, p.note].filter(Boolean).join(" · ") || "no note"}</T>
              </View>
              <T size={12} weight="black" color={p.status === "bid" || p.status === "accepted" ? c.roseInk : c.muted2}>{p.status === "bid" ? "bid sent" : p.status}</T>
            </Row>
          </Pressable>
          {b.events.length ? (
            <Row gap={5}>
              {b.events.map((e) => {
                const came = p.came.includes(e.id), going = p.going.includes(e.id);
                return <View key={e.id} accessibilityLabel={`${e.title}: ${came ? "came" : going ? "going" : "no"}`} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: came ? c.sageInk : "transparent", borderWidth: 2, borderColor: came ? c.sageInk : going ? c.roseInk : c.line }} />;
              })}
              <T size={12} weight="bold" color={c.muted2} style={{ marginLeft: 4 }}>came to {p.came.length}{past.length ? ` of ${past.length}` : ""}</T>
            </Row>
          ) : null}
          {p.status === "accepted" ? null : (
            <Row gap={6}>
              {p.status !== "declined" ? <Button small kind="outline" label="pass" style={{ flex: 1 }} onPress={() => run(() => api.rushSet(org.id, p.user_id, "declined"))} /> : <Button small kind="outline" label="reopen" style={{ flex: 1 }} onPress={() => run(() => api.rushSet(org.id, p.user_id, "interested"))} />}
              {p.status === "interested" ? <Button small kind="soft" label="invite" style={{ flex: 1 }} onPress={() => run(() => api.rushSet(org.id, p.user_id, "invited"), "invited")} /> : null}
              {p.status === "interested" || p.status === "invited" ? <Button small label="give a bid" style={{ flex: 1 }} onPress={() => run(() => api.rushSet(org.id, p.user_id, "bid"), "bid sent")} /> : null}
            </Row>
          )}
        </View>
      ))}
      {facts ? <ChapterFacts org={org} onClose={() => { setFacts(false); qc.invalidateQueries({ queryKey: ["org", org.id] }); }} /> : null}
    </View>
  );
}

/** What people comparing chapters see: founded, council, GPA (only if you choose), a house, and members in their own words. */
function ChapterFacts({ org, onClose }: { org: api.Org & { page?: api.OrgPage | null }; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const g = org.page?.greek ?? {};
  const [f, setF] = useState({ founded: g.founded ? String(g.founded) : "", council: g.council ?? "", gpa: g.gpa ?? "", show_gpa: !!g.show_gpa, house: !!g.house,
    quotes: [...(g.quotes ?? []), { body: "", by: "" }, { body: "", by: "" }, { body: "", by: "" }].slice(0, 3) });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const yr = f.founded ? Number(f.founded) : null;
    if (yr != null && (!Number.isInteger(yr) || yr < 1776 || yr > new Date().getFullYear())) return toast("the founding year doesn't look right");
    if (f.gpa && !/^[0-4](\.\d{1,2})?$/.test(f.gpa.trim())) return toast("gpa like 3.4");
    setBusy(true);
    try {
      const greek: api.GreekFacts = { founded: yr, council: f.council.trim() || null, gpa: f.gpa.trim() || null, show_gpa: f.show_gpa && !!f.gpa.trim(), house: f.house,
        quotes: f.quotes.map((x) => ({ body: x.body.trim().slice(0, 200), by: x.by.trim().slice(0, 40) })).filter((x) => x.body) };
      await api.updateOrgPage(org.id, org.tagline ?? "", (org as any).about ?? "", { ...(org.page ?? {}), greek });
      toast("chapter info saved"); onClose();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const check = (on: boolean, label: string, flip: () => void) => (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={flip} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
      <T size={14.5} weight="semi" style={{ flex: 1 }}>{label}</T>
    </Pressable>
  );
  return (
    <Sheet open onClose={onClose} title="chapter info" sub="what people comparing chapters see on your page and in greek life">
      <View style={{ gap: 12 }}>
        <Row gap={8}>
          <View style={{ flex: 1 }}><Field label="founded here" value={f.founded} onChangeText={(v) => setF({ ...f, founded: v.replace(/\D/g, "") })} keyboardType="numeric" maxLength={4} placeholder="1924" /></View>
          <View style={{ flex: 1.4 }}><Field label="council" value={f.council} onChangeText={(v) => setF({ ...f, council: v })} maxLength={60} placeholder="Interfraternity Council" /></View>
        </Row>
        <Field label="chapter gpa" value={f.gpa} onChangeText={(v) => setF({ ...f, gpa: v })} keyboardType="decimal-pad" maxLength={4} placeholder="3.4" />
        {check(f.show_gpa, "show our gpa publicly", () => setF({ ...f, show_gpa: !f.show_gpa }))}
        {check(f.house, "we have a house", () => setF({ ...f, house: !f.house }))}
        <T size={13} weight="bold" color={c.muted2}>life in the house · members in their own words</T>
        {f.quotes.map((x, i) => (
          <View key={i} style={{ gap: 6 }}>
            <Field value={x.body} onChangeText={(v) => setF({ ...f, quotes: f.quotes.map((y, j) => (j === i ? { ...y, body: v } : y)) })} multiline maxLength={200} placeholder={i === 0 ? "sunday dinners are the best part of my week" : "a quote from a member"} />
            <Field value={x.by} onChangeText={(v) => setF({ ...f, quotes: f.quotes.map((y, j) => (j === i ? { ...y, by: v } : y)) })} maxLength={40} placeholder="who: junior, mech e" />
          </View>
        ))}
        <Button label="save" loading={busy} onPress={save} />
      </View>
    </Sheet>
  );
}
