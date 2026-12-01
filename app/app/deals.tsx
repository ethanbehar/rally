import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useDeals, useIsAdmin, useMe } from "@/hooks/data";
import { QR } from "@/components/QR";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

/** Student deals from local spots, as tear-off coupons. Admins add them. */
export default function Deals() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useDeals();
  const admin = useIsAdmin();
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState(false);
  const me = useMe();
  const [f, setF] = useState({ business: "", title: "", detail: "", redeem: "show your student id", where: "" });
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["deals"] });
  const add = async () => {
    setBusy(true);
    try {
      await api.createDeal({ business: f.business.trim(), title: f.title.trim(), detail: f.detail.trim() || undefined, redeem: f.redeem.trim() || undefined, location_name: f.where.trim() || undefined });
      await refresh(); setOpen(false); setF({ business: "", title: "", detail: "", redeem: "show your student id", where: "" }); toast("deal added");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Screen title="deals">
      <Pressable accessibilityLabel="Your rally card" onPress={() => setCard(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
        <Avatar name={me.data?.full_name ?? ""} path={me.data?.avatar_path} size={40} />
        <View style={{ flex: 1 }}><T size={15} weight="black">your rally card</T><T size={12.5} color={c.muted2}>show this when a deal asks for a student id</T></View>
      </Pressable>
      <Sheet open={card} onClose={() => setCard(false)} title="rally card">
        <View style={{ alignItems: "center", gap: 10, padding: 18, borderRadius: 22, backgroundColor: c.pink }}>
          <Avatar name={me.data?.full_name ?? ""} path={me.data?.avatar_path} size={84} />
          <T size={22} weight="display" asis>{me.data?.full_name}</T>
          <T size={13} weight="bold" color={c.pinkInk} asis>{me.data?.verified ? "verified student" : "student"}{me.data?.class_year ? ` · class of '${String(me.data.class_year).slice(2)}` : ""}</T>
          <QR value={`https://${process.env.EXPO_PUBLIC_DOMAIN}/u/${me.data?.id}`} size={150} />
          <T size={11.5} color={c.pinkInk}>{new Date().toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }).toLowerCase()}</T>
        </View>
      </Sheet>
      {admin.data ? <Button kind="soft" icon="plus" label="add a deal" onPress={() => setOpen(true)} /> : null}
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? <Empty title="no deals yet" sub="student discounts from local spots will show up here" /> : (q.data ?? []).map((d) => (
        <Pressable key={d.id} disabled={!admin.data} onLongPress={() => Alert.alert("remove this deal?", d.business, [{ text: "cancel", style: "cancel" }, { text: "remove", style: "destructive", onPress: async () => { try { await api.deleteDeal(d.id); refresh(); } catch (e) { toast(friendlyError(e)); } } }])} style={{ borderRadius: 16, backgroundColor: c.butter, padding: 12 }}>
          <View style={{ borderWidth: 1.5, borderStyle: "dashed", borderColor: c.butterInk, borderRadius: 11, padding: 14, gap: 4 }}>
            <T size={11} weight="black" color={c.butterInk} style={{ letterSpacing: 1 }}>student deal</T>
            <T size={30} weight="display" asis>{d.title}</T>
            <T size={15} weight="bold" asis>at {d.business}</T>
            {d.detail ? <T size={13.5} color={c.muted2} asis>{d.detail}</T> : null}
            <View style={{ height: 1, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: c.butterInk, marginVertical: 8 }} />
            <Row style={{ justifyContent: "space-between" }}>
              <View><T size={10.5} weight="black" color={c.butterInk} style={{ letterSpacing: 1 }}>to redeem</T><T size={14} weight="black">{d.redeem}</T></View>
              {d.location_name ? <T size={12.5} color={c.muted2} asis>{d.location_name}</T> : null}
            </Row>
            {d.ends_at ? <T size={12} color={c.muted2}>ends {new Date(d.ends_at).toLocaleDateString("en", { month: "short", day: "numeric" })}</T> : null}
          </View>
        </Pressable>
      ))}
      {admin.data && (q.data ?? []).length ? <T size={12} color={c.muted2} center>hold a deal to remove it</T> : null}
      <Sheet open={open} onClose={() => setOpen(false)} title="add a deal" sub="everyone at your school sees it">
        <Field label="business" value={f.business} onChangeText={(v) => setF({ ...f, business: v })} placeholder="e.g. Collar City Bagels" autoCapitalize="words" maxLength={60} />
        <Field label="the deal" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} placeholder="e.g. 15% off" maxLength={40} />
        <Field label="details" value={f.detail} onChangeText={(v) => setF({ ...f, detail: v })} placeholder="optional" maxLength={200} />
        <Field label="how to redeem" value={f.redeem} onChangeText={(v) => setF({ ...f, redeem: v })} maxLength={80} />
        <Field label="where" value={f.where} onChangeText={(v) => setF({ ...f, where: v })} placeholder="optional" maxLength={60} />
        <Button label="add deal" loading={busy} disabled={f.business.trim().length < 2 || f.title.trim().length < 2} onPress={add} />
      </Sheet>
    </Screen>
  );
}
