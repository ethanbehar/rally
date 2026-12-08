// A few hours after you showed your card for a deal: did it work? "yes" keeps the deal's "last checked" date fresh;
// "no" tells the people who run rally at your school, and a few of those takes the deal down until it's checked.
import { TodayCard } from "./TodayStrip";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import * as api from "@/lib/api";
import { useColors } from "@/lib/theme";
import { T, useToast } from "./ui";
import { Icon } from "./Icon";

export function useDealCheck() { return useQuery({ queryKey: ["dealToCheck"], queryFn: api.dealToCheck, staleTime: 10 * 60_000 }); }

export function DealCheckCard({ deal, onDone }: { deal: { id: string; business: string; title: string }; onDone: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const say = async (worked: boolean | null) => {
    setBusy(true);
    try { await api.dealAnswer(deal.id, worked); toast(worked ? "great · thanks for checking" : worked === false ? "thanks · we'll look into it" : "no worries"); } catch { /* asked again next time */ }
    onDone();
  };
  // slim like the rest of the today strip: "didn't try" is the x
  return (
    <TodayCard tint={c.butter} thumb={<Icon name="dollar" size={16} color={c.butterInk} />} title={`did ${deal.title} work?`} sub={`at ${deal.business}`}
      onClose={busy ? undefined : () => say(null)}
      actions={[{ label: "no", onPress: () => { if (!busy) say(false); } }, { label: "yes", main: true, onPress: () => { if (!busy) say(true); } }]} />
  );
}
