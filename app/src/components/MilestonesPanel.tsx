import { router } from "expo-router";
import { UNLOCKS, UNLOCK_ORDER } from "@/hooks/unlocks";
import { polished, polishedInk } from "@/lib/frost";
// Where each school stands against the milestones, and the numbers that define them. A milestone turns on by itself
// the hour a school reaches it; admins can change a number, or switch one on (or back off) at a school by hand.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Button, Card, Field, Loading, Row, Sheet, T, useToast } from "./ui";

export function MilestonesPanel() {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["adminMilestones"], queryFn: api.adminMilestones });
  const [edit, setEdit] = useState<api.Milestone | null>(null);
  const [goal, setGoal] = useState("");
  const [note, setNote] = useState("");
  if (q.isLoading) return <Loading />;
  const d = q.data;
  if (!d) return <T size={14} color={c.muted2}>milestones aren't set up on the server yet</T>;
  const run = async (fn: () => Promise<unknown>, said: string) => { try { await fn(); await q.refetch(); toast(said); } catch (e) { toast(friendlyError(e)); } };
  return (
    <View style={{ gap: 12 }}>
      <T size={13} color={c.muted2}>each one turns on by itself when a school gets there, and you're told when it's close. "active" is people who opened rally in the last 7 days.</T>
      {/* the full-screen moment each unlock plays, to look at before a school gets there */}
      <Card style={{ gap: 10 }}>
        <T size={13} weight="black" color={c.muted2}>preview the unlock screens</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {UNLOCK_ORDER.map((k) => <Button key={k} small kind="soft" label={UNLOCKS[k].title} onPress={() => router.push(`/unlocked?k=${k}` as never)} />)}
        </View>
      </Card>
      {d.schools.map((s) => (
        <Card key={s.id} style={{ gap: 12 }}>
          <Row>
            <T size={16} weight="black" asis style={{ flex: 1 }}>{s.name}</T>
            <T size={12.5} weight="bold" color={c.muted2}>{s.members} members · {s.active} active</T>
          </Row>
          {d.milestones.map((m) => {
            const have = m.kind === "active" ? s.active : s.members;
            const reached = !!s.state[m.key]?.reached_at;
            const part = Math.min(1, have / m.goal);
            return (
              <View key={m.key} style={{ gap: 5 }}>
                <Row gap={8}>
                  <View style={{ width: 18, height: 18, borderRadius: 9, ...(reached ? polishedInk(c) : polished(c)), alignItems: "center", justifyContent: "center" }}>{reached ? <Icon name="check" size={11} color={c.bg} stroke={3} /> : null}</View>
                  <T size={14} weight="bold" style={{ flex: 1 }}>{m.label}{m.unlocks ? <T size={12} weight="bold" color={c.muted2}>{"  turns it on"}</T> : null}</T>
                  <T size={12.5} weight="bold" color={c.muted2}>{reached ? "reached" : `${have} of ${m.goal}${m.kind === "active" ? " active" : ""}`}</T>
                </Row>
                {reached ? null : <View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.round(part * 100)}%`, height: 6, borderRadius: 3, backgroundColor: part >= 0.8 ? c.rose : c.muted2 }} /></View>}
                {/* what this step turns on, in the same words the unlock screen uses */}
                {m.unlocks && (UNLOCKS as Record<string, (typeof UNLOCKS)[keyof typeof UNLOCKS]>)[m.unlocks] ? <T size={12.5} color={c.muted2} asis>{(UNLOCKS as Record<string, (typeof UNLOCKS)[keyof typeof UNLOCKS]>)[m.unlocks].items.map((it) => it.name).join(" · ")}</T> : null}
                {d.can_edit && m.unlocks ? (
                  <Pressable hitSlop={6} onPress={() => run(() => api.adminMilestoneForce(s.id, m.key, !reached), reached ? "turned off there" : "turned on there")} style={{ alignSelf: "flex-start" }}>
                    <T size={12.5} weight="bold" color={c.muted2}>{reached ? "turn it off here" : "turn it on here now"}</T>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </Card>
      ))}
      <Card style={{ gap: 4 }}>
        <T size={13} weight="black" color={c.muted2}>the numbers</T>
        {d.milestones.map((m) => (
          <Pressable key={m.key} disabled={!d.can_edit} onPress={() => { setEdit(m); setGoal(String(m.goal)); setNote(m.note ?? ""); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingVertical: 6, borderRadius: rad.sm, backgroundColor: pressed ? c.press : "transparent" })}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={14.5} weight="bold">{m.label}</T>
              {m.note ? <T size={12.5} color={c.muted2} asis lines={2}>{m.note}</T> : null}
            </View>
            <T size={13.5} weight="black">{m.goal} {m.kind === "active" ? "active" : "members"}</T>
            {d.can_edit ? <Icon name="chevron" size={12} color={c.muted} /> : null}
          </Pressable>
        ))}
      </Card>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.label ?? ""} sub={edit?.kind === "active" ? "how many people active in a week" : "how many members"}>
        <Field label="number" value={goal} onChangeText={(v) => setGoal(v.replace(/\D/g, "").slice(0, 5))} keyboardType="number-pad" />
        <Field label="note for the team (shown when a school gets close)" value={note} onChangeText={(v) => setNote(v.slice(0, 160))} multiline />
        <T size={12.5} color={c.muted2}>a school that already reached it keeps it, whatever the new number is.</T>
        <Button label="save" disabled={!+goal} onPress={async () => { const m = edit!; setEdit(null); await run(() => api.adminMilestoneSet(m.key, +goal, null, note), "saved"); }} />
      </Sheet>
    </View>
  );
}
