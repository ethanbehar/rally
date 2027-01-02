import { alignOf } from "@/components/Cover";
import { BookingPage } from "@/components/BookingPage";
import { useBookingSlots } from "@/components/BookingSlots";
import { plays, shows } from "@/lib/bookKinds";
import {  CreatorActs, PageAsked, PagePosts } from "@/components/CreatorParts";
import { ByLine, FaceRow, onPage, PeopleHost } from "@/components/PageFaces";
import { vibeOf } from "@/lib/vibes";
// A creator's booking page: rallyu.app/@handle (the short link sends people here). It works signed out, so a DJ can
// put it in her Instagram bio in place of the dates graphic: photo, name, type, price range, where they work, a few
// media items, the calendar, reviews, and "request to book", which opens a normal chat with a card at the top.
import { rememberNext } from "@/lib/nextPage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { Button, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { shareUrl } from "@/lib/shareUrl";
import { friendlyError, supabase } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";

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
  const [ask, setAsk] = useState<{ day: string | null; event_type: string; location: string; hours: string; budget: string; note: string; crowd: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [guest, setGuest] = useState({ name: "", contact: "" });
  const [sent, setSent] = useState(false);
  const [tapping, setTapping] = useState<string | null>(null);

  const p = q.data;
  const open = (day: string | null) => { setSent(false); setAsk({ day, event_type: "", location: "", hours: "", budget: "", note: "", crowd: "" }); };
  const onDay = async (day: string, st: api.DayState) => {
    if (!p) return;
    if (p.can_edit) {
      setTapping(day);
      try { const next = await api.creatorSetDate(day, p.mine ? undefined : p.id); qc.setQueryData(["creator", handle], (old: api.CreatorPage | null | undefined) => (old ? { ...old, days: { ...old.days, [day]: next } } : old)); } catch (e) { toast(friendlyError(e)); }
      setTapping(null);
    } else if (st === "open") open(day);
    else if (st === "off") toast("message them for weekday dates");
  };
  const slots = useBookingSlots(p, { mine: !!p?.can_edit, owner: p?.id, busy: tapping, onDay, onService: (id) => (signedIn === false ? (rememberNext(`/c/${p?.handle}`), router.push("/join" as never)) : router.push(`/service/${id}` as never)) });
  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 40 }}><Loading /></View>;
  if (!p) return (
    <View style={{ flex: 1, backgroundColor: c.bg, padding: 24, paddingTop: insets.top + 60, gap: 10 }}>
      <T size={24} weight="display">nobody here by that name</T>
      <Button label="rally" kind="soft" onPress={() => router.replace("/" as never)} style={{ alignSelf: "flex-start" }} />
    </View>
  );
  // a stage or band name is never cut to its first word ("book DJ")
  const short = plays(p.kind) ? p.full_name : p.full_name.split(" ")[0];
  const send = async () => {
    if (!ask) return;
    // the crowd size rides in the message, so it reads the same in their chat and their tracker
    const { crowd, ...rest } = ask;
    const req = { ...rest, note: [crowd.trim() ? `people: ${crowd.trim()}` : "", ask.note.trim()].filter(Boolean).join("\n") };
    setBusy(true);
    try {
      if (signedIn === false) {
        // no rally account (a client who found the page from instagram): the request goes to their tracker, with how to reply
        await api.requestBookingGuest({ handle: p.handle, name: guest.name, contact: guest.contact, ...req });
        setSent(true);
      } else { const t = await api.requestBooking({ creator: p.id, ...req }); setAsk(null); router.push(`/chat/${t}` as never); }
    } catch (e) { toast(friendlyError(e)); }
    setBusy(false);
  };
  const box = { height: 46, borderRadius: rad.sm, backgroundColor: c.soft, paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink } as const;
  const field = (label: string, k: "event_type" | "location" | "hours" | "budget" | "crowd", ph: string) => (
    <View style={{ flex: 1, minWidth: 140, gap: 5 }}>
      <T size={12} weight="black" color={c.muted2}>{label}</T>
      <TextInput value={ask?.[k] ?? ""} onChangeText={(t) => ask && setAsk({ ...ask, [k]: t })} placeholder={ph} placeholderTextColor={c.ph} maxLength={k === "location" ? 80 : 40} style={box} />
    </View>
  );
  // one person is a line under the words; two or more are faces. a page with its own "meet the team" has said it already
  const who = (p.page?.sections ?? []).some((x) => x.kind === "team") ? [] : onPage(p.people);
  const look = vibeOf(p.page), act = shows(p.kind) ? "message" : "ask for a date";
  const share = async () => { const r = await shareUrl(`https://rallyu.app/@${p.handle}`, `@${p.handle}`); if (r === "copied") toast("link copied"); };
  const dot = (label: string, icon: IconName, go: () => void, over: boolean) => <Pressable accessibilityLabel={label} hitSlop={6} onPress={go} style={over ? { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(20,14,10,0.45)", alignItems: "center", justifyContent: "center" } : undefined}><Icon name={icon} size={over ? 17 : 19} color={over ? "#FFFDF6" : c.ink} /></Pressable>;
  const bar = (over: boolean) => (
    <Row gap={10} style={{ paddingHorizontal: over ? 14 : 16 }}>
      {router.canGoBack() ? dot("Back", "back", () => router.back(), over) : over ? <Pressable accessibilityRole="link" onPress={() => router.replace("/" as never)} style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: "rgba(20,14,10,0.45)", justifyContent: "center" }}><T size={16} weight="display" color="#FFFDF6">rally</T></Pressable> : <T size={18} weight="display" onPress={() => router.replace("/" as never)}>rally</T>}
      <View style={{ flex: 1 }} />
      {over ? null : dot("Share this page", "share", share, over)}
      {p.can_edit ? dot("Edit", "edit", () => router.push((p.mine ? "/creator" : `/creator?as=${p.id}`) as never), over) : null}
    </Row>);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView bounces={!look} {...(look ? ({ dataSet: { nobounce: "1" } } as object) : null)} contentContainerStyle={look ? { paddingBottom: insets.bottom + 40 } : { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, gap: 18, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        {look ? null : bar(false)}
        <PeopleHost kind="creator" id={p.id} name={p.full_name} people={p.people}>
        <BookingPage b={{ ...p, name: p.full_name, photo_path: p.avatar_path }} slots={slots}
          actions={<CreatorActs p={p} ask={{ label: act, onPress: () => open(null) }} align={look ? alignOf(look) : "left"} signedIn={signedIn} onShare={share} onJoin={() => { rememberNext(`/c/${p.handle}`); router.push("/join" as never); }} />}
          under={<><PageAsked p={p} /><PagePosts posts={p.posts ?? []} /></>} by={who.length === 1 ? <ByLine p={who[0]} /> : null} end={who.length > 1 ? <FaceRow people={who} word={p.kind === "band" ? "members" : "team"} /> : null} />
        </PeopleHost>
      </ScrollView>
      {/* a page with a look fills the window; its bar floats over the photo */}
      {look ? <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 14, left: 0, right: 0 }}>{bar(true)}</View> : null}

      <Sheet open={!!ask} onClose={() => setAsk(null)} title={ask?.day ? nice(ask.day) : shows(p.kind) ? `message ${short}` : `ask ${short} for a date`} footer={sent ? <Button label="done" onPress={() => setAsk(null)} /> : <Button label="send" icon="send" loading={busy} disabled={signedIn === false && (guest.name.trim().length < 2 || guest.contact.trim().length < 5)} onPress={send} />}>
        {ask && sent ? (
          <View style={{ gap: 8, paddingVertical: 8 }}>
            <T size={20} weight="display">sent.</T>
            <T size={15} color={c.muted2} asis>{short} has your request{ask.day ? ` for ${nice(ask.day)}` : ""} and will reply at {guest.contact.trim()}.</T>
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
            {plays(p.kind) ? <Row gap={10}>{field("how many people", "crowd", "about 200")}</Row> : null}
            <View style={{ gap: 5 }}>
              <T size={12} weight="black" color={c.muted2}>message</T>
              <TextInput value={ask.note} onChangeText={(t) => setAsk({ ...ask, note: t })} multiline maxLength={500} placeholder={`hi ${short}!`} placeholderTextColor={c.ph} style={{ ...box, height: 96, paddingTop: 12, textAlignVertical: "top" }} />
            </View>
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}
