import { useQueryClient } from "@tanstack/react-query";
import { cashOutFee } from "@/lib/taskFlow";
import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { TextInput, View } from "react-native";
import { Button, Card, Row, Screen, Segmented, T, useToast } from "@/components/ui";
import { useBalance, useLedger, useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { dollars } from "@/lib/taskFlow";
import { fonts, useColors } from "@/lib/theme";

export default function CashOut() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const bal = useBalance();
  const ledger = useLedger();
  const balance = bal.data ?? 0;
  const [amt, setAmt] = useState(() => (balance / 100).toFixed(2));
  // opened before the balance loaded: fill it in once it arrives (unless something was typed already)
  const filled = useRef(bal.data != null);
  useEffect(() => { if (!filled.current && bal.data != null) { filled.current = true; setAmt((bal.data / 100).toFixed(2)); } }, [bal.data]);
  const [mode, setMode] = useState<"standard" | "instant">("standard");
  const [busy, setBusy] = useState(false);
  const cents = Math.round(parseFloat(amt || "0") * 100);
  // under $25 costs $2 (free at $25 or more); instant adds 1.5%. the server works out the same sum
  const fee = cashOutFee(cents) + (mode === "instant" ? Math.max(25, Math.round(cents * 0.015)) : 0);
  const over = cents > balance;
  const ok = cents >= 500 && !over;

  const go = async () => {
    if (!me.data?.verified) { router.push("/verify?why=cash"); return; }
    setBusy(true);
    try {
      const r = await api.cashOut(cents, mode === "instant");
      if (r.needs_onboarding) {
        const { url } = await api.payoutOnboarding();
        await WebBrowser.openBrowserAsync(url);
        toast("once your bank is connected, cash out again");
        return;
      }
      qc.invalidateQueries({ queryKey: ["balance"] }); qc.invalidateQueries({ queryKey: ["ledger"] });
      toast(mode === "instant" ? "on its way · usually a few minutes" : "on its way · 1–2 business days");
      router.back();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <Screen title="cash out">
      <T size={13} color={c.muted2}>{dollars(balance)} available</T>
      <Row gap={4} style={{ alignSelf: "center" }}>
        <T size={36} weight="display">$</T>
        <TextInput maxFontSizeMultiplier={1.3} value={amt} onChangeText={(v) => setAmt(v.replace(/[^0-9.]/g, "").slice(0, 7))} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={c.grey2} accessibilityLabel="Amount" style={{ fontSize: 36, fontFamily: fonts.display, color: over ? c.roseInk : c.ink, width: Math.max(44, (amt.length || 1) * 23 + 6), padding: 0 }} />
      </Row>
      <T size={13} center color={over || (cents > 0 && cents < 500) ? c.roseInk : c.muted2}>{over ? "that's more than you have" : cents > 0 && cents < 500 ? "the minimum is $5" : fee ? `you get ${dollars(cents - fee)} · ${dollars(fee)} fee${cents < 2500 ? " · free at $25 or more" : ""}` : cents ? "no fee" : "free at $25 or more, or $2 anytime before"}</T>
      {/* why there is a fee at all, in one line */}
      <T size={12} center color={c.muted}>Stripe, which moves the money, charges us for each small payout. the $2 covers that; at $25 or more we cover it.</T>
      <Segmented options={[["standard", "1–2 days · free"], ["instant", "instant · 1.5%"]]} value={mode} onChange={setMode} />
      {!me.data?.verified ? <T size={12.5} color={c.muted2}>cashing out needs the verified check</T> : null}
      <Button label={me.data?.verified ? `cash out ${ok ? dollars(cents - fee) : ""}` : "get verified to cash out"} disabled={me.data?.verified ? !ok : false} loading={busy} onPress={go} />
      <T size={13} weight="black" color={c.muted2}>history</T>
      <Card style={{ gap: 0, padding: 0 }}>
        {((ledger.data ?? []) as any[]).filter((l) => l.kind !== "task_charge").map((l, i) => (
          <Row key={l.id} style={{ minHeight: 52, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
            <View style={{ flex: 1 }}><T size={14} weight="bold" asis lines={1}>{l.note ?? ({ task_payout: "paid for a task", cash_out: "cashed out", booking_payout: "paid for a booking", refund: "refund", tip: "tip", fee: "fee" } as Record<string, string>)[l.kind] ?? String(l.kind).replace(/_/g, " ")}</T><T size={12} color={c.muted2}>{ago(l.created_at)}</T></View>
            <T size={14} weight="black" color={l.amount_cents > 0 ? c.money : c.muted2}>{l.amount_cents > 0 ? "+" : "-"}{dollars(Math.abs(l.amount_cents))}</T>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
