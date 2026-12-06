import { Image } from "expo-image";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Linking, Platform, Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { TOWN, TOWN_INK } from "@/components/Local";
import { Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { openOutside } from "@/lib/outside";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";

// the list borrows Sprints' look (our to-do app): quiet white cards, a square gold check, and a way to get the full app
const GOLD = "#C4A25E";
const openSprints = () => openOutside("/sprints/");
export function Check({ on, size = 19 }: { on: boolean; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: 5, borderWidth: on ? 0 : 1.5, borderColor: "rgba(55,53,47,0.45)", backgroundColor: on ? GOLD : "transparent", alignItems: "center", justifyContent: "center" }}>
      {on ? <Icon name="check" size={size * 0.6} color={fx.white} stroke={3} /> : null}
    </View>
  );
}
function Runner({ size = 15 }: { size?: number }) {
  return <Image source={{ uri: (Platform.OS === "web" ? "" : `https://${process.env.EXPO_PUBLIC_DOMAIN}`) + "/sprints/icon-192.png" }} style={{ width: size + 7, height: size + 7, borderRadius: (size + 7) / 2 }} contentFit="cover" />;
}
/** The way out to Sprints, for people who want their own lists: a short pitch, then the app. */
export function GetSprints({ compact }: { compact?: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="About Sprints, our to-do app" onPress={() => setOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: compact ? 10 : 12, borderRadius: rad.sm, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
        <Runner size={compact ? 15 : 18} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={compact ? 13.5 : 14.5} weight="bold">we made the simplest to-do list</T>
          <T size={12} color={c.muted2} asis>Sprints · free · see why</T>
        </View>
        <Icon name="chevron" size={12} color={c.muted} />
      </Pressable>
      <SprintsSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

const SAMPLE: [string, boolean][] = [["finish the problem set", true], ["laundry", false], ["plan the weekend with friends", false]];
function SprintsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors();
  const ios = Platform.OS === "web" && typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const point = (title: string, body: string) => (
    <View key={title} style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ marginTop: 3 }}><Check on size={15} /></View>
      <View style={{ flex: 1 }}><T size={15} weight="bold">{title}</T><T size={13.5} color={c.muted2}>{body}</T></View>
    </View>
  );
  return (
    <Sheet open={open} onClose={onClose} footer={
      <View style={{ marginHorizontal: 14, gap: 8 }}>
        <Pressable accessibilityRole="link" onPress={() => { onClose(); openSprints(); }} style={({ pressed }) => ({ height: 50, borderRadius: rad.md, backgroundColor: GOLD, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
          <T size={16} weight="bold" color={fx.white}>open sprints</T>
        </Pressable>
        <T size={12} color={c.muted2} center>{ios ? "then tap share, then add to home screen, so it opens in one tap" : "add it to your home screen so it opens in one tap"}</T>
      </View>
    }>
      <Row gap={12}>
        <Runner size={34} />
        <View style={{ flex: 1 }}>
          <T size={24} weight="display" asis>Sprints</T>
          <T size={13} color={c.muted2}>a to-do app from the people who make rally</T>
        </View>
      </Row>
      <T size={17} weight="semi">we set out to make the best, simplest to-do list. you open it, you're on your week, you start typing.</T>
      <View style={{ padding: 12, borderRadius: rad.md, backgroundColor: "#F7F6F3", gap: 7 }}>
        <T size={12.5} weight="bold" color={GOLD}>today's top 3</T>
        {SAMPLE.map(([label, on]) => (
          <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 9, height: 38, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: fx.white, borderWidth: 1, borderColor: "rgba(15,15,15,0.06)" }}>
            <Check on={on} size={16} />
            <T size={14} color="#37352F" style={on ? { textDecorationLine: "line-through", opacity: 0.5 } : undefined}>{label}</T>
          </View>
        ))}
      </View>
      <View style={{ gap: 12 }}>
        {point("your whole week on one page", "each day gets its own list. drag anything to another day when plans change.")}
        {point("today's top 3", "pick the three that matter, so the rest can wait without the guilt.")}
        {point("no sign-up", "it's free, works offline, and your lists stay on your phone.")}
      </View>
    </Sheet>
  );
}

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toLowerCase();

/** Things you want to do while you're here, and the ones you've done. Add your own, or take an idea from a place. */
export function BucketList() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["bucket"], queryFn: api.bucket });
  const ideas = useQuery({ queryKey: ["bucketIdeas"], queryFn: api.bucketIdeas });
  const [text, setText] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["bucket"] }); qc.invalidateQueries({ queryKey: ["bucketIdeas"] }); };
  const add = async (label: string, place?: string | null) => { if (label.trim().length < 2) return; try { await api.addBucket(label, place); setText(""); refresh(); } catch (e) { toast(friendlyError(e)); } };
  const todo = (list.data ?? []).filter((b) => !b.done_at), done = (list.data ?? []).filter((b) => b.done_at);
  const row = (b: api.BucketItem) => (
    <View key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 46, paddingHorizontal: 12, borderRadius: 8, backgroundColor: c.card, shadowColor: "#0f0f0f", shadowOpacity: 0.07, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, borderWidth: 1, borderColor: c.div }}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!b.done_at }} accessibilityLabel={b.label} hitSlop={8} onPress={async () => { try { await api.tickBucket(b.id, !b.done_at); refresh(); if (!b.done_at) toast("crossed off"); } catch (e) { toast(friendlyError(e)); } }}>
        <Check on={!!b.done_at} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight="semi" asis lines={2} style={b.done_at ? { textDecorationLine: "line-through", opacity: 0.55 } : undefined}>{b.label}</T>
        {b.done_at ? <T size={12} color={c.muted2}>done {day(b.done_at)}</T> : null}
      </View>
      <Pressable accessibilityLabel="Remove" hitSlop={8} onPress={async () => { try { await api.dropBucket(b.id); refresh(); } catch (e) { toast(friendlyError(e)); } }}><Icon name="close" size={12} color={c.muted} stroke={2.6} /></Pressable>
    </View>
  );
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingLeft: 10, paddingRight: 6, borderRadius: rad.sm, backgroundColor: c.soft }}>
        <View style={{ width: 19, height: 19, borderRadius: 5, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={12} color={c.muted2} stroke={2.4} /></View>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Add to your bucket list" value={text} onChangeText={(v) => setText(v.slice(0, 60))} onSubmitEditing={() => add(text)} placeholder="add your own · e.g. go skydiving" placeholderTextColor={c.ph} returnKeyType="done"
          style={{ flex: 1, minHeight: 44, fontSize: 16, fontFamily: fonts.bodySemi, color: c.ink }} />
        {text.trim().length > 1 ? <Pressable onPress={() => add(text)} style={{ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: GOLD, justifyContent: "center" }}><T size={13} weight="bold" color={fx.white}>add</T></Pressable> : null}
      </View>
      {todo.map(row)}
      {!todo.length && !done.length ? <T size={13.5} color={c.muted2} style={{ paddingHorizontal: 4 }}>nothing on it yet · add your own or grab an idea below</T> : null}
      {ideas.data?.length ? (
        <View style={{ gap: 8, marginTop: 6 }}>
          <T size={15} weight="display">ideas from around here</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {ideas.data.map((i) => (
              <Pressable key={i.label} onPress={() => add(i.label, i.place_id)} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
                <T size={13} weight="bold" asis>{i.label}</T><T size={12} weight="bold" color={TOWN_INK}>+</T>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {done.length ? (
        <View style={{ gap: 8, marginTop: 6 }}>
          <T size={15} weight="display">done · {done.length}</T>
          {done.map(row)}
        </View>
      ) : null}
      <View style={{ marginTop: 10 }}><GetSprints /></View>
    </View>
  );
}

/** The bucket list on a profile: what they've done (and, on your own, what's next). Replaces recommendations. */
export function BucketCard({ userId, own, boxed }: { userId: string; own?: boolean; boxed?: boolean }) {
  const c = useColors();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: own ? ["bucket"] : ["bucketOf", userId], queryFn: () => (own ? api.bucket() : api.bucketOf(userId)) });
  const list = q.data ?? [];
  const done = list.filter((b) => b.done_at), todo = list.filter((b) => !b.done_at);
  if (!own && !done.length) return null;
  const shown = own ? [...todo.slice(0, 3), ...done.slice(0, 3)] : done.slice(0, 6);
  return (
    <View style={[{ gap: 8 }, boxed ? { padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div } : null]}>
      <Row style={{ justifyContent: "space-between" }}>
        <T size={13} weight="black">{own ? "your list" : "crossed off"}{list.length ? ` · ${done.length} done` : ""}</T>
        {own ? <Pressable hitSlop={10} onPress={() => router.push("/list")}><T size={12} weight="bold" color={c.muted2}>{list.length ? "see all" : "start one"}</T></Pressable> : null}
      </Row>
      {shown.length ? shown.map((b) => (
        <Row key={b.id} gap={10} style={{ minHeight: 30 }}>
          <Pressable disabled={!own} accessibilityRole="checkbox" accessibilityState={{ checked: !!b.done_at }} accessibilityLabel={b.label}
            onPress={async () => { try { await api.tickBucket(b.id, !b.done_at); qc.invalidateQueries({ queryKey: ["bucket"] }); if (!b.done_at) toast("crossed off"); } catch (e) { toast(friendlyError(e)); } }}
            hitSlop={6}>
            <Check on={!!b.done_at} size={18} />
          </Pressable>
          <T size={14} weight="semi" asis lines={1} style={{ flex: 1 }}>{b.label}</T>
          {b.done_at ? <T size={11.5} color={TOWN_INK}>{day(b.done_at)}</T> : null}
        </Row>
      )) : <T size={13.5} color={c.muted2}>places and things you want to do while you're here. add some</T>}
      {own ? <GetSprints compact /> : null}
    </View>
  );
}
