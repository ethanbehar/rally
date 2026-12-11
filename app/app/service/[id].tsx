import { pol } from "@/lib/frost";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { ReportSheet } from "@/components/ReportSheet";
import { FollowButton, ServiceReviews } from "@/components/Engage";
import { Avatar, Button, Card, Field, IconButton, Loading, Row, Screen, Sheet, T, VerifiedBadge, useToast } from "@/components/ui";
import { useMe, useService } from "@/hooks/data";
import * as api from "@/lib/api";
import { when } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { price } from "../services";

/** The next 7 days, as [label, date] pairs, for picking when to add an opening. */
function nextDays(): [string, Date][] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() + i); d.setHours(0, 0, 0, 0);
    return [i === 0 ? "today" : i === 1 ? "tomorrow" : d.toLocaleDateString("en", { weekday: "short", day: "numeric" }).toLowerCase(), d];
  });
}
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const hourLabel = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? "am" : "pm"}`;

export default function ServiceScreen() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useService(id);
  const me = useMe();
  const [slot, setSlot] = useState<api.Slot | null>(null);
  const [note, setNote] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [day, setDay] = useState(0);
  const [rep, setRep] = useState(false);
  const [tagText, setTagText] = useState("");
  const [linkText, setLinkText] = useState("");
  const sid = q.data?.id;
  useEffect(() => { const d = q.data as any; if (d) { setTagText((d.tags ?? []).join(", ")); setLinkText(d.link ?? ""); } }, [sid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!q.data || !me.data) return <Screen title=""><Loading /></Screen>;
  const s = q.data;
  const mine = s.provider_id === me.data.id;
  const sx = s as any;
  const now = Date.now();
  const slots = (s.slots ?? []).filter((x) => new Date(x.starts_at).getTime() > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const open = slots.filter((x) => !x.booked_by);
  const booked = slots.filter((x) => x.booked_by);
  const myBooking = booked.filter((x) => x.booked_by === me.data!.id);
  const days = nextDays();
  const taken = new Set(slots.map((x) => new Date(x.starts_at).getTime()));
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try { const r = await fn(); qc.invalidateQueries({ queryKey: ["service", id] }); qc.invalidateQueries({ queryKey: ["services"] }); if (ok) toast(ok); return r; } catch (e) { toast(friendlyError(e)); return null; }
  };

  return (
    <Screen title="" right={mine ? undefined : <IconButton name="flag" label="Report" onPress={() => setRep(true)} />}>
      <T size={25} weight="display" asis>{s.title}</T>
      <Pressable onPress={() => router.push(`/provider/${s.provider_id}` as never)}>
        <Row><Avatar name={s.provider?.full_name ?? ""} path={s.provider?.avatar_path} id={s.provider?.id} size={32} /><T size={15} weight="bold" asis>{s.provider?.full_name}</T>{s.provider?.verified ? <VerifiedBadge /> : null}</Row>
      </Pressable>
      <T size={14} weight="black" color={c.money}>{price(s.price_cents)}{s.duration_min ? ` · ${s.duration_min} min` : ""}{s.location_name ? " · " : ""}<T size={14} color={c.muted2} asis>{s.location_name ?? ""}</T></T>
      {(sx.tags ?? []).length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{(sx.tags as string[]).map((t) => <View key={t} style={{ paddingHorizontal: 10, height: 26, borderRadius: rad.sm, backgroundColor: c.soft, justifyContent: "center" }}><T size={12.5} weight="bold" asis>{t}</T></View>)}</View> : null}
      {(sx.photo_paths ?? []).length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>{(sx.photo_paths as string[]).map((ph) => <Pressable key={ph} accessibilityLabel={mine ? "Remove photo" : "Photo"} onLongPress={() => mine && run(() => api.updateServiceDetails(s.id, { photo_paths: (sx.photo_paths as string[]).filter((x) => x !== ph) }), "photo removed")}><Image source={{ uri: publicUrl("media", ph)! }} style={{ width: 140, height: 140, borderRadius: rad.lg, ...pol(c, c.soft)}} contentFit="cover" /></Pressable>)}</ScrollView> : null}
      {sx.link ? <Button small kind="soft" label="see more of their work" onPress={() => Linking.openURL(sx.link).catch(() => {})} /> : null}
      {mine ? (
        <View style={{ gap: 8, padding: 12, borderRadius: rad.lg, ...pol(c, c.soft)}}>
          <T size={13} weight="black" color={c.muted2}>your page</T>
          <Field value={tagText} onChangeText={setTagText} maxLength={90} autoCapitalize="none" placeholder="tags, separated by commas · e.g. calc, physics" />
          <Field value={linkText} onChangeText={setLinkText} maxLength={200} autoCapitalize="none" placeholder="a link to your work · optional" />
          <Row gap={8}>
            <Button small label="save" style={{ flex: 1 }} onPress={() => run(() => api.updateServiceDetails(s.id, { tags: tagText.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 6), link: linkText.trim() ? (/^https?:/i.test(linkText.trim()) ? linkText.trim() : "https://" + linkText.trim()) : null }), "saved")} />
            <Button small kind="outline" icon="camera" label="add a photo" style={{ flex: 1 }} onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 }); if (r.canceled) return; if ((sx.photo_paths ?? []).length >= 6) { toast("six photos is the most"); return; } await run(async () => api.updateServiceDetails(s.id, { photo_paths: [...(sx.photo_paths ?? []), await uploadImage("media", r.assets[0].uri, "services")] }), "photo added"); }} />
          </Row>
          {(sx.photo_paths ?? []).length ? <T size={12} color={c.muted2}>hold a photo to remove it</T> : null}
        </View>
      ) : null}
      {s.description ? <T size={15} asis>{s.description}</T> : null}

      {myBooking.map((b) => (
        <Card key={b.id}>
          <T size={14} weight="black">you're booked · {when(b.starts_at)}</T>
          <Row>
            <Button small kind="soft" icon="dm" label="message" style={{ flex: 1 }} onPress={async () => { try { router.push(`/chat/${await api.startDm(s.provider_id)}`); } catch (e) { toast(friendlyError(e)); } }} />
            <Button small kind="outline" label="cancel" style={{ flex: 1 }} onPress={() => Alert.alert("cancel this booking?", "the other person is told", [{ text: "keep it", style: "cancel" }, { text: "cancel it", style: "destructive", onPress: () => run(() => api.cancelBooking(b.id), "booking cancelled") }])} />
          </Row>
        </Card>
      ))}

      <T size={13} weight="black" color={c.muted2}>{mine ? "open times" : "pick a time"}</T>
      {!open.length ? <T size={14} color={c.muted2}>{mine ? "add times people can book" : "no openings right now · message them to ask"}</T> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {open.map((x) => (
          <Pressable key={x.id} accessibilityRole="button" onPress={() => (mine ? Alert.alert("remove this time?", when(x.starts_at), [{ text: "cancel", style: "cancel" }, { text: "remove", style: "destructive", onPress: () => run(() => api.removeSlot(x.id)) }]) : setSlot(x))} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: rad.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, justifyContent: "center" }}>
            <T size={14} weight="bold" asis>{when(x.starts_at)}</T>
          </Pressable>
        ))}
      </View>

      {mine ? (
        <>
          <Button kind="soft" icon="plus" label="add times" onPress={() => setAddOpen(true)} />
          <T size={13} weight="black" color={c.muted2}>booked</T>
          {!booked.length ? <T size={14} color={c.muted2}>no bookings yet</T> : booked.map((b) => (
            <Card key={b.id}>
              <Row><Avatar name={b.booker?.full_name ?? ""} path={b.booker?.avatar_path} id={b.booker?.id} size={34} /><View style={{ flex: 1 }}><T size={15} weight="bold" asis>{b.booker?.full_name}</T><T size={12.5} color={c.muted2} asis>{when(b.starts_at)}{b.note ? " · " + b.note : ""}</T></View></Row>
              <Row>
                <Button small kind="soft" icon="dm" label="message" style={{ flex: 1 }} onPress={async () => { if (!b.booked_by) return; try { router.push(`/chat/${await api.startDm(b.booked_by)}`); } catch (e) { toast(friendlyError(e)); } }} />
                <Button small kind="outline" label="cancel" style={{ flex: 1 }} onPress={() => Alert.alert("cancel this booking?", "the other person is told", [{ text: "keep it", style: "cancel" }, { text: "cancel it", style: "destructive", onPress: () => run(() => api.cancelBooking(b.id), "booking cancelled") }])} />
              </Row>
            </Card>
          ))}
          <Button kind="outline" label={s.active ? "pause this service" : "turn back on"} onPress={() => run(() => api.setServiceActive(s.id, !s.active), s.active ? "paused · hidden from campus" : "back on")} />
        </>
      ) : !myBooking.length ? (
        <Button kind="outline" icon="dm" label="message" onPress={async () => { try { router.push(`/chat/${await api.startDm(s.provider_id)}`); } catch (e) { toast(friendlyError(e)); } }} />
      ) : null}
      {!mine ? <FollowButton kind="provider" id={s.provider_id} /> : null}
      <ServiceReviews serviceId={s.id} canReview={!mine} />

      <Sheet open={!!slot} onClose={() => setSlot(null)} title={slot ? when(slot.starts_at) : ""} sub={`${s.title} · ${price(s.price_cents)} · pay ${s.provider?.full_name?.split(" ")[0]} directly`}>
        <Field value={note} onChangeText={setNote} placeholder="anything they should know (optional)" maxLength={200} />
        <Button label="book it" onPress={async () => { const t = await run(() => api.bookSlot(slot!.id, note.trim() || undefined), "booked · you can message them in social"); if (t) { setSlot(null); setNote(""); } }} />
      </Sheet>
      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="add times" sub="tap an hour to open it · tap again on the page to remove">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {days.map(([label], i) => (
            <Pressable key={label} onPress={() => setDay(i)} style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: rad.lg, justifyContent: "center", ...pol(c, day === i ? c.ink : c.soft)}}>
              <T size={13} weight="black" color={day === i ? c.bg : c.ink}>{label}</T>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {HOURS.map((h) => {
            const d = new Date(days[day][1]); d.setHours(h);
            const past = d.getTime() < now, on = taken.has(d.getTime());
            return (
              <Pressable key={h} disabled={past || on} onPress={() => run(() => api.addSlot(s.id, d.toISOString()))} style={{ width: 72, height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.blue : c.card, opacity: past ? 0.35 : 1 }}>
                <T size={14} weight={on ? "black" : "bold"}>{hourLabel(h)}</T>
              </Pressable>
            );
          })}
        </View>
        <Button label="done" onPress={() => setAddOpen(false)} />
      </Sheet>
      <ReportSheet target={rep ? { type: "profile", id: s.provider_id } : null} onClose={() => setRep(false)} />
    </Screen>
  );
}
