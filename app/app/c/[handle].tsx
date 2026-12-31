// A creator's booking page: rallyu.app/@handle (the short link sends people here). It works signed out, so a DJ can
// put it in her Instagram bio in place of the dates graphic: photo, name, type, price range, where they work, a few
// media items, the calendar, reviews, and "request to book", which opens a normal chat with a card at the top.
import { rememberNext } from "@/lib/nextPage";
import { Image } from "expo-image";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CreatorCalendar } from "@/components/CreatorCalendar";
import { ShowRows } from "@/components/ShowRows";
import { Icon } from "@/components/Icon";
import { openPhoto } from "@/components/PhotoViewer";
import { Avatar, Button, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { shareUrl } from "@/lib/shareUrl";
import { friendlyError, publicUrl, supabase } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";

export const mediaUrl = (p: string) => (/^https?:/.test(p) ? p : publicUrl("media", p) ?? p);
const nice = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();

export default function CreatorPage() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const qc = useQueryClient();
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const q = useQuery({ queryKey: ["creator", handle], queryFn: () => api.creatorPage({ handle: String(handle) }), enabled: !!handle });
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => { supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session)); }, []);
  const [ask, setAsk] = useState<{ day: string | null; event_type: string; location: string; hours: string; budget: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [guest, setGuest] = useState({ name: "", contact: "" });
  const [sent, setSent] = useState(false);
  const [tapping, setTapping] = useState<string | null>(null);

  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 40 }}><Loading /></View>;
  const p = q.data;
  if (!p) return (
    <View style={{ flex: 1, backgroundColor: c.bg, padding: 24, paddingTop: insets.top + 60, gap: 10 }}>
      <T size={24} weight="display">nobody here by that name</T>
      <Button label="rally" kind="soft" onPress={() => router.replace("/" as never)} style={{ alignSelf: "flex-start" }} />
    </View>
  );
  const photos = p.media.filter((m) => m.kind === "photo"), others = p.media.filter((m) => m.kind !== "photo");
  const open = (day: string | null) => {
    setSent(false);
    setAsk({ day, event_type: "", location: "", hours: "", budget: "", note: "" });
  };
  const send = async () => {
    if (!ask) return;
    setBusy(true);
    try {
      if (signedIn === false) {
        // no rally account (a client who found the page from instagram): the request goes to their tracker, with how to reply
        await api.requestBookingGuest({ handle: p.handle, name: guest.name, contact: guest.contact, ...ask });
        setSent(true);
      } else { const t = await api.requestBooking({ creator: p.id, ...ask }); setAsk(null); router.push(`/chat/${t}` as never); }
    } catch (e) { toast(friendlyError(e)); }
    setBusy(false);
  };
  const onDay = async (day: string, st: api.DayState) => {
    if (p.mine) {
      setTapping(day);
      try { const next = await api.creatorSetDate(day); qc.setQueryData(["creator", handle], (old: api.CreatorPage | null | undefined) => (old ? { ...old, days: { ...old.days, [day]: next } } : old)); } catch (e) { toast(friendlyError(e)); }
      setTapping(null);
    } else if (st === "open") open(day);
    else if (st === "off") toast("message them for weekday dates");
  };
  const box = { height: 46, borderRadius: rad.sm, backgroundColor: c.soft, paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink } as const;
  const field = (label: string, k: "event_type" | "location" | "hours" | "budget", ph: string) => (
    <View style={{ flex: 1, minWidth: 140, gap: 5 }}>
      <T size={12} weight="black" color={c.muted2}>{label}</T>
      <TextInput value={ask?.[k] ?? ""} onChangeText={(t) => ask && setAsk({ ...ask, [k]: t })} placeholder={ph} placeholderTextColor={c.ph} maxLength={k === "location" ? 80 : 40} style={box} />
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 110, gap: 18, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        <Row gap={10} style={{ paddingHorizontal: 16 }}>
          {router.canGoBack() ? <Pressable accessibilityLabel="Back" hitSlop={10} onPress={() => router.back()} style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={18} color={c.ink} /></Pressable> : <T size={18} weight="display" onPress={() => router.replace("/" as never)}>rally</T>}
          <View style={{ flex: 1 }} />
          <Pressable accessibilityLabel="Share this page" hitSlop={10} onPress={async () => { const r = await shareUrl(`https://rallyu.app/@${p.handle}`); if (r === "copied") toast("link copied"); }}><Icon name="share" size={19} color={c.ink} /></Pressable>
          {p.mine ? <Pressable accessibilityLabel="Edit" hitSlop={10} onPress={() => router.push("/creator" as never)}><Icon name="edit" size={19} color={c.ink} /></Pressable> : null}
        </Row>
        <Row gap={14} style={{ paddingHorizontal: 16 }}>
          <Avatar name={p.full_name} path={p.avatar_path} size={72} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <T size={22} weight="display" asis lines={1}>{p.full_name}</T>
            <T size={14} weight="bold" color={c.roseInk} asis>{api.creatorKindLabel(p.kind)}{p.stars ? ` · ★ ${p.stars}` : ""}</T>
            {p.price ? <T size={14.5} weight="bold" asis>{p.price}</T> : null}
            {p.area ? <T size={13.5} color={c.muted2} asis>{p.area}</T> : null}
          </View>
        </Row>
        {p.bio ? <T size={15} asis style={{ paddingHorizontal: 16, lineHeight: 22 }}>{p.bio}</T> : null}
        {photos.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            {photos.map((m, i) => (
              <Pressable key={m.path} accessibilityLabel="Photo" onPress={() => openPhoto(photos.map((x) => mediaUrl(x.path)), i)}>
                <Image source={{ uri: mediaUrl(m.path) }} style={{ width: photos.length === 1 ? 320 : 200, height: 240, borderRadius: rad.lg, backgroundColor: c.soft }} contentFit="cover" />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        {others.length ? (
          <View style={{ paddingHorizontal: 16, gap: 8 }}>
            {others.map((m) => m.kind === "video" && Platform.OS === "web" ? (
              <video key={m.path} src={mediaUrl(m.path)} controls playsInline preload="metadata" style={{ width: "100%", maxHeight: 320, borderRadius: 14, background: "#000" }} />
            ) : (
              <Pressable key={m.path} accessibilityRole="link" onPress={() => Linking.openURL(mediaUrl(m.path))} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 50, paddingHorizontal: 14, borderRadius: rad.md, backgroundColor: c.soft, opacity: pressed ? 0.7 : 1 })}>
                <Icon name={m.kind === "audio" ? "music" : "film"} size={17} color={c.ink} />
                <T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{m.label || (m.kind === "audio" ? "listen" : "watch")}</T>
                <Icon name="open" size={15} color={c.muted2} />
              </Pressable>
            ))}
          </View>
        ) : null}
        {/* where to see them next: the events they host as this page */}
        {(p.shows ?? []).length || p.mine ? (
          <View style={{ paddingHorizontal: 16, gap: 8 }}>
            <Row gap={8}>
              <T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>{p.kind === "band" || p.kind === "dj" ? "shows" : "events"}</T>
              {p.mine ? <T size={14} weight="bold" color={c.roseInk} onPress={() => router.push("/compose?kind=event&creator=1" as never)}>post one</T> : null}
            </Row>
            <ShowRows shows={p.shows ?? []} empty="nothing coming up" />
          </View>
        ) : null}
        <View style={{ marginHorizontal: 16, padding: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
          <CreatorCalendar days={p.days} weekdaysOpen={p.weekdays_open} onDay={onDay} busy={tapping} />
        </View>
        {(p.services ?? []).length ? (
          <View style={{ paddingHorizontal: 16, gap: 8 }}>
            <T size={13} weight="black" color={c.muted2}>book a time</T>
            {p.services.map((s) => (
              <Pressable key={s.id} accessibilityRole="button" onPress={() => (signedIn === false ? (rememberNext(`/c/${p.handle}`), router.push("/join" as never)) : router.push(`/service/${s.id}` as never))}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, opacity: pressed ? 0.85 : 1 })}>
                <View style={{ width: 52, height: 52, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
                  {s.photo ? <Image source={{ uri: mediaUrl(s.photo) }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <Icon name="clock" size={18} color={c.muted2} />}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15.5} weight="bold" asis lines={1}>{s.title}</T>
                  <T size={13} color={c.muted2}>{s.duration_min} min</T>
                </View>
                <T size={15} weight="black">{s.price_cents ? `$${(s.price_cents / 100).toFixed(s.price_cents % 100 ? 2 : 0)}` : "free"}</T>
              </Pressable>
            ))}
          </View>
        ) : null}
        {p.reviews.length ? (
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <T size={13} weight="black" color={c.muted2}>reviews</T>
            {p.reviews.slice(0, 8).map((r, i) => (
              <View key={i} style={{ gap: 2 }}>
                <T size={13} weight="bold" color={c.wheat} asis>{"★".repeat(r.stars)}<T size={13} color={c.muted2} asis>  {r.by}</T></T>
                {r.body ? <T size={14.5} asis style={{ lineHeight: 21 }}>{r.body}</T> : null}
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
      {!p.mine ? (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingBottom: insets.bottom + 14, paddingTop: 10, alignItems: "center" }} pointerEvents="box-none">
          <View style={{ width: "100%", maxWidth: 608 }}><Button label="request to book" onPress={() => open(null)} /></View>
        </View>
      ) : null}

      <Sheet open={!!ask} onClose={() => setAsk(null)} title={ask?.day ? nice(ask.day) : `book ${p.full_name.split(" ")[0]}`} footer={sent ? <Button label="done" onPress={() => setAsk(null)} /> : <Button label="send" icon="send" loading={busy} disabled={signedIn === false && (guest.name.trim().length < 2 || guest.contact.trim().length < 5)} onPress={send} />}>
        {ask && sent ? (
          <View style={{ gap: 8, paddingVertical: 8 }}>
            <T size={20} weight="display">sent.</T>
            <T size={15} color={c.muted2} asis>{p.full_name.split(" ")[0]} has your request{ask.day ? ` for ${nice(ask.day)}` : ""} and will reply at {guest.contact.trim()}.</T>
          </View>
        ) : ask ? (
          <View style={{ gap: 12 }}>
            {signedIn === false ? (
              <Row gap={10} style={{ flexWrap: "wrap" }}>
                <View style={{ flex: 1, minWidth: 140, gap: 5 }}>
                  <T size={12} weight="black" color={c.muted2}>your name</T>
                  <TextInput accessibilityLabel="Your name" value={guest.name} onChangeText={(t) => setGuest({ ...guest, name: t })} placeholder="maya, delta phi" placeholderTextColor={c.ph} maxLength={80} style={box} />
                </View>
                <View style={{ flex: 1, minWidth: 140, gap: 5 }}>
                  <T size={12} weight="black" color={c.muted2}>where to reply</T>
                  <TextInput accessibilityLabel="Where to reply" value={guest.contact} onChangeText={(t) => setGuest({ ...guest, contact: t })} placeholder="email or @insta" placeholderTextColor={c.ph} maxLength={120} autoCapitalize="none" style={box} />
                </View>
              </Row>
            ) : null}
            <Row gap={10} style={{ flexWrap: "wrap" }}>{field("event", "event_type", "spring formal")}{field("where", "location", "the armory")}</Row>
            <Row gap={10} style={{ flexWrap: "wrap" }}>{field("hours", "hours", "8pm to midnight")}{field("budget", "budget", "$250")}</Row>
            <View style={{ gap: 5 }}>
              <T size={12} weight="black" color={c.muted2}>message</T>
              <TextInput value={ask.note} onChangeText={(t) => setAsk({ ...ask, note: t })} multiline maxLength={500} placeholder={`hi ${p.full_name.split(" ")[0]}!`} placeholderTextColor={c.ph} style={{ ...box, height: 96, paddingTop: 12, textAlignVertical: "top" }} />
            </View>
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}
