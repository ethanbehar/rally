import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, VerifiedBadge, useToast } from "@/components/ui";
import { useMe, useServices } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export const price = (cents: number) => (cents ? `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}` : "free");

/** Things students offer each other: tutoring, haircuts, photos. Pick a time to book. */
export default function Services() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const q = useServices();
  const [cat, setCat] = useState<api.ServiceCategory | "all">("all");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", description: "", category: "tutoring" as api.ServiceCategory, price: "", minutes: "30", place: "" });
  const [busy, setBusy] = useState(false);
  const now = Date.now();
  const list = (q.data ?? []).filter((s) => cat === "all" || s.category === cat);
  const create = async () => {
    setBusy(true);
    try {
      const id = await api.createService({ title: f.title.trim(), description: f.description.trim() || undefined, category: f.category, price_cents: Math.round(Number(f.price || 0) * 100), duration_min: Math.min(480, Math.max(10, Number(f.minutes) || 30)), location_name: f.place.trim() || undefined });
      qc.invalidateQueries({ queryKey: ["services"] });
      setOpen(false);
      router.push(`/service/${id}`);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Screen title="services">
      <Segmented look="tabs" options={[["all", "all"], ["tutoring", "tutoring"], ["hair", "hair"], ["photo", "photo"], ["other", "other"]]} value={["all", "tutoring", "hair", "photo"].includes(cat) ? (cat as "all") : ("other" as "all")} onChange={(v) => setCat(v as api.ServiceCategory | "all")} />
      <Button kind="soft" icon="plus" label="offer a service" onPress={() => setOpen(true)} />
      {q.isLoading ? <Loading /> : !list.length ? <Empty title="nothing here yet" sub="be the first to offer something" /> : list.map((s) => {
        const openSlots = (s.slots ?? []).filter((x) => !x.booked_by && new Date(x.starts_at).getTime() > now).length;
        return (
          <Pressable key={s.id} onPress={() => router.push(`/service/${s.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, backgroundColor: c.card }}>
            <Avatar name={s.provider?.full_name ?? ""} path={s.provider?.avatar_path} id={s.provider?.id} size={44} />
            <View style={{ flex: 1 }}>
              <T size={15} weight="black" asis lines={1}>{s.title}</T>
              <Row gap={4}><T size={12.5} color={c.muted2} asis lines={1}>{s.provider?.id === me.data?.id ? "yours" : s.provider?.full_name}</T>{s.provider?.verified ? <VerifiedBadge size={12} /> : null}</Row>
              <T size={12.5} color={c.muted2}>{s.duration_min ? `${s.duration_min} min · ` : ""}{openSlots ? `${openSlots} ${openSlots === 1 ? "opening" : "openings"}` : "no openings right now"}</T>
            </View>
            <T size={15} weight="black" color={c.money}>{price(s.price_cents)}</T>
          </Pressable>
        );
      })}
      <Sheet open={open} onClose={() => setOpen(false)} title="offer a service" sub="you set the price · people pay you directly for now">
        <Field label="what is it" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} placeholder="e.g. calc 2 tutoring" maxLength={60} />
        <Segmented options={[["tutoring", "tutoring"], ["hair", "hair"], ["photo", "photo"], ["tech", "tech"], ["other", "other"]]} value={f.category as "tutoring"} onChange={(v) => setF({ ...f, category: v })} />
        <Row>
          <View style={{ flex: 1 }}><Field label="price ($)" value={f.price} onChangeText={(v) => setF({ ...f, price: v.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" placeholder="20" /></View>
          <View style={{ flex: 1 }}><Field label="minutes" value={f.minutes} onChangeText={(v) => setF({ ...f, minutes: v.replace(/\D/g, "") })} keyboardType="number-pad" placeholder="30" /></View>
        </Row>
        <Field label="where" value={f.place} onChangeText={(v) => setF({ ...f, place: v })} placeholder="e.g. Folsom Library" maxLength={60} />
        <Field label="details" value={f.description} onChangeText={(v) => setF({ ...f, description: v })} multiline maxLength={500} placeholder="what people should know" />
        <Button label="create" loading={busy} disabled={f.title.trim().length < 3} onPress={create} />
      </Sheet>
    </Screen>
  );
}
