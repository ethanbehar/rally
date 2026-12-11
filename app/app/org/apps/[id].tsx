import { pol } from "@/lib/frost";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Alert, Pressable, Share, View } from "react-native";
import { Icon } from "@/components/Icon";
import { RoundSteps, appDay, appTime, dueLine } from "@/components/Rounds";
import { Avatar, Button, Card, Chip, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, Toggle, useToast } from "@/components/ui";
import { useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const newId = () => Math.random().toString(36).slice(2, 8);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
/** "6pm", "6:30 pm", "18:30" → [hours, minutes] */
const parseTime = (s: string): [number, number] | null => {
  const m = s.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/);
  if (!m) return null;
  let h = Number(m[1]); const min = Number(m[2] ?? 0);
  if (m[3]?.startsWith("p") && h < 12) h += 12;
  if (m[3]?.startsWith("a") && h === 12) h = 0;
  return h < 24 && min < 60 ? [h, min] : null;
};

/** Officers: run a club's applications. Set it up, read and score, move people through the rounds, post interview
 *  times, then send everyone their update at once. */
export default function Applications() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const org = useOrg(id);
  const cyq = useQuery({ queryKey: ["orgCycle", id], queryFn: () => api.orgCycle(id), enabled: !!id });
  const cy = cyq.data;
  const board = useQuery({ queryKey: ["cycleBoard", cy?.id], queryFn: () => api.cycleBoard(cy!.id), enabled: !!cy?.id, refetchInterval: 20000 });
  const [setup, setSetup] = useState<Partial<api.Cycle> | null>(null);
  const [stage, setStage] = useState("0");
  const [sort, setSort] = useState<"new" | "score">("new");
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState<api.BoardApp | null>(null);
  const [timesOpen, setTimesOpen] = useState(false);
  const refresh = () => { cyq.refetch(); board.refetch(); qc.invalidateQueries({ queryKey: ["orgCycle", id] }); };
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); refresh(); if (ok) toast(ok); return true; } catch (e) { toast(friendlyError(e)); return false; } };

  const apps = board.data?.apps ?? [];
  const live = apps.filter((a) => a.status !== "withdrawn");
  const pending = live.filter((a) => a.pending);
  const list = useMemo(() => {
    const l = live.filter((a) => stage === "yes" ? a.status === "accepted" : stage === "no" ? a.status === "declined" : a.status === "active" && String(a.round) === stage);
    return sort === "score" ? [...l].sort((x, y) => (y.score ?? 0) - (x.score ?? 0)) : l;
  }, [apps, stage, sort]);

  if (!org.data || cyq.isLoading) return <Screen title="applications"><Loading /></Screen>;
  if (!cy || setup) return <Setup orgId={id} orgName={org.data.org.name} start={setup ?? undefined} onDone={() => { setSetup(null); refresh(); }} onCancel={cy ? () => setSetup(null) : undefined} />;

  const round = /^\d+$/.test(stage) ? cy.rounds[Number(stage)] : null;
  const slots = (board.data?.slots ?? []).filter((s) => round && s.round === Number(stage));
  const counts = (k: string) => live.filter((a) => k === "yes" ? a.status === "accepted" : k === "no" ? a.status === "declined" : a.status === "active" && String(a.round) === k).length;
  const move = (act: "next" | "back" | "accept" | "decline" | "undo", ids = picked) => run(async () => { await api.moveApplications(ids, act); setPicked([]); });
  const send = () => {
    const on = pending.filter((a) => a.status === "active").length, yes = pending.filter((a) => a.status === "accepted").length, no = pending.filter((a) => a.status === "declined").length;
    Alert.alert(`send ${plural(pending.length, "update")}?`, [on ? `${on} moving on` : "", yes ? `${yes} accepted (they join the club)` : "", no ? `${no} not this time` : ""].filter(Boolean).join(" · ") + "\n\neveryone hears at once, in the app.", [
      { text: "not yet", style: "cancel" }, { text: "send", onPress: () => run(() => api.sendCycleUpdates(cy.id), "sent") }]);
  };
  const stateBtn = cy.state === "open" ? ["close applications", "closed"] : cy.state === "closed" ? ["reopen", "open"] : cy.state === "draft" ? ["open applications", "open"] : null;

  return (
    <Screen title="applications">
      <View style={{ gap: 6 }}>
        <T size={24} weight="display" asis>{cy.title}</T>
        <T size={13.5} color={c.muted2}>{dueLine(cy)} · {plural(live.length, "applicant")}</T>
      </View>
      <Row gap={8}>
        <Button small kind="soft" icon="edit" label="edit" style={{ flex: 1 }} onPress={() => setSetup(cy)} />
        <Button small kind="soft" icon="share" label="share" style={{ flex: 1 }} onPress={() => Share.share({ message: `${cy.title} · apply on rally: https://rallyu.app/apply/${cy.id}` })} />
        {stateBtn ? <Button small kind="soft" label={stateBtn[0]} style={{ flex: 1.4 }} onPress={() => run(() => api.saveOrgCycle(id, { ...cy, state: stateBtn[1] as any }))} /> : null}
      </Row>

      {pending.length ? (
        <Card style={{ backgroundColor: c.butter, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T size={15} weight="black" color={c.butterInk}>{plural(pending.length, "update")} not sent yet</T>
            <T size={12.5} color={c.butterInk}>applicants only see changes when you send them</T>
          </View>
          <Button small label="send" onPress={send} />
        </Card>
      ) : null}

      {/* the stages, as underlined text tabs with counts */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 18, rowGap: 6, borderBottomWidth: 1, borderBottomColor: c.div }}>
        {[...cy.rounds.map((r, i) => [String(i), r.title] as const), ["yes", "accepted"] as const, ["no", "not this time"] as const].map(([k, label]) => {
          const on = stage === k;
          return (
            <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { setStage(k); setPicked([]); }} style={{ paddingVertical: 9, borderBottomWidth: 2.5, borderBottomColor: on ? c.ink : "transparent", marginBottom: -1 }}>
              <T size={14} weight={on ? "black" : "bold"} color={on ? c.ink : c.muted2}>{label} <T size={13} weight="bold" color={c.muted}>{counts(k)}</T></T>
            </Pressable>
          );
        })}
      </View>

      {round?.kind === "interview" ? (
        <Card style={{ gap: 10 }}>
          <Row><Icon name="cal" size={16} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>interview times</T><Button small kind="soft" icon="plus" label="add times" onPress={() => setTimesOpen(true)} /></Row>
          {!slots.length ? <T size={13.5} color={c.muted2}>post times and everyone you move to this round picks one. they're reminded the day before.</T> : (
            [...new Set(slots.map((s) => appDay(s.starts_at)))].map((d) => (
              <View key={d} style={{ gap: 6 }}>
                <T size={13} weight="black" color={c.muted2}>{d}</T>
                {slots.filter((s) => appDay(s.starts_at) === d).map((s) => (
                  <Row key={s.id} gap={10}>
                    <T size={14} weight="bold" style={{ width: 66 }}>{appTime(s.starts_at)}</T>
                    <T size={14} asis color={s.booked.length ? c.ink : c.muted} style={{ flex: 1 }} lines={1}>{s.booked.length ? s.booked.map((b) => b.full_name).join(", ") : "open"}</T>
                    <Pressable accessibilityLabel="Remove this time" hitSlop={8} onPress={() => Alert.alert("remove this time?", s.booked.length ? "whoever booked it is told to pick another." : undefined, [{ text: "cancel", style: "cancel" }, { text: "remove", style: "destructive", onPress: () => run(() => api.deleteInterviewSlot(s.id)) }])}><Icon name="close" size={14} color={c.muted2} /></Pressable>
                  </Row>
                ))}
              </View>
            ))
          )}
          {slots[0]?.place ? <T size={12.5} color={c.muted2} asis>at {slots[0].place}</T> : null}
        </Card>
      ) : null}

      {list.length > 1 ? (
        <Row gap={8}>
          <Pressable onPress={() => setPicked(picked.length === list.length ? [] : list.map((a) => a.id))}><T size={13.5} weight="bold" color={c.muted2}>{picked.length === list.length ? "clear" : "select all"}</T></Pressable>
          <View style={{ flex: 1 }} />
          <Segmented options={[["new", "newest"], ["score", "top scored"]]} value={sort} onChange={setSort} />
        </Row>
      ) : null}
      {board.isLoading ? <Loading /> : !list.length ? <Empty quiet title={stage === "0" ? "no applications yet" : "nobody here yet"} sub={stage === "0" ? "share the link, or put an applications block on your page" : undefined} /> : (
        <View style={{ borderRadius: rad.lg, backgroundColor: c.card, overflow: "hidden" }}>
          {list.map((a, n) => {
            const on = picked.includes(a.id);
            return (
              <Pressable key={a.id} onPress={() => setOpen(a)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderTopWidth: n ? 1 : 0, borderTopColor: c.div, ...pol(c, pressed ? c.press : on ? c.soft : "transparent")})}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Select ${a.full_name}`} hitSlop={10} onPress={() => setPicked(on ? picked.filter((x) => x !== a.id) : [...picked, a.id])}
                  style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: on ? c.ink : c.edge, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>
                  {on ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}
                </Pressable>
                <Avatar name={a.full_name} path={a.avatar_path} id={a.user_id} size={40} />
                <View style={{ flex: 1, gap: 1 }}>
                  <Row gap={6}><T size={15} weight="black" asis lines={1} style={{ flexShrink: 1 }}>{a.full_name}</T>{a.pending ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.alert }} /> : null}</Row>
                  <T size={12.5} asis lines={1} color={c.muted2}>{[a.roles.join(", "), a.class_year ? `'${String(a.class_year).slice(2)}` : null].filter(Boolean).join(" · ")}</T>
                  {a.interview ? <T size={12.5} weight="bold" color={c.blueInk}>{appDay(a.interview.starts_at)} · {appTime(a.interview.starts_at)}</T> : round?.kind === "interview" ? <T size={12.5} color={c.muted}>no time picked yet</T> : null}
                </View>
                {a.score ? <View style={{ alignItems: "flex-end" }}><T size={16} weight="display">{a.score}</T><T size={11} color={c.muted2}>{plural(a.reviews, "score")}</T></View> : <T size={12} color={c.muted}>unscored</T>}
              </Pressable>
            );
          })}
        </View>
      )}
      {picked.length ? (
        <Card style={{ gap: 8 }}>
          <T size={13} weight="black" color={c.muted2}>{picked.length} selected</T>
          <Row gap={6} style={{ flexWrap: "wrap" }}>
            {round && Number(stage) + 1 < cy.rounds.length ? <Button small label={`move to ${cy.rounds[Number(stage) + 1].title}`} asis onPress={() => move("next")} /> : null}
            {round ? <Button small kind="soft" label="accept" onPress={() => move("accept")} /> : null}
            {round ? <Button small kind="soft" label="not this time" onPress={() => move("decline")} /> : null}
            {round && Number(stage) > 0 ? <Button small kind="soft" label="back a round" onPress={() => move("back")} /> : null}
            {!round ? <Button small kind="soft" label="undo decision" onPress={() => move("undo")} /> : null}
          </Row>
        </Card>
      ) : null}

      <AppSheet app={open} cycle={cy} onClose={() => setOpen(null)} onChanged={refresh} />
      <TimesSheet open={timesOpen} cycleId={cy.id} round={Number(stage)} onClose={() => setTimesOpen(false)} onDone={() => { setTimesOpen(false); refresh(); }} />
    </Screen>
  );
}

