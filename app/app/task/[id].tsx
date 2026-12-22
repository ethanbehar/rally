import { pol, polished } from "@/lib/frost";
import { closeTask, useClosedTasks } from "@/lib/taskClosed";
import { Image } from "expo-image";
import { cardFill } from "@/lib/frost";
import { MapWindow } from "@/components/MiniMap";
import { aboutMins } from "@/lib/format";
import { taskPay, roughWhen } from "@/lib/taskFlow";
import { YourStuffList } from "@/components/YourStuff";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { trackItem } from "@/lib/signals";
import { useState, useEffect } from "react";
import { Alert, Animated, Dimensions, Easing, Linking, Platform, Pressable, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatView } from "@/components/ChatView";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { StepBar } from "@/components/StepBar";
import { ActionList, Avatar, Button, Card, IconButton, Loading, Row, Screen, Sheet, T, useToast, useCanModerate } from "@/components/ui";
import { BUSY_LINE, useBusyOnTask, useLiveTask, useMe } from "@/hooks/data";
import { useSideSwipe } from "@/components/gestures";
import * as api from "@/lib/api";
import { firstName, when } from "@/lib/format";
import { registerForPush } from "@/lib/push";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { STEPS, doerView, posterView, segments } from "@/lib/taskFlow";
import { useColors, rad, fx } from "@/lib/theme";

