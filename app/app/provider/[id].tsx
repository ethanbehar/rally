import { pol } from "@/lib/frost";
// Someone's services page, like a small website of their own: their banner and what they do, every service they
// offer, one calendar of open times across all of them (book straight from it), and what people said.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { FollowButton } from "@/components/Engage";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, VerifiedBadge, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fx, rad, useColors } from "@/lib/theme";
import { price } from "../services";

const day = (d: Date) => d.toLocaleDateString("en", { weekday: "short" }).toLowerCase();
const time = (iso: string) => new Date(iso).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", "").replace(" ", "");

export default function Provider() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["provider", id], queryFn: () => api.providerPage(id) });
  const [pickDay, setPickDay] = useState(0);
  const [slot, setSlot] = useState<api.ProviderPage["slots"][number] | null>(null);
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const p = q.data;
  if (q.isLoading) return <Screen title=""><Loading /></Screen>;
  if (!p) return <Screen title="services"><Empty title="that page isn't here" /></Screen>;
  const first = p.full_name.split(" ")[0];
  const banner = publicUrl("media", p.banner_path);
  // the next 14 days, with how many open times each has
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; });
  const on = (d: Date) => p.slots.filter((s) => new Date(s.starts_at).toDateString() === d.toDateString());
  const firstOpen = Math.max(0, days.findIndex((d) => on(d).length));
  const sel = pickDay || firstOpen;
  const svc = (sid: string) => p.services.find((s) => s.id === sid);
  const cardW = (Math.min(width, 560) - 32 - 10) / 2;
  const book = async () => {
    if (!slot) return;
    try { await api.bookSlot(slot.id, note.trim() || undefined); setSlot(null); setNote(""); qc.invalidateQueries({ queryKey: ["provider", id] }); toast(`booked · message ${first} in social`); }
    catch (e) { toast(friendlyError(e)); }
  };
  return (
    <Screen hero={
      // their banner, edge to edge, with them on it
      <View style={{ height: insets.top + 190, backgroundColor: c.blue }}>
        {banner ? <Image source={{ uri: banner }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} />
          : <LinearGradient colors={["#6F8E9A", "#B9CFD7"]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />}
        <LinearGradient colors={["rgba(20,14,10,0.3)", "rgba(20,14,10,0)", "rgba(20,14,10,0.7)"]} locations={[0, 0.35, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: 14, paddingBottom: 14, justifyContent: "space-between" }}>
          <Row gap={8}>
            <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/services" as never))} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,253,246,0.9)" }}><Icon name="back" size={16} color={c.ink} /></Pressable>
            <View style={{ flex: 1 }} />
            {p.mine ? <Pressable onPress={() => setEditing(true)} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: "rgba(255,253,246,0.9)" }}><Icon name="edit" size={13} color={c.ink} /><T size={13} weight="bold">edit your page</T></Pressable> : null}
          </Row>
          <Row gap={12}>
            <View style={{ borderRadius: 30, borderWidth: 3, borderColor: fx.cream }}><Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={54} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Row gap={5}><T size={24} weight="display" color={fx.cream} asis lines={1} style={{ flexShrink: 1 }}>{p.full_name}</T>{p.verified ? <VerifiedBadge size={14} /> : null}</Row>
              {p.headline ? <T size={13.5} weight="semi" color={fx.cream} asis lines={2}>{p.headline}</T> : null}
            </View>
          </Row>
        </View>
      </View>
    }>
      {/* the numbers, and the two ways to reach them */}
      <Row gap={6} style={{ flexWrap: "wrap" }}>
        {p.stars != null ? <View style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 28, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: c.butter }}><Icon name="star" size={12} color={c.butterInk} /><T size={12.5} weight="black" color={c.butterInk}>{p.stars} · {p.review_n} reviews</T></View> : null}
        {p.booked_n ? <View style={{ height: 28, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.soft }}><T size={12.5} weight="black">{p.booked_n} booked</T></View> : null}
        {p.class_year ? <View style={{ height: 28, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.soft }}><T size={12.5} weight="bold">class of '{String(p.class_year).slice(2)}{p.major ? ` · ${p.major}` : ""}</T></View> : null}
      </Row>
      {!p.mine ? (
        <Row gap={8}>
          <View style={{ flex: 1 }}><Button kind="outline" icon="dm" label={`message ${first}`} onPress={async () => { try { router.push(`/chat/${await api.startDm(p.id)}` as never); } catch (e) { toast(friendlyError(e)); } }} /></View>
          <FollowButton kind="provider" id={p.id} />
        </Row>
      ) : null}
      {p.about ? <T size={15} asis style={{ lineHeight: 21 }}>{p.about}</T> : p.mine ? <T size={13.5} color={c.muted2} onPress={() => setEditing(true)}>add a few words about what you do, so people know what they're booking ›</T> : null}
      {p.links.length ? <Row gap={6} style={{ flexWrap: "wrap" }}>{p.links.map((l) => <Pressable key={l} onPress={() => Linking.openURL(l)} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 30, paddingHorizontal: 10, borderRadius: rad.sm, ...pol(c, c.soft)}}><Icon name="link" size={12} color={c.ink} /><T size={12.5} weight="bold" asis lines={1}>{l.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "").slice(0, 28)}</T></Pressable>)}</Row> : null}

      {/* what they offer, picture first */}
      <T size={17} weight="display" style={{ marginTop: 4 }}>what {p.mine ? "you offer" : `${first} offers`}</T>
      {p.services.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {p.services.map((s) => (
            <Pressable key={s.id} onPress={() => router.push(`/service/${s.id}` as never)} style={({ pressed }) => ({ width: cardW, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: pressed ? 0.92 : s.active ? 1 : 0.6 })}>
              <View style={{ height: cardW * 0.7, backgroundColor: c.blue }}>
                {publicUrl("media", s.photo) ? <Image source={{ uri: publicUrl("media", s.photo)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Icon name="tool" size={26} color={c.blueInk} /></View>}
                <View style={{ position: "absolute", left: 8, bottom: 8, height: 24, paddingHorizontal: 8, borderRadius: rad.sm, justifyContent: "center", backgroundColor: "rgba(255,253,246,0.95)" }}><T size={12.5} weight="black" color={c.money}>{price(s.price_cents)}</T></View>
              </View>
              <View style={{ padding: 10, gap: 2 }}>
                <T size={14} weight="black" asis lines={2}>{s.title}</T>
                <T size={12} color={c.muted2}>{[s.duration_min ? `${s.duration_min} min` : null, s.stars != null ? `★ ${s.stars}` : null, s.active ? null : "paused"].filter(Boolean).join(" · ")}</T>
              </View>
            </Pressable>
          ))}
        </View>
      ) : <Empty quiet title="nothing listed yet" sub={p.mine ? "add a service from the post menu" : undefined} />}

      {/* one calendar of open times, across everything they offer */}
      <T size={17} weight="display" style={{ marginTop: 4 }}>open times</T>
      {p.slots.length ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
            {days.map((d, i) => {
              const n = on(d).length, here = i === sel;
              return (
                <Pressable key={i} disabled={!n} onPress={() => setPickDay(i)} style={{ width: 52, height: 64, borderRadius: rad.md, alignItems: "center", justifyContent: "center", gap: 1, backgroundColor: here ? c.ink : n ? c.card : "transparent", borderWidth: here ? 0 : 1, borderColor: n ? c.div : c.soft, opacity: n ? 1 : 0.45 }}>
                  <T size={11} weight="bold" color={here ? c.bg : c.muted2}>{i === 0 ? "today" : day(d)}</T>
                  <T size={18} weight="display" color={here ? c.bg : c.ink}>{d.getDate()}</T>
                  {n ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: here ? c.bg : c.roseInk }} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={{ gap: 6 }}>
            {on(days[sel]).map((s) => {
              const v = svc(s.service_id);
              return (
                <Pressable key={s.id} disabled={p.mine} onPress={() => setSlot(s)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
                  <T size={16} weight="display" style={{ width: 64 }}>{time(s.starts_at)}</T>
                  <View style={{ flex: 1, minWidth: 0 }}><T size={14} weight="bold" asis lines={1}>{v?.title}</T><T size={12} color={c.muted2}>{v?.duration_min ? `${v.duration_min} min · ` : ""}{v ? price(v.price_cents) : ""}</T></View>
                  {p.mine ? null : <View style={{ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.ink }}><T size={13} weight="bold" color={c.bg}>book</T></View>}
                </Pressable>
              );
            })}
          </View>
        </>
      ) : <T size={13.5} color={c.muted2}>{p.mine ? "no open times yet. open some from each service's page." : `no open times right now. message ${first} to ask.`}</T>}

      {/* what people said */}
      {p.reviews.length ? (
        <>
          <T size={17} weight="display" style={{ marginTop: 4 }}>what people said</T>
          {p.reviews.map((r, i) => (
            <View key={i} style={{ padding: 12, gap: 6, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
              <Row gap={8}><Avatar name={r.by} path={r.by_path} id={r.by_id} size={26} /><T size={13.5} weight="black" asis>{r.by}</T><T size={12} color={c.muted2} asis lines={1} style={{ flex: 1 }}>{r.service} · {ago(r.at)}</T><T size={13} weight="black" color={c.butterInk}>{"★".repeat(r.stars)}</T></Row>
              <T size={14.5} asis style={{ lineHeight: 20 }}>{r.body}</T>
            </View>
          ))}
        </>
      ) : null}

      <Sheet open={!!slot} onClose={() => setSlot(null)} title={slot ? `${day(new Date(slot.starts_at))} ${new Date(slot.starts_at).getDate()} · ${time(slot.starts_at)}` : ""} sub={slot ? `${svc(slot.service_id)?.title} · ${price(svc(slot.service_id)?.price_cents ?? 0)} · pay ${first} directly` : ""}>
        <Field value={note} onChangeText={setNote} placeholder="anything they should know (optional)" maxLength={200} />
        <Button label="book it" onPress={book} />
      </Sheet>
      <EditPage open={editing} onClose={() => setEditing(false)} page={p} />
    </Screen>
  );
}

/** Edit your services page: the line about what you do, a few words, a banner, up to three links. */
function EditPage({ open, onClose, page }: { open: boolean; onClose: () => void; page: api.ProviderPage }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ headline: page.headline ?? "", about: page.about ?? "", links: [...page.links, "", "", ""].slice(0, 3) });
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const path = banner ? await uploadImage("media", banner, "pages") : page.banner_path;
      await api.saveProviderPage(f.headline, f.about, path, f.links.map((l) => l.trim()).filter(Boolean).map((l) => (/^https?:/i.test(l) ? l : `https://${l}`)));
      qc.invalidateQueries({ queryKey: ["provider", page.id] }); toast("page saved"); onClose();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="your services page" sub="what people see before they book you">
      <View style={{ gap: 12 }}>
        <Pressable onPress={async () => { try { const u = await pickPhoto([16, 9]); if (u) setBanner(u); } catch (e) { toast(friendlyError(e)); } }} style={{ height: 110, borderRadius: rad.md, overflow: "hidden", ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}>
          {banner || publicUrl("media", page.banner_path) ? <Image source={{ uri: banner ?? publicUrl("media", page.banner_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: "rgba(255,253,246,0.92)" }}><Icon name="camera" size={14} color={c.ink} /><T size={13} weight="bold">{banner || page.banner_path ? "change the banner" : "a banner: your work, or you"}</T></View>
        </Pressable>
        <Field label="one line about what you do" value={f.headline} onChangeText={(v) => setF({ ...f, headline: v })} maxLength={80} placeholder="e.g. grad photos that look like you" />
        <Field label="a few words" value={f.about} onChangeText={(v) => setF({ ...f, about: v })} multiline maxLength={800} placeholder="how you work, what to bring, how fast you deliver" />
        {f.links.map((l, i) => <Field key={i} label={i === 0 ? "links (portfolio, instagram, a site)" : undefined} value={l} onChangeText={(v) => setF({ ...f, links: f.links.map((x, j) => (j === i ? v : x)) })} autoCapitalize="none" autoCorrect={false} maxLength={200} placeholder="https://" />)}
        <Button label="save" loading={busy} onPress={save} />
      </View>
    </Sheet>
  );
}
