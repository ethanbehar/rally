import { pol } from "@/lib/frost";
// "set up money" for a club: what it collects, how people pay (student account, venmo, cash), and dues.
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Field, Sheet, T, useToast } from "@/components/ui";
import { useQuery } from "@tanstack/react-query";
import { Slide } from "@/components/compose/kit";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const KINDS: [string, string, Parameters<typeof Icon>[0]["name"]][] = [["dues", "dues", "dollar"], ["tickets", "event tickets", "star"], ["trips", "trip payments", "map"], ["merch", "merch", "box"], ["donations", "donations", "heart"]];

export function MoneySetup({ org, open, onClose, onDone, start = ["tickets"] }: { org: { id: string; name: string; pay_methods?: api.PayMethod[]; venmo_handle?: string | null; pay_link?: string | null; pay_link_label?: string | null } | null; open: boolean; onClose: () => void; onDone: () => void; start?: string[] }) {
  const c = useColors();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [pick, setPick] = useState<string[]>(start);
  const school = useQuery({ queryKey: ["schoolPay"], queryFn: api.schoolPay, staleTime: 3600_000 });
  const acct = school.data?.acct_label;   // what the school calls its student-account office ("bursar"), if rally has it
  const [methods, setMethods] = useState<api.PayMethod[]>([]);
  const [venmo, setVenmo] = useState("");
  const [link, setLink] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const ways = school.data?.ways ?? ["venmo", "cash", "link"];
  // opened again later: start from what the club already takes
  useEffect(() => { if (open && org?.pay_methods?.length) { setMethods(org.pay_methods); setVenmo(org.venmo_handle ?? ""); setLink(org.pay_link ?? ""); setLinkLabel(org.pay_link_label ?? ""); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const dest = methods.length && (!methods.includes("venmo") || venmo.trim().replace(/^@/, "").length >= 3) && (!methods.includes("link") || link.trim().length >= 6) ? "ok" : null;
  const [dues, setDues] = useState(25);
  const [per, setPer] = useState<"semester" | "year">("semester");
  const [busy, setBusy] = useState(false);
  const steps = pick.includes("dues") ? 3 : 2;
  const close = () => { setStep(0); onClose(); };
  const go = async () => {
    if (!org || !dest) return;
    setBusy(true);
    try {
      await api.setOrgPay(org.id, pick, methods.filter((m) => ways.includes(m)), methods.includes("venmo") ? venmo : null, pick.includes("dues") ? dues * 100 : null, per, methods.includes("link") ? link : null, linkLabel);
      toast("money is on · members can pay from your page");
      setStep(0); onDone();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const btn = (label: string, onPress: () => void, dark?: boolean, off?: boolean) => (
    <Pressable disabled={off} onPress={onPress} style={{ flex: dark ? 1 : undefined, height: 48, paddingHorizontal: 18, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, dark ? (off ? c.soft : c.ink) : c.soft)}}>
      <T size={14} weight="semi" color={dark ? (off ? c.faint : c.bg) : c.ink}>{label}</T>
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
                  style={{ width: "48%", flexGrow: 1, height: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: rad.md, borderWidth: on ? 1.5 : 1, borderColor: on ? c.ink : c.edge, backgroundColor: on ? c.card : "transparent" }}>
                  <Icon name={icon} size={15} color={c.ink} /><T size={13.5} weight="semi">{label}</T>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>{btn("back", close)}{btn("next", () => setStep(1), true, !pick.length)}</View>
        </>
      ) : step === 1 ? (
        <>
          <T size={20} weight="display">how do people pay you?</T>
          <T size={13} color={c.muted2} style={{ marginTop: -4 }}>pick every way you take. members choose one when they pay.{ways.includes("venmo") ? "" : " your school doesn't allow venmo and similar apps for orgs, so it isn't offered here."}</T>
          {([
            ...(acct ? [["account", `charged to their ${acct} account`, `they agree with their id, and you download the sheet to send to the ${acct}'s office`] as const] : []),
            ["link", "on your school's site", "the university store, engage, or your chapter's billing page · members pay there, you confirm"] as const,
            ["venmo", "venmo", "opens venmo with the amount filled in · you confirm when it lands"] as const,
            ["cash", "cash, in person", "at the door or to the treasurer · you mark it paid"] as const,
          ]).filter(([k]) => k === "account" || ways.includes(k as api.PayMethod)).map(([k, label, sub]) => {
            const on = methods.includes(k as api.PayMethod);
            return (
              <View key={k} style={{ borderRadius: rad.md, borderWidth: on ? 1.5 : 1, borderColor: on ? c.ink : c.edge, backgroundColor: on ? c.card : "transparent" }}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setMethods(on ? methods.filter((x) => x !== k) : [...methods, k as api.PayMethod])} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
                  <View style={{ flex: 1, gap: 2 }}><T size={14.5} weight="semi" asis>{label}</T><T size={12} color={c.muted2} asis>{sub}</T></View>
                  <View style={{ width: 22, height: 22, borderRadius: rad.sm, borderWidth: 2, borderColor: on ? c.ink : c.grey2, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
                </Pressable>
                {on && k === "venmo" ? <View style={{ paddingHorizontal: 14, paddingBottom: 14 }}><Field value={venmo} onChangeText={setVenmo} autoCapitalize="none" maxLength={40} placeholder="your org's venmo username" /></View> : null}
                {on && k === "link" ? <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 8 }}><Field value={link} onChangeText={setLink} autoCapitalize="none" keyboardType="url" maxLength={300} placeholder="paste the link where members pay" /><Field value={linkLabel} onChangeText={setLinkLabel} autoCapitalize="none" maxLength={40} placeholder="what it's called · e.g. nyu engage" /></View> : null}
              </View>
            );
          })}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>{btn("back", () => setStep(0))}{steps === 3 ? btn("next", () => setStep(2), true, !dest) : btn(busy ? "turning on…" : "turn on money", go, true, !dest || busy)}</View>
        </>
      ) : (
        <>
          <T size={20} weight="display">the details</T>
          <View style={{ padding: 14, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <T size={14} weight="body" style={{ flex: 1 }}>dues</T>
              <Pressable accessibilityLabel="Less" onPress={() => setDues(Math.max(5, dues - 5))} style={{ width: 30, height: 30, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><T size={16} weight="semi">−</T></Pressable>
              <T size={22} weight="display" color={c.money} style={{ minWidth: 70, textAlign: "center" }}>${dues}</T>
              <Pressable accessibilityLabel="More" onPress={() => setDues(Math.min(500, dues + 5))} style={{ width: 30, height: 30, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><T size={16} weight="semi">+</T></Pressable>
            </View>
            <Slide options={[["semester", "per semester"], ["year", "per year"]] as const} value={per} onChange={setPer} />
          </View>
          <T size={12.5} color={c.muted2}>event tickets get a price when you make them · a "sell tickets" switch shows up in the event form.</T>
          <T size={12.5} color={c.muted2}>members see what they owe and pay the way you picked · officers see who's paid</T>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>{btn("back", () => setStep(1))}{btn(busy ? "turning on…" : "turn on money", go, true, busy)}</View>
        </>
      )}
      <T size={12} color={c.muted2} style={{ marginTop: 4 }} asis>{org?.name ?? ""}</T>
    </Sheet>
  );
}