/** One application: the answers, everyone's scores and notes, yours, and the moves. */
function AppSheet({ app, cycle, onClose, onChanged }: { app: api.BoardApp | null; cycle: api.Cycle; onClose: () => void; onChanged: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [score, setScore] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const a = app;
  const myScore = score ?? a?.my_score ?? null, myNote = note ?? a?.my_note ?? "";
  const close = () => { setScore(null); setNote(null); setMsg(""); onClose(); };
  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast(ok); onChanged(); close(); } catch (e) { toast(friendlyError(e)); } };
  const saveReview = () => act(() => api.reviewApplication(a!.id, myScore, myNote.trim() || null), "saved");
  const next = a && a.status === "active" && a.round + 1 < cycle.rounds.length ? cycle.rounds[a.round + 1] : null;
  return (
    <Sheet open={!!a} onClose={close} title={a?.full_name} sub={a ? [a.roles.join(", "), `applied ${appDay(a.submitted_at)}`].filter(Boolean).join(" · ") : undefined}>
      {a ? (
        <View style={{ gap: 14 }}>
          <Pressable onPress={() => { close(); router.push(`/u/${a.user_id}`); }}><Row><Avatar name={a.full_name} path={a.avatar_path} id={a.user_id} size={44} /><T size={14} weight="bold" color={c.muted2}>see their profile</T></Row></Pressable>
          <RoundSteps rounds={cycle.rounds} at={a.round} done={a.status === "accepted"} />
          {cycle.questions.map((q) => (
            <View key={q.id} style={{ gap: 4 }}>
              <T size={13} weight="black" color={c.muted2} asis>{q.q}</T>
              <T size={15} asis color={a.answers[q.id] ? c.ink : c.muted}>{a.answers[q.id] || "no answer"}</T>
            </View>
          ))}
          {a.interview ? <T size={14} weight="bold" color={c.blueInk}>interview {appDay(a.interview.starts_at)} at {appTime(a.interview.starts_at)}{a.interview.place ? ` · ${a.interview.place}` : ""}</T> : null}
          {a.notes.filter((x) => x.note || x.score).length ? (
            <View style={{ gap: 6 }}>
              <T size={13} weight="black" color={c.muted2}>officers' notes · only officers see these</T>
              {a.notes.map((x, i) => <T key={i} size={14} asis><T size={14} weight="bold" asis>{x.who.split(" ")[0]}</T>{x.score ? ` · ${x.score}/5` : ""}{x.note ? ` · ${x.note}` : ""}</T>)}
            </View>
          ) : null}
          <View style={{ gap: 8 }}>
            <T size={13} weight="black" color={c.muted2}>your score</T>
            <Row gap={6}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} accessibilityLabel={`Score ${n}`} accessibilityState={{ selected: myScore === n }} onPress={() => setScore(myScore === n ? null : n)}
                  style={{ flex: 1, height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, myScore && n <= myScore ? c.ink : c.soft)}}>
                  <T size={16} weight="black" color={myScore && n <= myScore ? c.bg : c.ink}>{n}</T>
                </Pressable>
              ))}
            </Row>
            <Field value={myNote} onChangeText={setNote} placeholder="a note for the other officers" multiline maxLength={600} />
            {(score !== null || note !== null) ? <Button small kind="soft" label="save score & note" onPress={saveReview} /> : null}
          </View>
          {a.status === "active" ? (
            <View style={{ gap: 8 }}>
              <Field value={msg} onChangeText={setMsg} maxLength={500} multiline placeholder="a message with your update (optional)" />
              {next ? <Button label={`move to ${next.title}`} asis onPress={() => act(() => api.moveApplications([a.id], "next", msg), `moved · send updates to tell them`)} /> : null}
              <Row gap={8}>
                <Button kind="soft" label="accept" style={{ flex: 1 }} onPress={() => act(() => api.moveApplications([a.id], "accept", msg), "accepted · send updates to tell them")} />
                <Button kind="soft" label="not this time" style={{ flex: 1 }} onPress={() => act(() => api.moveApplications([a.id], "decline", msg), "noted · send updates to tell them")} />
              </Row>
            </View>
          ) : a.pending ? <Button kind="soft" label="undo decision" onPress={() => act(() => api.moveApplications([a.id], "undo"), "undone")} /> : <T size={13.5} color={c.muted2}>{a.status === "accepted" ? "accepted and told · they're a member now" : "told · not this time"}</T>}
        </View>
      ) : null}
    </Sheet>
  );
}

