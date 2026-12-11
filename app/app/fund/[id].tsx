import { pol } from "@/lib/frost";
// A club's fundraiser: what it's for, the goal and how close it is, who's given, and a way to give through the
// club's own ways to pay. Officers confirm Venmo and link gifts here, log cash, and can ask a campus mod for
// 48 hours at the top of everyone's home (it can't be bought). /fund/new?org= starts one.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Alert, Linking, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { fx, rad, useColors } from "@/lib/theme";

export const dollars = (c: number) => `$${(c / 100).toLocaleString("en", { maximumFractionDigits: c % 100 ? 2 : 0, minimumFractionDigits: c % 100 ? 2 : 0 })}`;
const WAYS: Record<api.PayMethod, string> = { account: "student account", venmo: "venmo", link: "pay link", cash: "cash in person" };

export default function Fund() {
  const { id, org } = useLocalSearchParams<{ id: string; org?: string }>();
  if (id === "new") return <FundForm orgId={org ?? ""} />;
  return <FundView id={id} />;
}

function FundView({ id }: { id: string }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const q = useQuery({ queryKey: ["fund", id], queryFn: () => api.fundPage(id) });
  const [give, setGive] = useState(false);
  const [cash, setCash] = useState(false);
  const [edit, setEdit] = useState(false);
  const f = q.data;
  if (q.isLoading) return <Screen title=""><Loading /></Screen>;
  if (!f) return <Screen title="fundraiser"><Empty title="that fundraiser isn't here" /></Screen>;
  if (edit) return <FundForm orgId={f.org.id} existing={f} onDone={() => { setEdit(false); q.refetch(); }} />;
  const pct = Math.min(1, f.raised_cents / f.goal_cents);
  const days = f.ends_at ? Math.ceil((new Date(f.ends_at).getTime() - Date.now()) / 864e5) : null;
  const refresh = () => { qc.invalidateQueries({ queryKey: ["fund", id] }); qc.invalidateQueries({ queryKey: ["funds"] }); };
  const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); refresh(); toast(ok); } catch (e) { toast(friendlyError(e)); } };
  const boosted = !!f.boost_until && new Date(f.boost_until) > new Date();
  return (
    <Screen hero={
      <View style={{ height: insets.top + 210, backgroundColor: f.org.color ?? c.sage }}>
        <LinearGradient colors={["rgba(255,253,246,0)", "rgba(40,28,20,0.55)"]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 16, justifyContent: "space-between" }}>
          <Row>
            <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/org/${f.org.id}` as never))} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,253,246,0.9)" }}><Icon name="back" size={16} color={c.ink} /></Pressable>
            <View style={{ flex: 1 }} />
            {boosted ? <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: "center", backgroundColor: c.butter }}><T size={12} weight="black" color={c.butterInk}>philanthropy · on home now</T></View> : null}
          </Row>
          <View style={{ gap: 6 }}>
            <Pressable onPress={() => router.push(`/org/${f.org.id}` as never)}><Row gap={8}><Avatar name={f.org.name} path={f.org.logo_path} id={f.org.id} size={26} square bg={f.org.color ?? undefined} /><T size={13.5} weight="bold" color={fx.cream} asis>{f.org.name}</T></Row></Pressable>
            <T size={30} weight="display" color={fx.cream} asis style={{ lineHeight: 33 }}>{f.title}</T>
            {f.cause ? <T size={14} weight="semi" color="rgba(255,253,246,0.92)" asis>{f.cause}</T> : null}
          </View>
        </View>
      </View>
    }>
      {/* how close it is */}
      <View style={{ gap: 8 }}>
        <Row style={{ alignItems: "flex-end" }}>
          <T size={30} weight="display" style={{ flex: 1 }}>{dollars(f.raised_cents)}</T>
          <T size={14} weight="bold" color={c.muted2}>of {dollars(f.goal_cents)}</T>
        </Row>
        <View style={{ height: 14, borderRadius: 7, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.max(3, pct * 100)}%`, height: "100%", borderRadius: 7, backgroundColor: c.sageInk }} /></View>
        <T size={13} weight="bold" color={c.muted2}>{[`${f.supporters} ${f.supporters === 1 ? "supporter" : "supporters"}`, f.closed ? "ended" : days != null ? (days <= 0 ? "ends today" : `${days} ${days === 1 ? "day" : "days"} left`) : null, pct >= 1 ? "goal reached" : null].filter(Boolean).join(" · ")}</T>
      </View>
      {!f.closed ? (
        <Row gap={8}>
          <View style={{ flex: 1 }}><Button icon="heart" label="give" onPress={() => (f.methods.length ? setGive(true) : toast("this club hasn't set up a way to take money yet"))} /></View>
          {f.event ? <View style={{ flex: 1 }}><Button kind="outline" label={f.event.ticket_cents ? `tickets · ${dollars(f.event.ticket_cents)}` : "see the event"} onPress={() => router.push(`/event/${f.event!.id}` as never)} /></View> : null}
        </Row>
      ) : null}
      {f.about ? <T size={15} asis style={{ lineHeight: 21 }}>{f.about}</T> : null}
      {f.mine.length ? <View style={{ padding: 12, gap: 4, borderRadius: rad.md, backgroundColor: c.sage }}>
        <T size={14} weight="black" color={c.sageInk}>you gave {dollars(f.mine.reduce((n, m) => n + m.amount_cents, 0))}. thank you</T>
        {f.mine.some((m) => m.status === "claimed" || m.status === "pending") ? <T size={12.5} color={c.sageInk}>{f.mine.some((m) => m.status === "pending") ? "hand the cash to an officer and they'll mark it" : "it counts once an officer sees it come through"}</T> : null}
      </View> : null}

      {/* officers: confirm gifts, log cash, the home spot, edit or end it */}
      {f.officer ? (
        <View style={{ padding: 14, gap: 10, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <T size={13} weight="black" color={c.muted2}>officers</T>
          {(f.waiting ?? []).map((w) => (
            <Row key={w.id} gap={8}>
              <View style={{ flex: 1 }}><T size={14} weight="bold" asis>{w.name} · {dollars(w.amount_cents)}</T><T size={12} color={c.muted2}>{WAYS[w.method]} · {ago(w.at)}</T></View>
              <Button small kind="outline" label="didn't get it" onPress={() => run(() => api.paySettle(w.id, false), "removed")} />
              <Button small label="got it" onPress={() => run(() => api.paySettle(w.id, true), "counted")} />
            </Row>
          ))}
          <Row gap={8}>
            <View style={{ flex: 1 }}><Button small kind="soft" icon="plus" label="log cash" onPress={() => setCash(true)} /></View>
            <View style={{ flex: 1 }}><Button small kind="soft" icon="edit" label="edit" onPress={() => setEdit(true)} /></View>
          </Row>
          {f.boost === "none" || f.boost === "declined" ? (
            <Pressable disabled={f.closed} onPress={() => run(() => api.fundBoostAsk(f.id), "sent to a campus mod")} style={{ padding: 12, borderRadius: rad.md, backgroundColor: c.butter, gap: 2, opacity: f.closed ? 0.5 : 1 }}>
              <T size={14} weight="black" color={c.butterInk}>{f.boost === "declined" ? "ask again for the top of home" : "ask for 48 hours at the top of home"}</T>
              <T size={12.5} color={c.butterInk}>everyone at school sees it with a philanthropy tag. a campus mod decides; it can't be paid for.</T>
            </Pressable>
          ) : <T size={13} weight="bold" color={c.muted2}>{f.boost === "asked" ? "waiting on a campus mod for the top of home" : boosted ? `on everyone's home until ${new Date(f.boost_until!).toLocaleString("en", { weekday: "short", hour: "numeric" }).toLowerCase()}` : "it had its 48 hours on home"}</T>}
          {!f.closed ? <Pressable accessibilityRole="button" onPress={() => Alert.alert("end this fundraiser?", "no one can give after this, and it can't be reopened", [{ text: "keep it going", style: "cancel" }, { text: "end it", style: "destructive", onPress: () => run(() => api.fundClose(f.id), "fundraiser ended") }])} hitSlop={6}><T size={13} weight="bold" color={c.roseInk}>end the fundraiser</T></Pressable> : null}
        </View>
      ) : null}

      {f.recent.length ? (
        <View style={{ gap: 8 }}>
          <T size={17} weight="display">recent supporters</T>
          {f.recent.map((r, i) => (
            <Row key={i} gap={10}>
              {r.id ? <Avatar name={r.name ?? ""} path={r.avatar_path} id={r.id} size={32} /> : <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}><Icon name="heart" size={14} color={c.muted2} /></View>}
              <T size={14.5} weight="bold" asis style={{ flex: 1 }}>{r.name ?? "someone"}</T>
              <T size={12} color={c.muted2}>{ago(r.at)}</T>
            </Row>
          ))}
          <T size={12} color={c.muted2}>amounts are never shown</T>
        </View>
      ) : null}

      {give ? <GiveSheet f={f} onClose={() => { setGive(false); refresh(); }} /> : null}
      <Sheet open={cash} onClose={() => setCash(false)} title="log cash or checks" sub="adds to the total · a negative number takes some back">
        <CashForm onSave={(cents) => run(async () => { await api.fundLogOffline(f.id, cents); setCash(false); }, "added")} />
      </Sheet>
    </Screen>
  );
}

