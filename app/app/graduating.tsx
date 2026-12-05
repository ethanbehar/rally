// When you graduate. Rally asks a few weeks before your semester ends; you can also come here any time from your
// profile. Pick the semester you finish; staying for grad school or taking time off open their own questions.
// Nothing changes until you tap save, and leaving with changes asks first.
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Loading, Row, Screen, T, useToast, useUnsaved } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

type Kind = "term" | "grad" | "away";
type St = { kind: Kind; y: number; m: 5 | 12; started: boolean; ey: number; em: 5 | 12; by: number; bm: 1 | 8 };

export default function Graduating() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const p = me.data as any;
  const d = new Date(), now = d.getFullYear();
  const from = useMemo<St | null>(() => {
    if (!p) return null;
    const y = p.class_year ?? now + 1, m: 5 | 12 = p.grad_month === 12 ? 12 : 5;
    const back = p.away_until ? new Date(p.away_until) : null;
    if (p.grad_student) return { kind: "grad", y, m, started: true, ey: y, em: m, by: now + 1, bm: 1 };
    return {
      kind: p.grad_status === "grad" ? "grad" : p.grad_status === "away" ? "away" : "term", y, m, started: false,
      ey: p.grad_end_year ?? y + 2, em: p.grad_end_month === 12 ? 12 : 5,
      by: back ? back.getFullYear() : d.getMonth() < 5 ? now : now + 1, bm: back ? (back.getMonth() < 6 ? 1 : 8) : d.getMonth() < 5 ? 8 : 1,
    };
  }, [p?.class_year, p?.grad_month, p?.grad_status, p?.grad_student, p?.grad_end_year, p?.grad_end_month, p?.away_until]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [base, setBase] = useState<St | null>(null);
  const [st, setSt] = useState<St | null>(null);
  useEffect(() => { if (from && !base) { setBase(from); setSt(from); } }, [from, base]);
  const [busy, setBusy] = useState(false);
  // changed only while it differs from what's saved: putting things back how they were un-highlights save
  const dirty = !!st && !!base && JSON.stringify(st) !== JSON.stringify(base);
  useUnsaved(dirty);
  if (!p || !st) return <Screen title="graduating"><Loading /></Screen>;
  if (p.role === "alum") return <Screen title="graduating"><T size={15} color={c.muted2}>you've graduated. congrats.</T></Screen>;

  const set = (x: Partial<St>) => setSt({ ...st, ...x });
  const thisTerm = d.getMonth() < 5 ? { y: now, m: 5 } : { y: now, m: 12 };
  const isNow = st.kind === "term" && st.y === thisTerm.y && st.m === thisTerm.m;
  const term = (y: number, m: number) => `${m === 12 ? "december" : "may"} ${y}`;
  const inGrad = st.kind === "grad" && st.started;

  const save = async () => {
    if (!dirty) return;
    setBusy(true);
    try {
      const j = st.kind === "term" ? { kind: "term", y: st.y, m: st.m, now: isNow }
        : st.kind === "grad" ? { kind: "grad", started: st.started, ey: st.ey, em: st.em, y: st.y, m: st.m }
        : { kind: "away", back_y: st.by, back_m: st.bm, y: st.y, m: st.m };
      await api.setGraduation(j);
      setBase(st);
      qc.invalidateQueries({ queryKey: ["me"] });
      toast(st.kind === "grad" ? (st.started ? `got it · grad school till ${term(st.ey, st.em)}` : `got it · grad school after ${term(st.y, st.m)}`)
        : st.kind === "away" ? `got it · see you ${st.bm === 1 ? "in the spring" : "in the fall"}` : isNow ? "congrats · you'll become an alum when the semester ends" : `you're down for ${term(st.y, st.m)}`);
      setTimeout(() => (router.canGoBack() ? router.back() : router.replace("/")), 50);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  const box = (on: boolean) => ({ flex: 1, height: 40, borderRadius: 12, alignItems: "center" as const, justifyContent: "center" as const, borderWidth: 1.5, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card });
  const pickRow = <K extends number>(opts: [K, string][], value: K, onPick: (k: K) => void) => (
    <Row gap={6}>{opts.map(([k, l]) => <Pressable key={l} accessibilityState={{ selected: value === k }} onPress={() => onPick(k)} style={box(value === k)}><T size={13.5} weight="bold" color={value === k ? c.bg : c.ink}>{l}</T></Pressable>)}</Row>
  );
  const years = (start: number, n: number) => Array.from({ length: n }, (_, i) => [start + i, String(start + i)] as [number, string]);
  const label = (t: string) => <T size={12.5} weight="bold" color={c.muted2}>{t}</T>;
  // grad school and time off: tap to pick (tap again to unpick); picked, it opens its own questions
  const option = (k: "grad" | "away", icon: IconName, title: string, sub: string, inner: React.ReactNode) => {
    const on = st.kind === k;
    return (
      <View key={k} style={{ borderRadius: 16, borderWidth: on ? 2 : 1.5, borderColor: on ? c.ink : c.line, backgroundColor: c.card, overflow: "hidden" }}>
        <Pressable accessibilityState={{ selected: on }} onPress={() => set({ kind: on ? "term" : k, started: k === "grad" && !on ? st.started : false })} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 14, backgroundColor: pressed ? c.press : "transparent" })}>
          <Icon name={icon} size={16} color={on ? c.ink : c.muted2} />
          <View style={{ flex: 1 }}><T size={14.5} weight="bold">{title}</T><T size={12} color={c.muted2}>{sub}</T></View>
          <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 0 : 1.5, borderColor: c.line, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
        </Pressable>
        {on ? <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 8 }}>{inner}</View> : null}
      </View>
    );
  };

  return (
    <Screen title="graduating" right={
      <Pressable accessibilityLabel="Save" disabled={!dirty || busy} onPress={save} style={({ pressed }) => ({ height: 34, paddingHorizontal: 16, marginRight: 6, borderRadius: 12, justifyContent: "center", backgroundColor: dirty ? c.ink : c.soft, opacity: pressed ? 0.85 : 1 })}>
        <T size={14} weight="bold" color={dirty ? c.bg : c.muted2}>{busy ? "saving…" : "save"}</T>
      </Pressable>
    }>
      <View style={{ gap: 4 }}>
        <T size={20} weight="display">{inGrad ? "you're in grad school" : "when do you graduate?"}</T>
        <T size={13.5} color={c.muted2}>{inGrad ? "your graduation is when grad school ends, set below." : "finishing early or late? just change it here."}</T>
      </View>
      <View style={{ padding: 14, gap: 10, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: inGrad ? 0.4 : 1 }} pointerEvents={inGrad ? "none" : "auto"}>
        {st.kind !== "term" ? label(st.kind === "grad" ? "when you finish undergrad" : "when you expect to graduate now") : null}
        {pickRow<5 | 12>([[5, "may"], [12, "december"]], st.m, (m) => set({ m }))}
        {pickRow(years(now, 5), st.y, (y) => set({ y }))}
        {isNow ? <Row gap={6}><Icon name="cap" size={13} color={c.ink} /><T size={12.5} weight="bold">that's this semester. you'll become an alum when it ends.</T></Row> : null}
      </View>
      <Row gap={10} style={{ marginVertical: 2 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: c.div }} />
        <T size={12.5} weight="bold" color={c.muted2}>or</T>
        <View style={{ flex: 1, height: 1, backgroundColor: c.div }} />
      </Row>
      {option("grad", "cal", "grad school here", "you stay a student, with a grad label", <>
        {pickRow<0 | 1>([[1, "i'm already in it"], [0, "starting after i graduate"]], st.started ? 1 : 0, (v) => set({ started: !!v }))}
        <T size={12} color={c.muted2}>{st.started ? "you're labelled a grad student now." : `you stay as you are till ${term(st.y, st.m)}, then switch to grad student instead of becoming an alum.`}</T>
        {label("grad school ends")}
        {pickRow<5 | 12>([[5, "may"], [12, "december"]], st.em, (em) => set({ em }))}
        {pickRow(years(now, 5).map(([y]) => [y + 1, String(y + 1)] as [number, string]), st.ey, (ey) => set({ ey }))}
      </>)}
      {option("away", "clock", "taking time off", "rally holds your spot and stops asking", <>
        {label("back in")}
        {pickRow<1 | 8>([[1, "spring"], [8, "fall"]], st.bm, (bm) => set({ bm }))}
        {pickRow(years(now, 4), st.by, (by) => set({ by }))}
        <T size={12} color={c.muted2}>your account, friends, orgs and class stay put. rally won't ask about graduating till you're back, then checks your date with you. if it moved, change it above.</T>
      </>)}
    </Screen>
  );
}
