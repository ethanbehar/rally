// Event photo albums: a cover made from the first few photos, the org's folder of albums, and the strip of
// photos on a past event's page.
import { Image } from "expo-image";
import { polished, pol } from "@/lib/frost";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import * as api from "@/lib/api";
import { addPhotosTo } from "@/lib/addPhotos";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { Icon } from "./Icon";
import { Row, T, useToast } from "./ui";

const img = (p: string) => ({ uri: publicUrl("media", p)! });

/** One photo big, or a little collage of three when there are enough. */
export function AlbumCover({ photos, size, height, radius = 14 }: { photos: string[]; size: number; height?: number; radius?: number }) {
  const c = useColors();
  const box = { width: size, height: height ?? size, borderRadius: radius, overflow: "hidden" as const, backgroundColor: c.soft };
  if (photos.length < 3) return <View style={box}>{photos[0] ? <Image source={img(photos[0])} style={{ flex: 1 }} contentFit="cover" /> : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={size / 4} color={c.muted} /></View>}</View>;
  return (
    <View style={[box, { flexDirection: "row", gap: 2 }]}>
      <Image source={img(photos[0])} style={{ flex: 2 }} contentFit="cover" />
      <View style={{ flex: 1, gap: 2 }}>
        <Image source={img(photos[1])} style={{ flex: 1 }} contentFit="cover" />
        <Image source={img(photos[2])} style={{ flex: 1 }} contentFit="cover" />
      </View>
    </View>
  );
}

/** Inside an org in social: one folder that holds all its event albums. */
export function AlbumsFolder({ orgId, extra = 0, onHold, slim }: { orgId: string; extra?: number; onHold?: () => void; /** a channel-style row */ slim?: boolean }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["orgAlbums", orgId], queryFn: () => api.orgAlbums(orgId) });
  const albums = q.data ?? [];
  const photos = albums.flatMap((a) => a.photos);
  if (!albums.length && !extra) return null;
  // the org's channel list: one slim row like the board and the events, not a big card (Dec 11)
  if (slim) return (
    <Pressable accessibilityLabel="Photo albums" onPress={() => router.push(`/org/albums/${orgId}` as never)} onLongPress={onHold} delayLongPress={300}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 40, marginHorizontal: 2, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: pressed ? c.press : "transparent" })}>
      <View style={{ width: 20, alignItems: "center" }}><Icon name="camera" size={16} color={c.muted} /></View>
      <T size={16} weight="semi" color={c.muted2} style={{ flex: 1 }}>photo albums</T>
      <T size={12} weight="bold" color={c.muted2}>{albums.length ? `${albums.length} · ${photos.length + extra} photos` : `${extra} photos`}</T>
    </Pressable>
  );
  return (
    <Pressable accessibilityLabel="Photo albums" onPress={() => router.push(`/org/albums/${orgId}` as never)} onLongPress={onHold} delayLongPress={300} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 4, marginTop: 6, padding: 8, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card })}>
      {/* a small stack of the newest albums, like a folder of photos */}
      <View style={{ width: 54, height: 50 }}>
        {albums.slice(0, 3).reverse().map((a, i, arr) => (
          <View key={a.event_id} style={{ position: "absolute", left: (arr.length - 1 - i) * 5, top: (arr.length - 1 - i) * -2 + 4, transform: [{ rotate: `${(arr.length - 1 - i) * 5 - 4}deg` }], borderRadius: rad.sm, borderWidth: 2, borderColor: c.card }}>
            <AlbumCover photos={a.photos.slice(0, 1)} size={42} radius={8} />
          </View>
        ))}
        {!albums.length ? <View style={{ width: 46, height: 46, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={18} color={c.muted2} /></View> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight="bold">photo albums</T>
        <T size={12.5} color={c.muted2}>{albums.length ? `${albums.length} ${albums.length === 1 ? "event" : "events"} · ${photos.length + extra} photos` : `${extra} photos`}</T>
      </View>
      <Icon name="chevron" size={12} color={c.muted} />
    </Pressable>
  );
}

/** On an event that's started: its photos so far, and adding yours. */
export function EventPhotos({ eventId, canAdd }: { eventId: string; canAdd: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["recapPhotos", eventId], queryFn: () => api.recapPhotos(eventId) });
  const [busy, setBusy] = useState(false);
  const photos = q.data ?? [];
  const people = new Set(photos.map((p) => p.by_id)).size;
  const add = async () => {
    setBusy(true);
    try { const n = await addPhotosTo(eventId, (k) => toast(`adding ${k} photo${k === 1 ? "" : "s"}`)); if (n) { toast("added to the album"); q.refetch(); qc.invalidateQueries({ queryKey: ["orgAlbums"] }); qc.invalidateQueries({ queryKey: ["feed"] }); } }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  if (!photos.length && !canAdd) return null;
  // nothing yet: one quiet row, not a card
  if (!photos.length) return (
    <Row gap={10} style={{ paddingHorizontal: 2 }}>
      <Icon name="camera" size={16} color={c.muted2} />
      <T size={13} color={c.muted2} lines={1} style={{ flex: 1 }}>no photos yet · add yours to the album</T>
      <Pressable accessibilityRole="button" disabled={busy} onPress={add} style={({ pressed }) => ({ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, ...(pressed ? { backgroundColor: c.press } : polished(c)), opacity: busy ? 0.6 : 1 })}>
        <Icon name="plus" size={12} color={c.ink} stroke={2.4} /><T size={12.5} weight="bold">{busy ? "adding…" : "add"}</T>
      </Pressable>
    </Row>
  );
  return (
    <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 10 }}>
      <Pressable onPress={() => photos.length && router.push(`/recap/${eventId}`)} disabled={!photos.length}>
        <Row gap={8}>
          <Icon name="camera" size={17} color={c.ink} />
          <T size={15.5} weight="black" style={{ flex: 1 }}>photos</T>
          {photos.length ? <><T size={12.5} color={c.muted2}>{photos.length} from {people} {people === 1 ? "person" : "people"}</T><Icon name="chevron" size={12} color={c.muted} /></> : null}
        </Row>
      </Pressable>
      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {photos.slice(0, 12).map((p, i) => (
            <Pressable key={p.path + i} onPress={() => router.push(`/recap/${eventId}?at=${i}` as never)}><Image source={img(p.path)} style={{ width: 86, height: 108, borderRadius: rad.md, ...pol(c, c.soft)}} contentFit="cover" /></Pressable>
          ))}
        </ScrollView>
      ) : <T size={13} color={c.muted2}>be the first to add yours · they go in the album for everyone who went</T>}
      {canAdd ? (
        <Pressable accessibilityRole="button" disabled={busy} onPress={add} style={({ pressed }) => ({ height: 40, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, ...(pressed ? { backgroundColor: c.press } : polished(c)), opacity: busy ? 0.6 : 1 })}>
          <Icon name="plus" size={15} color={c.ink} stroke={2.4} /><T size={14} weight="bold">{busy ? "adding…" : "add your photos"}</T>
        </Pressable>
      ) : null}
    </View>
  );
}