function CashForm({ onSave }: { onSave: (cents: number) => Promise<unknown> }) {
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);   // one tap, one entry: a second tap would count the cash twice
  const cents = Math.round(Number(v.replace(/[^0-9.-]/g, "")) * 100);
  return <View style={{ gap: 10 }}><Field value={v} onChangeText={setV} keyboardType="numbers-and-punctuation" placeholder="$40" maxLength={9} /><Button label="add it" loading={busy} disabled={!cents || busy} onPress={async () => { setBusy(true); try { await onSave(cents); } finally { setBusy(false); } }} /></View>;
}

function GiveSheet({ f, onClose }: { f: api.FundPage; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [amt, setAmt] = useState(1000);
  const [other, setOther] = useState("");
  const [way, setWay] = useState<api.PayMethod>(f.methods.includes("venmo") ? "venmo" : f.methods[0]);
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sid, setSid] = useState("");
  const cents = other ? Math.round(Number(other.replace(/[^0-9.]/g, "")) * 100) : amt;
  const go = async () => {
    if (!cents || cents < 100) return toast("at least $1");
    if (busy) return;
    setBusy(true);
    try {
      if (way === "account" && sid.trim().length >= 3) await api.setStudentId(sid.trim());
      await api.fundGive(f.id, cents, way, anon);
      if (way === "venmo" && f.org.venmo) Linking.openURL(`https://venmo.com/${encodeURIComponent(f.org.venmo)}?txn=pay&amount=${(cents / 100).toFixed(2)}&note=${encodeURIComponent(`${f.title} · ${f.org.name}`)}`).catch(() => {});
      if (way === "link" && f.org.link) Linking.openURL(f.org.link).catch(() => {});
      toast(way === "account" ? `${dollars(cents)} goes on your ${f.acct_label ?? "student account"}` : way === "cash" ? "hand it to an officer and they'll mark it" : "thanks · it counts once an officer sees it");
      onClose();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open onClose={onClose} title={`give to ${f.title}`} sub={f.cause ?? f.org.name}>
      <View style={{ gap: 12 }}>
        <Row gap={6} style={{ flexWrap: "wrap" }}>
          {[500, 1000, 2000, 5000].map((a) => <Pressable key={a} onPress={() => { setAmt(a); setOther(""); }} style={{ flex: 1, minWidth: 64, height: 46, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, !other && amt === a ? c.ink : c.soft)}}><T size={16} weight="black" color={!other && amt === a ? c.bg : c.ink}>{dollars(a)}</T></Pressable>)}
        </Row>
        <Field value={other} onChangeText={setOther} keyboardType="decimal-pad" placeholder="another amount" maxLength={7} />
        <T size={13} weight="bold" color={c.muted2}>how</T>
        <Row gap={6} style={{ flexWrap: "wrap" }}>
          {f.methods.map((m) => <Pressable key={m} onPress={() => setWay(m)} style={{ height: 36, paddingHorizontal: 13, borderRadius: 18, justifyContent: "center", ...pol(c, way === m ? c.ink : c.soft)}}><T size={13.5} weight="bold" color={way === m ? c.bg : c.ink}>{m === "account" ? f.acct_label ?? WAYS.account : m === "link" ? f.org.link_label ?? WAYS.link : WAYS[m]}</T></Pressable>)}
        </Row>
        {way === "account" ? (
          <View style={{ gap: 4 }}>
            <Field value={sid} onChangeText={setSid} keyboardType="number-pad" maxLength={20} placeholder="your student id number" />
            <T size={12} color={c.muted2}>only the first time. it's saved to your account, and only the club's officers see it, on the sheet for the {f.acct_label ?? "student account"} office.</T>
          </View>
        ) : null}
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: anon }} onPress={() => setAnon(!anon)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: anon ? c.ink : c.line, backgroundColor: anon ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{anon ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
          <T size={14.5} weight="semi">don't show my name in supporters</T>
        </Pressable>
        <Button label={`give ${cents >= 100 ? dollars(cents) : ""}`} loading={busy} onPress={go} />
        <T size={12} color={c.muted2} center>money goes to {f.org.name}, never through rally. amounts are never shown to anyone but the club's officers.</T>
      </View>
    </Sheet>
  );
}

