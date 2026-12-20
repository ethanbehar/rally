import { pol } from "@/lib/frost";
// Paying a club for dues or a ticket, the ways the club takes: charged to your student account (the bursar at RPI),
// venmo, or cash in person. Pick one; the sheet then says where it stands, and you can change your mind until an
// officer has confirmed it or it's gone out on the school's sheet.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { Button, Field, Loading, PillSwitch, Row, Sheet, T, useToast } from "./ui";

export type PayFor = { kind: "dues" | "ticket"; ref: string } | null;
const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

export function PaySheet({ target, onClose, onDone }: { target: PayFor; onClose: () => void; onDone?: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["payOptions", target?.kind, target?.ref], queryFn: () => api.payOptions(target!.kind, target!.ref), enabled: !!target });
  const [pick, setPick] = useState<api.PayMethod | null>(null);
  const [sid, setSid] = useState("");
  const [editSid, setEditSid] = useState(false);
  const [busy, setBusy] = useState(false);
  // "me + a friend": when the host set a price for two, one payment can cover both
  const [seats, setSeats] = useState<1 | 2>(1);
  useEffect(() => { if (!target) { setPick(null); setSid(""); setEditSid(false); setSeats(1); } }, [target]);
  const raw = q.data;
  const canPair = target?.kind === "ticket" && !!raw?.pair_cents;
  // everything below reads the amount from here, so the sheet, venmo and the buttons all show the price being paid
  const o = raw ? { ...raw, amount_cents: canPair && seats === 2 ? raw.pair_cents! : raw.amount_cents } : raw;
  const acct = o?.acct_label ?? "student account";
  const after = () => { q.refetch(); qc.invalidateQueries({ queryKey: ["myDues"] }); qc.invalidateQueries({ queryKey: ["orgDues"] }); qc.invalidateQueries({ queryKey: ["myCharges"] }); onDone?.(); };
  const run = async (fn: () => Promise<unknown>, ok?: string) => { setBusy(true); try { await fn(); if (ok) toast(ok); after(); return true; } catch (e) { toast(friendlyError(e)); return false; } finally { setBusy(false); } };
  const venmoUrl = o?.venmo ? `https://venmo.com/${encodeURIComponent(o.venmo)}?txn=pay&amount=${(o.amount_cents / 100).toFixed(2)}&note=${encodeURIComponent(`${o.title} · ${o.org.name}`)}` : null;

  const METHODS: Record<api.PayMethod, { icon: IconName; title: string; sub: string }> = {
    account: { icon: "cap", title: `charge my ${acct} account`, sub: `it goes on your ${acct} bill. nothing to pay today` },
    venmo: { icon: "phone", title: `venmo @${o?.venmo ?? ""}`, sub: "opens venmo with the amount filled in" },
    link: { icon: "external", title: `pay on ${o?.link_label || "the school's site"}`, sub: "opens the page your org set up · come back and say you paid" },
    cash: { icon: "dollar", title: "cash, in person", sub: target?.kind === "ticket" ? "pay at the door or to an officer" : "hand it to the treasurer" },
  };

  return (
    <Sheet open={!!target} onClose={onClose} title={o ? `${money(o.amount_cents)} · ${o.title}` : "pay"} sub={o?.org.name}>
      {!o ? <Loading /> : o.paid_by_officer && !o.charge ? (
        <Row gap={10} style={{ padding: 14, borderRadius: rad.md, backgroundColor: c.blueTint }}><Icon name="check" size={18} color={c.blueInk} stroke={2.6} /><T size={15} weight="bold" color={c.blueInk}>you're marked paid</T></Row>
      ) : o.charge ? (
        // where mine stands
        <View style={{ gap: 12 }}>
          <View style={{ padding: 14, borderRadius: rad.md, backgroundColor: o.charge.status === "paid" || o.charge.method === "account" ? c.blueTint : c.butter, gap: 4 }}>
            <Row gap={8}><Icon name={o.charge.status === "paid" || o.charge.method === "account" ? "check" : "clock"} size={16} color={c.ink} stroke={2.4} /><T size={15.5} weight="black">{api.payStatusLabel(o.charge.method, o.charge.status, acct)}</T></Row>
            <T size={13} color={c.muted2}>
              {o.charge.status === "paid" ? "an officer confirmed it. you're all set."
                : o.charge.method === "account" ? (o.charge.status === "submitted" ? `the org sent it to the ${acct}'s office. it shows up on your bill.` : `the org's officers send these to the ${acct}'s office together. you're counted as paid.`)
                : o.charge.method === "venmo" ? "the treasurer checks venmo and confirms it here. you'll get a note when they do."
                : o.charge.method === "link" ? "the treasurer checks the payment came through and confirms it here. you'll get a note when they do."
                : "an officer marks it once you've handed it over."}
            </T>
          </View>
          {o.charge.method === "venmo" && o.charge.status === "claimed" && venmoUrl ? <Button kind="outline" icon="external" label="open venmo again" onPress={() => Linking.openURL(venmoUrl)} /> : null}
          {o.charge.method === "link" && o.charge.status === "claimed" && o.link ? <Button kind="outline" icon="external" label="open the payment page again" onPress={() => Linking.openURL(o.link!)} /> : null}
          {o.charge.status === "paid" || o.charge.status === "submitted" ? null : <Pressable disabled={busy} onPress={() => run(() => api.payCancel(o.charge!.id))} style={{ alignSelf: "center", paddingVertical: 6 }}><T size={13.5} weight="bold" color={c.muted2}>pay a different way</T></Pressable>}
        </View>
      ) : !o.methods.length ? (
        <T size={14} color={c.muted2}>this org hasn't said how it takes payments yet. ask an officer.</T>
      ) : (
        <View style={{ gap: 10 }}>
          {canPair ? <PillSwitch round options={[["1", `just me · ${money(raw!.amount_cents)}`], ["2", `me + a friend · ${money(raw!.pair_cents!)}`]] as const} value={String(seats) as "1" | "2"} onChange={(k) => setSeats(k === "2" ? 2 : 1)} height={40} size={13.5} /> : null}
          {o.methods.map((m) => {
            const on = pick === m, d = METHODS[m];
            return (
              <View key={m} style={{ borderRadius: rad.md, borderWidth: on ? 1.5 : 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.card : "transparent", overflow: "hidden" }}>
                <Pressable accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setPick(m)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }}>
                  <View style={{ width: 36, height: 36, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name={d.icon} size={17} color={c.ink} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis>{d.title}</T><T size={12.5} color={c.muted2}>{d.sub}</T></View>
                  <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? c.ink : c.grey2, alignItems: "center", justifyContent: "center" }}>{on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.ink }} /> : null}</View>
                </Pressable>
                {on && m === "account" ? (
                  <View style={{ gap: 8, paddingHorizontal: 12, paddingBottom: 12 }}>
                    {o.sid_end && !editSid ? (
                      <Row gap={8}><T size={13.5} color={c.muted2} asis style={{ flex: 1 }}>{o.sid_label} ending in {o.sid_end}</T><T size={13} weight="bold" onPress={() => setEditSid(true)}>change</T></Row>
                    ) : (
                      <>
                        <T size={13} weight="bold" color={c.muted2} asis>your {o.sid_label}</T>
                        <Field value={sid} onChangeText={setSid} keyboardType="number-pad" maxLength={20} placeholder={o.sid_label === "RIN" ? "661234567" : ""} />
                        <T size={12} color={c.muted2} asis>saved to your account so you only type it once. only the officers of an org you agree to be charged by see it, on the sheet they send to the {acct}'s office.</T>
                      </>
                    )}
                    <Button label={busy ? "one sec…" : `charge ${money(o.amount_cents)} to my ${acct} account`} disabled={busy || (!(o.sid_end && !editSid) && sid.trim().length < 3)} onPress={async () => {
                      setBusy(true);
                      try {
                        if (!(o.sid_end && !editSid)) await api.setStudentId(sid);
                        await api.payStart(target!.kind, target!.ref, "account", seats);
                        toast(`done · it'll be on your ${acct} bill`); setEditSid(false); after();
                      } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
                    }} />
                  </View>
                ) : null}
                {on && m === "venmo" ? (
                  <View style={{ gap: 8, paddingHorizontal: 12, paddingBottom: 12 }}>
                    <Button icon="external" label={`open venmo · ${money(o.amount_cents)}`} onPress={() => venmoUrl && Linking.openURL(venmoUrl)} />
                    <Button kind="outline" label={busy ? "one sec…" : "i sent it"} disabled={busy} onPress={() => run(() => api.payStart(target!.kind, target!.ref, "venmo", seats), "thanks · the treasurer will confirm it")} />
                  </View>
                ) : null}
                {on && m === "link" ? (
                  <View style={{ gap: 8, paddingHorizontal: 12, paddingBottom: 12 }}>
                    <Button icon="external" label={`open the payment page · ${money(o.amount_cents)}`} onPress={() => o.link && Linking.openURL(o.link)} />
                    <Button kind="outline" label={busy ? "one sec…" : "i paid there"} disabled={busy} onPress={() => run(() => api.payStart(target!.kind, target!.ref, "link", seats), "thanks · the treasurer will confirm it")} />
                  </View>
                ) : null}
                {on && m === "cash" ? (
                  <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>
                    <Button label={busy ? "one sec…" : "i'll pay in person"} disabled={busy} onPress={() => run(() => api.payStart(target!.kind, target!.ref, "cash", seats), "noted · an officer will mark it when you pay")} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </Sheet>
  );
}
