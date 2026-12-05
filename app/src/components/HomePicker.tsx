// Where you live: one picker, used from your profile's settings and from the where-you-live space. Your hall (type
// to find it), or off campus by neighborhood, picked off a map: moving the map picks the area nearest its middle,
// and a button confirms it. Halls switch the moment you tap one.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { MapView, Marker } from "@/components/Map";
import * as api from "@/lib/api";
import { tap } from "@/lib/haptics";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Button, Field, Row, T, Toggle as Switch, useToast } from "./ui";

// roughly where each off-campus area is, so they can be picked off a map. an area that isn't here still shows as a chip
export const AREA_AT: Record<string, [number, number]> = {
  "15th St": [42.7318, -73.6745], "College Ave": [42.7262, -73.6768], "Burdett Ave": [42.734, -73.666], "Sage Ave": [42.7302, -73.6812],
  "Hoosick St": [42.7395, -73.673], "Downtown Troy": [42.731, -73.6905], "Lansingburgh": [42.778, -73.673],
};

export function HomePicker({ onDone }: { onDone?: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const homes = useQuery({ queryKey: ["homes"], queryFn: api.homes });
  const mine = homes.data?.mine ?? null;
  const all = homes.data?.homes ?? [];
  const off = all.find((h) => h.kind === "off");
  const [offCampus, setOffCampus] = useState(mine?.kind === "off");
  useEffect(() => { if (mine) setOffCampus(mine.kind === "off"); }, [mine?.kind]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [hallQ, setHallQ] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const halls = all.filter((h) => h.kind === "hall" && h.name.toLowerCase().includes(hallQ.trim().toLowerCase()));
  const area = pick ?? (mine?.kind === "off" ? mine.area : null);
  const join = async (id: string, a: string | null, label: string) => {
    setBusy(true);
    try { await api.joinHome(id, a); await Promise.all([homes.refetch(), qc.invalidateQueries({ queryKey: ["threads"] })]); setPick(null); setHallQ(""); toast(`you're in ${label}`); onDone?.(); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  // the map's middle moved: the nearest area is the one picked
  const nearest = (lat: number, lng: number) => {
    let best: string | null = null, d = Infinity;
    for (const a of off?.areas ?? []) { const p = AREA_AT[a]; if (!p) continue; const x = (p[0] - lat) ** 2 + ((p[1] - lng) * 0.74) ** 2; if (x < d) { d = x; best = a; } }
    if (best && best !== area) { setPick(best); tap(); }
  };
  const chip = (on: boolean) => ({ height: 34, paddingHorizontal: 12, borderRadius: 10, justifyContent: "center", borderWidth: 1.5, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card } as const);
  const start = mine?.kind === "off" && mine.area && AREA_AT[mine.area] ? AREA_AT[mine.area] : [42.7335, -73.678];
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ minHeight: 40 }}>
        <T size={15} weight="bold" style={{ flex: 1 }}>i live off campus</T>
        <Switch accessibilityLabel="I live off campus" value={offCampus} trackColor={{ true: c.money, false: c.grey1 }} onValueChange={setOffCampus} />
      </Row>
      {offCampus ? (off ? (
        <>
          {off.areas.some((a) => AREA_AT[a]) ? (
            <View style={{ height: 230, borderRadius: 16, overflow: "hidden", backgroundColor: c.soft }}>
              <MapView style={{ flex: 1 }} initialRegion={{ latitude: start[0], longitude: start[1], latitudeDelta: 0.03, longitudeDelta: 0.03 }} onRegionChangeComplete={(r: any) => nearest(r.latitude, r.longitude)}>
                {off.areas.filter((a) => AREA_AT[a]).map((a) => (
                  <Marker key={a} coordinate={{ latitude: AREA_AT[a][0], longitude: AREA_AT[a][1] }} onPress={() => setPick(a)}>
                    <View style={{ height: 28, paddingHorizontal: 10, borderRadius: 14, justifyContent: "center", backgroundColor: area === a ? "#4E4440" : "#fffdf6", shadowColor: "#140e0a", shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}><T size={12.5} weight="black" color={area === a ? "#fffdf6" : "#4E4440"} asis>{a}</T></View>
                  </Marker>
                ))}
              </MapView>
              {/* the map's middle, where "nearest" is measured from */}
              <View pointerEvents="none" style={{ position: "absolute", left: "50%", top: "50%", width: 10, height: 10, marginLeft: -5, marginTop: -5, borderRadius: 5, borderWidth: 2, borderColor: "#4E4440", backgroundColor: "rgba(255,253,246,0.8)" }} />
            </View>
          ) : null}
          <T size={12} color={c.muted2}>move the map to your street, or pick your area here</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {off.areas.map((a) => <Pressable key={a} disabled={busy} onPress={() => setPick(a)} style={chip(area === a)}><T size={13.5} weight="bold" asis color={area === a ? c.bg : c.ink}>{a}</T></Pressable>)}
          </View>
          {area && !(mine?.kind === "off" && mine.area === area) ? <Button label={`i live around ${area}`} disabled={busy} onPress={() => join(off.id, area, `off campus · ${area}`)} /> : null}
        </>
      ) : <T size={13} color={c.muted2}>off-campus areas aren't set up for your school yet. tell us yours at hello@rallyu.app</T>) : (
        <>
          <Field value={hallQ} onChangeText={setHallQ} placeholder="type your hall" autoCapitalize="none" autoCorrect={false} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {(hallQ.trim() ? halls : halls.slice(0, 8)).slice(0, 14).map((h) => <Pressable key={h.id} disabled={busy} onPress={() => join(h.id, null, h.name)} style={chip(mine?.id === h.id)}><T size={13.5} weight="bold" asis color={mine?.id === h.id ? c.bg : c.ink}>{h.name}</T></Pressable>)}
            {hallQ.trim() && !halls.length ? <T size={13} color={c.muted2}>no hall by that name</T> : null}
          </View>
        </>
      )}
    </View>
  );
}
