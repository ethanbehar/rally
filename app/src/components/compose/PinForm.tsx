// Part of the posting sheet (app/compose.tsx). Split out of one 1,500-line file on Dec 20.
import { usePlanForm } from "@/components/Plans";
import { pol, cardFill } from "@/lib/frost";
import { rulesOk } from "@/components/RulesCheck";
import { showDone } from "@/components/DoneOverlay";
import { useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Hair, Slide, Label } from "@/components/compose/kit";
import { PlaceMap } from "@/components/compose/PlaceMap";
import { Icon } from "@/components/Icon";
import { PinSelector } from "@/components/PinSelector";
import { T, useToast, Left } from "@/components/ui";
import { useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { currentSpot } from "@/lib/location";
import { DEFAULT_MINUTES, PLACEHOLDER, RIDE_WORDS, type PinKind } from "@/lib/pins";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";
import { Audience, HeadRow, HostMenu, afterPost, close, pickPhotos } from "./shared";
import type { FormProps } from "./shared";


/** The plan tab: the same form as home's "make a plan", in the post menu's frame. Plans go out right away. */
export function PlanTab({ frame }: FormProps) {
  const toast = useToast();
  const f = usePlanForm({ open: true, onDone: close, tab: true });
  return <>{frame(<>
    {/* the same first row as every tab: it's from you, and the pill says who can join */}
    <HeadRow left={<HostMenu fixed />} right={f.chat
      ? <Audience label="the group chat" title="who can join" />
      : <Audience label={f.everyone ? "any friend can join" : "invite only"} title="who can join" value={f.everyone ? "any" : "invite"} onChange={(k) => f.setEveryone(k === "any")}
          options={[{ key: "invite", label: "invite only", sub: "just the friends or the chat you pick" }, { key: "any", label: "any friend can join", sub: "your friends see it on home and can say they're in" }] as const} />} />
    {f.body}
  </>, { label: f.label, ready: f.ready, busy: f.busy, onPost: f.send, scheduled: false, onSchedule: () => toast("plans go out right away") })}</>;
}


export function PinForm({ frame, report, restore, setKind }: FormProps) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [stop, setStop] = useState<"food" | "hang" | "need" | "alert" | "lf">("food");
  const [lf, setLf] = useState<"lost" | "found">("lost");
  const [body, setBody] = useState(restore?.kind === "pin" ? restore.title : "");
  const [place, setPlace] = useState("");
  const [mins, setMins] = useState<number | null>(60);
  const [photo, setPhoto] = useState<string | null>(null);
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const pk: PinKind = stop === "lf" ? lf : stop;
  const school = useSchool();
  const [guess, setGuess] = useState(false);   // couldn't find you: the map opened on campus
  const [start, setStart] = useState<{ lat: number; lng: number } | null>(null);   // where the map opens; `spot` is where the pin ends up
  // where you are if the phone will say; if it won't (or takes more than a few seconds) the map opens on campus and you move the pin yourself
  useEffect(() => {
    let done = false;
    const campus = { lat: (school.data)?.lat ?? 42.7302, lng: (school.data)?.lng ?? -73.6788 };
    const use = (s: { lat: number; lng: number } | null, real: boolean) => { if (done && !real) return; if (!s) { if (!done) { done = true; setStart(campus); setSpot(campus); setGuess(true); } return; } done = true; setStart(s); setSpot(s); setGuess(!real); };
    const t = setTimeout(() => use(null, false), 4000);
    currentSpot({ quiet: true }).then((s) => use(s, !!s)).catch(() => use(null, false));
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setMins(DEFAULT_MINUTES[pk]); }, [pk]);
  useEffect(() => { report({ title: body, body: "" }); }, [body, report]);
  const COL: Record<string, string> = { food: c.butter, hang: c.blue, need: c.pinkLight, alert: "#ffd8b8", lf: c.tan };
  // one post per tap: the checks before posting take a moment, and a second tap in that moment would post twice
  const going = useRef(false);
  const post = async () => { if (going.current) return; going.current = true; try { await postNow(); } finally { going.current = false; } };
  const postNow = async () => {
    if (!(await rulesOk())) return;   // the first time only: what a mod checks for, and go back or post
    if (!spot) { toast("turn on location to drop a pin"); return; }
    if (RIDE_WORDS.test(body)) { toast("ride posts aren't allowed on rally"); return; }
    setBusy(true);
    try {
      const path = photo ? await uploadImage("media", photo, "pins") : null;
      await api.dropPin(pk, body.trim(), spot.lat, spot.lng, place.trim() || undefined, mins, path);
      qc.invalidateQueries({ queryKey: ["pins"] });
      report({ title: "", body: "" });
      showDone({ title: "posted", sub: mins ? `it's on the map for ${mins < 60 ? mins + " min" : mins / 60 + (mins === 60 ? " hour" : " hours")}` : "it's on the map until it's resolved", action: { label: "see it", onPress: () => router.push("/map" as never) } });
      afterPost();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const body_ = (
    <>
      {/* a pin is always from you */}
      <HostMenu fixed />
      <Pressable accessibilityRole="button" onPress={() => setKind?.("post")} style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start" }}>
        <Icon name="back" size={13} color={c.muted2} /><T size={13} weight="bold" color={c.muted2}>heads up · on the map, right now</T>
      </Pressable>
      {start ? <PlaceMap start={start} onMove={setSpot} color={COL[stop]} label={place.trim() || (guess ? "drag the map to the spot" : "where you are now")} />
        : <View style={{ height: 150, borderRadius: rad.lg, backgroundColor: c.map, alignItems: "center", justifyContent: "center" }}><T size={13} color={fx.cream}>finding you…</T></View>}
      <PinSelector value={stop} onChange={setStop} />
      {stop === "lf" ? <Slide options={[["lost", "i lost something"], ["found", "i found something"]] as const} value={lf} onChange={setLf} /> : null}
      <View style={{ borderRadius: rad.lg, ...cardFill(c) }}>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="What's happening" value={body} onChangeText={(v) => setBody(v.slice(0, 80))} placeholder={PLACEHOLDER[pk]} placeholderTextColor={c.ph} multiline
          style={{ minHeight: 64, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, fontSize: 17, fontFamily: fonts.bodySemi, color: c.ink, textAlignVertical: "top" }} />
        <Left value={body} max={80} style={{ marginRight: 14, marginBottom: 4 }} />
        {photo ? (
          <View style={{ alignSelf: "flex-start", marginLeft: 16, marginTop: 2, marginBottom: 8 }}>
            <Image source={{ uri: photo }} style={{ width: 84, height: 84, borderRadius: rad.md }} />
            <Pressable hitSlop={8} accessibilityLabel="Remove photo" onPress={() => setPhoto(null)} style={{ position: "absolute", right: -6, top: -6, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.card, ...pol(c, c.ink), alignItems: "center", justifyContent: "center" }}><Icon name="close" size={9} color={c.bg} stroke={3} /></Pressable>
          </View>
        ) : null}
        <Hair />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12 }}>
          <Icon name="pin" size={16} color={c.muted2} />
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Where" value={place} onChangeText={(v) => setPlace(v.slice(0, 40))} placeholder="your location · or name the spot" placeholderTextColor={c.ph} style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
          <Pressable accessibilityLabel="Add a photo" onPress={async () => { const got = await pickPhotos(1); if (got[0]) setPhoto(got[0]); }} style={{ width: 34, height: 34, marginRight: -6, borderRadius: rad.sm, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={17} color={c.muted2} /></Pressable>
        </View>
      </View>
      {pk !== "lost" && pk !== "found" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Label icon="clock">up for</Label>
          <View style={{ flex: 1 }}><Slide options={[["30", "30 min"], ["60", "1 hr"], ["120", "2 hrs"], ["180", "3 hrs"]] as const} value={String(mins) as "30"} onChange={(v) => setMins(Number(v))} height={32} /></View>
        </View>
      ) : null}
      <T size={12} color={c.muted2} style={{ paddingHorizontal: 4 }}>{pk === "lost" ? "stays up until it's found" : pk === "found" ? "stays up until it's claimed" : "people within a 10 min walk see it"}</T>
    </>
  );
  return <>{frame(body_, { label: "post", ready: body.trim().length >= 2, busy, onPost: post, scheduled: false, onSchedule: () => toast("pins go up right away · they're for what's happening now") })}</>;
}
