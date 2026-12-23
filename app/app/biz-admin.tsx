// The rally team's side of local businesses (mods only): who wrote in, each business with the private link to its
// page, which classes are featured, and what each is owed. Money is sent by hand for now and marked here.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Empty, Field, Loading, Row, Screen, Sheet, T, Toggle, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { shareUrl } from "@/lib/shareUrl";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

export default function BizAdmin() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["bizAdmin"], queryFn: api.bizAdmin, retry: false });
  const [add, setAdd] = useState<{ name: string; kind: string; contact_email: string; address: string } | null>(null);
  const [pay, setPay] = useState<{ b: api.BizAdminRow; amount: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const again = () => qc.invalidateQueries({ queryKey: ["bizAdmin"] });
  const run = async (f: () => Promise<unknown>, ok?: string) => { setBusy(true); try { await f(); again(); if (ok) toast(ok); } catch (e) { toast(friendlyError(e)); } setBusy(false); };
  const link = (b: api.BizAdminRow) => `https://rallyu.app/biz/${b.portal_key}`;

  if (q.isLoading) return <Screen title="businesses · mods only"><Loading /></Screen>;
  if (q.isError || !q.data) return <Screen title="businesses"><Empty quiet title="mods only" /></Screen>;
  const leads = q.data.leads.filter((l) => !l.handled_at);
  return (
    <Screen title="businesses · mods only">
      {leads.length ? (
        <View style={{ gap: 8 }}>
          <T size={13} weight="black" color={c.muted2}>wrote in</T>
          {leads.map((l) => (
            <View key={l.id} style={{ padding: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, gap: 3 }}>
              <T size={16} weight="bold" asis>{l.business}{l.kind ? ` · ${l.kind}` : ""}</T>
              <T size={13.5} color={c.muted2} asis>{l.name} · {l.email}{l.phone ? ` · ${l.phone}` : ""}{l.near ? ` · near ${l.near}` : ""}</T>
              {l.note ? <T size={14} asis>{l.note}</T> : null}
              <Row gap={8} style={{ marginTop: 6 }}>
                <Button small label="set them up" onPress={() => setAdd({ name: l.business, kind: l.kind ?? "", contact_email: l.email, address: "" })} />
                <Button small kind="soft" label="done" onPress={() => run(() => api.bizLeadDone(l.id))} />
              </Row>
            </View>
          ))}
        </View>
      ) : null}
      <Button label="add a business" icon="plus" onPress={() => setAdd({ name: "", kind: "", contact_email: "", address: "" })} />
      {q.data.businesses.map((b) => (
        <View key={b.id} style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
          <View style={{ padding: 14, gap: 3 }}>
            <Row gap={8}>
              <T size={17} weight="bold" asis style={{ flex: 1 }}>{b.name}</T>
              <T size={12.5} weight="bold" color={b.status === "active" ? c.muted2 : c.roseInk}>{b.status === "active" ? `${b.fee_pct}%` : "paused"}</T>
            </Row>
            <T size={13.5} color={c.muted2} asis>{b.kind} · {b.money.students} students · owed {api.usd(Math.max(0, b.money.owed_cents))}{b.agreed_at ? "" : " · hasn't agreed yet"}</T>
            <Row gap={8} style={{ marginTop: 8, flexWrap: "wrap" }}>
              <Button small kind="soft" icon="link" label="their page link" onPress={async () => { const r = await shareUrl(link(b)); if (r === "copied") toast("link copied · send it to them"); }} />
              <Button small kind="soft" label="open it" onPress={() => router.push(`/biz/${b.portal_key}` as never)} />
              {b.money.owed_cents > 0 ? <Button small kind="soft" label="mark money sent" onPress={() => setPay({ b, amount: (b.money.owed_cents / 100).toFixed(2), note: "" })} /> : null}
            </Row>
          </View>
          {b.classes.filter((k) => k.active).map((k) => (
            <Row key={k.id} gap={10} style={{ paddingHorizontal: 14, height: 50, borderTopWidth: 1, borderTopColor: c.div }}>
              <T size={15} asis lines={1} style={{ flex: 1 }}>{k.title} · {api.usd(k.price_cents)}</T>
              <T size={12.5} color={c.muted2}>featured</T>
              <Toggle value={k.promoted} onValueChange={(v) => run(() => api.bizPromote(k.id, v))} accessibilityLabel={`Feature ${k.title}`} />
            </Row>
          ))}
          <Pressable accessibilityRole="button" onPress={() => run(() => api.bizAdminSave({ id: b.id, status: b.status === "active" ? "paused" : "active" }))} style={{ paddingHorizontal: 14, height: 44, justifyContent: "center", borderTopWidth: 1, borderTopColor: c.div }}>
            <T size={13.5} weight="bold" color={c.roseInk}>{b.status === "active" ? "pause this business" : "bring it back"}</T>
          </Pressable>
        </View>
      ))}
      {!q.data.businesses.length ? <Empty quiet title="no businesses at this school yet" /> : null}

      <Sheet open={!!add} onClose={() => setAdd(null)} title="add a business"
        footer={<Button label="add and get their link" loading={busy} disabled={!add || add.name.trim().length < 2} onPress={() => run(async () => { const r = await api.bizAdminSave(add!); setAdd(null); router.push(`/biz/${r.portal_key}` as never); })} />}>
        {add ? (
          <View style={{ gap: 12 }}>
            <Field label="name" maxLength={60} value={add.name} onChangeText={(t) => setAdd({ ...add, name: t })} />
            <Field label="what they teach" maxLength={30} value={add.kind} onChangeText={(t) => setAdd({ ...add, kind: t })} placeholder="pilates" />
            <Field label="their email" maxLength={120} autoCapitalize="none" keyboardType="email-address" value={add.contact_email} onChangeText={(t) => setAdd({ ...add, contact_email: t })} />
            <Field label="address" maxLength={120} value={add.address} onChangeText={(t) => setAdd({ ...add, address: t })} />
          </View>
        ) : null}
      </Sheet>
      <Sheet open={!!pay} onClose={() => setPay(null)} title={pay ? `sent to ${pay.b.name}` : undefined}
        footer={<Button label="mark as sent" loading={busy} onPress={() => run(async () => { await api.bizPayoutMark(pay!.b.id, Math.round(Number(pay!.amount) * 100), pay!.note); setPay(null); }, "marked")} />}>
        {pay ? (
          <View style={{ gap: 12 }}>
            <Row gap={8}><Icon name="dollar" size={16} color={c.muted2} /><T size={14} color={c.muted2}>owed {api.usd(pay.b.money.owed_cents)}</T></Row>
            <Field label="amount $" keyboardType="decimal-pad" value={pay.amount} onChangeText={(t) => setPay({ ...pay, amount: t.replace(/[^0-9.]/g, "") })} />
            <Field label="how (venmo, check, zelle)" maxLength={200} value={pay.note} onChangeText={(t) => setPay({ ...pay, note: t })} />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
