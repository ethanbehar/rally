import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { MapView, Marker } from "@/components/Map";
import { Avatar, Button, IconButton, Row, Sheet, T, useToast } from "@/components/ui";
import { useFriendLocations, useMe, usePins } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago, firstName } from "@/lib/format";
import { askForLocation, currentSpot, locationLevel, stopSharing, type LocLevel } from "@/lib/location";
import { PIN_STOPS } from "@/lib/pins";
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
      <SafeAreaView edges={["top"]} style={{ position: "absolute", left: 0, right: 0, top: 0 }}>
        <Row style={{ padding: 10 }}>
          <IconButton name="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} bg={c.card} />
          <View style={{ flex: 1 }} />
          <Pressable onPress={async () => {
            try {
              const next = hidden ? "friends" : "off";
              await api.updateMe({ location_mode: next });
              if (next === "off") await stopSharing(); else setLevel(await askForLocation());
              me.refetch(); toast(next === "off" ? "you're hidden · turn it on anytime" : "friends can see you again");
            } catch (e) { toast(friendlyError(e)); }
          }} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: c.card }}>
            <Icon name="eye" size={15} color={hidden ? c.roseInk : c.ink} /><T size={13} weight="black" color={hidden ? c.roseInk : c.ink}>{hidden ? "you're hidden" : "visible to friends"}</T>
          </Pressable>
        </Row>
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
    </View>
  );
}
