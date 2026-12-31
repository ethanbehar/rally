// "i take bookings": a creator's own settings. One switch turns the profile on; under it, the type, a short bio, a
// price range, where they work, up to six media items, and the calendar they keep with one tap a date.
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { CreatorCalendar } from "@/components/CreatorCalendar";
import { Icon } from "@/components/Icon";
import { SaveField } from "@/components/SaveField";
import { ShowRows } from "@/components/ShowRows";
import { useMe } from "@/hooks/data";
import { Avatar, Button, Loading, Row, Screen, Sheet, T, Toggle, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { pickPhoto } from "@/lib/pickPhoto";
import { shareUrl } from "@/lib/shareUrl";
import { friendlyError, uploadImage, uploadVideo } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";
import { mediaUrl } from "./c/[handle]";

const PLAYS: api.CreatorKind[] = ["dj", "band"];

export default function CreatorSettings() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["creatorMine"], queryFn: api.creatorMine });
  const me = useMe();
  const page = useQuery({ queryKey: ["creator", "u", q.data?.user_id], queryFn: () => api.creatorPage({ u: q.data!.user_id }), enabled: !!q.data });
  const [v, setV] = useState<api.CreatorRow | null>(null);
  const [days, setDays] = useState<Record<string, api.DayState>>({});
  const [busy, setBusy] = useState(false);
  const [tapping, setTapping] = useState<string | null>(null);
  const [link, setLink] = useState<{ url: string; label: string } | null>(null);
  useEffect(() => { if (q.data && !v) { setV(q.data); api.creatorPage({ u: q.data.user_id }).then((p) => p && setDays(p.days)).catch(() => {}); } }, [q.data, v]);
  const save = async (patch: Record<string, unknown>, quiet?: boolean) => {
    setBusy(true);
    try { const r = await api.creatorSave(patch); setV(r); qc.setQueryData(["creatorMine"], r); qc.invalidateQueries({ queryKey: ["creators"] }); if ("handle" in patch || "name" in patch) await qc.refetchQueries({ queryKey: ["access"] }); qc.invalidateQueries({ queryKey: ["creator"] }); if (!quiet) toast("saved"); } catch (e) { toast(friendlyError(e)); }
    setBusy(false);
  };
  const addPhoto = async () => { const uri = await pickPhoto(null); if (!uri || !v) return; setBusy(true); try { const path = await uploadImage("media", uri, "creators"); await save({ media: [...v.media, { kind: "photo", path }] }, true); } catch (e) { toast(friendlyError(e)); } setBusy(false); };
  const addVideo = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], videoMaxDuration: 60 });
    if (r.canceled || !r.assets[0] || !v) return;
    setBusy(true);
    try { const path = await uploadVideo(r.assets[0].uri, "creators", r.assets[0].mimeType); await save({ media: [...v.media, { kind: "video", path }] }, true); } catch (e) { toast(friendlyError(e)); }
    setBusy(false);
  };
  const box = { height: 46, borderRadius: rad.sm, backgroundColor: c.soft, paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink } as const;
  const lbl = (t: string) => <T size={12} weight="black" color={c.muted2}>{t}</T>;

  if (q.isLoading) return <Screen title="i take bookings"><Loading /></Screen>;
  if (!v) return (
    <Screen title="i take bookings">
      <T size={15} color={c.muted2} style={{ lineHeight: 22 }}>a page with your dates, your work and a request button. people message you like a DM. no payments.</T>
      <View style={{ gap: 6 }}>
        {lbl("what you do")}
        <Row gap={6} style={{ flexWrap: "wrap" }}>
          {api.CREATOR_KINDS.map(([k, label]) => <Button key={k} small kind="soft" asis label={label} loading={busy} onPress={() => save({ kind: k, active: true }, true)} />)}
        </Row>
      </View>
    </Screen>
  );
  const url = `https://rallyu.app/@${v.handle}`;
  const text = (k: "name" | "bio" | "price" | "area" | "handle", ph: string, max: number, multi?: boolean) => (
    <SaveField accessibilityLabel={k} value={v[k] ?? ""} placeholder={ph} placeholderTextColor={c.ph} maxLength={max} multiline={multi} autoCapitalize={k === "handle" ? "none" : "sentences"} autoCorrect={k !== "handle"}
      onSave={(t) => save({ [k]: k === "handle" ? t.toLowerCase().replace(/^@/, "") : t })}
      style={{ ...box, ...(multi ? { height: 84, paddingTop: 12, textAlignVertical: "top" as const } : null) }} />
  );
  return (
    <Screen title="i take bookings" right={<T size={14} weight="bold" color={c.roseInk} onPress={() => router.push(`/c/${v.handle}` as never)}>see my page</T>}>
      {/* the tracker: every request and gig in one place */}
      <Button kind="soft" icon="list" label="my gigs" onPress={() => router.push("/gigs" as never)} />
      <Row gap={10}>
        <T size={16} weight="bold" style={{ flex: 1 }}>taking bookings</T>
        <Toggle value={v.active} onValueChange={(on) => save({ active: on }, true)} accessibilityLabel="Taking bookings" />
      </Row>
      <Pressable accessibilityRole="button" accessibilityLabel="Copy my link" onPress={async () => { const r = await shareUrl(url); if (r === "copied") toast("link copied · put it in your bio"); }}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 48, paddingHorizontal: 14, borderRadius: rad.md, backgroundColor: c.ink, opacity: pressed ? 0.9 : 1 })}>
        <Icon name="link" size={16} color={c.bg} /><T size={15} weight="bold" color={c.bg} asis style={{ flex: 1 }}>rallyu.app/@{v.handle}</T><Icon name="copy" size={16} color={c.bg} />
      </Pressable>
      <View style={{ gap: 6 }}>
        {lbl("what you do")}
        <Row gap={6} style={{ flexWrap: "wrap" }}>
          {api.CREATOR_KINDS.map(([k, label]) => (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: v.kind === k }} onPress={() => save({ kind: k }, true)}
              style={{ height: 38, paddingHorizontal: 14, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: v.kind === k ? c.ink : c.soft }}>
              <T size={14} weight="bold" color={v.kind === k ? c.bg : c.ink} asis>{label}</T>
            </Pressable>
          ))}
        </Row>
      </View>
      <Row gap={12}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change the photo" onPress={async () => {
          try { const uri = await pickPhoto([1, 1]); if (!uri) return; setBusy(true); await save({ photo_path: await uploadImage("avatars", uri, "creators") }, true); } catch (e) { toast(friendlyError(e)); } setBusy(false);
        }}><Avatar name={v.name || me.data?.full_name || "?"} path={v.photo_path ?? me.data?.avatar_path ?? null} size={56} /></Pressable>
        <View style={{ flex: 1, gap: 6 }}>{lbl(v.kind === "band" ? "band name" : v.kind === "dj" ? "stage name" : "name")}{text("name", me.data?.full_name ?? "your name", 60)}</View>
      </Row>
      <View style={{ gap: 6 }}>{lbl("handle")}{text("handle", "dj.maya", 24)}</View>
      <View style={{ gap: 6 }}>{lbl("bio")}{text("bio", "formals, house shows and club nights", 200, true)}</View>
      <Row gap={10} style={{ flexWrap: "wrap" }}>
        <View style={{ flex: 1, minWidth: 150, gap: 6 }}>{lbl("price range")}{text("price", "$150–300 / event", 40)}</View>
        <View style={{ flex: 1, minWidth: 150, gap: 6 }}>{lbl("where")}{text("area", "Albany + Troy", 60)}</View>
      </Row>
      <View style={{ gap: 8 }}>
        {lbl(`media · ${v.media.length} of 6`)}
        <Row gap={8} style={{ flexWrap: "wrap" }}>
          {v.media.map((m, i) => (
            <View key={m.path + i} style={{ width: 92, height: 92, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
              {m.kind === "photo" ? <Image source={{ uri: mediaUrl(m.path) }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <Icon name={m.kind === "audio" ? "music" : "film"} size={22} color={c.ink} />}
              <Pressable accessibilityLabel="Remove" hitSlop={6} onPress={() => save({ media: v.media.filter((_, n) => n !== i) }, true)} style={{ position: "absolute", top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(30,20,15,0.6)", alignItems: "center", justifyContent: "center" }}><Icon name="close" size={12} color="#fff" stroke={3} /></Pressable>
            </View>
          ))}
        </Row>
        {v.media.length < 6 ? (
          <Row gap={6} style={{ flexWrap: "wrap" }}>
            <Button small kind="soft" icon="image" label="photo" loading={busy} onPress={addPhoto} />
            <Button small kind="soft" icon="film" label="video clip" loading={busy} onPress={addVideo} />
            <Button small kind="soft" icon="music" label="track link" onPress={() => setLink({ url: "", label: "" })} />
          </Row>
        ) : null}
      </View>
      <View style={{ gap: 8 }}>
        <Row gap={8}><View style={{ flex: 1 }}>{lbl(PLAYS.includes(v.kind) ? "shows" : "events")}</View><T size={14} weight="bold" color={c.roseInk} onPress={() => router.push("/compose?kind=event&creator=1" as never)}>post one</T></Row>
        <ShowRows shows={page.data?.shows ?? []} empty="nothing coming up" />
      </View>
      <View style={{ gap: 8 }}>
        {lbl("your dates · tap to change")}
        <View style={{ padding: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
          <CreatorCalendar days={days} weekdaysOpen={v.weekdays_open} busy={tapping} onDay={async (day) => {
            setTapping(day);
            try { const next = await api.creatorSetDate(day); setDays((d) => ({ ...d, [day]: next })); qc.invalidateQueries({ queryKey: ["creator"] }); } catch (e) { toast(friendlyError(e)); }
            setTapping(null);
          }} />
        </View>
        <Row gap={10}>
          <T size={15} style={{ flex: 1 }}>show weekdays as open too</T>
          <Toggle value={v.weekdays_open} onValueChange={(on) => save({ weekdays_open: on }, true)} accessibilityLabel="Show weekdays as open" />
        </Row>
      </View>
      <Sheet open={!!link} onClose={() => setLink(null)} title="a track"
        footer={<Button label="add" disabled={!link || !/^https:\/\/\S+\.\S+/.test(link.url.trim())} onPress={() => { const l = link!; setLink(null); save({ media: [...v.media, { kind: "audio", path: l.url.trim(), label: l.label.trim() || undefined }] }, true); }} />}>
        {link ? (
          <View style={{ gap: 12 }}>
            <View style={{ gap: 6 }}>{lbl("link (soundcloud, spotify, mixcloud)")}<TextInput value={link.url} onChangeText={(t) => setLink({ ...link, url: t })} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://" placeholderTextColor={c.ph} style={box} /></View>
            <View style={{ gap: 6 }}>{lbl("name")}<TextInput value={link.label} onChangeText={(t) => setLink({ ...link, label: t })} maxLength={40} placeholder="spring formal set" placeholderTextColor={c.ph} style={box} /></View>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
