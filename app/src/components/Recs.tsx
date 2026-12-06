import { Image } from "expo-image";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Bounce, Button, Field, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

const LABEL: Record<api.RecKind, string> = { song: "on repeat", place: "go here", order: "my order", watch: "watch this", class: "take this class", thing: "rec" };
const ASK: Record<api.RecKind, [string, string]> = {
  song: ["search a song", ""], place: ["search places near campus", "why · optional"], order: ["what do you get?", "where"],
  watch: ["show or movie", "why · optional"], class: ["class name", "who teaches it, or why · optional"], thing: ["what is it?", "a few words · optional"],
};

/** The little squares on a profile: a song, a place, an order, a class. Yours can be added to and changed. */
export function Recs({ userId, own, title = "recs" }: { userId: string; own?: boolean; title?: string }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["recs", userId], queryFn: () => api.recs(userId) });
  const [edit, setEdit] = useState<Partial<api.Rec> | null>(null);
  const [find, setFind] = useState("");
  const [songs, setSongs] = useState<Awaited<ReturnType<typeof api.findSongs>>>([]);
  const [busy, setBusy] = useState(false);
  const [w, setW] = useState(0);
  const town = useQuery({ queryKey: ["places"], queryFn: api.places, enabled: !!edit && (edit.kind === "place" || edit.kind === "order") });
  const rows = q.data ?? [];
  const tint = (k: api.RecKind) => ({ song: c.pink, place: c.tan, order: c.warm, watch: c.soft, class: c.tan, thing: c.soft })[k] ?? c.soft;

  // song search, a beat after you stop typing
  useEffect(() => {
    if (edit?.kind !== "song" || find.trim().length < 2) { setSongs([]); return; }
    const t = setTimeout(() => { api.findSongs(find.trim()).then(setSongs); }, 280);
    return () => clearTimeout(t);
  }, [find, edit?.kind]);

  if (!own && !rows.length) return null;
  const open = (r: api.Rec) => {
    if (own) { setFind(""); setEdit(r); return; }
    if (r.place_id) router.push(`/town?find=${encodeURIComponent(r.kind === "place" ? r.title : r.sub ?? r.title)}`);
    else if (r.url) Linking.openURL(r.url).catch(() => {});
  };
  const save = async (over?: Partial<api.Rec>) => {
    const e = { ...edit, ...over };
    if (!e.kind || !e.title?.trim()) return;
    setBusy(true);
    try {
      await api.setRec({ id: e.id, kind: e.kind, title: e.title.trim(), sub: e.sub, place_id: e.place_id, url: e.url, image_url: e.image_url });
      setEdit(null); qc.invalidateQueries({ queryKey: ["recs", userId] }); qc.invalidateQueries({ queryKey: ["places"] });
    } catch (er) { toast(friendlyError(er)); } finally { setBusy(false); }
  };
  const remove = async () => { if (!edit?.id) return; try { await api.deleteRec(edit.id); setEdit(null); qc.invalidateQueries({ queryKey: ["recs", userId] }); } catch (er) { toast(friendlyError(er)); } };
  const placeHits = (town.data ?? []).filter((p) => !find.trim() || p.name.toLowerCase().includes(find.trim().toLowerCase())).sort((a, b) => b.likes - a.likes).slice(0, 6);
  const chip = (on: boolean) => ({ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center" as const, backgroundColor: on ? c.ink : "transparent", borderWidth: 1, borderColor: on ? c.ink : c.line });
  const kind = edit?.kind;
  const sq = w ? Math.floor((w - 16) / 3) : 0;

  return (
    <View style={{ gap: 8 }}>
      <T size={13} weight="black" color={own ? c.ink : c.muted2}>{title}</T>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, minHeight: sq }}>
        {!sq ? null : rows.map((r) => (
          <Bounce key={r.id} onPress={() => open(r)} style={{ width: sq, height: sq, borderRadius: rad.lg, overflow: "hidden", backgroundColor: tint(r.kind) }}>
            {r.image_url ? <Image source={{ uri: r.image_url }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
            {r.image_url ? <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: 0, backgroundColor: "rgba(40,20,10,0.38)" }} /> : null}
            <View style={{ flex: 1, padding: 9, justifyContent: "space-between" }}>
              <T size={10.5} weight="black" color={r.image_url ? fx.cream : c.muted2}>{LABEL[r.kind]}</T>
              <View>
                <T size={14} weight="display" asis lines={2} color={r.image_url ? fx.cream : c.ink} style={{ lineHeight: 16 }}>{r.title}</T>
                {r.sub ? <T size={11} asis lines={1} color={r.image_url ? "rgba(255,253,246,0.86)" : c.muted2}>{r.sub}</T> : null}
              </View>
            </View>
          </Bounce>
        ))}
        {sq && own && rows.length < 6 ? (
          <Bounce label="Add a rec" onPress={() => { setFind(""); setEdit({ kind: "song" }); }} style={{ width: sq, height: sq, borderRadius: rad.lg, alignItems: "center", justifyContent: "center", gap: 4, backgroundColor: c.soft }}>
            <Icon name="plus" size={18} color={c.muted2} />
            <T size={11.5} weight="bold" color={c.muted2}>{rows.length ? "add" : "add a rec"}</T>
          </Bounce>
        ) : null}
      </View>
      {own && !rows.length ? <T size={12.5} color={c.muted2}>a song, a place, your order, a class. up to six, on your profile.</T> : null}

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "change this rec" : "add a rec"}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {api.REC_KINDS.map(([k, label]) => <Pressable key={k} accessibilityState={{ selected: kind === k }} onPress={() => { setFind(""); setEdit({ id: edit?.id, kind: k }); }} style={chip(kind === k)}><T size={13} weight="bold" color={kind === k ? c.bg : c.ink}>{label}</T></Pressable>)}
        </View>
        {kind === "song" ? (
          <>
            <Field value={find} onChangeText={setFind} placeholder={edit?.title ? `${edit.title} · search to change` : ASK.song[0]} autoCapitalize="none" />
            {songs.map((s) => (
              <Pressable key={s.url + s.title} onPress={() => save({ title: s.title.slice(0, 60), sub: s.artist.slice(0, 60), url: s.url, image_url: s.art, place_id: null })} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 6, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
                <Image source={{ uri: s.art }} style={{ width: 44, height: 44, borderRadius: rad.sm, backgroundColor: c.soft }} />
                <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{s.title}</T><T size={12.5} color={c.muted2} asis lines={1}>{s.artist}</T></View>
              </Pressable>
            ))}
            {find.trim().length >= 2 && !songs.length ? <Button kind="soft" label={`use "${find.trim()}"`} loading={busy} onPress={() => save({ title: find.trim().slice(0, 60), sub: null, url: null, image_url: null })} /> : null}
          </>
        ) : kind === "place" ? (
          <>
            <Field value={find} onChangeText={setFind} placeholder={edit?.title ? `${edit.title} · search to change` : ASK.place[0]} autoCapitalize="words" />
            {placeHits.map((p) => (
              <Pressable key={p.id} onPress={() => save({ title: p.name, sub: p.area, place_id: p.id, url: null, image_url: null })} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 8, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
                <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{p.name}</T>{p.area ? <T size={12.5} color={c.muted2} asis>{p.area}</T> : null}</View>
                {p.likes ? <Row gap={4}><Icon name="thumb" size={13} color={c.muted2} /><T size={12} color={c.muted2}>{p.likes}</T></Row> : null}
              </Pressable>
            ))}
            {find.trim().length >= 2 && !placeHits.some((p) => p.name.toLowerCase() === find.trim().toLowerCase()) ? (
              <Button kind="soft" label={`add "${find.trim()}"`} loading={busy} onPress={async () => { setBusy(true); try { const id = await api.addPlace(find.trim(), "other"); await save({ title: find.trim().slice(0, 60), sub: null, place_id: id, url: null, image_url: null }); } catch (er) { toast(friendlyError(er)); setBusy(false); } }} />
            ) : null}
          </>
        ) : kind ? (
          <>
            <Field value={edit?.title ?? ""} onChangeText={(v) => setEdit({ ...edit, title: v })} placeholder={ASK[kind][0]} maxLength={60} />
            <Field value={edit?.sub ?? ""} onChangeText={(v) => { const hit = kind === "order" ? (town.data ?? []).find((p) => p.name.toLowerCase() === v.trim().toLowerCase()) : null; setEdit({ ...edit, sub: v, place_id: hit?.id ?? null }); }} placeholder={ASK[kind][1]} maxLength={60} />
            {kind === "order" && (edit?.sub ?? "").trim().length >= 2 && !edit?.place_id ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {(town.data ?? []).filter((p) => p.name.toLowerCase().includes((edit?.sub ?? "").trim().toLowerCase())).slice(0, 4).map((p) => <Pressable key={p.id} onPress={() => setEdit({ ...edit, sub: p.name, place_id: p.id })} style={chip(false)}><T size={13} weight="bold" asis>{p.name}</T></Pressable>)}
              </View>
            ) : null}
            <Button label="save" loading={busy} disabled={!(edit?.title ?? "").trim()} onPress={() => save()} />
          </>
        ) : null}
        {edit?.id ? <Button kind="soft" label="remove" onPress={remove} /> : null}
      </Sheet>
    </View>
  );
}
