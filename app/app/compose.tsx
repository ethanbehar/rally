import { DatePick } from "@/components/DatePick";
import { paymentsAvailable, useStripe } from "@/lib/pay";
import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Platform, Pressable, ScrollView, Switch, TextInput, View } from "react-native";
import { MapView, Marker } from "@/components/Map";
import { DragNumber, StopSlider, useDragDown, useSlidePick } from "@/components/gestures";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { PinSelector } from "@/components/PinSelector";
import { Avatar, BOUNCE, Button, Field, IconButton, Row, Segmented, Sheet, T, useToast, Logo } from "@/components/ui";
import { useMe, useMyOrgs } from "@/hooks/data";
import * as api from "@/lib/api";
import { currentSpot } from "@/lib/location";
import { DEFAULT_MINUTES, PLACEHOLDER, RIDE_WORDS, type PinKind } from "@/lib/pins";
import { registerForPush } from "@/lib/push";
import { spotFor } from "@/lib/places";
import { RichBar } from "@/components/Rich";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { friendlyError, publicUrl, uploadImage, uploadVideo } from "@/lib/supabase";
import { Clip } from "@/components/Clip";
import { FlyerMaker } from "@/components/FlyerMaker";
import { dollars } from "@/lib/taskFlow";
import { fonts, heroGradient, useColors } from "@/lib/theme";
import { LinearGradient } from "expo-linear-gradient";

type Kind = "task" | "event" | "pin";

export default function Compose() {
  const c = useColors();
  const params = useLocalSearchParams<{ kind?: Kind }>();
  const drag = useDragDown(() => (router.canGoBack() ? router.back() : router.replace("/")));
  const [kind, setKind] = useState<Kind>(params.kind ?? "task");
  const TABS: [Kind, string, "dollar" | "star" | "pin"][] = [["task", "task", "dollar"], ["event", "event", "star"], ["pin", "pin", "pin"]];
  const slide = useSlidePick(TABS.length, TABS.findIndex((t) => t[0] === kind), (i) => { const k = TABS[i]?.[0]; if (k) setKind(k); });
  const [rowW, setRowW] = useState(0);
  const inTabs = useRef(false);
  // a sheet riding over the gradient, with the three kinds as icon tabs (as in the prototype)
  return (
    <View style={[{ flex: 1, backgroundColor: "rgba(40,20,10,0.16)" }, Platform.OS === "web" ? ({ backdropFilter: "blur(3px)", WebkitBackdropFilter: "blur(3px)" } as object) : null, Platform.OS === "web" ? ({ animationName: "rl-fabopen", animationDuration: "0.5s", animationTimingFunction: "cubic-bezier(0.32,0.72,0,1)", animationFillMode: "both" } as object) : null]}>
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        {/* the page you came from shows through above the sheet; tapping there closes it */}
        <Pressable accessibilityLabel="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={{ height: 84 }} />
        <Animated.View style={{ flex: 1, marginHorizontal: 10, marginBottom: -60, paddingBottom: 60, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: c.bg, overflow: "hidden", shadowColor: "#28140a", shadowOpacity: 0.28, shadowRadius: 50, shadowOffset: { width: 0, height: 20 }, transform: [{ translateY: drag.y }, { translateX: drag.x }] }}>
          <View {...drag.head(() => inTabs.current)} {...({ onTouchStartCapture: () => { inTabs.current = false; } } as object)}>
          <View style={{ height: 24, justifyContent: "center" }}><View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, marginTop: 4 }} /></View>
          <Row style={{ paddingHorizontal: 14, paddingTop: 2, paddingBottom: 10 }}>
            <View style={{ flex: 1, padding: 4, borderRadius: 14, backgroundColor: c.soft }}>
            <View {...slide.row} onLayout={(e) => { slide.row.onLayout(e); setRowW(e.nativeEvent.layout.width); }} onTouchStart={(e) => { inTabs.current = true; slide.row.onTouchStart(e); }} style={{ flexDirection: "row" }}>
              {rowW ? <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: rowW / TABS.length, borderRadius: 11, backgroundColor: c.card, shadowColor: "#4E4440", shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, transform: [{ translateX: Animated.multiply(slide.pos, rowW / TABS.length) }] }} /> : null}
              {TABS.map(([k, label, icon]) => {
                const on = kind === k;
                return (
                  <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setKind(k)} style={{ flex: 1, height: 50, borderRadius: 11, alignItems: "center", justifyContent: "center", gap: 2 }}>
                    <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.pink : "transparent" }}><Icon name={icon} size={15} color={on ? c.pinkInk : c.muted2} /></View>
                    <T size={12} weight={on ? "bold" : "semi"} color={on ? c.ink : c.muted2}>{label}</T>
                  </Pressable>
                );
              })}
            </View>
            </View>
            <IconButton name="close" label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} bg={c.soft} />
          </Row>
          </View>
          <View style={{ flex: 1 }} {...drag.body}><ScrollView onScroll={drag.onScroll} scrollEventThrottle={16} scrollEnabled={!drag.locked} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 14, gap: 12, paddingBottom: 80, ...BOUNCE }}>
            {kind === "task" ? <TaskForm /> : kind === "event" ? <EventForm /> : <PinForm />}
          </ScrollView></View>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

