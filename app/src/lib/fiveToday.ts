// People you may know: five a day, each with a reason, and adding one doesn't deal you another. It's for spotting who you know, not for
// adding everybody. Friends and the bottom of campus show the same five.
import { useEffect, useState } from "react";
import { useSuggestions } from "@/hooks/data";

export type Maybe = { id: string; full_name: string; avatar_path: string | null; class_year?: number | null; major?: string | null; why?: string | null; mutual?: number; joined?: boolean };
const KEY = "rally.maybeToday";
export const whyYou = (u: Maybe) => u.why ?? u.major ?? (u.class_year ? `class of '${String(u.class_year).slice(2)}` : undefined);
export function useFiveToday(): Maybe[] {
  const sugg = useSuggestions(), [day, setDay] = useState<string[] | null>(null), today = new Date().toDateString(), all = (sugg.data ?? []) as Maybe[];
  useEffect(() => {
    if (day || !sugg.data?.length) return; let had: { day?: string; people?: string[] } = {}; try { had = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { /* fine */ }
    const ids = had.day === today && had.people?.length ? had.people : (sugg.data as Maybe[]).filter((u) => (u.mutual ?? 0) > 0 || u.joined || u.why).slice(0, 5).map((u) => u.id);
    setDay(ids); try { localStorage.setItem(KEY, JSON.stringify({ day: today, people: ids })); } catch { /* fine */ }
  }, [sugg.data, day, today]);
  return all.filter((u) => day?.includes(u.id));
}
