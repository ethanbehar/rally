// "tell us": an event you heard about (it goes to rally's team, who post it and credit you), an idea, a bug.
// Places and deals aren't here: they're added from the post menu's list tab (or a category's "add one").
// One box for everything someone at the school knows and rally doesn't yet.
import { Image } from "expo-image";
import { polished } from "@/lib/frost";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "./Icon";
import { pickPhoto } from "@/lib/pickPhoto";
import { bugContext } from "@/lib/track";
import { publicUrl, uploadImage } from "@/lib/supabase";
import { rad } from "@/lib/theme";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Button, Chip, Field, Sheet, T, useToast } from "./ui";

type Kind = "event" | "idea" | "app" | "bug";
// what's missing on campus, what rally itself should do, and what's broken: one box for all of it
const KINDS: [Kind, string, string][] = [["event", "an event", "what's happening, where and when? a link or a photo of the flyer helps"], ["idea", "for campus", "what should rally have at your school?"], ["app", "a feature", "what should rally do that it doesn't?"], ["bug", "something broke", "what happened, and what were you doing when it did?"]];

/** `only`: the kinds offered here. the post menu's event tab offers just "an event"; settings offers the app ones. */
export function SuggestSheet({ open, onClose, start = "event", prefill, only }: { open: boolean; onClose: () => void; start?: Kind; prefill?: string; only?: Kind[] }) {
  const c = useColors();
  const toast = useToast();
  const [kind, setKind] = useState<Kind>(start);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  // a flyer photo is read as soon as it's added: if the event's already on rally, say so (go, or send it to whoever
  // sent you the flyer); if not, what it says fills in the tip, and you can post it yourself
  const [up, setUp] = useState<string | null>(null);
  const [read, setRead] = useState<api.FlyerRead | null>(null);
  const [reading, setReading] = useState(false);
  const [found, setFound] = useState<Awaited<ReturnType<typeof api.eventsLikeFlyer>>>([]);
  const readIt = async (uri: string) => {
    setReading(true); setRead(null); setFound([]);
    try {
      const path = await uploadImage("media", uri, "tips"); setUp(path);
      const r = await api.readFlyer(path); setRead(r);
      if (r.ok && r.title) {
        setFound(await api.eventsLikeFlyer(r.title, r.date ?? null).catch(() => []));
        setBody((b) => b.trim() ? b : [r.title, [r.date && new Date(r.date + "T12:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase(), r.time].filter(Boolean).join(" "), r.place, r.host ? `by ${r.host}` : null, r.details].filter(Boolean).join(" · "));
      }
    } catch { /* the plain tip still works */ } finally { setReading(false); }
  };
  useEffect(() => { if (open) { setKind(start); setBody(prefill ?? ""); setPhoto(null); setUp(null); setRead(null); setFound([]); } }, [open, start, prefill]);
  const send = async () => {
    setBusy(true);
    try {
      if (kind === "event") {
        // events go to the tips list: rally's team posts them properly and the event says you spotted it
        const path = up ?? (photo ? await uploadImage("media", photo, "tips") : null);
        await api.tipSend(body.trim().length >= 3 ? body.trim() : "a flyer", path, body.match(/https?:\/\/\S+/)?.[0] ?? null);
        toast("thanks · if it goes up, it'll say you spotted it");
      } else if (kind === "bug") {
        // a screenshot if they have one, plus where they were, the device, the version and any recent errors, so
        // the report can be matched to the error log without asking them anything else. the screenshot goes in the
        // private bucket, since it can show chats
        const path = photo ? await uploadImage("verify", photo, "bugs") : null;
        await api.suggestCampus("bug", body.trim().length >= 4 ? body.trim() : "see the screenshot", null, path, bugContext());
        toast("thanks · we'll let you know when it's fixed");
      } else { await api.suggestCampus(kind, body); toast("thanks · we'll take a look"); }
      onClose();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={only?.length === 1 && only[0] === "event" ? "heard about an event?" : "tell us"} sub={only?.length === 1 && only[0] === "event" ? "we'll post it and say you spotted it" : "something broke, or something rally should do"}>
      <View style={{ gap: 12 }}>
        {(only ?? KINDS.map(([k]) => k)).length > 1 ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{KINDS.filter(([k]) => !only || only.includes(k)).map(([k, l]) => <Chip key={k} label={l} on={kind === k} onPress={() => setKind(k)} />)}</View> : null}
        <Field value={body} onChangeText={setBody} multiline maxLength={300} placeholder={KINDS.find((k) => k[0] === kind)![2]} />
        {kind === "event" || kind === "bug" ? (
          photo ? (
            <View style={{ alignSelf: "flex-start" }}>
              <Image source={{ uri: photo }} style={{ width: 84, height: 84, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="cover" />
              <Pressable accessibilityLabel="Remove the photo" hitSlop={8} onPress={() => setPhoto(null)} style={{ position: "absolute", top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={11} color={c.bg} stroke={3} /></Pressable>
            </View>
          ) : <Button small kind="soft" icon="camera" label={kind === "bug" ? "add a screenshot" : "add a photo of the flyer"} onPress={async () => { try { const u = await pickPhoto(kind === "bug" ? null : [4, 5]); if (u) { setPhoto(u); if (kind === "event") readIt(u); } } catch (e) { toast(friendlyError(e)); } }} />
        ) : null}
        {kind === "event" && reading ? <T size={13} color={c.muted2}>reading the flyer…</T> : null}
        {kind === "event" && found.length ? (
          <View style={{ gap: 6 }}>
            <T size={13.5} weight="black">{found.length === 1 ? "it's already on rally" : "is it one of these?"}</T>
            {found.slice(0, 3).map((e) => (
              <Pressable key={e.id} onPress={() => { onClose(); router.push(`/event/${e.id}` as never); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
                {e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ width: 40, height: 40, borderRadius: rad.sm }} contentFit="cover" /> : <View style={{ width: 40, height: 40, borderRadius: rad.sm, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}><Icon name="cal" size={16} color={c.ink} /></View>}
                <View style={{ flex: 1 }}>
                  <T size={14} weight="bold" asis lines={1}>{e.title}</T>
                  <T size={12} color={c.muted2} asis lines={1}>{new Date(e.starts_at).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }).toLowerCase()}{e.location_name ? ` · ${e.location_name}` : ""} · say you're going, send it back</T>
                </View>
                <Icon name="chevron" size={12} color={c.muted} />
              </Pressable>
            ))}
          </View>
        ) : null}
        {kind === "event" && read?.ok && read.title && !found.length && !reading ? (
          <Pressable onPress={() => { onClose(); router.push(`/compose?kind=event&title=${encodeURIComponent(read.title ?? "")}&body=${encodeURIComponent([read.place, read.details].filter(Boolean).join(" · "))}` as never); }}>
            <T size={13} weight="bold" color={c.roseInk}>not on rally yet · post it yourself, or send it in and we will</T>
          </Pressable>
        ) : null}
        <Button label="send it in" loading={busy} disabled={body.trim().length < 4 && !((kind === "event" || kind === "bug") && photo)} onPress={send} />
        <T size={12.5} color={c.muted2} center>the people who run rally at your school read every one</T>
      </View>
    </Sheet>
  );
}

/** The quiet row that opens it. */
export function SuggestRow({ label = "heard about something? tell us", start, prefill, quiet }: { label?: string; start?: Kind; prefill?: string; /** a footer line: small, plain, no underline */ quiet?: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <T size={quiet ? 12.5 : 13} weight={quiet ? "body" : "bold"} color={c.muted2} center onPress={() => setOpen(true)} style={{ paddingVertical: quiet ? 12 : 8, textDecorationLine: quiet ? "none" : "underline" }}>{label}</T>
      <SuggestSheet open={open} onClose={() => setOpen(false)} start={start} prefill={prefill} />
    </>
  );
}
