// A few hours after you showed your card for a deal: did it work? "yes" keeps the deal's "last checked" date fresh;
// "no" tells the people who run rally at your school, and a few of those takes the deal down until it's checked.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import * as api from "@/lib/api";
import { useColors, rad } from "@/lib/theme";
import { Button, Row, T, useToast } from "./ui";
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
  return (
    <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 10 }}>
      <Row gap={10}>
        <View style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.butter, alignItems: "center", justifyContent: "center" }}><Icon name="dollar" size={16} color={c.butterInk} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={15} weight="black" asis lines={1}>did {deal.title} work?</T>
          <T size={12.5} color={c.muted2} asis lines={1}>at {deal.business} · it keeps the list honest</T>
        </View>
      </Row>
      <Row gap={8}>
        <Button small kind="soft" label="didn't try" disabled={busy} style={{ flex: 1 }} onPress={() => say(null)} />
        <Button small kind="outline" label="no" disabled={busy} style={{ flex: 1 }} onPress={() => say(false)} />
        <Button small label="yes" disabled={busy} style={{ flex: 1 }} onPress={() => say(true)} />
      </Row>
    </View>
  );
}
