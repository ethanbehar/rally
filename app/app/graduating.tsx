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
  useEffect(() => { if (p?.class_year) { setYear(p.class_year); setMonth(p.grad_month === 12 ? 12 : 5); } }, [p?.class_year, p?.grad_month]);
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
  const save = async () => {
    try {
      if (!same) await api.myGraduation("term", year, month);
      if (isNow) await api.myGraduation("yes");
      else if (same) await api.myGraduation("confirm");
      qc.invalidateQueries({ queryKey: ["me"] });
      toast(isNow ? "congrats · you'll become an alum when the semester ends" : `you're down for ${term(year, month)}`);
      router.canGoBack() ? router.back() : router.replace("/");
    } catch (e) { toast(friendlyError(e)); }
  };
  const pill = (on: boolean) => ({ height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: "center" as const, alignItems: "center" as const, backgroundColor: on ? c.ink : c.soft });
  // a slim text row for the less common answers
  const other = (icon: IconName, title: string, onPress: () => void, on?: boolean) => (
    <Pressable key={title} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 46, paddingHorizontal: 4, opacity: pressed ? 0.6 : 1 })}>
      <Icon name={icon} size={15} color={on ? c.ink : c.muted2} />
      <T size={14.5} weight={on ? "bold" : undefined} style={{ flex: 1 }}>{title}</T>
      {on ? <Icon name="check" size={15} color={c.ink} stroke={2.6} /> : <Icon name="chevron" size={12} color={c.muted} />}
    </Pressable>
  );
  const status = p.grad_status === "graduating" ? "you'll become an alum when the semester ends." : p.grad_status === "grad" ? "you're staying for grad school, so you stay a student." : p.grad_status === "away" ? "you're taking time off. your account and class stay put." : null;
  return (
    <Screen title="graduating">
      <View style={{ gap: 4 }}>
        <T size={20} weight="display">when do you graduate?</T>
        <T size={13.5} color={c.muted2}>{status ?? "finishing early or late? just change it here."}</T>
      </View>
      <View style={{ gap: 10 }}>
        <Row gap={6}>
          {([5, 12] as const).map((m) => <Pressable key={m} onPress={() => setMonth(m)} style={[pill(month === m), { flex: 1 }]}><T size={14} weight="bold" color={month === m ? c.bg : c.ink}>{m === 12 ? "december" : "may"}</T></Pressable>)}
        </Row>
        <Row gap={6}>
          {Array.from({ length: 5 }, (_, i) => now + i).map((y) => <Pressable key={y} onPress={() => setYear(y)} style={[pill(year === y), { flex: 1, paddingHorizontal: 0 }]}><T size={13.5} weight="bold" color={year === y ? c.bg : c.ink}>{y}</T></Pressable>)}
        </Row>
        <Button label={isNow ? "I'm graduating this semester" : same ? "that's right" : `set it to ${term(year, month)}`} onPress={save} />
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: c.div, paddingTop: 4 }}>
        {other("cal", "staying here for grad school", () => go("grad", "got it · you stay a student"), p.grad_status === "grad")}
        {other("clock", "taking time off", () => go("away", "got it · see you when you're back"), p.grad_status === "away")}
        {p.grad_status ? other("back", "never mind, undo that", () => go("back", "back to normal")) : null}
      </View>
    </Screen>
  );
}
