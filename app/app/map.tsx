import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { MapView, Marker } from "@/components/Map";
import { Avatar, Button, IconButton, Row, Sheet, T, useToast } from "@/components/ui";
import { useFriendLocations, useMe, usePins } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago, firstName } from "@/lib/format";
import { askForLocation, currentSpot, locationLevel, stopSharing, type LocLevel } from "@/lib/location";
import { PIN_STOPS } from "@/lib/pins";
import { fonts } from "@/lib/theme";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function MapScreen() {
  const c = useColors();
  const toast = useToast();
  const { pin } = useLocalSearchParams<{ pin?: string }>();
  const me = useMe();
  const pins = usePins();
  const locs = useFriendLocations();
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null);
  const [level, setLevel] = useState<LocLevel>("off");
  const [sel, setSel] = useState<string | null>(pin ?? null);
  const [layer, setLayer] = useState<"all" | "friends" | "pins">("all");
  const [who, setWho] = useState<any | null>(null);
  const map = useRef<any>(null);
  const [mq, setMq] = useState("");
  const places = useQuery({ queryKey: ["savedPlaces"], queryFn: api.savedPlaces });
  const [placeOpen, setPlaceOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [atName, setAtName] = useState("");
  const until = Number(((me.data as any)?.privacy ?? {}).loc_until ?? 0);
  // sharing for a set time: once it runs out, go hidden again the next time the map opens
  useEffect(() => {
    if (until && until < Date.now() && me.data?.location_mode !== "off") {
      api.updateMe({ location_mode: "off", privacy: { ...((me.data as any)?.privacy ?? {}), loc_until: 0 } } as never).then(() => { stopSharing(); me.refetch(); toast("your sharing time ran out · you're hidden"); }).catch(() => {});
    }
  }, [until, me.data?.location_mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const share = async (mode: "friends" | "off", hours: number | null) => {
    setShareOpen(false);
    try {
      await api.updateMe({ location_mode: mode, privacy: { ...((me.data as any)?.privacy ?? {}), loc_until: hours ? Date.now() + hours * 3600e3 : 0 } } as never);
      if (mode === "off") await stopSharing(); else setLevel(await askForLocation());
      me.refetch();
      toast(mode === "off" ? "you're hidden · turn it on anytime" : hours ? `friends can see you for ${hours === 1 ? "an hour" : hours + " hours"}` : "friends can see you");
    } catch (e) { toast(friendlyError(e)); }
  };
  const [placeName, setPlaceName] = useState("");
  const fly = (lat: number, lng: number) => map.current?.animateToRegion?.({ latitude: lat, longitude: lng, latitudeDelta: 0.006, longitudeDelta: 0.006 }, 400);
  const hit = (s?: string | null) => !!mq.trim() && (s ?? "").toLowerCase().includes(mq.trim().toLowerCase());
  const found = mq.trim() ? [
    ...(locs.data ?? []).filter((l: any) => hit(l.user?.full_name) || hit(l.place_name)).map((l: any) => ({ key: "f" + l.user_id, title: l.user?.full_name ?? "friend", sub: l.place_name ?? "on campus", go: () => { fly(l.lat, l.lng); setWho(l); } })),
    ...(pins.data ?? []).filter((p) => hit(p.body) || hit(p.location_name)).map((p) => ({ key: "p" + p.id, title: p.body, sub: p.location_name ?? "pin", go: () => { fly(p.lat, p.lng); setSel(p.id); } })),
  ].slice(0, 6) : [];

  useEffect(() => { locationLevel().then(setLevel); currentSpot().then(setSpot); }, []);
  const selected = (pins.data ?? []).find((p) => p.id === sel);
  const hidden = me.data?.location_mode === "off";

  return (
    <View style={{ flex: 1, backgroundColor: c.map }}>
      <MapView ref={map} style={{ flex: 1 }} showsUserLocation
        initialRegion={{ latitude: spot?.lat ?? 42.7302, longitude: spot?.lng ?? -73.6788, latitudeDelta: 0.012, longitudeDelta: 0.012 }}>
        {(layer === "pins" ? [] : (locs.data ?? [])).filter((l: any) => l.user_id !== me.data?.id).map((l: any) => (
          <Marker key={l.user_id} coordinate={{ latitude: l.lat, longitude: l.lng }} onPress={() => setWho(l)}>
            <View style={{ alignItems: "center" }}>
              <View style={{ borderRadius: 22, borderWidth: 3, borderColor: "#fffdf6" }}><Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} size={38} /></View>
              <View style={{ marginTop: 2, paddingHorizontal: 6, borderRadius: 6, backgroundColor: "rgba(255,253,246,0.92)" }}><T size={11} weight="black" asis>{firstName(l.user?.full_name)}</T></View>
            </View>
          </Marker>
        ))}
        {(layer === "friends" ? [] : (pins.data ?? [])).map((p) => {
          const st = PIN_STOPS.find((s) => s.key === (p.kind === "lost" || p.kind === "found" ? "lf" : p.kind))!;
          return (
            <Marker key={p.id} coordinate={{ latitude: p.lat, longitude: p.lng }} onPress={() => setSel(p.id)}>
              <View style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 2.5, borderColor: "#fffdf6", backgroundColor: c[st.color] as string, alignItems: "center", justifyContent: "center" }}>
                <Icon d={st.icon} size={18} color="#4E4440" />
              </View>
            </Marker>
          );
        })}
      </MapView>
      <Pressable accessibilityLabel="Back to you" onPress={async () => { const s2 = spot ?? (await currentSpot()); if (s2) { setSpot(s2); fly(s2.lat, s2.lng); } else toast("turn on location to find yourself"); }} style={({ pressed }) => ({ position: "absolute", right: 14, bottom: 150, width: 46, height: 46, borderRadius: 23, backgroundColor: c.card, alignItems: "center", justifyContent: "center", zIndex: 3, shadowColor: "#28140a", shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, transform: [{ scale: pressed ? 0.93 : 1 }] })}>
        <Icon name="pin" size={19} color={c.ink} />
      </Pressable>
      <SafeAreaView edges={["top"]} style={{ position: "absolute", left: 0, right: 0, top: 0 }}>
        <Row style={{ padding: 10 }}>
          <IconButton name="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} bg={c.card} />
          <View style={{ flex: 1, height: 36, borderRadius: 18, backgroundColor: c.card, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 11 }}>
            <Icon name="search" size={15} color={c.muted2} />
            <TextInput value={mq} onChangeText={setMq} placeholder="search the map" placeholderTextColor={c.ph} autoCapitalize="none" style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
            {mq ? <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setMq("")}><Icon name="close" size={14} color={c.muted2} /></Pressable> : null}
          </View>
          <Pressable accessibilityLabel="Location sharing" onPress={() => setShareOpen(true)} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: c.card }}>
            <Icon name="eye" size={15} color={hidden ? c.roseInk : c.ink} /><T size={13} weight="black" color={hidden ? c.roseInk : c.ink}>{hidden ? "you're hidden" : "visible to friends"}</T>
          </Pressable>
        </Row>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, gap: 6, paddingBottom: 8 }}>
          {(places.data ?? []).map((pl) => (
            <Pressable key={pl.id} accessibilityLabel={`Go to ${pl.name}`} onPress={() => fly(pl.lat, pl.lng)} onLongPress={async () => { try { await api.removePlace(pl.id); places.refetch(); toast(`${pl.name} removed`); } catch (e) { toast(friendlyError(e)); } }} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: c.card, flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="save" size={13} color={c.roseInk} /><T size={12.5} weight="bold" asis>{pl.name}</T></Pressable>
          ))}
          <Pressable accessibilityLabel="Save this spot" onPress={() => { if (!spot) { toast("turn on location to save a spot"); return; } setPlaceName(""); setPlaceOpen(true); }} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: c.card, flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="plus" size={13} color={c.ink} /><T size={12.5} weight="bold">save this spot</T></Pressable>
        </ScrollView>
        {mq.trim() ? (
          <View style={{ marginHorizontal: 12, marginBottom: 8, borderRadius: 16, backgroundColor: c.card, overflow: "hidden" }}>
            {found.length ? found.map((f, i) => (
              <Pressable key={f.key} onPress={() => { setMq(""); f.go(); }} style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
                <T size={14.5} weight="bold" asis lines={1}>{f.title}</T><T size={12} color={c.muted2} asis lines={1}>{f.sub}</T>
              </Pressable>
            )) : <View style={{ padding: 14 }}><T size={13.5} color={c.muted2}>nothing on the map matches that</T></View>}
          </View>
        ) : null}
        <Row gap={6} style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
          {([["all", "everything"], ["friends", `friends${(locs.data ?? []).length ? " · " + (locs.data ?? []).length : ""}`], ["pins", `pins${(pins.data ?? []).length ? " · " + (pins.data ?? []).length : ""}`]] as const).map(([k, label]) => (
            <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: layer === k }} onPress={() => setLayer(k)} style={{ height: 34, paddingHorizontal: 13, borderRadius: 17, justifyContent: "center", backgroundColor: layer === k ? c.ink : c.card }}>
              <T size={13} weight="black" color={layer === k ? c.bg : c.ink}>{label}</T>
            </Pressable>
          ))}
        </Row>
        {Platform.OS === "web" && !hidden ? (
          <View style={{ marginHorizontal: 12, padding: 12, borderRadius: 14, backgroundColor: c.card }}>
            <T size={13} weight="bold">you can see friends and pins here · sharing your own location works from the iPhone app</T>
          </View>
        ) : level !== "always" && !hidden ? (
          <Pressable onPress={async () => setLevel(await askForLocation())} style={{ marginHorizontal: 12, padding: 12, borderRadius: 14, backgroundColor: c.card }}>
            <T size={13} weight="bold">friends only see you with location set to "always" · tap to fix</T>
          </Pressable>
        ) : null}
      </SafeAreaView>
      <View style={{ position: "absolute", right: 16, bottom: 40 }}>
        <Button icon="pin" label="drop a pin" onPress={() => router.push("/compose?kind=pin")} />
      </View>
      <Sheet open={!!who} onClose={() => setWho(null)} title={who?.user?.full_name} sub={who ? `${who.place_name ?? "on campus"} · ${ago(who.updated_at)} ago` : ""}>
        {who?.place_name && (locs.data ?? []).filter((l: any) => l.place_name === who.place_name && l.user_id !== who.user_id && l.user_id !== me.data?.id).length ? (
          <View style={{ gap: 6 }}>
            <T size={13} weight="black" color={c.muted2}>also at {who.place_name}</T>
            {(locs.data ?? []).filter((l: any) => l.place_name === who.place_name && l.user_id !== who.user_id && l.user_id !== me.data?.id).map((l: any) => (
              <Pressable key={l.user_id} onPress={() => setWho(l)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} size={32} /><T size={14.5} weight="bold" asis>{l.user?.full_name}</T></Pressable>
            ))}
          </View>
        ) : null}
        {who ? (
          <Row>
            <Button kind="soft" label="profile" style={{ flex: 1 }} onPress={() => { const id = who.user_id; setWho(null); router.push(`/u/${id}`); }} />
            <Button icon="chat" label="message" style={{ flex: 1 }} onPress={async () => { try { const t = await api.startDm(who.user_id); setWho(null); router.push(`/chat/${t}`); } catch (e) { toast(friendlyError(e)); } }} />
          </Row>
        ) : null}
      </Sheet>
      <Sheet open={!!selected} onClose={() => setSel(null)} title={selected?.body} sub={selected ? `${selected.location_name ?? "nearby"} · ${ago(selected.created_at)} ago` : ""}>
        {selected ? <Button label="thanks!" kind="soft" onPress={async () => { await api.thankPin(selected.id).catch(() => {}); toast("sent"); setSel(null); }} /> : null}
        {selected ? <Button label="report" kind="outline" onPress={async () => { await api.report("pin", selected.id, "other").catch(() => {}); toast("reported"); setSel(null); }} /> : null}
      </Sheet>
    <Sheet open={shareOpen} onClose={() => setShareOpen(false)} title="who can see where you are" sub={hidden ? "you're hidden right now" : until > Date.now() ? `sharing until ${new Date(until).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase()}` : "friends can see you"}>
        <Button kind={!hidden && !until ? "ink" : "soft"} label="friends, until i turn it off" onPress={() => share("friends", null)} />
        <Button kind="soft" label="friends, for one hour" onPress={() => share("friends", 1)} />
        <Button kind="soft" label="friends, for four hours" onPress={() => share("friends", 4)} />
        <Button kind={hidden ? "ink" : "outline"} label="nobody · hide me" onPress={() => share("off", null)} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1, height: 46, borderRadius: 12, backgroundColor: c.soft, justifyContent: "center", paddingHorizontal: 12 }}>
            <TextInput accessibilityLabel="Where you are" value={atName} onChangeText={setAtName} placeholder="i'm at… · e.g. the union, folsom" placeholderTextColor={c.ph} maxLength={40} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
          </View>
          <Pressable accessibilityLabel="Set where you are" disabled={!atName.trim()} onPress={async () => { try { await api.setPlaceName(atName); setAtName(""); setShareOpen(false); locs.refetch(); toast("updated · friends see where you are"); } catch (e) { toast(friendlyError(e)); } }} style={{ height: 46, paddingHorizontal: 16, borderRadius: 12, backgroundColor: c.ink, justifyContent: "center", opacity: atName.trim() ? 1 : 0.4 }}><T size={14} weight="bold" color={c.bg}>set</T></Pressable>
        </View>
        <Button kind="outline" label="choose which friends" onPress={() => { setShareOpen(false); router.push("/location-groups"); }} />
      </Sheet>
      <Sheet open={placeOpen} onClose={() => setPlaceOpen(false)} title="save this spot" sub="a shortcut to where you are right now · only you see it. hold a saved place to remove it.">
        <View style={{ height: 48, borderRadius: 12, backgroundColor: c.soft, justifyContent: "center", paddingHorizontal: 12 }}>
          <TextInput value={placeName} onChangeText={setPlaceName} placeholder="name it · e.g. my dorm, the good study room" placeholderTextColor={c.ph} maxLength={40} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        </View>
        <Button label="save" disabled={!placeName.trim()} onPress={async () => { try { await api.savePlace(placeName, spot!.lat, spot!.lng); setPlaceOpen(false); places.refetch(); toast("saved"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      </View>
  );
}