/** Start or edit a fundraiser. */
function FundForm({ orgId, existing, onDone }: { orgId: string; existing?: api.FundPage; onDone?: () => void }) {
  const c = useColors();
  const toast = useToast();
  const evs = useQuery({ queryKey: ["org", orgId], queryFn: () => api.org(orgId), enabled: !!orgId });
  const [f, setF] = useState({ title: existing?.title ?? "", cause: existing?.cause ?? "", about: existing?.about ?? "", goal: existing ? String(existing.goal_cents / 100) : "",
    days: existing ? (existing.ends_at ? String(Math.max(1, Math.ceil((new Date(existing.ends_at).getTime() - Date.now()) / 864e5))) : "") : "14", event: existing?.event?.id ?? null as string | null });
  const [busy, setBusy] = useState(false);
  const startDays = useRef(f.days);
  const upcoming = ((evs.data?.events ?? []) as api.EventRow[]).filter((e) => new Date(e.starts_at) > new Date());
  const save = async () => {
    const goal = Math.round(Number(f.goal.replace(/[^0-9.]/g, "")) * 100);
    if (!f.title.trim()) return toast("give it a name");
    if (!goal || goal < 100) return toast("set a goal");
    setBusy(true);
    try {
      const days = Number(f.days) || 0;
      // an edit keeps the end date as it was unless the days were changed
      const ends_at = existing && f.days === startDays.current ? existing.ends_at : days ? new Date(Date.now() + days * 864e5).toISOString() : null;
      const id = await api.fundSave(orgId, existing?.id ?? null, { title: f.title, cause: f.cause, about: f.about, goal_cents: goal, ends_at, event_id: f.event });
      toast(existing ? "saved" : "fundraiser is live");
      if (onDone) onDone(); else router.replace(`/fund/${id}` as never);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Screen title={existing ? "edit fundraiser" : "new fundraiser"}>
      <Field label="name it" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} maxLength={80} placeholder="pitch night for habitat" />
      <Field label="where the money goes" value={f.cause} onChangeText={(v) => setF({ ...f, cause: v })} maxLength={120} placeholder="proceeds to Habitat for Humanity" />
      <Field label="the goal" value={f.goal} onChangeText={(v) => setF({ ...f, goal: v })} keyboardType="decimal-pad" maxLength={8} placeholder="$1,500" />
      <Field label="a few words" value={f.about} onChangeText={(v) => setF({ ...f, about: v })} multiline maxLength={600} placeholder="what it pays for, and anything you're matching" />
      <Field label="runs for (days)" value={f.days} onChangeText={(v) => setF({ ...f, days: v.replace(/\D/g, "") })} keyboardType="numeric" maxLength={3} placeholder="14" />
      {upcoming.length ? (
        <View style={{ gap: 6 }}>
          <T size={13} weight="bold" color={c.muted2}>tie it to an event (its tickets count toward the goal)</T>
          <Row gap={6} style={{ flexWrap: "wrap" }}>
            <Pressable onPress={() => setF({ ...f, event: null })} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", ...pol(c, !f.event ? c.ink : c.soft)}}><T size={13} weight="bold" color={!f.event ? c.bg : c.ink}>none</T></Pressable>
            {upcoming.slice(0, 6).map((e) => <Pressable key={e.id} onPress={() => setF({ ...f, event: e.id })} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", ...pol(c, f.event === e.id ? c.ink : c.soft)}}><T size={13} weight="bold" asis lines={1} color={f.event === e.id ? c.bg : c.ink}>{e.title}</T></Pressable>)}
          </Row>
        </View>
      ) : null}
      <T size={12.5} color={c.muted2}>people give through your club's ways to pay (set in manage → dues). the money goes to the club, never through rally.</T>
      <Button label={existing ? "save" : "start it"} loading={busy} onPress={save} />
    </Screen>
  );
}
