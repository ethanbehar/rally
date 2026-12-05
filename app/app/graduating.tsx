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
  const now = new Date().getFullYear();
  const choice = (icon: IconName, title: string, sub: string, onPress: () => void, on?: boolean) => (
    <Pressable key={title} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 62, paddingHorizontal: 14, borderRadius: 16, backgroundColor: pressed ? c.press : c.card, borderWidth: on ? 2 : 1, borderColor: on ? c.ink : c.div })}>
      <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={16} color={c.ink} /></View>
      <View style={{ flex: 1 }}><T size={15} weight="bold">{title}</T><T size={12.5} color={c.muted2}>{sub}</T></View>
    </Pressable>
  );
  return (
    <Screen title="graduating">
      <View style={{ gap: 4 }}>
        <T size={20} weight="display">{p.class_year ? `you're down for ${term(p.class_year, p.grad_month ?? 5)}` : "when do you graduate?"}</T>
        <T size={13.5} color={c.muted2}>{p.grad_status === "graduating" ? "you'll become an alum when the semester ends." : p.grad_status === "grad" ? "you're staying for grad school, so you stay a student." : p.grad_status === "away" ? "you're taking time off. your account and your class stay put." : "nothing changes until you say you're graduating."}</T>
      </View>
      {choice("cap", "yes, I'm graduating", "you'll become an alum when the semester ends", () => go("yes", "congrats · you'll become an alum when the semester ends"), p.grad_status === "graduating")}
      {choice("cal", "staying for grad school here", "you stay a student, with a grad label", () => go("grad", "got it · you stay a student"), p.grad_status === "grad")}
      {choice("clock", "taking time off", "your account and class stay put", () => go("away", "got it · see you when you're back"), p.grad_status === "away")}
      {p.grad_status ? choice("back", "never mind", "back to your expected semester", () => go("back", "back to normal")) : null}
      <View style={{ padding: 14, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 10 }}>
        <T size={15} weight="bold">a different semester</T>
        <T size={12.5} color={c.muted2}>finishing early or late? pick when you expect to graduate.</T>
        <Row gap={8}>
          {([5, 12] as const).map((m) => <Pressable key={m} onPress={() => setMonth(m)} style={{ flex: 1, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: month === m ? c.ink : c.soft }}><T size={14} weight="bold" color={month === m ? c.bg : c.ink}>{m === 12 ? "december" : "may"}</T></Pressable>)}
        </Row>
        <Row gap={6} style={{ flexWrap: "wrap" }}>
          {Array.from({ length: 7 }, (_, i) => now + i).map((y) => <Pressable key={y} onPress={() => setYear(y)} style={{ height: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: "center", backgroundColor: year === y ? c.ink : c.soft }}><T size={13.5} weight="bold" color={year === y ? c.bg : c.ink}>{y}</T></Pressable>)}
        </Row>
        <Button label={`set it to ${term(year, month)}`} onPress={() => go("term", `you're down for ${term(year, month)}`, year, month)} />
      </View>
    </Screen>
  );
}
