import { taskPay, roughWhen } from "@/lib/taskFlow";
import { HINTS } from "@/components/compose/When";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Platform, Pressable, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatView } from "@/components/ChatView";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { StepBar } from "@/components/StepBar";
import { ActionList, Avatar, Button, Card, IconButton, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useLiveTask, useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { firstName, when } from "@/lib/format";
import { registerForPush } from "@/lib/push";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { STEPS, doerView, dollars, posterView, segments } from "@/lib/taskFlow";
import { useColors, rad, fx } from "@/lib/theme";

import { Rich } from "@/components/Rich";
export default function TaskScreen() {
  const c = useColors();
  const toast = useToast();
  const { id, claim } = useLocalSearchParams<{ id: string; claim?: string }>();
  const q = useLiveTask(id);
  const me = useMe();
  const [claimOpen, setClaimOpen] = useState(claim === "1");
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [rep, setRep] = useState(false);
  const [rated, setRated] = useState<boolean | null>(null);
  // the room or exact spot: the server only hands it to the poster and whoever took the task
  const spot = useQuery({ queryKey: ["taskSpot", id, q.data?.claimer_id ?? ""], queryFn: () => api.taskSpot(String(id)), enabled: !!id });

  if (!q.data || !me.data) return <Screen title=""><Loading /></Screen>;
  const t = q.data;
  const doer = t.claimer_id === me.data.id;
  const poster = t.poster_id === me.data.id;
  const pay = taskPay(t as any);
  const other = doer ? t.poster : t.claimer;

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try { await fn(); if (ok) toast(ok); q.refetch(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  // ---------- before claiming: details + claim sheet ----------
  if (t.status === "open" && !poster) {
    const steps = t.kind === "pickup" ? ["claim", "pick up", "drop off", "get paid"] : ["claim", "start", "finish", "get paid"];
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
            ["clock", t.due_at ? when(t.due_at) : roughWhen(t as any), t.est_minutes ? `takes ~${t.est_minutes} min` : ""],
            ["pin", t.kind === "pickup" && t.from_name ? `${t.from_name} → ${t.to_name ?? ""}` : t.location_name ?? "", ""],
            [t.kind === "pickup" ? "box" : "tool", t.kind, ""],
          ].filter((r) => r[1]).map(([ic, a, b], i) => (
            <Row key={i} style={{ minHeight: 46, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              <Icon name={ic as any} size={17} color={c.muted2} /><T size={14} weight="bold" asis style={{ flex: 1 }}>{a}</T>{b ? <T size={13} color={c.muted2}>{b}</T> : null}
            </Row>
          ))}
        </Card>
        {/* the room and the exact pin are for the two people doing it: whoever posted, and whoever took it */}
        {(poster || doer) && (spot.data || ((t as any).lat && (t as any).lng) || t.location_name) ? (
          <Card style={{ gap: 8 }}>
            {spot.data ? <Row gap={8}><Icon name="send" size={15} color={c.muted2} /><View style={{ flex: 1 }}><T size={12} weight="bold" color={c.muted2}>{poster ? "exact spot · only you and whoever takes it see this" : "exact spot"}</T><T size={15} weight="bold" asis>{spot.data}</T></View></Row> : null}
            {doer || (poster && t.claimer_id) ? <Button small kind="soft" icon="pin" label="open in maps" onPress={() => {
              const lat = (t as any).lat, lng = (t as any).lng, q = encodeURIComponent(t.location_name ?? "");
              const apple = Platform.OS === "ios" || (Platform.OS === "web" && typeof navigator !== "undefined" && /iPhone|iPad|Macintosh/.test(navigator.userAgent));
              const url = apple ? (lat && lng ? `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=w` : `https://maps.apple.com/?q=${q}`) : (lat && lng ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking` : `https://www.google.com/maps/search/?api=1&query=${q}`);
              Linking.openURL(url).catch(() => {});
            }} /> : null}
          </Card>
        ) : null}
        {t.details ? <Rich text={t.details} /> : null}
        <T size={12} weight="black" color={c.muted2}>how it goes</T>
        <Row gap={0} style={{ alignItems: "flex-start" }}>
          {steps.map((s, i) => (
            <View key={s} style={{ flex: 1, alignItems: "center", gap: 6 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: i === 0 ? c.ink : i === steps.length - 1 ? c.money : c.card, borderWidth: i === 0 || i === steps.length - 1 ? 0 : 1.5, borderColor: c.line }}>
                <T size={11} weight="black" color={i === 0 || i === steps.length - 1 ? c.bg : c.ink}>{i + 1}</T>
              </View>
              <T size={11.5} weight="bold">{s}</T>
            </View>
          ))}
        </Row>
        <T size={12} color={c.muted2}>you and {firstName(t.poster?.full_name)} get a chat for this. the money lands in your balance when they confirm.</T>
        <Button label={`claim for ${pay}`} loading={busy} onPress={() => setClaimOpen(true)} />
        <Sheet open={claimOpen} onClose={() => setClaimOpen(false)} title={`claim for ${pay}?`} sub="while you're on it, other tasks are paused for you">
          <Button label={`claim for ${pay}`} loading={busy} onPress={() => run(async () => { await api.claimTask(t.id); setClaimOpen(false); registerForPush().catch(() => {}); })} />
          <Button kind="outline" label="not now" onPress={() => setClaimOpen(false)} />
        </Sheet>
      </Screen>
    );
  }

  // ---------- poster, nobody yet ----------
  if (t.status === "cancelled" && (t as any).expired && poster) {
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
  if (t.status === "open" && poster) {
    const left = t.expires_at ? new Date(t.expires_at).getTime() - Date.now() : null;
    const leftText = left === null ? null : left < 3600e3 ? "comes down within the hour" : left < 36 * 3600e3 ? `comes down in about ${Math.round(left / 3600e3)} hours` : `comes down in ${Math.round(left / 86400e3)} days`;
    return (
      <Screen title="your task">
        <Card>
          <T size={18} weight="display" asis>{t.title}</T>
          <T size={13} color={c.muted2}>{pay} held · released only when you confirm it's done</T>
          <Row><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.alert }} /><T size={14} weight="bold">finding someone nearby</T></Row>
        </Card>
        {/* an unclaimed task comes down on its own; the poster can give it longer */}
        <Card>
          <T size={14} weight="bold">{leftText ?? "still open"} if no one claims it</T>
          <T size={13} color={c.muted2}>need it up longer? pick how long</T>
          <Row gap={6} style={{ flexWrap: "wrap" }}>
            {HINTS.map(([k, label]) => (
              <Pressable key={k} accessibilityRole="button" disabled={busy} onPress={() => run(async () => { await api.extendTask(t.id, k); }, `it's up ${k === "week" ? "through this week" : k === "anytime" ? "for two weeks" : "through " + label}`)}
                style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, borderWidth: 1.5, borderColor: t.when_hint === k ? c.ink : c.line, backgroundColor: pressed ? c.press : "transparent", justifyContent: "center" })}>
                <T size={13} weight="bold">{label}</T>
              </Pressable>
            ))}
          </Row>
        </Card>
        <Button kind="outline" label="edit" icon="edit" onPress={() => router.push({ pathname: "/edit", params: { kind: "task", id: t.id } } as never)} />
        <Button kind="outline" label="cancel task" loading={busy} onPress={() => run(async () => { await api.cancelTask(t.id); router.back(); }, "cancelled · your hold is released")} />
      </Screen>
    );
  }

  if (!doer && !poster) return <Screen title=""><T size={15}>someone already claimed this</T></Screen>;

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
    <View style={{ marginHorizontal: 12, padding: 13, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 11, shadowColor: fx.ink, shadowOpacity: 0.07, shadowRadius: 9, shadowOffset: { width: 0, height: 6 } }}>
      <Row><T size={15} weight="black" asis lines={1} style={{ flex: 1 }}>{t.title}</T><T size={20} weight="display" color={c.money}>{pay}</T></Row>
      <StepBar segs={segments(t.kind, t.status, t.step)} />
      <Row gap={7}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.status === "completed" ? c.money : c.rose }} /><T size={13} weight="black" asis color={needs ? c.roseInk : c.ink}>{v.status}</T></Row>
    </View>
  );
  const bottom = (
    <View style={{ gap: 8 }}>
      {doer && t.status === "proof" ? (
        <Row>
          <Pressable onPress={() => pickProof(true)} style={{ width: 56, height: 56, borderRadius: rad.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="camera" color={c.muted2} /></Pressable>
          <Pressable onPress={() => pickProof(false)} style={{ height: 56, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: c.soft, justifyContent: "center" }}><T size={13} weight="bold">{proof ? "photo added · change" : "choose a photo"}</T></Pressable>
        </Row>
      ) : null}
      {poster && t.status === "review" ? (
        <Row>
          <Button small kind="outline" label="something's wrong" onPress={() => run(() => api.disputeTask(t.id, "poster flagged the result"), "a mod will look within the hour")} style={{ flex: 1 }} />
        </Row>
      ) : null}
      {t.status === "completed" && rated === null ? (
        <Card style={{ alignItems: "center" }}>
          {doer ? <T size={36} weight="display" color={c.money}>+{pay}</T> : null}
          <T size={13} color={c.muted2}>would you {doer ? "do a task for" : "hire"} <T size={13} weight="bold" asis>{firstName(other?.full_name)}</T> again?</T>
          <Row>
            <Button small kind="outline" label="yes" onPress={() => { setRated(true); api.rateTask(t.id, true, []).catch(() => {}); }} style={{ flex: 1 }} />
            <Button small kind="outline" label="not really" onPress={() => { setRated(false); api.rateTask(t.id, false, []).catch(() => {}); }} style={{ flex: 1 }} />
          </Row>
        </Card>
      ) : null}
      {v.hint ? <T size={12} weight="bold" color={c.muted2} center asis>{v.hint}</T> : null}
      {v.button ? <Button label={v.button} loading={busy} onPress={primary} disabled={doer && t.status === "proof" && !proof} /> : null}
    </View>
  );

  return (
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
      {t.thread_id ? <ChatView threadId={t.thread_id} people={people} canPoll={false} top={top} bottom={bottom} placeholder={`message ${firstName(other?.full_name)}`} /> : <View style={{ flex: 1 }}>{top}<T size={13.5} color={c.muted2} center style={{ padding: 24 }}>{t.status === "open" ? "the chat opens once someone claims it" : "this task has no chat"}</T>{bottom}</View>}
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <ActionList items={[
          ...(doer && (t.status === "claimed" || t.status === "proof") ? [{ label: "i can't do this anymore", icon: "close" as const, onPress: () => { setMenu(false); run(() => api.cancelTask(t.id), "you're off this task"); } }] : []),
          { label: "report a problem", icon: "flag" as const, onPress: () => { setMenu(false); setRep(true); } },
        ]} />
      </Sheet>
      <ReportSheet target={rep ? { type: "task", id: t.id } : null} onClose={() => setRep(false)} />
    </SafeAreaView>
  );
}

export const _steps = STEPS;
