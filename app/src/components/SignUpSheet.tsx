import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { when } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { Icon } from "./Icon";
import { maybeAskNotify } from "./NotifyPrompt";
import { Avatar, Button, Field, Row, Sheet, T, useToast } from "./ui";

/** Sign up for an event: what to bring, a note for the organizers, guests, and exactly what the organizers will see.
 *  Once you're in, the same sheet shows "you're signed up" with a way to cancel. */
export function SignUpSheet({ event, open, onClose }: { event: api.EventRow | null; open: boolean; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const e = event;
  const mine = useQuery({ queryKey: ["mySignup", e?.id], queryFn: () => api.mySignup(e!.id), enabled: open && !!e });
  const state = useQuery({ queryKey: ["mySignupState", e?.id], queryFn: () => api.mySignupState(e!.id), enabled: open && !!e });
  const [sig, setSig] = useState("");        // typed name under the waiver
  const [sos, setSos] = useState("");        // emergency contact, for trips
  const [note, setNote] = useState("");
  const [first, setFirst] = useState(false);
  const [msg, setMsg] = useState(true);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [gq, setGq] = useState("");
  const found = useQuery({ queryKey: ["findPeople", gq.trim()], queryFn: () => api.findPeople(gq.trim()), enabled: adding && gq.trim().length >= 2 });
  // guests picked before confirming are added right after the sign-up goes through
  const [pending, setPending] = useState<{ name: string; id?: string }[]>([]);
  useEffect(() => { if (!open) { setAdding(false); setGq(""); setPending([]); } }, [open]);
  if (!e) return <Sheet open={false} onClose={onClose}><View /></Sheet>;
  const host = e.org?.name ?? e.host?.full_name ?? "the organizers";
  const max = e.guests_max ?? 0;
  const signed = !!mine.data?.signup;
  const guests = mine.data?.guests ?? [];
  const count = signed ? guests.filter((g) => g.status !== "declined").length : pending.length;
  const refresh = async () => { await Promise.all([qc.invalidateQueries({ queryKey: ["mySignup", e.id] }), qc.invalidateQueries({ queryKey: ["mySignupState", e.id] }), qc.invalidateQueries({ queryKey: ["event", e.id] }), qc.invalidateQueries({ queryKey: ["feed"] }), qc.invalidateQueries({ queryKey: ["myWeek"] })]); };
  const confirm = async () => {
    setBusy(true);
    try {
      if (e.waiver && !sig.trim()) { toast("type your name to agree to the waiver"); return; }
      if (e.trip && !sos.trim()) { toast("add an emergency contact for the trip"); return; }
      const res = await api.signUp(e.id, note, first, msg, sig.trim() || null, sos.trim() || null);
      if (res === "waitlist") toast("it's full · you're on the waitlist. if a spot opens, it's offered to you");
      for (const g of pending) await api.addGuest(e.id, g.name, g.id).catch((er) => toast(friendlyError(er)));
      setPending([]);
      await refresh();
      maybeAskNotify();
    } catch (er) { toast(friendlyError(er)); } finally { setBusy(false); }
  };
  const cancel = async () => { setBusy(true); try { await api.cancelSignup(e.id); await refresh(); toast("you're out · your spot is open again"); onClose(); } catch (er) { toast(friendlyError(er)); } finally { setBusy(false); } };
  const pick = async (name: string, id?: string) => {
    setAdding(false); setGq("");
    if (!signed) { setPending([...pending, { name, id }]); return; }
    try { await api.addGuest(e.id, name, id); await refresh(); toast(id ? `asked ${name.split(" ")[0]} to confirm` : `${name} added`); } catch (er) { toast(friendlyError(er)); }
  };
  const info = (
    <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, paddingHorizontal: 12 }}>
      {e.what_to_bring ? <Row gap={10} style={{ alignItems: "flex-start", paddingVertical: 11 }}><Icon name="box" size={16} color={c.ink} /><View style={{ flex: 1 }}><T size={14} weight="bold">what to bring</T><T size={13} color={c.muted2} asis>{e.what_to_bring}</T></View></Row> : null}
      <Row gap={10} style={{ alignItems: "flex-start", paddingVertical: 11, borderTopWidth: e.what_to_bring ? 1 : 0, borderColor: c.div }}><Icon name="chat" size={16} color={c.ink} /><View style={{ flex: 1 }}><T size={14} weight="bold">reminders</T><T size={13} color={c.muted2} asis>day-before and morning-of, plus anything {host} posts</T></View></Row>
    </View>
  );
  const guestRows = (signed ? guests.filter((g) => g.status !== "declined").map((g) => ({ key: g.id, name: g.name, tag: g.guest_user_id ? (g.status === "confirmed" ? "confirmed" : "waiting for them to confirm") : "guest", rm: async () => { try { await api.removeGuest(g.id); } catch (er) { toast(friendlyError(er)); } refresh(); } }))
    : pending.map((g, i) => ({ key: "p" + i, name: g.name, tag: g.id ? "they'll be asked to confirm" : "guest", rm: async () => setPending(pending.filter((_, k) => k !== i)) })));
  const guestBlock = max > 0 ? (
    <View style={{ gap: 8 }}>
      <Row><T size={14} weight="bold" style={{ flex: 1 }}>bringing anyone?</T><T size={12.5} weight="bold" color={c.roseInk}>up to {max} {max === 1 ? "guest" : "guests"}</T></Row>
      {guestRows.map((g) => (
        <Row key={g.key} gap={10} style={{ minHeight: 46, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{g.name}</T><T size={12} color={c.muted2}>{g.tag}</T></View>
          <Pressable accessibilityLabel={`Remove ${g.name}`} hitSlop={8} onPress={g.rm}><Icon name="close" size={14} color={c.muted2} /></Pressable>
        </Row>
      ))}
      {adding ? (
        <View style={{ gap: 6 }}>
          <Field value={gq} onChangeText={setGq} placeholder="their name" autoFocus />
          {(found.data ?? []).map((p) => (
            <Pressable key={p.id} onPress={() => pick(p.full_name, p.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card })}>
              <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={34} /><T size={14.5} weight="bold" asis style={{ flex: 1 }}>{p.full_name}</T><T size={12} color={c.muted2}>on rally</T>
            </Pressable>
          ))}
          {gq.trim().length >= 2 ? <Button small kind="soft" label={`add "${gq.trim()}" by name`} onPress={() => pick(gq.trim())} /> : <T size={12.5} color={c.muted2}>type a name. if they're on rally they'll be asked to confirm; if not, their name is enough.</T>}
        </View>
      ) : count < max ? (
        <Pressable onPress={() => setAdding(true)} style={{ height: 46, borderRadius: rad.md, borderWidth: 1, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center" }}><T size={14} weight="bold">+ bring a guest</T></Pressable>
      ) : null}
    </View>
  ) : null;
  return (
    <Sheet open={open} onClose={onClose} title={e.title} sub={`${when(e.starts_at)}${e.location_name ? " · " + e.location_name : ""} · ${host}`}>
      {mine.isLoading ? <T size={14} color={c.muted2}>one sec…</T> : signed ? (
        <>
          <View style={{ alignItems: "center", gap: 6, paddingVertical: 22, paddingHorizontal: 16, borderRadius: rad.lg, backgroundColor: "rgba(111,155,170,0.16)" }}>
            <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: c.ink, marginBottom: 4 }}><Icon name="check" size={20} color={c.bg} stroke={2.8} /></View>
            <T size={18} weight="bold">{state.data?.waitlisted ? (state.data.offered_until ? "a spot opened for you" : `you're #${state.data.place ?? "?"} on the waitlist`) : "you're signed up"}</T>
            <T size={13.5} color={c.muted2} center asis>{state.data?.waitlisted ? (state.data.offered_until ? `take it by ${new Date(state.data.offered_until).toLocaleString("en", { weekday: "short", hour: "numeric", minute: "2-digit" }).toLowerCase()}, or it goes to the next person` : "if someone drops, the spot is offered to the next person in line, who has 12 hours to take it") : `it's in your plans${mine.data?.signup?.can_message ? ` · ${host} can message you with updates` : ""}`}{state.data?.bus ? ` · you're on ${state.data.bus}` : ""}</T>
            {state.data?.waitlisted && state.data.offered_until ? <Button label="take the spot" loading={busy} onPress={async () => { setBusy(true); try { await api.signUp(e.id, mine.data?.signup?.note ?? "", mine.data?.signup?.first_time ?? false, mine.data?.signup?.can_message ?? true, mine.data?.signup?.waiver_name, mine.data?.signup?.emergency); await refresh(); toast("it's yours"); } catch (er) { toast(friendlyError(er)); } finally { setBusy(false); } }} /> : null}
          </View>
          {info}
          {guestBlock}
          <Row gap={8}>
            <Button kind="outline" label="cancel my spot" loading={busy} onPress={cancel} />
            <Button label="done" style={{ flex: 1 }} onPress={onClose} />
          </Row>
        </>
      ) : (
        <>
          {info}
          <Field value={note} onChangeText={setNote} maxLength={400} multiline placeholder="anything they should know? · accessibility, arriving late, a friend coming" />
          {([["it's my first time", first, setFirst], [`${host} can message me with updates`, msg, setMsg]] as [string, boolean, (v: boolean) => void][]).map(([label, v, set]) => (
            <Pressable key={label} accessibilityRole="checkbox" accessibilityState={{ checked: v }} onPress={() => set(!v)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ width: 22, height: 22, borderRadius: 6, alignItems: "center", justifyContent: "center", backgroundColor: v ? c.ink : "transparent", borderWidth: v ? 0 : 1.5, borderColor: c.ink }}>{v ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
              <T size={14.5} weight="semi" asis style={{ flex: 1 }}>{label}</T>
            </Pressable>
          ))}
          {e.trip ? <Field label="emergency contact (only the trip leaders see it)" value={sos} onChangeText={setSos} maxLength={120} placeholder="name and phone" /> : null}
          {e.waiver ? (
            <View style={{ gap: 8, padding: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
              <T size={13} weight="black">waiver</T>
              <T size={13.5} asis style={{ lineHeight: 19 }}>{e.waiver}</T>
              <Field value={sig} onChangeText={setSig} maxLength={80} placeholder="type your full name to agree" autoCapitalize="words" />
            </View>
          ) : null}
          {guestBlock}
          <View style={{ padding: 12, borderRadius: rad.md, backgroundColor: "rgba(111,155,170,0.14)", gap: 6 }}>
            <Row gap={6}><Icon name="eye" size={14} color={c.money} /><T size={13} weight="bold" color={c.money} asis>what {host} will see</T></Row>
            {([["name", me.data?.full_name], ["email", (me.data as any)?.school_email], ["class", me.data?.class_year ? `class of '${String(me.data.class_year).slice(2)}` : null]] as [string, string | null | undefined][]).filter(([, v]) => v).map(([k, v]) => (
              <Row key={k}><T size={13} weight="bold" color={c.muted2} style={{ width: 70 }}>{k}</T><T size={13.5} weight="semi" asis style={{ flex: 1 }}>{v}</T></Row>
            ))}
          </View>
          <Button label="confirm sign-up" loading={busy} onPress={confirm} />
        </>
      )}
    </Sheet>
  );
}
