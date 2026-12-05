// When you graduate. Rally asks a few weeks before your semester ends; you can also come here any time from
// settings. Only "yes" makes you an alum (on the day the semester ends). Early, late, grad school or time off all
// just move or pause the date.
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Button, Loading, Row, Screen, T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function Graduating() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const p = me.data as any;
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [month, setMonth] = useState<5 | 12>(5);
  const [pick, setPick] = useState<"term" | "grad" | "away">("term");
  useEffect(() => { if (p?.class_year) { setYear(p.class_year); setMonth(p.grad_month === 12 ? 12 : 5); } if (p?.grad_status === "grad" || p?.grad_status === "away") setPick(p.grad_status); }, [p?.class_year, p?.grad_month, p?.grad_status]);
  if (!p) return <Screen title="graduating"><Loading /></Screen>;
  const term = (y: number, m: number) => `${m === 12 ? "december" : "may"} ${y}`;
  const go = async (answer: string, msg: string, y?: number, m?: number) => {
    try { await api.myGraduation(answer, y, m); qc.invalidateQueries({ queryKey: ["me"] }); toast(msg); router.canGoBack() ? router.back() : router.replace("/"); } catch (e) { toast(friendlyError(e)); }
  };
  if (p.role === "alum") return <Screen title="graduating"><T size={15} color={c.muted2}>you've graduated. congrats.</T></Screen>;
  const d = new Date(), now = d.getFullYear();
  // the semester that ends next: picking it means you're graduating now, so rally turns you into an alum when it ends
  const thisTerm = d.getMonth() < 5 ? { y: now, m: 5 } : { y: now, m: 12 };
  const isNow = year === thisTerm.y && month === thisTerm.m;
  const same = p.class_year === year && (p.grad_month ?? 5) === month;
  const brown = c.muted;
  const save = async () => {
    try {
      if (pick !== "term") { if (pick !== p.grad_status) await api.myGraduation(pick); else await api.myGraduation("confirm"); }
      else {
        if (!same) await api.myGraduation("term", year, month);   // also clears grad school / time off
        else if (p.grad_status && !(isNow && p.grad_status === "graduating")) await api.myGraduation("back");
        if (isNow) await api.myGraduation("yes");
        else if (same && !p.grad_status) await api.myGraduation("confirm");
      }
      qc.invalidateQueries({ queryKey: ["me"] });
      toast(pick === "grad" ? "got it · you stay a student" : pick === "away" ? "got it · see you when you're back" : isNow ? "congrats · you'll become an alum when the semester ends" : `you're down for ${term(year, month)}`);
      router.canGoBack() ? router.back() : router.replace("/");
    } catch (e) { toast(friendlyError(e)); }
  };
  const onTerm = pick === "term";
  const box = (on: boolean, flex?: boolean) => ({ height: 40, borderRadius: 12, alignItems: "center" as const, justifyContent: "center" as const, ...(flex ? { flex: 1 } : {}), borderWidth: 1.5, borderColor: on && onTerm ? brown : c.line, backgroundColor: on && onTerm ? brown : on ? c.soft : c.card });
  const other = (k: "grad" | "away", icon: IconName, title: string, sub: string) => {
    const on = pick === k;
    return (
      <Pressable key={k} accessibilityState={{ selected: on }} onPress={() => setPick(k)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 14, borderRadius: 14, borderWidth: on ? 2 : 1.5, borderColor: on ? brown : c.line, backgroundColor: pressed ? c.press : c.card })}>
        <Icon name={icon} size={16} color={on ? brown : c.muted2} />
        <View style={{ flex: 1 }}><T size={14.5} weight="bold">{title}</T><T size={12} color={c.muted2}>{sub}</T></View>
        <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 0 : 1.5, borderColor: c.line, backgroundColor: on ? brown : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
      </Pressable>
    );
  };
  return (
    <Screen title="graduating" right={<Pressable accessibilityLabel="Save" onPress={save} style={({ pressed }) => ({ height: 34, paddingHorizontal: 16, marginRight: 6, borderRadius: 12, justifyContent: "center", backgroundColor: brown, opacity: pressed ? 0.85 : 1 })}><T size={14} weight="bold" color={c.bg}>save</T></Pressable>}>
      <View style={{ gap: 4 }}>
        <T size={20} weight="display">when do you graduate?</T>
        <T size={13.5} color={c.muted2}>finishing early or late? just change it here.</T>
      </View>
      <Pressable onPress={() => setPick("term")} style={{ padding: 14, gap: 10, borderRadius: 16, backgroundColor: c.card, borderWidth: onTerm ? 2 : 1, borderColor: onTerm ? brown : c.div }}>
        <Row gap={6}>
          {([5, 12] as const).map((m) => <Pressable key={m} onPress={() => { setMonth(m); setPick("term"); }} style={box(month === m, true)}><T size={14} weight="bold" color={month === m && onTerm ? c.bg : c.ink}>{m === 12 ? "december" : "may"}</T></Pressable>)}
        </Row>
        <Row gap={6}>
          {Array.from({ length: 5 }, (_, i) => now + i).map((y) => <Pressable key={y} onPress={() => { setYear(y); setPick("term"); }} style={box(year === y, true)}><T size={13.5} weight="bold" color={year === y && onTerm ? c.bg : c.ink}>{y}</T></Pressable>)}
        </Row>
        {onTerm && isNow ? <Row gap={6}><Icon name="cap" size={13} color={brown} /><T size={12.5} weight="bold" color={brown}>that's this semester. you'll become an alum when it ends.</T></Row> : null}
      </Pressable>
      <Row gap={10} style={{ marginVertical: 2 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: c.div }} />
        <T size={12.5} weight="bold" color={c.muted2}>or</T>
        <View style={{ flex: 1, height: 1, backgroundColor: c.div }} />
      </Row>
      {other("grad", "cal", "staying here for grad school", "you stay a student, with a grad label")}
      {other("away", "clock", "taking time off", "your account and class stay put")}
    </Screen>
  );
}