/** Post a run of interview times: a day, a start, how many, how long each, where. */
function TimesSheet({ open, cycleId, round, onClose, onDone }: { open: boolean; cycleId: string; round: number; onClose: () => void; onDone: () => void }) {
  const c = useColors();
  const toast = useToast();
  const days = useMemo(() => Array.from({ length: 21 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; }), [open]);
  const [day, setDay] = useState(1);
  const [start, setStart] = useState("6:00 pm");
  const [count, setCount] = useState(6);
  const [len, setLen] = useState(15);
  const [place, setPlace] = useState("");
  const t = parseTime(start);
  const save = async () => {
    if (!t) return;
    const d = new Date(days[day]); d.setHours(t[0], t[1], 0, 0);
    try { await api.addInterviewSlots(cycleId, round, d.toISOString(), count, len, place); toast(`${plural(count, "time")} posted`); onDone(); } catch (e) { toast(friendlyError(e)); }
  };
  const endAt = t ? new Date(new Date(days[day]).setHours(t[0], t[1] + count * len, 0, 0)) : null;
  return (
    <Sheet open={open} onClose={onClose} title="add interview times">
      <View style={{ gap: 12 }}>
        <T size={13} weight="black" color={c.muted2}>day</T>
        <Row gap={6} style={{ flexWrap: "wrap" }}>{days.slice(0, 14).map((d, i) => <Chip key={i} label={i === 0 ? "today" : i === 1 ? "tomorrow" : d.toLocaleDateString("en", { weekday: "short", month: "numeric", day: "numeric" }).toLowerCase()} on={day === i} onPress={() => setDay(i)} />)}</Row>
        <T size={13} weight="black" color={c.muted2}>starting at</T>
        <Field value={start} onChangeText={setStart} placeholder="6:00 pm" autoCapitalize="none" />
        <T size={13} weight="black" color={c.muted2}>each one is</T>
        <Row gap={6}>{[10, 15, 20, 30, 45].map((m) => <Chip key={m} label={`${m} min`} on={len === m} onPress={() => setLen(m)} />)}</Row>
        <T size={13} weight="black" color={c.muted2}>how many, back to back</T>
        <Row gap={10}>
          <Button small kind="soft" label="–" onPress={() => setCount(Math.max(1, count - 1))} />
          <T size={20} weight="display" style={{ minWidth: 30 }} center>{count}</T>
          <Button small kind="soft" label="+" onPress={() => setCount(Math.min(40, count + 1))} />
          {endAt ? <T size={13} color={c.muted2} style={{ flex: 1 }}>until {appTime(endAt.toISOString())}</T> : null}
        </Row>
        <Field value={place} onChangeText={setPlace} maxLength={80} placeholder="where · e.g. Union 3602, or a zoom link" />
        <Button label={t ? `post ${plural(count, "time")}` : "check the start time"} disabled={!t} onPress={save} />
      </View>
    </Sheet>
  );
}

