import { useWide } from "@/lib/wide";
import { Embedded } from "@/components/ui";
import { useContext } from "react";
import SettingsHost from "@/components/SettingsHost";
// "your money": the balance, what moved in and out, and the ways to use it (the prototype's money page).
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useState } from "react";
import { View } from "react-native";
import { Icon } from "@/components/Icon";
import { PaySheet, type PayFor } from "@/components/PaySheet";
import { DashBox, DashRow } from "@/components/DashRow";
import { Avatar, Button, Empty, Row, Screen, Segmented, T, useToast } from "@/components/ui";
import { useActiveTasks, useBalance, useLedger, useMe } from "@/hooks/data";
import { ago } from "@/lib/format";
import { dollars , taskPay } from "@/lib/taskFlow";
import { useColors } from "@/lib/theme";

type Filter = "all" | "earned" | "spent" | "clubs";

/** on a computer it's a part of the settings popup, wherever you opened it from */
export default function Money() { const wide = useWide(), inside = useContext(Embedded); return wide && !inside ? <SettingsHost start={{ open: "money" }} /> : <MoneyIn />; }
function MoneyIn() {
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
  return (
    <Screen title="your money">
      {/* what you have, and the two things to do with it, in one line */}
      <Row gap={8} style={{ flexWrap: "wrap", minHeight: 48 }}>
        <View style={{ flex: 1, minWidth: 120 }}><T size={32} weight="display" style={{ letterSpacing: -0.6, lineHeight: 38 }}>{dollars(bal.data ?? 0)}</T></View>
        <Button small label="cash out" onPress={() => router.push("/cash-out")} />
        <Button small kind="soft" label="find a task" onPress={() => router.push(`/campus?seg=tasks&t=${Date.now()}` as never)} />
      </Row>
      <DashBox>
        <DashRow first icon="bank" title={me.data?.verified ? "your bank" : "get verified to cash out"} right={<Button small kind="soft" label={me.data?.verified ? "change" : "start"} onPress={() => router.push("/cash-out")} />} />
        {/* the card kept from the last task you paid for: posting holds money on it in one tap */}
        {card.data ? <DashRow icon="idcard" title={api.cardName(card.data)} more={["for paying tasks"]} right={<Button small kind="soft" label="remove" onPress={async () => { try { await api.forgetCard(card.data!.id); await card.refetch(); toast("card removed"); } catch (e) { toast(friendlyError(e)); } }} />} /> : null}
      </DashBox>
      {held.length ? (
        <View style={{ gap: 8 }}>
          <T size={13} weight="bold" color={c.muted2}>held on your card, not charged yet</T>
          <DashBox>{held.map((t, i) => <DashRow key={t.id} first={!i} icon="clock" title={t.title} more={[t.status === "open" ? "nobody's claimed it" : "in progress"]} at={taskPay(t)} onPress={() => router.push(`/task/${t.id}`)} />)}</DashBox>
        </View>
      ) : null}
      <Segmented options={[["all", "all"], ["earned", "earned"], ["spent", "spent"], ["clubs", "clubs"]]} value={filter} onChange={setFilter} />
      {filter === "clubs" ? (
        (dues.data ?? []).length ? <DashBox>{((dues.data ?? []) as any[]).map((d, i) => <DashRow key={d.id} first={!i} title={d.org?.name ?? "org"} face={<Avatar name={d.org?.name ?? "org"} path={d.org?.logo_path} size={28} square bg={d.org?.color} />} more={[d.title, d.paid || !d.due_at ? null : `due ${new Date(String(d.due_at).slice(0, 10) + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}`]} at={dollars(d.amount_cents)}
          right={d.paid ? <T size={14} color={c.money}>paid</T> : <Button small label="pay" onPress={() => setPay({ kind: "dues", ref: d.id })} />} />)}</DashBox> : <Empty quiet title="no org dues" />
      ) : (
        rows.length ? <DashBox>{rows.map((l, i) => <DashRow key={l.id ?? i} first={!i} title={label(l)} face={l.kind === "cash_out" ? <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="bank" size={14} color={c.ink} /></View> : <Avatar name={label(l)} size={28} />}
          more={[ago(l.created_at)]} right={<T size={15} weight="bold" color={l.amount_cents > 0 ? c.money : c.ink}>{l.amount_cents > 0 ? "+" : "-"}{dollars(Math.abs(l.amount_cents))}</T>} />)}</DashBox> : <Empty quiet title="nothing yet" />
      )}
      <PaySheet target={pay} onClose={() => setPay(null)} onDone={() => dues.refetch()} />
    </Screen>
  );
}
