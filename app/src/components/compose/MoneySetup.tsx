// "set up money" for a club: what it collects, where the money goes, and dues. Three short steps.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Sheet, T, useToast } from "@/components/ui";
import { Slide } from "@/components/compose/kit";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const KINDS: [string, string, Parameters<typeof Icon>[0]["name"]][] = [["dues", "dues", "dollar"], ["tickets", "event tickets", "star"], ["trips", "trip payments", "map"], ["merch", "merch", "box"], ["donations", "donations", "heart"]];

export function MoneySetup({ org, open, onClose, onDone, start = ["tickets"] }: { org: { id: string; name: string } | null; open: boolean; onClose: () => void; onDone: () => void; start?: string[] }) {
  const c = useColors();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [pick, setPick] = useState<string[]>(start);
  const [dest, setDest] = useState<"union" | "bank" | null>(null);
  const [dues, setDues] = useState(25);
  const [per, setPer] = useState<"semester" | "year">("semester");
  const [busy, setBusy] = useState(false);
  const steps = pick.includes("dues") ? 3 : 2;
  const close = () => { setStep(0); onClose(); };
  const go = async () => {
    if (!org || !dest) return;
    setBusy(true);
    try {
      await api.setOrgMoney(org.id, pick, dest, pick.includes("dues") ? dues * 100 : null, per);
      toast("money is on · only you and the treasurer see it");
      setStep(0); onDone();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const btn = (label: string, onPress: () => void, dark?: boolean, off?: boolean) => (
    <Pressable disabled={off} onPress={onPress} style={{ flex: dark ? 1 : undefined, height: 48, paddingHorizontal: 18, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: dark ? (off ? c.soft : c.ink) : c.soft }}>
      <T size={14} weight="bold" color={dark ? (off ? c.faint : c.bg) : c.ink}>{label}</T>
    </Pressable>
  );
  return (
    <Sheet open={open} onClose={close}>
      <View style={{ flexDirection: "row", gap: 4, marginBottom: 6 }}>
        {Array.from({ length: steps }, (_, i) => <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= step ? c.ink : c.grey1 }} />)}
      </View>
      {step === 0 ? (
        <>
          <T size={20} weight="display">what will you collect?</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {KINDS.map(([k, label, icon]) => {
              const on = pick.includes(k);
              return (
                <Pressable key={k} accessibilityState={{ selected: on }} onPress={() => setPick(on ? pick.filter((x) => x !== k) : [...pick, k])}
                  style={{ width: "48%", flexGrow: 1, height: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: on ? 1.5 : 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.card : "transparent" }}>
                  <Icon name={icon} size={15} color={c.ink} /><T size={13.5} weight="bold">{label}</T>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>{btn("back", close)}{btn("next", () => setStep(1), true, !pick.length)}</View>
        </>
      ) : step === 1 ? (
        <>
          <T size={20} weight="display">where does it go?</T>
          {([["union", "your union club account", "charges go to the union monthly · nothing to set up"], ["bank", "a club bank account", "connect it once · payouts every friday"]] as const).map(([k, label, sub]) => (
            <Pressable key={k} accessibilityState={{ selected: dest === k }} onPress={() => setDest(k)}
              style={{ padding: 14, borderRadius: 14, borderWidth: dest === k ? 1.5 : 1, borderColor: dest === k ? c.ink : c.line, backgroundColor: dest === k ? c.card : "transparent", gap: 2 }}>
              <T size={14.5} weight="bold">{label}</T><T size={12} color={c.muted2}>{sub}</T>
            </Pressable>
          ))}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>{btn("back", () => setStep(0))}{steps === 3 ? btn("next", () => setStep(2), true, !dest) : btn(busy ? "turning on…" : "turn on money", go, true, !dest || busy)}</View>
        </>
      ) : (
        <>
          <T size={20} weight="display">the details</T>
          <View style={{ padding: 14, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <T size={14} weight="semi" style={{ flex: 1 }}>dues</T>
              <Pressable accessibilityLabel="Less" onPress={() => setDues(Math.max(5, dues - 5))} style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><T size={16} weight="black">−</T></Pressable>
              <T size={22} weight="display" color={c.money} style={{ minWidth: 70, textAlign: "center" }}>${dues}</T>
              <Pressable accessibilityLabel="More" onPress={() => setDues(Math.min(500, dues + 5))} style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><T size={16} weight="black">+</T></Pressable>
            </View>
            <Slide options={[["semester", "per semester"], ["year", "per year"]] as const} value={per} onChange={setPer} />
          </View>
          <T size={12.5} color={c.muted2}>event tickets get a price when you make them · a "sell tickets" switch shows up in the event form.</T>
          <T size={12.5} color={c.muted2}>only you and your treasurer see money · members pay in the app and get a receipt</T>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>{btn("back", () => setStep(1))}{btn(busy ? "turning on…" : "turn on money", go, true, busy)}</View>
        </>
      )}
      <T size={12} color={c.muted2} style={{ marginTop: 4 }} asis>{org?.name ?? ""}</T>
    </Sheet>
  );
}
