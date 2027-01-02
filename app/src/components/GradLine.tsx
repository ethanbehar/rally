// What happens when your degree ends: you become an alum, stay for grad school, or take time off first. One line of menus that save as
// you pick, where you change your degree (Jan 2). It was a page of its own; that page still opens from the reminder on home.
import { useQueryClient } from "@tanstack/react-query";
import { View } from "react-native";
import { PickButton } from "@/components/PickButton";
import { T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

type Me = { class_year?: number | null; grad_month?: number | null; grad_status?: string | null; grad_student?: boolean | null; grad_end_year?: number | null; grad_end_month?: number | null; away_until?: string | null; role?: string | null };
/** your answer as the server takes it, with the semester it ends changed if it was */
export const gradAnswer = (p: Me, y: number, m: number) => {
  const d = new Date(), now = d.getFullYear(), isNow = y === now && m === (d.getMonth() < 5 ? 5 : 12), back = p.away_until ? new Date(p.away_until + "T12:00:00") : null;
  if (p.grad_student) return { kind: "grad", started: true, ey: y, em: m, y, m };
  if (p.grad_status === "grad") return { kind: "grad", started: false, ey: Math.max(p.grad_end_year ?? y + 2, y), em: p.grad_end_month === 12 ? 12 : 5, y, m };
  if (p.grad_status === "away" && back) return { kind: "away", back_y: back.getFullYear(), back_m: back.getMonth() < 6 ? 1 : 8, y, m };
  return { kind: "term", y, m, now: isNow };
};
export function GradLine() {
  const c = useColors(), me = useMe(), qc = useQueryClient(), toast = useToast(), p = me.data as Me | undefined;
  if (!p || p.role === "alum") return null;
  const d = new Date(), now = d.getFullYear(), y = p.class_year ?? now + 1, m = p.grad_month === 12 ? 12 : 5, kind = p.grad_student ? "in" : p.grad_status === "grad" ? "grad" : p.grad_status === "away" ? "away" : "term";
  const say = async (j: Record<string, unknown>) => { try { await api.setGraduation(j); await qc.invalidateQueries({ queryKey: ["me"] }); } catch (e) { toast(friendlyError(e)); } };
  const spring = d.getMonth() < 5 ? [now, 8] : [now + 1, 1], terms = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i).flatMap((yr) => [[`${yr}-5`, `may '${String(yr).slice(2)}`], [`${yr}-12`, `dec '${String(yr).slice(2)}`]] as [string, string][]);
  const pick = (k: string) => void say(k === "term" ? { kind: "term", y, m, now: false } : k === "away" ? { kind: "away", back_y: spring[0], back_m: spring[1], y, m } : { kind: "grad", started: k === "in", ey: k === "in" ? Math.max(y, now) : y + 2, em: m, y, m });
  const end = `${p.grad_end_year ?? y + 2}-${p.grad_end_month === 12 ? 12 : 5}`, away = p.away_until ? new Date(p.away_until + "T12:00:00") : null, back = away ? `${away.getFullYear()}-${away.getMonth() < 6 ? 1 : 8}` : "";
  const word = (t: string) => <T size={14} color={c.muted2}>{t}</T>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 50, borderTopWidth: 1, borderTopColor: c.div }}>
      <T size={15} weight="bold" style={{ width: 74 }}>after that</T>
      <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 8 }}>
      <PickButton label="after that" options={[["term", "i'm an alum"], ["grad", "grad school here"], ["in", "already in grad school"], ["away", "time off"]] as const} value={kind} onChange={pick} />
      {kind === "grad" ? <>{word("until")}<PickButton label="grad school ends" options={terms(Math.max(now, y), 7)} value={end} onChange={(k) => { const [ey, em] = k.split("-").map(Number); void say({ kind: "grad", started: false, ey, em, y, m }); }} /></> : null}
      {kind === "away" ? <>{word("back in")}<PickButton label="back in" options={Array.from({ length: 4 }, (_, i) => now + i).flatMap((yr) => [[`${yr}-1`, `spring '${String(yr).slice(2)}`], [`${yr}-8`, `fall '${String(yr).slice(2)}`]] as [string, string][])} value={back} onChange={(k) => { const [by, bm] = k.split("-").map(Number); void say({ kind: "away", back_y: by, back_m: bm, y, m }); }} /></> : null}
      </View>
    </View>);
}