import { Rich } from "@/components/Rich";
export default function TaskScreen() {
  const canMod = useCanModerate();   // a mod removes (marked) instead of reporting to themselves
  const c = useColors();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string; claim?: string }>();
  useEffect(() => { trackItem(`task:${id}`); }, [id]);   // what you open shapes your order and what trends
  const q = useLiveTask(id);
  const me = useMe();
  const busyOnTask = useBusyOnTask();
  // swipe right to go back, the same chat
  const side = useSideSwipe(null, () => (router.canGoBack() ? router.back() : router.replace("/social")), false, undefined, true);
  // and it comes in from the right the way a chat does
  useEffect(() => { const W = Dimensions.get("window").width; side.x.setValue(W); Animated.timing(side.x, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [rep, setRep] = useState(false);
  const [rated, setRated] = useState<boolean | null>(null);
  const closedTasks = useClosedTasks();
  const ratedBefore = useQuery({ queryKey: ["taskRated", id], queryFn: () => api.myTaskRating(String(id)), enabled: !!id && q.data?.status === "completed" });
  // the room or exact spot: the server only hands it to the poster and whoever took the task
  const spot = useQuery({ queryKey: ["taskSpot", id, q.data?.claimer_id ?? ""], queryFn: () => api.taskSpot(String(id)), enabled: !!id });

  if (!q.data || !me.data) return <Screen title=""><Loading /></Screen>;
  const t = q.data;
  const doer = t.claimer_id === me.data.id;
  const poster = t.poster_id === me.data.id;
  const pay = taskPay(t);
  const other = doer ? t.poster : t.claimer;

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try { await fn(); if (ok) toast(ok); q.refetch(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  // walking directions to the task's pin (or a search for its place name) in Apple or Google Maps
  const directions = () => {
    const lat = (t).lat, lng = (t).lng, q = encodeURIComponent(t.location_name ?? t.to_name ?? t.from_name ?? "");
    const apple = Platform.OS === "ios" || (Platform.OS === "web" && typeof navigator !== "undefined" && /iPhone|iPad|Macintosh/.test(navigator.userAgent));
    const url = apple ? (lat && lng ? `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=w` : `https://maps.apple.com/?q=${q}`) : (lat && lng ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking` : `https://www.google.com/maps/search/?api=1&query=${q}`);
    Linking.openURL(url).catch(() => {});
  };
  const hasPlace = !!(((t).lat && (t).lng) || t.location_name || t.to_name || t.from_name);
  // ---------- before claiming: details + claim sheet ----------
  if (t.status === "open" && !poster) {
    return (
      <Screen title="">
        <Row style={{ alignItems: "flex-start" }}>
          <Avatar name={t.poster?.full_name ?? "?"} path={t.poster?.avatar_path} id={t.poster?.id} size={44} />
          <View style={{ flex: 1, gap: 3 }}>
            <T size={12.5} color={c.muted2}>for <T size={12.5} weight="bold" asis>{t.poster?.full_name}</T></T>
            <T size={21} weight="display" asis>{t.title}</T>
          </View>
          <View style={{ alignItems: "flex-end" }}><T size={30} weight="display" color={c.money}>{pay}</T><T size={11} weight="bold" color={c.muted2}>held by rally</T></View>
        </Row>
        <Card style={{ gap: 0, padding: 0 }}>
          {[
            ["clock", t.due_at ? when(t.due_at) : roughWhen(t), t.est_minutes ? `takes ${aboutMins(t.est_minutes)}` : ""],
            ["pin", t.kind === "pickup" && t.from_name ? `${t.from_name} → ${t.to_name ?? ""}` : t.location_name ?? "", ""],
            [t.kind === "pickup" ? "box" : "tool", t.kind, ""],
          ].filter((r) => r[1]).map(([ic, a, b], i) => (
            <Row key={i} style={{ minHeight: 46, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              <Icon name={ic as any} size={17} color={c.muted2} /><T size={14} weight="bold" asis style={{ flex: 1 }}>{a}</T>{b ? <T size={13} color={c.muted2}>{b}</T> : null}
            </Row>
          ))}
        </Card>
        {/* the room and the exact pin are for the two people doing it: whoever posted, and whoever took it */}
        {(poster || doer) && (spot.data || ((t).lat && (t).lng) || t.location_name) ? (
          <Card style={{ gap: 8 }}>
            {spot.data ? <Row gap={8}><Icon name="send" size={15} color={c.muted2} /><View style={{ flex: 1 }}><T size={12} weight="bold" color={c.muted2}>{poster ? "exact spot · only you and whoever takes it see this" : "exact spot"}</T><T size={15} weight="bold" asis>{spot.data}</T></View></Row> : null}
            {doer || (poster && t.claimer_id) ? <Button small kind="soft" icon="pin" label="open in maps" onPress={directions} /> : null}
          </Card>
        ) : null}
        {t.details ? <Rich text={t.details} /> : null}
        {/* one tap claims it. (it used to open a second sheet asking again, and coming from a card's claim button
            you got the page and the sheet at once, Dec 20) */}
        <View style={{ opacity: busyOnTask ? 0.4 : 1 }}><Button label={`claim for ${pay}`} loading={busy} onPress={() => (busyOnTask ? toast(BUSY_LINE) : run(async () => { await api.claimTask(t.id); registerForPush().catch(() => {}); }))} /></View>
        {busyOnTask ? <T size={12} color={c.muted2} center>{BUSY_LINE}</T> : null}
      </Screen>
    );
  }

  // ---------- poster, nobody yet ----------
  if (t.status === "cancelled" && (t).expired && poster) {
    return (
      <Screen title="your task">
        <Card>
          <T size={18} weight="display" asis>{t.title}</T>
          <T size={14} weight="bold">this came down</T>
          <T size={13.5} color={c.muted2}>no one claimed it in time, so you weren't charged. post it again with more time, or a little more pay.</T>
        </Card>
        <Button label="post it again" onPress={() => router.replace({ pathname: "/compose", params: { kind: "task", title: t.title, body: t.details ?? "" } } as never)} />
      </Screen>
    );
  }
  // your own task, still waiting for someone: its page is the "what you have out" list, this task first, so there's
  // one place for everything you've put up (the same list as the button beside the bell)
  if (t.status === "open" && poster) {
    return (
      <Screen title="what you have out">
        <YourStuffList focus={t.id} go={(to) => router.push(to as never)} />
      </Screen>
    );
  }

  if (!doer && !poster) return <Screen title=""><T size={15}>{t.status === "completed" ? "this task is done" : t.status === "cancelled" ? "this task came down" : "someone already claimed this"}</T></Screen>;

  // ---------- the task chat ----------
  const v = doer ? doerView(t.kind, t.status, t.step, firstName(other?.full_name), pay) : posterView(t.kind, t.status, t.step, firstName(other?.full_name), pay);
  const needs = (!doer && t.status === "review") || (doer && t.status === "proof");
  const pickProof = async (camera: boolean) => {
    if (camera) { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) return; }
    const r = await (camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({ mediaTypes: ["images"], quality: 0.7 });
    if (!r.canceled) setProof(r.assets[0].uri);
  };
  const primary = async () => {
    if (doer && t.status === "claimed") return run(() => api.advanceTask(t.id));
    if (doer && t.status === "proof") {
      if (!proof) { toast("add a photo first"); return; }
      return run(async () => { const path = await uploadImage("chat", proof, t.thread_id ?? ""); await api.submitProof(t.id, path); setProof(null); });
    }
    if (poster && t.status === "review") return run(() => api.confirmTask(t.id), `paid ${firstName(other?.full_name)} ${pay}`);
  };

  const people = [t.poster, t.claimer].filter(Boolean) as { id: string; full_name: string; avatar_path: string | null }[];
  const top = (
    <View style={{ marginHorizontal: 12, padding: 14, borderRadius: rad.lg, ...cardFill(c), gap: 12 }}>{/* the same flat card as the rest of the app: no drop shadow (DESIGN.md) */}
      {/* while you're doing it: the spot on a map, right at the top. tap it for walking directions */}
      {doer && (t).lat && (t).lng && (t.status === "claimed" || t.status === "proof") ? (
        <Pressable accessibilityRole="link" accessibilityLabel="Where to go. Opens directions" onPress={directions} style={{ borderRadius: rad.md, overflow: "hidden" }}>
          <MapWindow at={{ lat: Number((t).lat), lng: Number((t).lng) }} strip={120} />
        </Pressable>
      ) : null}
      <Row style={{ alignItems: "flex-start" }}><T size={17} weight="bold" asis lines={2} style={{ flex: 1, lineHeight: 22 }}>{t.title}</T><T size={22} weight="display" color={c.money} style={{ lineHeight: 22 }}>{pay}</T></Row>
      <StepBar segs={segments(t.kind, t.status, t.step)} />
      <Row gap={7}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.status === "completed" ? c.money : c.rose }} /><T size={13} weight="black" asis color={needs ? c.roseInk : c.ink} style={{ flex: 1 }}>{v.status}</T>
        {/* while you're doing it: where to go, one tap away */}
        {doer && hasPlace && (t.status === "claimed" || t.status === "proof") ? (
          <Pressable accessibilityRole="link" accessibilityLabel="Directions" onPress={directions} hitSlop={8} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: pressed ? c.press : c.soft })}>
            <Icon name="pin" size={13} color={c.ink} /><T size={12.5} weight="bold">directions</T>
          </Pressable>
        ) : null}
      </Row>
      {doer && spot.data && (t.status === "claimed" || t.status === "proof") ? <T size={12.5} color={c.muted2} asis>exact spot · <T size={12.5} weight="bold" asis>{spot.data}</T></T> : null}
    </View>
  );
  const bottom = (
    <View style={{ gap: 8 }}>
      {/* finishing needs a photo, so it is one button, in two steps (Dec 21): "add a photo to finish", then the
          photo beside "send it in". it was a photo button and a greyed-out finish button side by side */}
      {doer && t.status === "proof" ? (proof ? (
        <Row gap={8}>
          <Pressable accessibilityLabel="Change the photo" onPress={() => pickProof(false)} style={{ width: 50, height: 50, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft }}>
            <Image source={{ uri: proof }} style={{ flex: 1 }} contentFit="cover" />
          </Pressable>
          <Button icon="send" label="send it in" loading={busy} onPress={primary} style={{ flex: 1 }} />
        </Row>
      ) : <Button icon="camera" label="add a photo to finish" onPress={() => pickProof(false)} />) : null}
      {poster && t.status === "review" ? (
        <Row>
          <Button small kind="outline" label="something's wrong" loading={busy} onPress={() => run(() => api.disputeTask(t.id, "poster flagged the result"), "a mod will look within the hour")} style={{ flex: 1 }} />
        </Row>
      ) : null}
      {/* a finished task stays in your chats, with its circle on home, until you press this (Dec 22) */}
      {t.status === "completed" && !closedTasks.includes(t.id) ? <Button icon="check" label="done · clear this chat" onPress={() => { closeTask(t.id); router.back(); }} /> : null}
      {t.status === "completed" && rated === null && ratedBefore.data === false ? (
        <Card style={{ alignItems: "center" }}>
          {doer ? <T size={36} weight="display" color={c.money}>+{pay}</T> : null}
          <T size={13} color={c.muted2}>would you {doer ? "do a task for" : "hire"} <T size={13} weight="bold" asis>{firstName(other?.full_name)}</T> again?</T>
          <Row>
            <Button small kind="outline" label="yes" onPress={() => { setRated(true); api.rateTask(t.id, true, []).catch((e) => { toast(friendlyError(e)); setRated(null); }); }} style={{ flex: 1 }} />
            <Button small kind="outline" label="not really" onPress={() => { setRated(false); api.rateTask(t.id, false, []).catch((e) => { toast(friendlyError(e)); setRated(null); }); }} style={{ flex: 1 }} />
          </Row>
        </Card>
      ) : null}
      {v.hint ? <T size={12} weight="bold" color={c.muted2} center asis>{v.hint}</T> : null}
      {v.button && !(doer && t.status === "proof") ? <Button label={v.button} loading={busy} onPress={primary} /> : null}
    </View>
  );

  return (
    <Animated.View {...side.handlers} style={{ flex: 1, backgroundColor: c.bg, transform: [{ translateX: side.x }] }}>
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top"]}>
      <Row style={{ paddingHorizontal: 6, paddingVertical: 8 }}>
        <IconButton name="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/social"))} />
        <Avatar name={other?.full_name ?? "?"} path={other?.avatar_path} id={other?.id} size={38} />
        <View style={{ flex: 1 }}>
          <T size={16} weight="black" asis lines={1}>{other?.full_name}</T>
          <T size={12} weight="bold" color={c.money}>task · {pay}</T>
        </View>
        <IconButton name="more" label="More" onPress={() => setMenu(true)} />
      </Row>
      {t.thread_id ? <ChatView bubbles threadId={t.thread_id} people={people} canPoll={false} top={top} bottom={bottom} placeholder={`message ${firstName(other?.full_name)}`} /> : <View style={{ flex: 1 }}>{top}<T size={13.5} color={c.muted2} center style={{ padding: 24 }}>{t.status === "open" ? "the chat opens once someone claims it" : "this task has no chat"}</T>{bottom}</View>}
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <ActionList items={[
          ...(doer && (t.status === "claimed" || t.status === "proof") ? [{ label: "i can't do this anymore", icon: "close" as const, onPress: () => { setMenu(false); Alert.alert("drop this task?", "the poster is told and it goes back up for someone else", [{ text: "keep it", style: "cancel" }, { text: "drop it", style: "destructive", onPress: () => run(() => api.cancelTask(t.id), "you're off this task") }]); } }] : []),
          { label: canMod ? "remove · mods only" : "report a problem", icon: (canMod ? "trash" : "flag") as "flag", onPress: () => { setMenu(false); setRep(true); } },
        ]} />
      </Sheet>
      <ReportSheet target={rep ? { type: "task", id: t.id } : null} onClose={() => setRep(false)} />
    </SafeAreaView>
    </Animated.View>
  );
}

export const _steps = STEPS;
