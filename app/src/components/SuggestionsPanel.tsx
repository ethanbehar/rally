// What students said is missing at this school: places, deals (and deals that stopped working), ideas.
import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Button, Card, Empty, Loading, Row, T, useToast } from "./ui";

const LABEL: Record<string, string> = { place: "a place", deal: "a deal", deal_ended: "deal didn't work", idea: "an idea", other: "other" };

export function SuggestionsPanel() {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["campusSuggestions"], queryFn: api.campusSuggestions });
  const close = async (id: string, done: boolean) => { try { await api.closeCampusSuggestion(id, done); q.refetch(); } catch (e) { toast(friendlyError(e)); } };
  if (q.isLoading) return <Loading />;
  if (!(q.data ?? []).length) return <Empty quiet title="nothing waiting" sub="what students suggest for this school shows up here" />;
  return (
    <View style={{ gap: 10 }}>
      {(q.data ?? []).map((s) => (
        <Card key={s.id} style={{ gap: 8 }}>
          <T size={11.5} weight="black" color={s.kind === "deal_ended" ? c.roseInk : c.muted2}>{LABEL[s.kind] ?? s.kind} · {s.by ?? "someone"} · {ago(s.created_at)}</T>
          <T size={14.5} asis>{s.body}</T>
          <Row gap={8}>
            <Button small kind="outline" label="dismiss" style={{ flex: 1 }} onPress={() => close(s.id, false)} />
            <Button small kind="soft" icon="check" label="done" style={{ flex: 1 }} onPress={() => close(s.id, true)} />
          </Row>
        </Card>
      ))}
    </View>
  );
}
