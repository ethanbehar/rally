import { useQuery } from "@tanstack/react-query";
import { Icon, type IconName } from "@/components/Icon";
import { pol, polished } from "@/lib/frost";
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
  const [expText, setExpText] = useState(""), [incText, setIncText] = useState("");
  const [pickDay, setPickDay] = useState<string | null>(null);   // the day chosen in the time picker
  const [payNow, setPayNow] = useState(false);
  const [shownAt, setShownAt] = useState(0);   // which photo the cover is showing
  const bal = useQuery({ queryKey: ["balance"], queryFn: api.balance, staleTime: 30_000 });
  const pp = useQuery({ queryKey: ["providerPage", q.data?.provider_id], queryFn: () => api.providerPage(q.data!.provider_id), enabled: !!q.data?.provider_id, staleTime: 120_000 });
  const sid = q.data?.id;
  useEffect(() => { const d = q.data; if (d) { setTagText((d.tags ?? []).join(", ")); setLinkText(d.link ?? ""); setExpText(d.experience ?? ""); setIncText((Array.isArray(d.includes) ? d.includes : []).join(", ")); } }, [sid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!q.data || !me.data) return <Screen title=""><Loading /></Screen>;
  const s = q.data;
  const mine = s.provider_id === me.data.id;
  const sx = s as any;
  const now = Date.now();
  const slots = (s.slots ?? []).filter((x) => new Date(x.starts_at).getTime() > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const open = slots.filter((x) => !x.booked_by);
  const booked = slots.filter((x) => x.booked_by);
  const myBooking = booked.filter((x) => x.booked_by === me.data!.id);
  const dayOf = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const openDays = [...open.reduce((m, x) => m.set(dayOf(x.starts_at), [...(m.get(dayOf(x.starts_at)) ?? []), x]), new Map<string, api.Slot[]>())];
  const dayKey = pickDay && openDays.some(([k]) => k === pickDay) ? pickDay : openDays[0]?.[0] ?? null;
  const dayOpen = openDays.find(([k]) => k === dayKey)?.[1] ?? [];
  const inc: string[] = Array.isArray(s.includes) ? s.includes : [];
  const photos: string[] = Array.isArray(s.photo_paths) ? s.photo_paths : [];
  const shown = Math.min(shownAt, Math.max(0, photos.length - 1)), setShown = setShownAt;
  const canPay = s.price_cents > 0 && (bal.data ?? 0) >= s.price_cents;
  const days = nextDays();
  const taken = new Set(slots.map((x) => new Date(x.starts_at).getTime()));
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try { const r = await fn(); qc.invalidateQueries({ queryKey: ["service", id] }); qc.invalidateQueries({ queryKey: ["services"] }); if (ok) toast(ok); return r; } catch (e) { toast(friendlyError(e)); return null; }
  };

  return (
    <Screen title="" right={mine ? undefined : <IconButton name="flag" label="Report" onPress={() => setRep(true)} />}>
      <View style={{ marginHorizontal: -16, marginTop: -16, height: 250, backgroundColor: c.wheatSoft }}>
        {photos[0] ? <Image source={{ uri: publicUrl("media", photos[shown] ?? photos[0])! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={120} /> : <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 8 }}><Icon name="tool" size={34} color={c.wheatInk} /><T size={13} weight="bold" color={c.wheatInk}>{s.category}</T></View>}
        <View style={{ position: "absolute", left: 14, bottom: 14, height: 34, paddingHorizontal: 12, borderRadius: rad.md, justifyContent: "center", backgroundColor: "rgba(255,253,246,0.96)" }}><T size={16} weight="black" color={c.money} asis>{price(s.price_cents)}</T></View>
        {photos.length > 1 ? <View style={{ position: "absolute", right: 14, bottom: 14, height: 26, paddingHorizontal: 9, borderRadius: 13, justifyContent: "center", backgroundColor: "rgba(30,22,16,0.6)" }}><T size={12} weight="bold" color="#fff" asis>{shown + 1} / {photos.length}</T></View> : null}
      </View>
      {photos.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: -4 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {photos.map((ph, n) => (
            <Pressable key={ph} accessibilityLabel={`Photo ${n + 1}`} onPress={() => setShown(n)} onLongPress={() => mine && run(() => api.updateServiceDetails(s.id, { photo_paths: photos.filter((x) => x !== ph) }), "photo removed")} style={{ borderRadius: rad.md, borderWidth: 2, borderColor: n === shown ? c.ink : "transparent" }}>
              <Image source={{ uri: publicUrl("media", ph)! }} style={{ width: 62, height: 62, borderRadius: rad.md - 2, backgroundColor: c.soft }} contentFit="cover" />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <View style={{ gap: 8 }}>
        <T size={26} weight="display" asis style={{ lineHeight: 31 }}>{s.title}</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {([s.duration_min ? ["clock", `${s.duration_min} min`] : null, s.location_name ? ["pin", s.location_name] : null, ["tool", s.category]].filter(Boolean) as [IconName, string][]).map(([ic, l]) => (
            <View key={l} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 28, paddingHorizontal: 9, borderRadius: rad.sm, backgroundColor: c.div }}><Icon name={ic} size={12} color={c.muted2} /><T size={12.5} weight="bold" asis lines={1}>{l}</T></View>
          ))}
        </View>
      </View>
      <Pressable accessibilityRole="link" accessibilityLabel={`${s.provider?.full_name}. Open their page`} onPress={() => router.push(`/provider/${s.provider_id}` as never)} style={({ pressed }) => ({ padding: 12, gap: 10, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: pressed ? 0.8 : 1 })}>
        <Row gap={12}>
          <Avatar name={s.provider?.full_name ?? ""} path={s.provider?.avatar_path} id={s.provider?.id} size={48} />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Row gap={5}><T size={16} weight="bold" asis lines={1} style={{ flexShrink: 1 }}>{s.provider?.full_name}</T>{s.provider?.verified ? <VerifiedBadge /> : null}</Row>
            {pp.data?.major || pp.data?.class_year ? <T size={12.5} color={c.muted2} asis lines={1}>{[pp.data?.major, pp.data?.class_year ? `'${String(pp.data.class_year).slice(2)}` : null].filter(Boolean).join(" · ")}</T> : null}
          </View>
          <Icon name="chevron" size={13} color={c.muted} />
        </Row>
        <Row gap={14}>
          <T size={13} weight="bold" asis>{pp.data?.stars ? `★ ${pp.data.stars.toFixed(1)}` : "new"}<T size={13} color={c.muted2} asis>{pp.data?.review_n ? ` · ${pp.data.review_n} review${pp.data.review_n === 1 ? "" : "s"}` : " · no reviews yet"}</T></T>
          {pp.data?.booked_n ? <T size={13} color={c.muted2} asis>booked {pp.data.booked_n} time{pp.data.booked_n === 1 ? "" : "s"}</T> : null}
        </Row>
        {s.experience ? <Row gap={8} style={{ alignItems: "flex-start" }}><View style={{ paddingTop: 2 }}><Icon name="star" size={13} color={c.muted2} /></View><T size={13.5} asis style={{ flex: 1 }}>{s.experience}</T></Row> : null}
        {pp.data?.headline || pp.data?.about ? <T size={13.5} color={c.muted2} asis lines={3}>{pp.data?.headline || pp.data?.about}</T> : null}
      </Pressable>
      {(sx.tags ?? []).length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{(sx.tags as string[]).map((t) => <View key={t} style={{ paddingHorizontal: 10, height: 26, borderRadius: rad.sm, ...polished(c), justifyContent: "center" }}><T size={12.5} weight="bold" asis>{t}</T></View>)}</View> : null}
      {sx.link ? <Button small kind="soft" label="see more of their work" onPress={() => Linking.openURL(sx.link).catch(() => {})} /> : null}
      {mine ? (
        <View style={{ gap: 8, padding: 12, borderRadius: rad.lg, ...pol(c, c.soft)}}>
          <T size={13} weight="black" color={c.muted2}>your page</T>
          {s.price_cents > 0 ? <T size={12.5} color={c.muted2}>paid through rally you keep {price(s.price_cents - Math.max(50, Math.round(s.price_cents * 0.1)))} of {price(s.price_cents)} · paid to you directly, all of it</T> : null}
          <Field value={tagText} onChangeText={setTagText} maxLength={90} autoCapitalize="none" placeholder="tags, separated by commas · e.g. calc, physics" />
          <Field value={linkText} onChangeText={setLinkText} maxLength={200} autoCapitalize="none" placeholder="a link to your work · optional" />
          <Field value={expText} onChangeText={setExpText} maxLength={240} placeholder="your experience · e.g. tutored calc for 2 years, A in both" />
          <Field value={incText} onChangeText={setIncText} maxLength={240} placeholder="what's included, separated by commas · e.g. 25 edited photos" />
          <Row gap={8}>
            <Button small label="save" style={{ flex: 1 }} onPress={() => run(() => api.updateServiceDetails(s.id, { experience: expText.trim() || null, includes: incText.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 6), tags: tagText.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 6), link: linkText.trim() ? (/^https?:/i.test(linkText.trim()) ? linkText.trim() : "https://" + linkText.trim()) : null }), "saved")} />
            <Button small kind="outline" icon="camera" label="add a photo" style={{ flex: 1 }} onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 }); if (r.canceled) return; if ((sx.photo_paths ?? []).length >= 6) { toast("six photos is the most"); return; } await run(async () => api.updateServiceDetails(s.id, { photo_paths: [...(sx.photo_paths ?? []), await uploadImage("media", r.assets[0].uri, "services")] }), "photo added"); }} />
          </Row>
          {photos.length > 1 ? <T size={12} color={c.muted2}>hold a small photo to remove it</T> : photos.length === 1 ? <T size={12} weight="bold" color={c.roseInk} onPress={() => run(() => api.updateServiceDetails(s.id, { photo_paths: [] }), "photo removed")}>remove the photo</T> : null}
        </View>
      ) : null}
      {s.description ? <T size={15} asis>{s.description}</T> : null}
      {inc.length ? (
        <View style={{ gap: 6 }}>
          <T size={13} weight="black" color={c.muted2}>what you get</T>
          {inc.map((x) => <Row key={x} gap={8}><Icon name="check" size={14} color={c.ink} stroke={2.6} /><T size={14.5} asis style={{ flex: 1 }}>{x}</T></Row>)}
        </View>
      ) : null}

      {myBooking.map((b) => (
        <Card key={b.id}>
          <T size={14} weight="black">you're booked · {when(b.starts_at)}</T>
          {b.paid_cents ? <T size={12.5} color={c.muted2}>{b.released_at ? "paid" : `${price(b.paid_cents)} paid · rally holds it until a day after`}</T> : null}
          {b.paid_cents && !b.released_at && new Date(b.starts_at).getTime() < Date.now() ? <Button small label="it happened · pay them now" onPress={() => run(() => api.confirmBooking(b.id), "paid · thanks for confirming")} /> : null}
          <Row>
            <Button small kind="soft" icon="dm" label="message" style={{ flex: 1 }} onPress={async () => { try { router.push(`/chat/${await api.startDm(s.provider_id)}`); } catch (e) { toast(friendlyError(e)); } }} />
            <Button small kind="outline" label="cancel" style={{ flex: 1 }} onPress={() => Alert.alert("cancel this appointment?", "the other person is told", [{ text: "keep it", style: "cancel" }, { text: "cancel it", style: "destructive", onPress: () => run(() => api.cancelBooking(b.id), "appointment cancelled") }])} />
          </Row>
        </Card>
      ))}

      <T size={13} weight="black" color={c.muted2}>{mine ? "open times" : "pick a time"}</T>
      {!open.length ? <T size={14} color={c.muted2}>{mine ? "add times people can book" : "no openings right now · message them to ask"}</T> : null}
      {openDays.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {openDays.map(([key, list]) => {
            const d = new Date(list[0].starts_at), on = key === dayKey;
            return (
              <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setPickDay(key)} style={{ width: 58, paddingVertical: 8, borderRadius: rad.md, alignItems: "center", gap: 1, backgroundColor: on ? c.ink : c.card, borderWidth: 1, borderColor: on ? c.ink : c.div }}>
                <T size={11} weight="bold" color={on ? c.bg : c.muted2} asis>{d.toLocaleDateString("en-US", { weekday: "short" }).toLowerCase()}</T>
                <T size={19} weight="display" color={on ? c.bg : c.ink} asis style={{ lineHeight: 23 }}>{d.getDate()}</T>
                <T size={10.5} weight="bold" color={on ? c.bg : c.roseInk} asis>{list.length} open</T>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {dayOpen.map((x) => (
          <Pressable key={x.id} accessibilityRole="button" onPress={() => (mine ? Alert.alert("remove this time?", when(x.starts_at), [{ text: "cancel", style: "cancel" }, { text: "remove", style: "destructive", onPress: () => run(() => api.removeSlot(x.id)) }]) : setSlot(x))} style={({ pressed }) => ({ width: "31%", height: 46, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <T size={15} weight="bold" asis>{new Date(x.starts_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase()}</T>
          </Pressable>
        ))}
      </View>

      {mine ? (
        <>
          <Button kind="soft" icon="plus" label="add times" onPress={() => setAddOpen(true)} />
          <T size={13} weight="black" color={c.muted2}>booked</T>
          {!booked.length ? <T size={14} color={c.muted2}>nobody yet</T> : booked.map((b) => (
            <Card key={b.id}>
              <Row><Avatar name={b.booker?.full_name ?? ""} path={b.booker?.avatar_path} id={b.booker?.id} size={34} /><View style={{ flex: 1 }}><T size={15} weight="bold" asis>{b.booker?.full_name}</T><T size={12.5} color={c.muted2} asis>{when(b.starts_at)}{b.note ? " · " + b.note : ""}</T></View></Row>
              <Row>
                <Button small kind="soft" icon="dm" label="message" style={{ flex: 1 }} onPress={async () => { if (!b.booked_by) return; try { router.push(`/chat/${await api.startDm(b.booked_by)}`); } catch (e) { toast(friendlyError(e)); } }} />
                <Button small kind="outline" label="cancel" style={{ flex: 1 }} onPress={() => Alert.alert("cancel this appointment?", "the other person is told", [{ text: "keep it", style: "cancel" }, { text: "cancel it", style: "destructive", onPress: () => run(() => api.cancelBooking(b.id), "appointment cancelled") }])} />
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

      <Sheet open={!!slot} onClose={() => setSlot(null)} title={slot ? when(slot.starts_at) : ""} sub={`${s.title} · ${price(s.price_cents)}`}>
        <Field value={note} onChangeText={setNote} placeholder="anything they should know (optional)" maxLength={200} />
        {s.price_cents > 0 ? (
          <View style={{ gap: 8 }}>
            {([[true, `pay ${price(s.price_cents)} now`, canPay ? "from your rally balance · held until a day after, back if it's cancelled" : `your rally balance is $${((bal.data ?? 0) / 100).toFixed(2)} · paying by card is coming`], [false, `pay ${s.provider?.full_name?.split(" ")[0]} directly`, "cash or venmo, between the two of you"]] as [boolean, string, string][]).map(([v, l, sub]) => {
              const on = payNow === v && (v ? canPay : true) || (!canPay && !v);
              return (
                <Pressable key={l} accessibilityRole="radio" accessibilityState={{ selected: on, disabled: v && !canPay }} disabled={v && !canPay} onPress={() => setPayNow(v)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, borderWidth: on ? 1.5 : 1, borderColor: on ? c.ink : c.div, backgroundColor: on ? c.card : "transparent", opacity: v && !canPay ? 0.55 : 1 }}>
                  <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis>{l}</T><T size={12.5} color={c.muted2} asis>{sub}</T></View>
                  <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? c.ink : c.grey2, alignItems: "center", justifyContent: "center" }}>{on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.ink }} /> : null}</View>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <Button label="book it" onPress={async () => { const pay = payNow && canPay; const t = await run(() => api.bookSlot(slot!.id, note.trim() || undefined, pay), pay ? "booked and paid · rally holds it until after" : "booked · you can message them in social"); if (t) { setSlot(null); setNote(""); bal.refetch(); } }} />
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
