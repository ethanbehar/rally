import { pol } from "@/lib/frost";
// "heard about something?": pass along an event you heard about in one line (or a photo of the flyer). Rally's team
// posts it properly and the event says who spotted it. And the list of tips the team works through.
import { Image } from "expo-image";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Linking, Pressable, TextInput, View } from "react-native";
import { useFeed } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fonts, fx, rad, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, Button, Card, Empty, Loading, Row, Sheet, T, useToast } from "./ui";

export function TipBox({ bare }: { /** inside a sheet that already says what it is: just the box */ bare?: boolean } = {}) {
  const c = useColors();
  const toast = useToast();
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const ready = text.trim().length >= 3 || (!!photo && !busy);
  const send = async () => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      const path = photo ? await uploadImage("media", photo, "tips") : null;
      const link = text.match(/https?:\/\/\S+/)?.[0] ?? null;
      await api.tipSend(text.trim().length >= 3 ? text.trim() : "a flyer", path, link);
      setText(""); setPhoto(null); setSent(true);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <View style={bare ? { gap: 10 } : { gap: 10, padding: 14, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
      {bare ? (sent ? <T size={13.5} weight="bold">got it, thank you. if it goes up, it'll say you spotted it.</T> : null) : <View style={{ gap: 2 }}>
        <T size={16} weight="black">heard about something?</T>
        <T size={13} color={c.muted2}>{sent ? "got it, thank you. if it goes up, it'll say you spotted it." : "an event, a flyer, free food. one line."}</T>
      </View>}
      {photo ? (
        <View style={{ alignSelf: "flex-start" }}>
          <Image source={{ uri: photo }} style={{ width: 84, height: 84, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="cover" />
          <Pressable accessibilityLabel="Remove the photo" hitSlop={8} onPress={() => setPhoto(null)} style={{ position: "absolute", top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={11} color={c.bg} stroke={3} /></Pressable>
        </View>
      ) : null}
      <Row gap={4} style={{ minHeight: 50, paddingLeft: 6, paddingRight: 6, borderRadius: 24, backgroundColor: c.bg, borderWidth: 1, borderColor: c.edge }}>
        <Pressable accessibilityLabel="Add a photo of the flyer" hitSlop={6} onPress={async () => { try { const u = await pickPhoto([4, 5]); if (u) { setPhoto(u); setSent(false); } } catch (e) { toast(friendlyError(e)); } }} style={{ width: 36, height: 36, borderRadius: 18, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={16} color={c.ink} /></Pressable>
        <TextInput maxFontSizeMultiplier={1.3} value={text} onChangeText={(v) => { setText(v.slice(0, 500)); setSent(false); }} onSubmitEditing={send} returnKeyType="send" placeholder="what, where, when" placeholderTextColor={c.ph}
          style={{ flex: 1, height: 44, paddingHorizontal: 8, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        <Pressable accessibilityLabel="Send it" disabled={!ready || busy} onPress={send} style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", ...pol(c, ready ? c.ink : c.soft), transform: [{ rotate: "-90deg" }] }}><Icon name="arrow" size={17} color={ready ? c.bg : c.faint} stroke={2.4} /></Pressable>
      </Row>
    </View>
  );
}

/** For rally's team: the tips waiting at this school. Post the event (the composer, or "add events"), then credit it. */
export function TipsPanel() {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["tips"], queryFn: api.tipsList });
  const feed = useFeed();
  const [credit, setCredit] = useState<api.Tip | null>(null);
  const events = ((feed.data ?? []) as any[]).filter((i) => i.type === "event").map((i) => i.event).sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "")).slice(0, 30);
  const close = async (t: api.Tip, ev?: string) => { try { await api.tipClose(t.id, ev ?? null); setCredit(null); q.refetch(); toast(ev ? `credited to ${(t.by ?? "them").split(" ")[0]}` : "dismissed"); } catch (e) { toast(friendlyError(e)); } };
  if (q.isLoading) return <Loading />;
  if (!(q.data ?? []).length) return <Empty quiet title="no tips waiting" sub="what students pass along from 'heard about something?' shows up here" />;
  return (
    <View style={{ gap: 10 }}>
      <T size={13} color={c.muted2}>"write up" starts the event with the tip filled in and credits them when it posts. already posted? tap credit.</T>
      {(q.data ?? []).map((t) => (
        <Card key={t.id} style={{ gap: 10 }}>
          <Row gap={8}><Avatar name={t.by ?? "?"} path={t.avatar_path} id={t.user_id} size={26} /><T size={13} weight="bold" asis style={{ flex: 1 }}>{t.by ?? "someone"}</T><T size={12} color={c.muted2}>{ago(t.created_at)}</T></Row>
          <T size={15} asis>{t.body}</T>
          {t.image_path ? <Image source={{ uri: publicUrl("media", t.image_path)! }} style={{ width: "100%", aspectRatio: 0.8, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="cover" /> : null}
          {t.link ? <Pressable onPress={() => Linking.openURL(t.link!)}><T size={13} weight="bold" asis lines={1} style={{ textDecorationLine: "underline" }}>{t.link}</T></Pressable> : null}
          <Row gap={8}>
            <Button small kind="outline" label="dismiss" style={{ flex: 1 }} onPress={() => close(t)} />
            <Button small kind="soft" icon="plus" label="write up" style={{ flex: 1 }} onPress={() => {
              // the tip's words come along, and posting it credits whoever spotted it
              const first = t.body.split("\n")[0].trim().slice(0, 80);
              const body = [t.body.trim(), t.link ?? ""].filter(Boolean).join("\n\n");
              router.push(`/compose?kind=event&title=${encodeURIComponent(first)}&body=${encodeURIComponent(body)}&tip=${t.id}`);
            }} />
            <Button small icon="check" label="credit" style={{ flex: 1 }} onPress={() => setCredit(t)} />
          </Row>
        </Card>
      ))}
      <Sheet open={!!credit} onClose={() => setCredit(null)} title="which event is it?" sub={credit ? `it will say "spotted by ${(credit.by ?? "them").split(" ")[0]}"` : undefined}>
        {events.length ? events.map((e) => (
          <Pressable key={e.id} onPress={() => close(credit!, e.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
            <Icon name="cal" size={15} color={c.muted} />
            <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis lines={1}>{e.title}</T><T size={12.5} color={c.muted2} asis lines={1}>{new Date(e.starts_at).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase()}{e.org?.name ? " · " + e.org.name : ""}</T></View>
          </Pressable>
        )) : <T size={14} color={c.muted2}>no upcoming events here yet. post it first.</T>}
      </Sheet>
    </View>
  );
}

/** "spotted by Maya R." under an event someone passed along. */
export function SpottedBy({ event, light }: { event: any; light?: boolean }) {
  const c = useColors();
  if (!event?.spotted_name) return null;
  return (
    <Pressable disabled={!event.spotted_by} hitSlop={6} onPress={() => router.push(`/u/${event.spotted_by}`)} style={{ flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start" }}>
      <Icon name="eye" size={12} color={light ? fx.cream : c.muted2} />
      <T size={12.5} color={light ? fx.cream : c.muted2} asis>spotted by <T size={12.5} weight="bold" color={light ? fx.cream : c.ink} asis>{event.spotted_name}</T></T>
    </Pressable>
  );
}
