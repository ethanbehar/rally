// A business's own page (Dec 22, local business playbook). Opened with the private link rally gives the studio: no
// account and nothing to download, so the person at the front desk can use it on any phone. Four parts: the door
// (who's booked, tick them in or type the code on their ticket), classes (add, change, spots, skip a week), money
// (what's owed and what's been sent), and the studio's details.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Field, Loading, Row, Segmented, Sheet, T, Toggle, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";
import { dayOf } from "../classes";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", "").replace(" ", "");
const t12 = (t: string | null) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""}${h < 12 ? "am" : "pm"}`; };
type Draft = { id?: string; title: string; about: string; weekday: number | null; start_time: string; at: string; minutes: string; normal: string; price: string; spots: string; first_visit_only: boolean };
const BLANK: Draft = { title: "", about: "", weekday: 2, start_time: "19:00", at: "", minutes: "60", normal: "25", price: "20", spots: "5", first_visit_only: true };

export default function BizPortal() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const qc = useQueryClient();
  const { key } = useLocalSearchParams<{ key: string }>();
  const q = useQuery({ queryKey: ["bizPortal", key], queryFn: () => api.bizPortal(key!), enabled: !!key, retry: false, refetchInterval: 30_000 });
  const [tab, setTab] = useState<"door" | "classes" | "money" | "details">("door");
  const [code, setCode] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<Record<string, string> | null>(null);
  const again = () => qc.invalidateQueries({ queryKey: ["bizPortal", key] });
  const run = async (f: () => Promise<unknown>, ok?: string) => { setBusy(true); try { await f(); again(); if (ok) toast(ok); } catch (e) { toast(friendlyError(e)); } setBusy(false); };

  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 40 }}><Loading /></View>;
  if (q.isError || !q.data) return (
    <View style={{ flex: 1, backgroundColor: c.bg, padding: 24, paddingTop: insets.top + 60, gap: 8 }}>
      <T size={24} weight="display">that link isn't right</T>
      <T size={15} color={c.muted2}>ask rally for a new one: hello@rallyu.app</T>
    </View>
  );
  const d = q.data, b = d.business, m = d.money;
  const checkIn = () => run(async () => { const r = await api.bizCheckIn(key!, { code }); setCode(""); toast(r.already ? `${r.name} was already checked in` : `${r.name} is in · ${r.title}`); });
  const saveClass = () => {
    if (!draft) return;
    const k: Record<string, unknown> = { id: draft.id, title: draft.title, about: draft.about, minutes: Number(draft.minutes) || 60, normal_cents: Math.round(Number(draft.normal) * 100), price_cents: Math.round(Number(draft.price) * 100), spots: Number(draft.spots) || 5, first_visit_only: draft.first_visit_only };
    if (draft.weekday === null) { if (draft.at) k.at = new Date(draft.at).toISOString(); } else { k.weekday = draft.weekday; k.start_time = draft.start_time; }
    return run(async () => { await api.bizClassSave(key!, k); setDraft(null); }, "saved");
  };
  const edit = (k: api.BizClass) => setDraft({ id: k.id, title: k.title, about: k.about ?? "", weekday: k.weekday, start_time: (k.start_time ?? "19:00").slice(0, 5), at: "", minutes: String(k.minutes), normal: String(k.normal_cents / 100), price: String(k.price_cents / 100), spots: String(k.spots), first_visit_only: k.first_visit_only });
  const you = draft ? Math.max(0, Math.round(Number(draft.price) * (100 - b.fee_pct)) / 100) : 0;
  const line = { borderTopWidth: 1, borderTopColor: c.div } as const;
  const numBox = { width: 86, height: 44, borderRadius: rad.sm, backgroundColor: c.soft, paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink } as const;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 60, gap: 16, maxWidth: 640, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 2 }}>
          <T size={26} weight="display" asis>{b.name}</T>
          <T size={13.5} color={c.muted2} asis>rally for businesses{b.school ? ` · ${b.school}` : ""}{b.status === "paused" ? " · paused" : ""}</T>
        </View>
        <Segmented look="tabs" options={[["door", "door"], ["classes", "classes"], ["money", "money"], ["details", "details"]]} value={tab} onChange={setTab} />

        {tab === "door" ? (
          <>
            <Row gap={8}>
              <TextInput value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="ticket code" placeholderTextColor={c.ph} autoCapitalize="characters" autoCorrect={false} maxLength={10} onSubmitEditing={checkIn}
                style={{ flex: 1, height: 48, borderRadius: rad.sm, backgroundColor: c.soft, paddingHorizontal: 14, fontSize: 18, letterSpacing: 2, fontFamily: fonts.body, color: c.ink }} />
              <Button label="check in" onPress={checkIn} loading={busy} disabled={code.trim().length < 6} />
            </Row>
            {!d.sessions.length ? <T size={15} color={c.muted2}>no classes in the next two weeks. add one under classes.</T> : null}
            {d.sessions.map((s) => (
              <View key={s.id} style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden", opacity: s.paused ? 0.6 : 1 }}>
                <View style={{ padding: 14, gap: 2 }}>
                  <T size={12.5} weight="bold" color={dayOf(s.starts_at) === "today" ? c.roseInk : c.muted2} asis>{dayOf(s.starts_at)} · {clock(s.starts_at)}</T>
                  <Row gap={8}>
                    <T size={17} weight="bold" asis style={{ flex: 1 }}>{s.title}</T>
                    <T size={13.5} weight="bold" color={c.muted2}>{s.paused ? "skipped" : `${s.roster.length} of ${s.spots}`}</T>
                  </Row>
                </View>
                {s.roster.map((r) => (
                  <Pressable key={r.id} accessibilityRole="checkbox" accessibilityState={{ checked: r.status === "attended" }} accessibilityLabel={r.name}
                    onPress={() => run(() => api.bizCheckIn(key!, { booking: r.id, undo: r.status === "attended" }))}
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, height: 52, ...line, backgroundColor: pressed ? c.soft : "transparent" })}>
                    <Avatar name={r.name} path={r.avatar_path} size={30} />
                    <T size={15.5} asis style={{ flex: 1 }}>{r.name}</T>
                    <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: r.status === "attended" ? c.ink : c.line, backgroundColor: r.status === "attended" ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>
                      {r.status === "attended" ? <Icon name="check" size={15} color={c.bg} stroke={3} /> : null}
                    </View>
                  </Pressable>
                ))}
                {new Date(s.starts_at) > new Date() ? (
                  <Row gap={8} style={{ paddingHorizontal: 14, height: 50, ...line }}>
                    <T size={13.5} color={c.muted2} style={{ flex: 1 }}>student spots</T>
                    <Pressable accessibilityLabel="One fewer spot" hitSlop={8} disabled={busy || s.spots <= s.roster.length} onPress={() => run(() => api.bizSessionSet(key!, s.id, { spots: s.spots - 1 }))}><T size={22} weight="bold" color={s.spots <= s.roster.length ? c.line : c.ink} style={{ lineHeight: 22 }}>−</T></Pressable>
                    <T size={16} weight="bold" style={{ minWidth: 22, textAlign: "center" }}>{s.spots}</T>
                    <Pressable accessibilityLabel="One more spot" hitSlop={8} disabled={busy} onPress={() => run(() => api.bizSessionSet(key!, s.id, { spots: s.spots + 1 }))}><Icon name="plus" size={18} color={c.ink} /></Pressable>
                    {!s.roster.length ? <Pressable hitSlop={8} onPress={() => run(() => api.bizSessionSet(key!, s.id, { paused: !s.paused }))} style={{ marginLeft: 10 }}><T size={13.5} weight="bold" color={c.roseInk}>{s.paused ? "bring back" : "skip this one"}</T></Pressable> : null}
                  </Row>
                ) : null}
              </View>
            ))}
          </>
        ) : null}

        {tab === "classes" ? (
          <>
            {d.classes.filter((k) => k.active).map((k) => (
              <Pressable key={k.id} accessibilityRole="button" onPress={() => edit(k)} style={({ pressed }) => ({ padding: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.soft : c.card, gap: 2 })}>
                <T size={12.5} weight="bold" color={c.muted2}>{k.weekday === null ? "one night" : `every ${DAYS[k.weekday]} · ${t12(k.start_time)}`}{k.promoted ? " · featured on rally" : ""}</T>
                <T size={17} weight="bold" asis>{k.title}</T>
                <T size={13.5} color={c.muted2}>{api.usd(k.price_cents)} for students (normally {api.usd(k.normal_cents)}) · {k.spots} spots · you get {api.usd(Math.round(k.price_cents * (100 - b.fee_pct) / 100))} each</T>
              </Pressable>
            ))}
            <Button label="add a class" icon="plus" onPress={() => setDraft({ ...BLANK })} />
            <Button label="add a one-off night" kind="soft" onPress={() => setDraft({ ...BLANK, weekday: null, spots: "10" })} />
          </>
        ) : null}

        {tab === "money" ? (
          <>
            <View style={{ padding: 16, borderRadius: rad.lg, backgroundColor: c.ink, gap: 2 }}>
              <T size={13} weight="bold" color={c.bg} style={{ opacity: 0.85 }}>rally owes you</T>
              <T size={34} weight="display" color={c.bg}>{api.usd(Math.max(0, m.owed_cents))}</T>
            </View>
            <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
              {([["students so far", String(m.students)], ["they paid", api.usd(m.gross_cents)], [`rally's ${b.fee_pct}%`, api.usd(m.fee_cents)], ["sent to you", api.usd(m.sent_cents)], ["booked, still to come", api.usd(m.coming_cents)]] as [string, string][]).map(([a, v], i) => (
                <Row key={a} style={{ paddingHorizontal: 14, height: 46, ...(i ? line : null) }}><T size={15} color={c.muted2} style={{ flex: 1 }}>{a}</T><T size={15} weight="bold">{v}</T></Row>
              ))}
            </View>
            {d.payouts.length ? (
              <View style={{ gap: 6 }}>
                <T size={13} weight="black" color={c.muted2}>sent</T>
                {d.payouts.map((p, i) => <Row key={i}><T size={14.5} style={{ flex: 1 }} asis>{new Date(p.sent_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase()}{p.note ? ` · ${p.note}` : ""}</T><T size={14.5} weight="bold">{api.usd(p.amount_cents)}</T></Row>)}
              </View>
            ) : null}
          </>
        ) : null}

        {tab === "details" ? (
          <>
            <Field label="about" multiline maxLength={400} value={info?.about ?? b.about ?? ""} onChangeText={(t) => setInfo({ ...(info ?? {}), about: t })} />
            <Field label="address" maxLength={120} value={info?.address ?? b.address ?? ""} onChangeText={(t) => setInfo({ ...(info ?? {}), address: t })} />
            <Field label="email" maxLength={120} autoCapitalize="none" keyboardType="email-address" value={info?.contact_email ?? b.contact_email ?? ""} onChangeText={(t) => setInfo({ ...(info ?? {}), contact_email: t })} />
            <Field label="phone" maxLength={30} keyboardType="phone-pad" value={info?.contact_phone ?? b.contact_phone ?? ""} onChangeText={(t) => setInfo({ ...(info ?? {}), contact_phone: t })} />
            <Button label="save" disabled={!info} loading={busy} onPress={() => run(async () => { await api.bizPortalSave(key!, info!); setInfo(null); }, "saved")} />
            <Row gap={10} style={{ paddingTop: 6 }}>
              <T size={15} style={{ flex: 1 }}>show our classes on rally</T>
              <Toggle value={b.status === "active"} onValueChange={(v) => run(() => api.bizPortalSave(key!, { status: v ? "active" : "paused" }))} accessibilityLabel="Show our classes on rally" />
            </Row>
            <View style={{ gap: 6, padding: 14, borderRadius: rad.lg, backgroundColor: c.soft }}>
              <T size={14} weight="bold">the agreement</T>
              <T size={13.5} color={c.muted2}>the student price and spots are only sold on rally. walk-ins pay your normal price. students who come back pay you directly, at full price.</T>
              {b.agreed_at ? <T size={13} color={c.muted2}>agreed {new Date(b.agreed_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).toLowerCase()}</T>
                : <Button small label="we agree" kind="soft" onPress={() => run(() => api.bizPortalSave(key!, { agree: true }), "thanks")} />}
            </View>
          </>
        ) : null}
      </ScrollView>

      <Sheet open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? "change the class" : draft?.weekday === null ? "a one-off night" : "a weekly class"}
        footer={<Button label="save" loading={busy} disabled={!draft || draft.title.trim().length < 2} onPress={saveClass} />}>
        {draft ? (
          <View style={{ gap: 14 }}>
            <Field label="name" maxLength={60} value={draft.title} onChangeText={(t) => setDraft({ ...draft, title: t })} placeholder="beginner reformer" />
            <Field label="what to expect" multiline maxLength={300} value={draft.about} onChangeText={(t) => setDraft({ ...draft, about: t })} />
            {draft.weekday === null ? (
              draft.id ? null : (
                <View style={{ gap: 6 }}>
                  <T size={13} weight="bold" color={c.muted2}>when</T>
                  {/* a plain date-and-time box: this page is only ever opened in a browser */}
                  <input type="datetime-local" value={draft.at} onChange={(e) => setDraft({ ...draft, at: e.target.value })} style={{ height: 48, borderRadius: 10, border: "none", background: c.soft, padding: "0 12px", fontSize: 16, fontFamily: "inherit", color: c.ink }} />
                </View>
              )
            ) : (
              <View style={{ gap: 6 }}>
                <T size={13} weight="bold" color={c.muted2}>every</T>
                <Row gap={6} style={{ flexWrap: "wrap" }}>
                  {DAYS.map((n, i) => (
                    <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: draft.weekday === i }} onPress={() => setDraft({ ...draft, weekday: i })}
                      style={{ height: 40, paddingHorizontal: 12, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: draft.weekday === i ? c.ink : c.soft }}>
                      <T size={14} weight="bold" color={draft.weekday === i ? c.bg : c.ink}>{n}</T>
                    </Pressable>
                  ))}
                  <input type="time" value={draft.start_time} onChange={(e) => setDraft({ ...draft, start_time: e.target.value })} style={{ height: 40, borderRadius: 10, border: "none", background: c.soft, padding: "0 10px", fontSize: 16, fontFamily: "inherit", color: c.ink }} />
                </Row>
              </View>
            )}
            <Row gap={14} style={{ flexWrap: "wrap" }}>
              <View style={{ gap: 6 }}><T size={13} weight="bold" color={c.muted2}>your price $</T><TextInput value={draft.normal} onChangeText={(t) => setDraft({ ...draft, normal: t.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" style={numBox} /></View>
              <View style={{ gap: 6 }}><T size={13} weight="bold" color={c.muted2}>student price $</T><TextInput value={draft.price} onChangeText={(t) => setDraft({ ...draft, price: t.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" style={numBox} /></View>
              <View style={{ gap: 6 }}><T size={13} weight="bold" color={c.muted2}>spots</T><TextInput value={draft.spots} onChangeText={(t) => setDraft({ ...draft, spots: t.replace(/\D/g, "") })} keyboardType="number-pad" style={numBox} /></View>
              <View style={{ gap: 6 }}><T size={13} weight="bold" color={c.muted2}>minutes</T><TextInput value={draft.minutes} onChangeText={(t) => setDraft({ ...draft, minutes: t.replace(/\D/g, "") })} keyboardType="number-pad" style={numBox} /></View>
            </Row>
            <T size={14} weight="bold">you get ${you.toFixed(2)} for each student</T>
            <Row gap={10}>
              <T size={15} style={{ flex: 1 }}>first visit only</T>
              <Toggle value={draft.first_visit_only} onValueChange={(v) => setDraft({ ...draft, first_visit_only: v })} accessibilityLabel="First visit only" />
            </Row>
            {draft.id ? <Button label="take this class down" kind="danger" onPress={() => run(async () => { await api.bizClassRemove(key!, draft.id!); setDraft(null); }, "taken down")} /> : null}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}
