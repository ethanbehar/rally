// "your money": the balance, what moved in and out, and the ways to use it (the prototype's money page).
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { PaySheet, type PayFor } from "@/components/PaySheet";
import { Avatar, Row, Screen, Segmented, T, useToast } from "@/components/ui";
import { useActiveTasks, useBalance, useLedger, useMe } from "@/hooks/data";
import { ago } from "@/lib/format";
import { dollars , taskPay } from "@/lib/taskFlow";
import { useColors, rad } from "@/lib/theme";

type Filter = "all" | "earned" | "spent" | "clubs";

export default function Money() {
  const c = useColors();
  const me = useMe();
  const bal = useBalance();
  const ledger = useLedger();
  const [filter, setFilter] = useState<Filter>("all");
  const dues = useQuery({ queryKey: ["myDues"], queryFn: api.myDues });
  const [pay, setPay] = useState<PayFor>(null);
  const card = useQuery({ queryKey: ["savedCard"], queryFn: api.savedCard });
  const toast = useToast();
  const held = (useActiveTasks().data ?? []).filter((t) => t.poster_id === me.data?.id);
  const rows = ((ledger.data ?? []) as any[]).filter((l) => (filter === "earned" ? l.amount_cents > 0 : filter === "spent" ? l.amount_cents < 0 : true));
  const label = (l: any) => (l.note ?? l.memo ?? String(l.kind ?? "").replace(/_/g, " ")) as string;
  const btn = { flex: 1, height: 46, borderRadius: rad.md, alignItems: "center", justifyContent: "center", borderWidth: 1 } as const;
  return (
    <Screen title="your money">
      <View style={{ alignItems: "center", gap: 2, marginTop: 4 }}>
        <Row gap={6}><Icon name="eyeoff" size={13} color={c.muted2} /><T size={12.5} color={c.muted2}>rally balance</T></Row>
        <T size={44} weight="display" style={{ letterSpacing: -1 }}>{dollars(bal.data ?? 0)}</T>
      </View>
      <Row gap={8}>
        <Pressable accessibilityRole="button" onPress={() => router.push("/cash-out")} style={({ pressed }) => [btn, { backgroundColor: c.ink, borderColor: c.ink, opacity: pressed ? 0.9 : 1 }]}><T size={14} weight="bold" color={c.bg}>transfer</T></Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push("/campus?seg=tasks")} style={({ pressed }) => [btn, { borderColor: c.line, backgroundColor: pressed ? c.press : c.card }]}><T size={14} weight="bold">view tasks</T></Pressable>
      </Row>
      <Pressable onPress={() => router.push("/cash-out")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.warm : c.card })}>
        <View style={{ width: 38, height: 38, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="bank" size={17} color={c.ink} /></View>
        <View style={{ flex: 1 }}><T size={14.5} weight="bold">{me.data?.verified ? "your bank" : "get verified to cash out"}</T><T size={12} color={c.muted2}>{me.data?.verified ? "standard transfers" : "a quick id check, once"}</T></View>
        <T size={13} weight="bold" color={c.muted2}>{me.data?.verified ? "change" : "start"}</T>
      </Pressable>
      {/* the card kept from the last task you paid for: posting holds money on it in one tap */}
      {card.data ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
          <View style={{ width: 38, height: 38, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="dollar" size={17} color={c.ink} /></View>
          <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis>{api.cardName(card.data)}</T><T size={12} color={c.muted2}>saved for paying tasks · no card form when you post</T></View>
          <T size={13} weight="bold" color={c.danger} onPress={async () => { try { await api.forgetCard(card.data!.id); await card.refetch(); toast("card removed"); } catch (e) { toast(friendlyError(e)); } }}>remove</T>
        </View>
      ) : null}
      <Pressable onPress={() => router.push("/services")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, borderWidth: 1, borderStyle: "dashed", borderColor: c.line, backgroundColor: pressed ? c.press : "transparent" })}>
        <View style={{ width: 38, height: 38, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="box" size={17} color={c.ink} /></View>
        <View style={{ flex: 1 }}><T size={14.5} weight="bold">offer a service</T><T size={12} color={c.muted2}>tutoring, photos, haircuts · people book a time and pay you here</T></View>
        <Icon name="chevron" size={14} color={c.muted} />
      </Pressable>
      {held.length ? (
        <View style={{ gap: 8 }}>
          <T size={13} weight="bold" color={c.muted2}>held on your card · not charged yet</T>
          {held.map((t) => (
            <Pressable key={t.id} onPress={() => router.push(`/task/${t.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.warm : c.card })}>
              <View style={{ width: 38, height: 38, borderRadius: rad.sm, backgroundColor: c.butter, alignItems: "center", justifyContent: "center" }}><Icon name="clock" size={17} color={c.butterInk} /></View>
              <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{t.title}</T><T size={12} color={c.muted2}>{t.status === "open" ? "waiting for someone to claim it" : "in progress"} · charged only when you confirm it's done</T></View>
              <T size={15} weight="bold">{taskPay(t as any)}</T>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Segmented look="tabs" options={[["all", "all"], ["earned", "earned"], ["spent", "spent"], ["clubs", "clubs"]]} value={filter} onChange={setFilter} />
      {filter === "clubs" ? (
        <View>
          {((dues.data ?? []) as any[]).map((d, i) => (
            <Pressable key={d.id} onPress={() => setPay({ kind: "dues", ref: d.id })} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              <Avatar name={d.org?.name ?? "org"} path={d.org?.logo_path} size={42} square bg={d.org?.color} />
              <View style={{ flex: 1 }}>
                <T size={14.5} weight="bold" asis lines={1}>{d.org?.name}</T>
                <T size={12.5} color={c.muted2} asis lines={1}>{d.title}</T>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <T size={15} weight="bold">{dollars(d.amount_cents)}</T>
                <T size={11.5} weight={d.paid ? "body" : "bold"} color={d.paid ? c.money : c.roseInk}>{d.paid ? "paid" : d.due_at ? "due " + new Date(d.due_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase() + " · pay" : "pay"}</T>
              </View>
            </Pressable>
          ))}
          {!dues.data?.length ? <View style={{ padding: 24, alignItems: "center", gap: 4 }}><T size={15} weight="bold">no club dues</T><T size={13} color={c.muted2} center>dues from your orgs show up here</T></View> : null}
        </View>
      ) : (
      <View>
        {rows.map((l, i) => (
          <Row key={l.id ?? i} gap={12} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
            {l.kind === "cash_out" ? <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="bank" size={18} color={c.ink} /></View> : <Avatar name={label(l)} size={42} />}
            <View style={{ flex: 1 }}>
              <T size={14.5} weight="bold" lines={1}>{l.amount_cents > 0 ? "you were paid" : l.kind === "cash_out" ? "you cashed out" : "you paid"}</T>
              <T size={12.5} color={c.muted2} asis lines={1}>{label(l)}</T>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <T size={15} weight="bold" color={l.amount_cents > 0 ? c.money : c.ink}>{l.amount_cents > 0 ? "+ " : "- "}{dollars(Math.abs(l.amount_cents))}</T>
              <T size={11.5} color={c.faint}>{ago(l.created_at)}</T>
            </View>
          </Row>
        ))}
        {!rows.length ? <View style={{ padding: 24, alignItems: "center", gap: 4 }}><T size={15} weight="bold">nothing here yet</T><T size={13} color={c.muted2} center>do a task and what you earn shows up here</T></View> : null}
      </View>
      )}
      <PaySheet target={pay} onClose={() => setPay(null)} onDone={() => dues.refetch()} />
    </Screen>
  );
}