// ---------- the bar under every form: drafts, post, schedule ----------
type Draft = { id: string; kind: Kind; title: string; body: string; at: number };
const DRAFTS = "rally.drafts";
function PostBar({ kind, label, disabled, busy, onPost, text, onRestore, onSchedule, scheduled }: { kind: Kind; label: string; disabled: boolean; busy: boolean; onPost: () => void; text: { title: string; body: string }; onRestore: (d: Draft) => void; onSchedule?: () => void; scheduled?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => { AsyncStorage.getItem(DRAFTS).then((v) => { try { setDrafts(v ? JSON.parse(v) : []); } catch { /* a bad save is dropped */ } }).catch(() => {}); }, []);
  const keep = (next: Draft[]) => { setDrafts(next); AsyncStorage.setItem(DRAFTS, JSON.stringify(next)).catch(() => {}); };
  const has = !!(text.title.trim() || text.body.trim());
  const side = { width: 50, height: 50, borderRadius: 14, alignItems: "center", justifyContent: "center" } as const;
  return (
    <>
      <Row gap={8}>
        <Pressable accessibilityLabel={`Drafts${drafts.length ? `, ${drafts.length} saved` : ""}`} onPress={() => setOpen(true)} style={({ pressed }) => [side, { backgroundColor: c.soft, opacity: pressed ? 0.7 : 1 }]}>
          <Icon name="folder" size={19} color={c.ink} />
          {drafts.length ? <View style={{ position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: c.rose, borderWidth: 2, borderColor: c.bg, alignItems: "center", justifyContent: "center" }}><T size={10} weight="black" color="#fffdf6" style={{ lineHeight: 12 }}>{drafts.length}</T></View> : null}
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy || disabled} onPress={onPost} style={({ pressed }) => ({ flex: 1, height: 50, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: disabled ? c.soft : c.ink, opacity: pressed || busy ? 0.9 : 1 })}>
          <T size={15} weight="bold" color={disabled ? c.faint : c.bg}>{busy ? "posting…" : label}</T>
        </Pressable>
        {onSchedule ? (
          <Pressable accessibilityLabel={kind === "event" ? "Post it later" : "Pick a time"} accessibilityState={{ selected: !!scheduled }} onPress={onSchedule} style={({ pressed }) => [side, { backgroundColor: scheduled ? c.ink : c.soft, opacity: pressed ? 0.7 : 1 }]}>
            <Icon name="clock" size={19} color={scheduled ? c.bg : c.ink} />
          </Pressable>
        ) : null}
      </Row>
      <Sheet open={open} onClose={() => setOpen(false)} title="drafts" sub="saved on this phone until you post or delete them">
        {has ? <Button kind="soft" icon="plus" label="save what i've written as a draft" onPress={() => { keep([{ id: String(Date.now()), kind, title: text.title.trim(), body: text.body.trim(), at: Date.now() }, ...drafts].slice(0, 12)); toast("saved to drafts"); }} /> : null}
        {!drafts.length ? <T size={13.5} color={c.muted2} center style={{ paddingVertical: 18 }}>no drafts yet</T> : drafts.map((d) => (
          <Row key={d.id} gap={10} style={{ padding: 12, borderRadius: 14, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
            <Pressable style={{ flex: 1 }} onPress={() => { if (d.kind !== kind) { toast(`that one is a ${d.kind} · switch to ${d.kind} to pick it up`); return; } onRestore(d); keep(drafts.filter((x) => x.id !== d.id)); setOpen(false); }}>
              <T size={14.5} weight="bold" asis lines={1}>{d.title || d.body}</T>
              <T size={12} color={c.muted2}>{d.kind} · {new Date(d.at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}</T>
            </Pressable>
            <Pressable accessibilityLabel="Delete draft" hitSlop={10} onPress={() => keep(drafts.filter((x) => x.id !== d.id))}><Icon name="trash" size={17} color={c.muted2} /></Pressable>
          </Row>
        ))}
      </Sheet>
    </>
  );
}

// ---------- task ----------
function TaskForm() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [ongoing, setOngoing] = useState(false);
  const [tk, setTk] = useState<"service" | "pickup">("service");
  const [pay, setPay] = useState(1500);
  const [where, setWhere] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [mins, setMins] = useState(30);
  const [due, setDue] = useState<Date | null>(null);   // null means "now"
  const me = useMe();
  // what you typed is kept as a draft until you post it or clear it
  const [restored, setRestored] = useState(false);
  const loaded = useRef(false);
  useEffect(() => {
    AsyncStorage.getItem("rally.draft.task").then((v) => {
      const d = v ? JSON.parse(v) : null;
      if (d?.title || d?.details) { setTitle(d.title ?? ""); setDetails(d.details ?? ""); if (d.pay) setPay(d.pay); if (d.mins) setMins(d.mins); setRestored(true); }
    }).catch(() => {}).finally(() => { loaded.current = true; });
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    if (title.trim() || details.trim()) AsyncStorage.setItem("rally.draft.task", JSON.stringify({ title, details, pay, mins })).catch(() => {});
    else AsyncStorage.removeItem("rally.draft.task").catch(() => {});
  }, [title, details, pay, mins]);
  const clearDraft = () => { setTitle(""); setDetails(""); setRestored(false); AsyncStorage.removeItem("rally.draft.task").catch(() => {}); };
  const [busy, setBusy] = useState(false);

  const post = async () => {
    if (RIDE_WORDS.test(title + " " + details)) { toast("ride posts aren't allowed on rally"); return; }
    if (!paymentsAvailable) { toast("paid tasks aren't switched on yet"); return; }
    setBusy(true);
    let created: api.Task | null = null;
    try {
      const here = await Promise.race([currentSpot().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
      created = await api.postTask({ title: title.trim(), details: ((ongoing ? "==ongoing · could become a regular thing==\n" : "") + details.trim()) || undefined, kind: tk, pay_cents: pay, est_minutes: mins, lat: here?.lat, lng: here?.lng, due_at: due ? due.toISOString() : undefined, ...(spotFor(tk === "service" ? where : from) ?? {}), location_name: tk === "service" ? where : undefined, from_name: tk === "pickup" ? from : undefined, to_name: tk === "pickup" ? to : undefined });
      // hold the money on the poster's card now; it's charged only when they confirm
      const hold = await api.holdTaskPayment(created.id);
      const init = await initPaymentSheet({ merchantDisplayName: "Rally", paymentIntentClientSecret: hold.client_secret, customerId: hold.customer, customerEphemeralKeySecret: hold.ephemeral_key, applePay: { merchantCountryCode: "US" }, returnURL: "rally://stripe", ...({ customerSessionClientSecret: hold.customer_session } as object) });
      if (init.error) { await api.cancelTask(created.id).catch(() => {}); toast(init.error.message); return; }
      const res = await presentPaymentSheet();
      if (res.error) { await api.cancelTask(created.id).catch(() => {}); toast(res.error.code === "Canceled" ? "not posted" : res.error.message); return; }
      AsyncStorage.removeItem("rally.draft.task").catch(() => {});
      registerForPush().catch(() => {});
      for (const k of ["activeTasks", "feed", "myWeek", "balance", "ledger"]) qc.invalidateQueries({ queryKey: [k] });
      toast(`posted · ${dollars(pay)} is held until it's done`);
      router.replace(`/task/${created.id}`);
    } catch (e) {
      if (created) await api.cancelTask(created.id).catch(() => {});
      toast(friendlyError(e));
    } finally { setBusy(false); }
  };

  const line = <View style={{ height: 1, marginHorizontal: 16, backgroundColor: c.div }} />;
  const input = { flex: 1, minHeight: 52, fontSize: 16, fontFamily: fonts.body, color: c.ink } as const;
  return (
    <>
      <T size={13} weight="bold" color={c.ink} onPress={() => router.push("/services")} style={{ marginTop: -4 }}>offering a service instead? set up bookings  ›</T>
      <Row gap={8} style={{ height: 40, paddingHorizontal: 6, paddingRight: 12, alignSelf: "flex-start", borderRadius: 12, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
        <Avatar name={me.data?.full_name ?? ""} path={me.data?.avatar_path} size={28} />
        <T size={13} color={c.muted2}>posting as <T size={13} weight="bold" asis>{me.data?.full_name ?? "you"}</T></T>
      </Row>
      {restored ? <Row gap={8} style={{ height: 36, paddingHorizontal: 12, borderRadius: 12, backgroundColor: c.soft }}><T size={13} weight="bold" style={{ flex: 1 }}>picked up your draft</T><Pressable accessibilityLabel="Delete draft" hitSlop={8} onPress={clearDraft}><T size={13} weight="bold" color={c.roseInk}>start fresh</T></Pressable></Row> : null}
      <View style={{ borderRadius: 14, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
        <Row style={{ backgroundColor: c.warm, borderTopLeftRadius: 13, borderTopRightRadius: 13, paddingRight: 16 }}>
          <TextInput value={title} onChangeText={setTitle} placeholder="what do you need done?" placeholderTextColor={c.ph} maxLength={80} style={{ flex: 1, minHeight: 58, paddingHorizontal: 16, fontSize: 18, fontFamily: fonts.bodySemi, color: c.ink }} />
          {title.trim().length < 3 ? <T size={16} weight="bold" color={c.roseInk}>*</T> : null}
        </Row>
        <TextInput value={details} onChangeText={setDetails} placeholder="add details · what to bring, anything tricky" placeholderTextColor={c.ph} multiline maxLength={1000} style={{ minHeight: 84, padding: 16, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
        <RichBar value={details} onChange={setDetails} />
        <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 12, paddingBottom: 12 }}>
          {([[false, "just once"], [true, "ongoing"]] as const).map(([v, label]) => <Pressable key={label} accessibilityState={{ selected: ongoing === v }} onPress={() => setOngoing(v)} style={{ height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: "center", backgroundColor: ongoing === v ? c.ink : "transparent", borderWidth: 1, borderColor: ongoing === v ? c.ink : c.line }}><T size={12.5} weight="bold" color={ongoing === v ? c.bg : c.ink}>{label}</T></Pressable>)}
        </View>
        {line}
        <Row gap={8} style={{ paddingHorizontal: 16, height: 56 }}>
          <T size={15} weight="semi" style={{ flex: 1 }}>when</T>
          {([[true, "now"], [false, due ? due.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase() + " · " + due.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase() : "pick a time"]] as const).map(([isNow, label]) => { const on = isNow ? !due : !!due; return (
            <Pressable key={String(isNow)} accessibilityState={{ selected: on }} onPress={() => setDue(isNow ? null : due ?? new Date(Math.ceil((Date.now() + 36e5) / 18e5) * 18e5))} style={{ height: 36, paddingHorizontal: 13, borderRadius: 10, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", justifyContent: "center" }}><T size={13.5} weight="bold" color={on ? c.bg : c.ink}>{label}</T></Pressable>); })}
        </Row>
        {due ? <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}><DatePick value={due} onChange={setDue} onClose={() => {}} /></View> : null}
        {line}
        <Row gap={8} style={{ paddingHorizontal: 16, height: 56 }}>
          <T size={15} weight="semi" style={{ flex: 1 }}>what kind</T>
          {([["service", "help"], ["pickup", "pick up & drop off"]] as const).map(([k, label]) => (
            <Pressable key={k} onPress={() => setTk(k)} style={{ height: 34, paddingHorizontal: 12, borderRadius: 10, justifyContent: "center", backgroundColor: tk === k ? c.ink : "transparent", borderWidth: 1, borderColor: tk === k ? c.ink : c.line }}><T size={13} weight="bold" color={tk === k ? c.bg : c.ink}>{label}</T></Pressable>
          ))}
        </Row>
        {line}
        {tk === "pickup" ? (
          <>
            <Row gap={10} style={{ paddingHorizontal: 16 }}><Icon name="pin" size={17} color={c.muted2} /><TextInput value={from} onChangeText={setFrom} placeholder="from · e.g. mail center" placeholderTextColor={c.ph} style={input} /></Row>
            {line}
            <Row gap={10} style={{ paddingHorizontal: 16 }}><Icon name="pin" size={17} color={c.muted2} /><TextInput value={to} onChangeText={setTo} placeholder="to · e.g. BARH" placeholderTextColor={c.ph} style={input} /></Row>
          </>
        ) : (
          <Row gap={10} style={{ paddingHorizontal: 16 }}><Icon name="pin" size={17} color={c.muted2} /><TextInput value={where} onChangeText={setWhere} placeholder="where? · e.g. union 121, dcc 308" placeholderTextColor={c.ph} style={input} /></Row>
        )}
        {line}
        <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 12 }}>
          <T size={15} weight="semi">how long</T>
          <StopSlider stops={[["15", "15m"], ["30", "30m"], ["60", "1h"], ["120", "2h"]] as const} value={String(mins) as "15" | "30" | "60" | "120"} onChange={(k) => setMins(Number(k))} />
        </View>
        {line}
        <Row style={{ paddingHorizontal: 16, height: 76 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <T size={15} weight="semi">you pay</T>
            <T size={11.5} color={c.muted2}>slide the amount · held until it's done</T>
          </View>
          <DragNumber value={pay} step={100} min={500} max={50000} onChange={setPay}><T size={30} weight="display" color={c.money} style={{ marginRight: 12 }}>{dollars(pay)}</T></DragNumber>
          <View style={{ gap: 4 }}>
            <Pressable accessibilityLabel="More" onPress={() => setPay(Math.min(50000, pay + 500))} style={{ width: 28, height: 22, borderRadius: 7, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={12} color={c.ink} stroke={2.6} /></View></Pressable>
            <Pressable accessibilityLabel="Less" onPress={() => setPay(Math.max(500, pay - 500))} style={{ width: 28, height: 22, borderRadius: 7, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={12} color={c.ink} stroke={2.6} /></View></Pressable>
          </View>
        </Row>
      </View>
      <T size={12} color={c.muted2}>cancel anytime before someone claims it</T>
      <PostBar kind="task" busy={busy} disabled={title.trim().length < 3} label={title.trim().length < 3 ? "post" : `post · ${dollars(pay)}`} onPost={post}
        text={{ title, body: details }} onRestore={(d) => { setTitle(d.title); setDetails(d.body); }}
        scheduled={!!due} onSchedule={() => setDue(due ? null : new Date(Math.ceil((Date.now() + 36e5) / 18e5) * 18e5))} />
    </>
  );
}

// ---------- event ----------
function EventForm() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const orgs = useMyOrgs();
  const me = useMe();
  const officerOrgs = ((orgs.data ?? []) as any[]).filter((m) => m.role !== "member").map((m) => m.org);
  const [host, setHost] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [where, setWhere] = useState("");
  const [start, setStart] = useState(() => { const d = new Date(); d.setHours(d.getHours() + 2, 0, 0, 0); return d; });
  const [cover, setCover] = useState<string | null>(null);
  const [coverIsFlyer, setCoverIsFlyer] = useState(false);
  const [flyOpen, setFlyOpen] = useState(false);
  const [clip, setClip] = useState<{ uri: string; mime?: string | null } | null>(null);
  // more than one date turns the post into a series (a season of trips, a run of shows): each date gets its own name and sign-ups
  const [extra, setExtra] = useState<{ title: string; note: string; at: Date }[]>([]);
  const [firstName, setFirstName] = useState("");
  const [datesOpen, setDatesOpen] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [cap, setCap] = useState("");
  const [free, setFree] = useState("");
  const [signups, setSignups] = useState(false);
  const [later, setLater] = useState(false);
  const [goLive, setGoLive] = useState(() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; });
  const [sees, setSees] = useState<"invite" | "org" | "campus">("campus");
  const [busy, setBusy] = useState(false);
  const [showPicker, setShowPicker] = useState(Platform.OS !== "android");

  const post = async () => {
    setBusy(true);
    try {
      const cover_path = cover ? await uploadImage("media", cover, "events") : null;
      const video_path = clip ? await uploadVideo(clip.uri, "events", clip.mime) : null;
      const e = await api.createEvent({ ...(video_path ? { video_path } : {}), title: title.trim(), description: desc.trim() || null, starts_at: start.toISOString(), location_name: where.trim() || null, cover_path, capacity: cap ? Number(cap) : null, free_note: free.trim() || null, org_id: host, signup_required: signups, ...(later ? ({ publish_at: goLive.toISOString() } as object) : {}), ...({ visibility: sees === "org" && !host ? "campus" : sees } as object) });
      const more = extra.filter((x) => x.title.trim());
      if (more.length) await api.setEventDates((e as any).id, [{ starts_at: start.toISOString(), title: firstName.trim() || title.trim(), cover_path }, ...more.map((x) => ({ starts_at: x.at.toISOString(), title: x.title.trim(), note: x.note.trim() || null }))]);
      qc.invalidateQueries({ queryKey: ["feed"] });
      toast(later ? `scheduled · goes up ${goLive.toLocaleString("en", { weekday: "short", hour: "numeric", minute: "2-digit" }).toLowerCase()}` : "your event is up");
      router.replace(`/event/${(e as any).id}`);
    } catch (er) { toast(friendlyError(er)); } finally { setBusy(false); }
  };

  const hostOrg = officerOrgs.find((o: any) => o.id === host) ?? null;
  const dayLabel = (d: Date) => d.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();
  const firstNameOf = (n?: string | null) => (n ?? "").trim().toLowerCase();
  // one picker for a picture or a clip: a video becomes the event's video, anything else its cover
  const pickCover = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], quality: 0.85 });
    if (r.canceled) return;
    const a = r.assets[0];
    if (a.type === "video") { if ((a.duration ?? 0) > 61_000) { toast("keep the video under a minute"); return; } setClip({ uri: a.uri, mime: a.mimeType }); } else { setCover(a.uri); setCoverIsFlyer(false); }
  };
  const line = <View style={{ height: 1, marginHorizontal: 16, backgroundColor: c.div }} />;
  const rowInput = { flex: 1, minWidth: 0, minHeight: 52, fontSize: 16, fontFamily: fonts.body, color: c.ink } as const;
  return (
    <>
      {officerOrgs.length ? (
        <View style={{ gap: 6 }}>
          <T size={13} weight="bold" color={c.muted2}>posting as</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {[{ id: null, name: me.data?.full_name ?? "you", logo_path: me.data?.avatar_path }, ...officerOrgs].map((o: any) => (
              <Pressable key={o.id ?? "me"} onPress={() => setHost(o.id)} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingRight: 12, padding: 4, borderRadius: 12, borderWidth: 1, borderColor: host === o.id ? c.ink : c.line, backgroundColor: host === o.id ? c.soft : c.card }}>
                <Avatar name={o.name} path={o.logo_path} size={28} square={!!o.id} /><T size={13} weight="bold" asis>{o.name}</T>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      <Sheet open={datesOpen} onClose={() => { setDatesOpen(false); setEditing(null); }} title="dates in this post" sub="each date gets its own name and its own sign-ups">
        <View style={{ gap: 8 }}>
          <View style={{ padding: 10, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 6 }}>
            <T size={12.5} weight="bold" color={c.roseInk}>{start.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()} · first date</T>
            <Field value={firstName} onChangeText={setFirstName} placeholder={`name it · e.g. killington (or leave as "${title.trim() || "the event name"}")`} />
          </View>
          {extra.map((x, i) => (
            <View key={i} style={{ padding: 10, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 6 }}>
              <Row>
                <Pressable onPress={() => setEditing(editing === i ? null : i)} style={{ flex: 1 }}><T size={12.5} weight="bold" color={c.roseInk}>{x.at.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()} · {x.at.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase()} · change</T></Pressable>
                <Pressable accessibilityLabel="Remove this date" hitSlop={8} onPress={() => { setExtra(extra.filter((_, k) => k !== i)); setEditing(null); }}><Icon name="close" size={14} color={c.muted2} /></Pressable>
              </Row>
              <Field value={x.title} onChangeText={(v) => setExtra(extra.map((y, k) => (k === i ? { ...y, title: v } : y)))} placeholder="name · e.g. jiminy peak" />
              <Field value={x.note} onChangeText={(v) => setExtra(extra.map((y, k) => (k === i ? { ...y, note: v } : y)))} placeholder="note · optional, e.g. beginner night" />
              {editing === i ? <DatePick value={x.at} onChange={(d) => setExtra(extra.map((y, k) => (k === i ? { ...y, at: d } : y)))} onClose={() => setEditing(null)} /> : null}
            </View>
          ))}
          {extra.length < 30 ? <Button kind="soft" icon="plus" label="add a date" onPress={() => { const last = extra.length ? extra[extra.length - 1].at : start; setExtra([...extra, { title: "", note: "", at: new Date(last.getTime() + 7 * 86400e3) }]); setEditing(extra.length); }} /> : null}
          <Button label="done" onPress={() => { setDatesOpen(false); setEditing(null); }} />
        </View>
      </Sheet>
      {cover ? (
        <View style={{ borderRadius: 14, borderWidth: 1, borderColor: c.line, overflow: "hidden", backgroundColor: c.card }}>
          <Image source={{ uri: cover }} style={{ width: "100%", aspectRatio: coverIsFlyer ? 0.8 : 1.6 }} contentFit="cover" />
          <Row gap={0} style={{ borderTopWidth: 1, borderTopColor: c.div }}>
            {coverIsFlyer ? <Pressable onPress={() => setFlyOpen(true)} style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center" }}><T size={13.5} weight="bold">edit flyer</T></Pressable> : null}
            <Pressable onPress={pickCover} style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center", borderLeftWidth: coverIsFlyer ? 1 : 0, borderLeftColor: c.div }}><T size={13.5} weight="bold">change picture</T></Pressable>
            <Pressable onPress={() => { setCover(null); setCoverIsFlyer(false); }} style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center", borderLeftWidth: 1, borderLeftColor: c.div }}><T size={13.5} weight="bold" color={c.muted2}>remove</T></Pressable>
          </Row>
        </View>
      ) : (
        <View style={{ borderRadius: 14, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
          <Pressable onPress={() => setFlyOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingHorizontal: 14, backgroundColor: pressed ? c.press : "transparent" })}>
            <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: c.pink }}><Icon name="star" size={16} color={c.pinkInk} /></View>
            <View style={{ flex: 1 }}><T size={15} weight="bold">create a flyer</T><T size={12.5} color={c.muted2}>made from your event's info · pick a look</T></View>
            <Icon name="chevron" size={15} color={c.muted2} />
          </Pressable>
          <View style={{ height: 1, marginLeft: 60, backgroundColor: c.div }} />
          <Pressable onPress={pickCover} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingHorizontal: 14, backgroundColor: pressed ? c.press : "transparent" })}>
            <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}><Icon name="camera" size={16} color={c.ink} /></View>
            <View style={{ flex: 1 }}><T size={15} weight="bold">add an image or video</T><T size={12.5} color={c.muted2}>a photo, a flyer you already have, or a clip</T></View>
            <Icon name="chevron" size={15} color={c.muted2} />
          </Pressable>
        </View>
      )}
      <FlyerMaker open={flyOpen} onClose={() => setFlyOpen(false)} org={hostOrg ? { name: hostOrg.name, category: hostOrg.category ?? hostOrg.kind, logo: hostOrg.logo_path ? publicUrl("media", hostOrg.logo_path) : null } : null}
        ctx={{ title: title.trim(), when: start.toLocaleString("en", { weekday: "short", hour: "numeric", minute: start.getMinutes() ? "2-digit" : undefined }).toLowerCase().replace(",", ""), place: where.trim(), free: free.trim(), host: firstNameOf(me.data?.full_name), details: desc,
          dates: extra.filter((x) => x.title.trim()).length ? [{ d: dayLabel(start), t: firstName.trim() || title.trim() }, ...extra.filter((x) => x.title.trim()).map((x) => ({ d: dayLabel(x.at), t: x.title.trim() }))] : [] }}
        onTitle={(t) => { if (!title.trim()) setTitle(t); }} onUse={(url) => { setCover(url); setCoverIsFlyer(true); }} />
      {clip ? (
        <View style={{ gap: 6 }}>
          <Clip uri={clip.uri} />
          <Pressable onPress={() => setClip(null)}><T size={13} weight="bold" color={c.muted2}>remove video</T></Pressable>
        </View>
      ) : null}
      {/* one card, rows split by hairlines, the way the prototype's composer reads */}
      <View style={{ borderRadius: 14, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
        <Row style={{ backgroundColor: c.warm, borderTopLeftRadius: 13, borderTopRightRadius: 13, paddingRight: 16 }}>
          <TextInput value={title} onChangeText={setTitle} placeholder="what's happening?" placeholderTextColor={c.ph} maxLength={80} style={{ flex: 1, minHeight: 58, paddingHorizontal: 16, fontSize: 18, fontFamily: fonts.bodySemi, color: c.ink }} />
          {title.trim().length < 2 ? <T size={16} weight="bold" color={c.roseInk}>*</T> : null}
        </Row>
        <TextInput value={desc} onChangeText={setDesc} placeholder="add details · what to expect, who it's for" placeholderTextColor={c.ph} multiline maxLength={2000} style={{ minHeight: 84, padding: 16, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
        <RichBar value={desc} onChange={setDesc} />
        {line}
        <Row gap={8} style={{ paddingHorizontal: 16, minHeight: 64 }}>
          <T size={15} weight="semi" style={{ flex: 1 }}>when</T>
          <Pressable onPress={() => setStart(new Date())} style={{ height: 44, paddingHorizontal: 26, borderRadius: 12, justifyContent: "center", backgroundColor: Math.abs(start.getTime() - Date.now()) < 5 * 60000 ? c.ink : c.soft }}><T size={14} weight="bold" color={Math.abs(start.getTime() - Date.now()) < 5 * 60000 ? c.bg : c.ink}>now</T></Pressable>
          <Pressable accessibilityLabel="Pick a date and time" onPress={() => setShowPicker(!showPicker)} style={{ width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center", backgroundColor: showPicker ? c.soft : "transparent" }}><Icon name="cal" size={18} color={c.ink} /></Pressable>
        </Row>
        {showPicker || !(Math.abs(start.getTime() - Date.now()) < 5 * 60000) ? <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}><DatePick value={start} onChange={setStart} onClose={() => setShowPicker(false)} /></View> : null}
        {line}
        <Pressable onPress={() => setDatesOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 16, backgroundColor: pressed ? c.press : "transparent" })}>
          <Icon name="cal" size={17} color={c.muted2} />
          <T size={15} color={extra.length ? c.ink : c.muted2} style={{ flex: 1 }}>{extra.length ? `${extra.length + 1} dates in this post` : "more dates · for trips, shows, a series"}</T>
          <Icon name="chevron" size={14} color={c.muted2} />
        </Pressable>
        {line}
        <Row gap={10} style={{ paddingHorizontal: 16 }}><Icon name="pin" size={17} color={c.muted2} /><TextInput value={where} onChangeText={setWhere} placeholder="where? · e.g. union 121, dcc 308" placeholderTextColor={c.ph} style={rowInput} /></Row>
        {line}
        <Row gap={10} style={{ paddingHorizontal: 16 }}>
          <Icon name="people" size={17} color={c.muted2} /><TextInput value={cap} onChangeText={(v) => setCap(v.replace(/\D/g, ""))} placeholder="spots · optional" placeholderTextColor={c.ph} keyboardType="number-pad" style={rowInput} />
          <View style={{ width: 1, height: 24, backgroundColor: c.div }} />
          <TextInput value={free} onChangeText={setFree} placeholder="free food? · optional" placeholderTextColor={c.ph} style={rowInput} />
        </Row>
        {line}
        <Row gap={10} style={{ paddingHorizontal: 16, minHeight: 54 }}>
          <Icon name="check" size={16} color={c.muted2} /><T size={15} weight="semi" style={{ flex: 1 }}>take sign-ups</T>
          <Switch accessibilityLabel="Take sign-ups" value={signups} onValueChange={setSignups} trackColor={{ true: c.rose, false: c.grey1 }} />
        </Row>
        {line}
        <Row gap={10} style={{ paddingHorizontal: 16, minHeight: 54 }}>
          <Icon name="clock" size={16} color={c.muted2} /><T size={15} weight="semi" style={{ flex: 1 }}>post it later</T>
          <Switch accessibilityLabel="Post it later" value={later} onValueChange={setLater} trackColor={{ true: c.rose, false: c.grey1 }} />
        </Row>
        {later ? <View style={{ gap: 6, paddingHorizontal: 16, paddingBottom: 12 }}><T size={12.5} color={c.muted2}>only you and your officers see it until then</T><DatePick value={goLive} onChange={setGoLive} onClose={() => {}} /></View> : null}
        {line}
        <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 14 }}>
          <T size={15} weight="semi">who sees it</T>
          <StopSlider stops={[["invite", "invite only"], ["org", "members"], ["campus", "campus"]] as const} value={sees} onChange={(k) => { if (k === "org" && !host) { toast("post as an org to limit it to members"); return; } setSees(k); }} />
        </View>
      </View>
      <PostBar kind="event" busy={busy} disabled={title.trim().length < 2} label={later ? "schedule event" : "post"} onPost={post}
        text={{ title, body: desc }} onRestore={(d) => { setTitle(d.title); setDesc(d.body); }}
        scheduled={later} onSchedule={() => setLater(!later)} />
    </>
  );
}

// ---------- pin ----------
function PinForm() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [stop, setStop] = useState<"food" | "hang" | "need" | "alert" | "lf">("food");
  const [lf, setLf] = useState<"lost" | "found">("lost");
  const [body, setBody] = useState("");
  const [place, setPlace] = useState("");
  const [mins, setMins] = useState<number | null>(60);
  const [photo, setPhoto] = useState<string | null>(null);
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const pk: PinKind = stop === "lf" ? lf : stop;

  useEffect(() => { currentSpot().then(setSpot); }, []);
  useEffect(() => { setMins(DEFAULT_MINUTES[pk]); }, [pk]);

  const post = async () => {
    if (!spot) { toast("turn on location to drop a pin"); return; }
    if (RIDE_WORDS.test(body)) { toast("ride posts aren't allowed on rally"); return; }
    setBusy(true);
    try {
      const path = photo ? await uploadImage("media", photo, "pins") : null;
      await api.dropPin(pk, body.trim(), spot.lat, spot.lng, place.trim() || undefined, mins, path);
      qc.invalidateQueries({ queryKey: ["pins"] });
      toast(mins ? `posted · up for ${mins < 60 ? mins + " min" : mins / 60 + (mins === 60 ? " hour" : " hours")}` : "posted · stays up until it's resolved");
      router.back();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <>
      <View style={{ height: 150, borderRadius: 16, overflow: "hidden", backgroundColor: c.map }}>
        {spot ? (
          <MapView {...({ dark: true } as object)} style={{ flex: 1 }} scrollEnabled={false} zoomEnabled={false} region={{ latitude: spot.lat, longitude: spot.lng, latitudeDelta: 0.004, longitudeDelta: 0.004 }}>
            <Marker coordinate={{ latitude: spot.lat, longitude: spot.lng }} />
          </MapView>
        ) : <T size={13} color="#fffdf6" center style={{ marginTop: 64 }}>finding you…</T>}
        {spot ? <View pointerEvents="none" style={{ position: "absolute", left: 10, bottom: 10, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: "rgba(255,253,246,0.92)", flexDirection: "row", alignItems: "center", gap: 5 }}><Icon name="pin" size={12} color="#4E4440" /><T size={12} weight="bold" color="#4E4440" asis>{place.trim() || "where you are now"}</T></View> : null}
      </View>
      <PinSelector value={stop} onChange={setStop} />
      {stop === "lf" ? <Segmented options={[["lost", "i lost something"], ["found", "i found something"]]} value={lf} onChange={setLf} /> : null}
      <View style={{ borderRadius: 16, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
        <TextInput value={body} onChangeText={setBody} placeholder={PLACEHOLDER[pk]} placeholderTextColor={c.ph} multiline maxLength={80} style={{ minHeight: 64, padding: 16, fontSize: 17, fontFamily: fonts.bodyBold, color: c.ink }} />
        {photo ? <Image source={{ uri: photo }} style={{ width: 84, height: 84, borderRadius: 12, marginLeft: 16, marginBottom: 8 }} /> : null}
        <View style={{ height: 1, marginHorizontal: 16, backgroundColor: c.div }} />
        <Row style={{ paddingHorizontal: 12 }}>
          <Icon name="pin" size={17} color={c.muted2} />
          <TextInput value={place} onChangeText={setPlace} placeholder="where · e.g. Folsom Library" placeholderTextColor={c.ph} style={{ flex: 1, minHeight: 48, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
          <IconButton name="camera" label="Add a photo" onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 }); if (!r.canceled) setPhoto(r.assets[0].uri); }} />
        </Row>
      </View>
      {pk !== "lost" && pk !== "found" ? (
        <Row><T size={13} weight="black">up for</T><View style={{ flex: 1 }}><Segmented options={[["30", "30 min"], ["60", "1 hr"], ["120", "2 hrs"], ["180", "3 hrs"]]} value={String(mins)} onChange={(v) => setMins(Number(v))} /></View></Row>
      ) : null}
      <T size={12} color={c.muted2}>{pk === "lost" ? "stays up until it's found" : pk === "found" ? "stays up until it's claimed" : "people within a 10 min walk see it"}</T>
      <PostBar kind="pin" busy={busy} disabled={body.trim().length < 2} label="post" onPost={post} text={{ title: body, body: "" }} onRestore={(d) => setBody(d.title)} />
    </>
  );
}