/** Setting up (or changing) a round of applications: name, deadline, positions, questions, rounds. */
function Setup({ orgId, orgName, start, onDone, onCancel }: { orgId: string; orgName: string; start?: Partial<api.Cycle>; onDone: () => void; onCancel?: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [cy, setCy] = useState<Partial<api.Cycle>>(() => start ?? {
    title: "", about: "", roles: [], closes_at: null,
    questions: [{ id: newId(), q: `why do you want to join ${orgName}?`, kind: "long", required: true }],
    rounds: [{ id: "r0", title: "application", kind: "review" }, { id: newId(), title: "interview", kind: "interview" }],
  });
  const [role, setRole] = useState("");
  const [busy, setBusy] = useState(false);
  const qs = cy.questions ?? [], rs = cy.rounds ?? [];
  const setQ = (i: number, p: Partial<api.CycleQuestion>) => setCy({ ...cy, questions: qs.map((q, k) => (k === i ? { ...q, ...p } : q)) });
  const setR = (i: number, p: Partial<api.CycleRound>) => setCy({ ...cy, rounds: rs.map((r, k) => (k === i ? { ...r, ...p } : r)) });
  const due = cy.closes_at ? Math.round((new Date(cy.closes_at).getTime() - Date.now()) / 864e5) : null;
  const setDue = (days: number | null) => { if (days === null) return setCy({ ...cy, closes_at: null }); const d = new Date(); d.setDate(d.getDate() + days); d.setHours(23, 59, 0, 0); setCy({ ...cy, closes_at: d.toISOString() }); };
  const save = async (state: api.Cycle["state"]) => {
    setBusy(true);
    try { await api.saveOrgCycle(orgId, { ...cy, state, questions: qs.map((q) => ({ ...q, options: q.kind === "choice" ? (q.options ?? []).filter(Boolean) : undefined })) }); toast(state === "open" ? "open · people who follow the club hear about it" : "saved"); onDone(); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Screen title={start?.id ? "edit applications" : "take applications"}>
      {!start?.id ? <T size={14} color={c.muted2}>for clubs you apply to: a form, interviews if you want them, and everyone hears back at once. while it's running, "join" on your page becomes "apply".</T> : null}
      <Field label="what it's called" value={cy.title ?? ""} onChangeText={(v) => setCy({ ...cy, title: v })} maxLength={60} placeholder="spring recruitment" />
      <Field label="what applicants should know" value={cy.about ?? ""} onChangeText={(v) => setCy({ ...cy, about: v })} maxLength={800} multiline placeholder="what you're looking for, the time it takes, when people hear back" />
      <T size={13} weight="black" color={c.muted2}>deadline</T>
      <Row gap={6} style={{ flexWrap: "wrap" }}>
        {([[null, "none"], [7, "1 week"], [14, "2 weeks"], [21, "3 weeks"], [30, "a month"]] as const).map(([d, l]) => <Chip key={l} label={l} on={d === null ? due === null : due !== null && Math.abs(due - d) <= 1} onPress={() => setDue(d)} />)}
      </Row>
      {cy.closes_at ? <T size={12.5} color={c.muted2}>closes {appDay(cy.closes_at)} at midnight</T> : null}

      <T size={13} weight="black" color={c.muted2}>positions or teams to pick from (optional)</T>
      <Row gap={6} style={{ flexWrap: "wrap" }}>{(cy.roles ?? []).map((r) => <Chip key={r} asis label={`${r}  ×`} onPress={() => setCy({ ...cy, roles: (cy.roles ?? []).filter((x) => x !== r) })} />)}</Row>
      {(cy.roles ?? []).length < 12 ? (
        <Row gap={6}>
          <View style={{ flex: 1 }}><Field value={role} onChangeText={setRole} maxLength={40} placeholder="e.g. senator, judicial board, design team" onSubmitEditing={() => { if (role.trim()) { setCy({ ...cy, roles: [...(cy.roles ?? []), role.trim()] }); setRole(""); } }} /></View>
          <Button small kind="soft" icon="plus" label="add" disabled={!role.trim()} onPress={() => { setCy({ ...cy, roles: [...(cy.roles ?? []), role.trim()] }); setRole(""); }} />
        </Row>
      ) : null}

      <T size={13} weight="black" color={c.muted2}>questions</T>
      {qs.map((q, i) => (
        <Card key={q.id} style={{ gap: 8 }}>
          <Field value={q.q} onChangeText={(v) => setQ(i, { q: v })} maxLength={200} placeholder="the question" />
          <Segmented options={[["long", "paragraph"], ["short", "one line"], ["choice", "pick one"]]} value={q.kind} onChange={(k) => setQ(i, { kind: k, options: k === "choice" ? q.options ?? ["", ""] : undefined })} />
          {q.kind === "choice" ? <Field value={(q.options ?? []).join(", ")} onChangeText={(v) => setQ(i, { options: v.split(",").map((x) => x.trimStart()).slice(0, 10) })} placeholder="options, separated by commas" /> : null}
          <Row><T size={13.5} weight="bold" style={{ flex: 1 }}>required</T><Toggle value={q.required !== false} onValueChange={(v) => setQ(i, { required: v })} accessibilityLabel="Required" />
            <Pressable accessibilityLabel="Remove question" hitSlop={8} onPress={() => setCy({ ...cy, questions: qs.filter((_, k) => k !== i) })} style={{ marginLeft: 12 }}><Icon name="trash" size={16} color={c.muted2} /></Pressable></Row>
        </Card>
      ))}
      {qs.length < 15 ? <Button kind="soft" icon="plus" label="add a question" onPress={() => setCy({ ...cy, questions: [...qs, { id: newId(), q: "", kind: "long", required: true }] })} /> : null}

      <T size={13} weight="black" color={c.muted2}>rounds</T>
      <T size={12.5} color={c.muted2}>the application is the first round. add interviews, coffee chats, a callback or a final review after it.</T>
      {rs.map((r, i) => (
        <Card key={r.id} style={{ gap: 8 }}>
          <Row>
            <T size={13} weight="black" color={c.muted2} style={{ width: 18 }}>{i + 1}</T>
            <View style={{ flex: 1 }}><Field value={r.title} onChangeText={(v) => setR(i, { title: v })} maxLength={40} editable={i > 0} /></View>
            {i > 0 ? <Pressable accessibilityLabel="Remove round" hitSlop={8} onPress={() => setCy({ ...cy, rounds: rs.filter((_, k) => k !== i) })}><Icon name="trash" size={16} color={c.muted2} /></Pressable> : null}
          </Row>
          {i > 0 ? <Segmented options={[["interview", "people book a time"], ["review", "officers decide"]]} value={r.kind} onChange={(k) => setR(i, { kind: k })} /> : null}
        </Card>
      ))}
      {rs.length < 6 ? <Button kind="soft" icon="plus" label="add a round" onPress={() => setCy({ ...cy, rounds: [...rs, { id: newId(), title: rs.length === 1 ? "interview" : "final review", kind: rs.length === 1 ? "interview" : "review" }] })} /> : null}

      <Button label={start?.id ? "save" : "open applications"} loading={busy} disabled={(cy.title ?? "").trim().length < 3} onPress={() => save(start?.id ? (start.state as any) : "open")} />
      {!start?.id ? <Button kind="soft" label="save as a draft" disabled={(cy.title ?? "").trim().length < 3} onPress={() => save("draft")} /> : null}
      {start?.id && start.state !== "done" ? <Button kind="soft" label="finish & archive this round" onPress={() => Alert.alert("finish it?", "it closes for good. send any updates first, or they'll stay unsent.", [{ text: "cancel", style: "cancel" }, { text: "finish", style: "destructive", onPress: () => save("done") }])} /> : null}
      {onCancel ? <Button kind="soft" label="cancel" onPress={onCancel} /> : null}
    </Screen>
  );
}
