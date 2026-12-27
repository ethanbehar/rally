// One challenge: how far you are, the button for today (or your miles), your streak and log, and where everyone
// stands. /challenge/new (?org=) makes one: campus mods for the school, officers for their club.
import { openOverlay, today } from "@/components/ShareOverlay";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { progressLine } from "@/components/Things";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fx, rad, useColors } from "@/lib/theme";
import { useMe } from "@/hooks/data";

export default function ChallengeScreen() {
  const { id, org } = useLocalSearchParams<{ id: string; org?: string }>();
  if (id === "new") return <ChallengeForm orgId={org ?? null} />;
  return <ChallengeView id={id} />;
}

function ChallengeView({ id }: { id: string }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const q = useQuery({ queryKey: ["challenge", id], queryFn: () => api.challengePage(id) });
  const [miles, setMiles] = useState(false);
  const meQ = useMe();
  const ch = q.data;
  if (q.isLoading) return <Screen title=""><Loading /></Screen>;
  if (!ch) return <Screen title="challenge"><Empty title="that challenge isn't here" /></Screen>;
  const refresh = () => { qc.invalidateQueries({ queryKey: ["challenge", id] }); qc.invalidateQueries({ queryKey: ["challenges"] }); };
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); refresh(); if (ok) toast(ok); } catch (e) { toast(friendlyError(e)); } };
  const logDay = (yesterday = false) => run(async () => { const r = await api.challengeLog(ch.id, 1, undefined, yesterday); if (r.done) openOverlay({ kicker: "i finished", title: ch.title, context: "challenge", stats: [[`${ch.goal} ${ch.unit}`, "done"], [today(), "today"]] }); toast(r.done ? `you finished ${ch.title}` : yesterday ? `added yesterday · ${r.progress} of ${ch.goal}` : `counted · ${r.progress} of ${ch.goal}${r.streak > 1 ? ` · ${r.streak} in a row` : ""}. see you tomorrow`); });
  const pct = Math.min(1, ch.mine / ch.goal);
  const over = !!ch.ends_at && new Date(ch.ends_at) < new Date();
  const daysLeft = ch.ends_at ? Math.ceil((new Date(ch.ends_at).getTime() - Date.now()) / 864e5) : null;
  const me = ch.joined ? ch.board.findIndex((b) => b.id === meQ.data?.id) : -1;
  return (
    <Screen hero={
      <View style={{ height: insets.top + 190, backgroundColor: ch.org?.color ?? "#7C9A7E" }}>
        <LinearGradient colors={ch.org?.color ? [ch.org.color, "#3F3A36"] : ["#7C9A7E", "#2F4A3A"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 16, justifyContent: "space-between" }}>
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/challenges" as never))} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,253,246,0.9)" }}><Icon name="back" size={16} color={c.ink} /></Pressable>
          <View style={{ gap: 4 }}>
            <T size={12.5} weight="black" color="rgba(255,253,246,0.85)">{[ch.org?.name ?? "challenge", ch.kind === "days" ? "tap once a day" : ch.kind === "amount" ? "log as you go" : "counts itself from your posts", daysLeft != null ? (over ? "ended" : `${daysLeft} days left`) : null].filter(Boolean).join(" · ")}</T>
            <T size={30} weight="display" color={fx.cream} asis style={{ lineHeight: 33 }}>{ch.title}</T>
            <T size={13.5} weight="semi" color="rgba(255,253,246,0.9)">{ch.people} in{ch.done_n ? ` · ${ch.done_n} finished` : ""}</T>
          </View>
        </View>
      </View>
    }>
      {ch.blurb ? <T size={15} asis style={{ lineHeight: 21 }}>{ch.blurb}</T> : null}
      {ch.sponsor_name ? <Pressable disabled={!ch.sponsor_url} onPress={() => ch.sponsor_url && Linking.openURL(ch.sponsor_url)}><T size={12.5} color={c.muted2}>presented with {ch.sponsor_name}</T></Pressable> : null}

      {ch.joined ? (
        <View style={{ padding: 14, gap: 10, borderRadius: rad.lg, backgroundColor: ch.done_at ? c.sage : c.card, borderWidth: 1, borderColor: c.div }}>
          <Row style={{ alignItems: "flex-end" }}>
            <T size={30} weight="display" style={{ flex: 1 }}>{ch.kind === "amount" ? Math.round(ch.mine * 10) / 10 : ch.mine}<T size={16} weight="bold" color={c.muted2}> / {ch.goal} {ch.unit}</T></T>
            {ch.kind === "days" && ch.streak > 1 ? <T size={13} weight="black" color={c.roseInk}>{ch.streak} days in a row</T> : null}
          </Row>
          <View style={{ height: 12, borderRadius: 6, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.max(3, pct * 100)}%`, height: "100%", backgroundColor: c.sageInk }} /></View>
          {ch.done_at ? <T size={14.5} weight="black" color={c.sageInk}>you finished it. it's on your profile</T>
            : over ? <T size={14} color={c.muted2}>this one's over</T>
            : ch.kind === "days" ? <View style={{ gap: 6 }}>
                <Button label={ch.today ? "counted today ✓ · back tomorrow" : "i did it today"} disabled={ch.today} onPress={() => logDay()} />
                {ch.can_backfill ? <Pressable hitSlop={6} onPress={() => logDay(true)} style={{ alignSelf: "center" }}><T size={13} weight="bold" color={c.roseInk}>forgot to tap yesterday? add it</T></Pressable> : null}
                <T size={12} color={c.muted2} style={{ textAlign: "center" }}>missing a day never resets you. it's {ch.goal} days, any {ch.goal}.</T>
              </View>
            : ch.kind === "amount" ? <Button icon="plus" label={ch.today ? `add more ${ch.unit} today` : `log ${ch.unit}`} onPress={() => setMiles(true)} />
            : <View style={{ gap: 6 }}>
                <T size={13.5} color={c.muted2}>{ch.thing_name ? `post a photo when you go ${ch.thing_name} and it counts` : ch.counts === "places" ? "check in somewhere new and it counts" : ch.counts === "things" ? "post a photo of something from things to do; each different thing counts" : "every post counts"}</T>
                <Button kind="soft" label="find something to do" onPress={() => router.push("/campus?seg=places&town=things" as never)} />
              </View>}
        </View>
      ) : (
        <Button label={over ? "this one's over" : "join"} disabled={over} onPress={() => run(() => api.challengeJoin(ch.id, true), "you're in")} />
      )}

      {ch.kind !== "count" && ch.log.length ? (
        <View style={{ gap: 6 }}>
          <T size={17} weight="display">your log</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
            {ch.log.slice(0, 30).map((l, i) => (
              <View key={i} style={{ paddingHorizontal: 8, height: 26, borderRadius: 13, justifyContent: "center", backgroundColor: c.sage }}>
                <T size={11.5} weight="bold" color={c.sageInk}>{new Date(l.day + "T12:00").toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}{ch.kind === "amount" ? ` · ${l.amount}` : ""}</T>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* where everyone stands */}
      {ch.board.length ? (
        <View style={{ gap: 6 }}>
          <T size={17} weight="display">leaderboard</T>
          {ch.board.slice(0, 20).map((b, i) => (
            <Pressable key={b.id} onPress={() => router.push(`/u/${b.id}` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 }}>
              <T size={14} weight="display" color={c.muted2} style={{ width: 22 }}>{i + 1}</T>
              <Avatar name={b.full_name} path={b.avatar_path} id={b.id} size={32} />
              <T size={14.5} weight={b.friend ? "black" : "semi"} asis lines={1} style={{ flex: 1 }}>{b.full_name}</T>
              <T size={13.5} weight="black" color={b.done_at ? c.sageInk : c.ink}>{b.done_at ? "done ✓" : `${Math.round(b.n * 10) / 10}`}</T>
            </Pressable>
          ))}
          {me < 0 && ch.joined ? <T size={12.5} color={c.muted2}>you're at {progressLine(ch)}</T> : null}
        </View>
      ) : null}

      {ch.joined && !ch.done_at ? <Pressable hitSlop={6} onPress={() => run(() => api.challengeJoin(ch.id, false), "you left it")}><T size={13} weight="bold" color={c.muted2}>leave this challenge</T></Pressable> : null}
      {ch.can_edit ? <Pressable accessibilityRole="button" hitSlop={6} onPress={() => Alert.alert("take this challenge down?", "it disappears for everyone in it", [{ text: "keep it", style: "cancel" }, { text: "take it down", style: "destructive", onPress: () => run(async () => { await api.challengeHide(ch.id); router.back(); }, "taken down") }])}><T size={13} weight="bold" color={c.roseInk}>take this challenge down</T></Pressable> : null}
      <Sheet open={miles} onClose={() => setMiles(false)} title={`log ${ch.unit}`} sub="what you did today · honor system">
        <MilesForm unit={ch.unit} onSave={(n) => run(async () => { const r = await api.challengeLog(ch.id, n); setMiles(false); if (r.done) openOverlay({ kicker: "i finished", title: ch.title, context: "challenge", stats: [[`${ch.goal} ${ch.unit}`, "done"], [today(), "today"]] }); toast(r.done ? `you finished ${ch.title}` : `${Math.round(r.progress * 10) / 10} of ${ch.goal}`); })} />
      </Sheet>
    </Screen>
  );
}

function MilesForm({ unit, onSave }: { unit: string; onSave: (n: number) => Promise<unknown> }) {
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);   // each save adds a row: one per tap
  const n = Number(v.replace(/[^0-9.]/g, ""));
  return <View style={{ gap: 10 }}><Field value={v} onChangeText={setV} keyboardType="decimal-pad" placeholder={`2.5 ${unit}`} maxLength={6} /><Button label="add it" loading={busy} disabled={!n || busy} onPress={async () => { setBusy(true); try { await onSave(n); } finally { setBusy(false); } }} /></View>;
}

/** Make a challenge: what it is, how it counts, the goal. */
function ChallengeForm({ orgId }: { orgId: string | null }) {
  const c = useColors();
  const toast = useToast();
  const [f, setF] = useState({ title: "", blurb: "", kind: "days" as api.Challenge["kind"], goal: "7", unit: "days", counts: "posts", thing: "", days: "" });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const goal = Number(f.goal);
    if (!f.title.trim()) return toast("name it");
    if (!goal || goal <= 0) return toast("set a goal");
    setBusy(true);
    try {
      const id = await api.challengeSave(null, { title: f.title, blurb: f.blurb, kind: f.kind, goal, unit: f.kind === "count" ? (f.thing.trim() ? "times" : f.counts) : f.unit, counts: f.kind === "count" ? f.counts : null,
        thing_name: f.kind === "count" ? f.thing.trim() || null : null, org_id: orgId, ends_at: Number(f.days) ? new Date(Date.now() + Number(f.days) * 864e5).toISOString() : null });
      router.replace(`/challenge/${id}` as never);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const chip = (on: boolean) => ({ height: 34, paddingHorizontal: 13, borderRadius: 17, justifyContent: "center" as const, backgroundColor: on ? c.ink : c.soft });
  return (
    <Screen title={orgId ? "club challenge" : "new challenge"}>
      <Field label="name it" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} maxLength={60} placeholder="outside every day in november" />
      <Field label="a line about it" value={f.blurb} onChangeText={(v) => setF({ ...f, blurb: v })} multiline maxLength={300} placeholder="what counts, and why" />
      <T size={13} weight="bold" color={c.muted2}>how it counts</T>
      <Row gap={6} style={{ flexWrap: "wrap" }}>
        {([["days", "tap once a day"], ["amount", "log a number"], ["count", "counts posts"]] as [api.Challenge["kind"], string][]).map(([k, l]) => <Pressable key={k} onPress={() => setF({ ...f, kind: k, unit: k === "days" ? "days" : k === "amount" ? "miles" : f.unit })} style={chip(f.kind === k)}><T size={13} weight="bold" color={f.kind === k ? c.bg : c.ink}>{l}</T></Pressable>)}
      </Row>
      {f.kind === "count" ? (
        <>
          <Row gap={6} style={{ flexWrap: "wrap" }}>{([["posts", "any post"], ["things", "different things"], ["places", "different places"]] as [string, string][]).map(([k, l]) => <Pressable key={k} onPress={() => setF({ ...f, counts: k })} style={chip(f.counts === k)}><T size={13} weight="bold" color={f.counts === k ? c.bg : c.ink}>{l}</T></Pressable>)}</Row>
          <Field label="only one thing? (optional)" value={f.thing} onChangeText={(v) => setF({ ...f, thing: v })} maxLength={24} placeholder="skiing" autoCapitalize="none" />
        </>
      ) : null}
      <Row gap={8}>
        <View style={{ flex: 1 }}><Field label="goal" value={f.goal} onChangeText={(v) => setF({ ...f, goal: v.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" maxLength={6} /></View>
        {f.kind === "amount" ? <View style={{ flex: 1 }}><Field label="of what" value={f.unit} onChangeText={(v) => setF({ ...f, unit: v })} maxLength={16} placeholder="miles" /></View> : null}
        <View style={{ flex: 1 }}><Field label="runs for (days)" value={f.days} onChangeText={(v) => setF({ ...f, days: v.replace(/\D/g, "") })} keyboardType="numeric" maxLength={3} placeholder="no end" /></View>
      </Row>
      <Button label="start it" loading={busy} onPress={save} />
    </Screen>
  );
}
