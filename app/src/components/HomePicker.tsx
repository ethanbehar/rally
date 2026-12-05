// Where you live: one picker, used from your profile's settings and from the where-you-live space. On campus or off
// (a sliding switch), then your hall (type to find it) or your neighborhood (off a map, or the list under it).
// Nothing is saved until you tap done.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { MapView, Marker } from "@/components/Map";
import * as api from "@/lib/api";
import { tap } from "@/lib/haptics";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";
import { Row, T, useToast } from "./ui";

// roughly where each off-campus area is, so they can be picked off a map. an area that isn't here still shows as a chip
export const AREA_AT: Record<string, [number, number]> = {
  "15th St": [42.7318, -73.6745], "College Ave": [42.7262, -73.6768], "Burdett Ave": [42.734, -73.666], "Sage Ave": [42.7302, -73.6812],
  "Hoosick St": [42.7395, -73.673], "Downtown Troy": [42.731, -73.6905], "Lansingburgh": [42.778, -73.673],
};

export function HomePicker({ onDone, onCancel, onRemove }: { onDone?: () => void; onCancel?: () => void; onRemove?: () => void }) {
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
  // what you've picked, saved only when you tap done
  const [hall, setHall] = useState<string | null>(mine?.kind === "hall" ? mine.id : null);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const halls = all.filter((h) => h.kind === "hall" && h.name.toLowerCase().includes(hallQ.trim().toLowerCase()));
  const area = pick ?? (mine?.kind === "off" ? mine.area : null);
  const slide = useRef(new Animated.Value(offCampus ? 1 : 0)).current;
  useEffect(() => { Animated.timing(slide, { toValue: offCampus ? 1 : 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [offCampus, slide]);
  const [w, setW] = useState(0);
  const choice = offCampus ? (off && area ? { id: off.id, a: area as string | null, label: `off campus · ${area}` } : null) : (hall ? { id: hall, a: null, label: all.find((h) => h.id === hall)?.name ?? "your hall" } : null);
  const changed = !!choice && !(mine && mine.id === choice.id && (mine.kind !== "off" || mine.area === choice.a));
  const done = async () => {
    if (!changed || !choice) { onDone?.(); return; }
    setBusy(true);
    try { await api.joinHome(choice.id, choice.a); await Promise.all([homes.refetch(), qc.invalidateQueries({ queryKey: ["threads"] })]); setPick(null); setHallQ(""); toast(`you're in ${choice.label}`); onDone?.(); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  // the map's middle moved: the nearest area is the one picked
  const nearest = (lat: number, lng: number) => {
    let best: string | null = null, d = Infinity;
    for (const a of off?.areas ?? []) { const p = AREA_AT[a]; if (!p) continue; const x = (p[0] - lat) ** 2 + ((p[1] - lng) * 0.74) ** 2; if (x < d) { d = x; best = a; } }
    if (best && best !== area) { keepScroll(); setPick(best); tap(); }
  };
  // picking an area off the map must not move the page: hold the scroll where it was while the list re-draws
  const mapBox = useRef<View>(null);
  const keepScroll = () => {
    if (Platform.OS !== "web") return;
    let el = (mapBox.current as unknown as HTMLElement | null)?.parentElement ?? null;
    while (el && !(el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    if (!el) return;
    const top = el.scrollTop, box = el;
    const back = () => { if (Math.abs(box.scrollTop - top) > 2) box.scrollTop = top; };
    requestAnimationFrame(() => { back(); requestAnimationFrame(back); });
    setTimeout(back, 120); setTimeout(back, 400);
  };
  const start = mine?.kind === "off" && mine.area && AREA_AT[mine.area] ? AREA_AT[mine.area] : [42.7335, -73.678];
  // one place per row: the name, and a tick on the one that's yours
  const place = (key: string, name: string, sub: string | null, on: boolean, onPress: () => void, last: boolean) => (
    <Pressable key={key} disabled={busy} accessibilityState={{ selected: on }} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 48, paddingHorizontal: 12, backgroundColor: on ? c.soft : pressed ? c.press : "transparent", borderBottomWidth: last ? 0 : 1, borderBottomColor: c.div })}>
      <Icon name={offCampus ? "pin" : "home"} size={15} color={on ? c.ink : c.muted2} />
      <View style={{ flex: 1 }}><T size={14.5} weight={on ? "bold" : "semi"} asis lines={1}>{name}</T>{sub ? <T size={11.5} color={c.muted2}>{sub}</T> : null}</View>
      {on ? <Icon name="check" size={15} color={c.ink} stroke={2.6} /> : null}
    </Pressable>
  );
  const list = { borderRadius: 14, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" as const };
  // the one you've picked stays at the top of the list
  const picked = !hallQ.trim() && hall ? all.find((h) => h.id === hall) : undefined;
  const shown = [...(picked ? [picked] : []), ...(hallQ.trim() ? halls : halls.slice(0, 6)).filter((h) => h.id !== picked?.id)].slice(0, 10);
  const slim = (label: string, onPress: () => void, kind: "plain" | "danger" | "main", disabled?: boolean) => (
    <Pressable key={label} disabled={disabled || busy} onPress={onPress} style={({ pressed }) => ({ flex: 1, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: kind === "main" ? c.ink : c.soft, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 })}>
      <T size={13.5} weight="bold" color={kind === "main" ? c.bg : kind === "danger" ? c.danger : c.ink}>{label}</T>
    </Pressable>
  );
  return (
    <View style={{ gap: 10 }}>
      {/* on campus or off: a two-way switch with a sliding thumb */}
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: "row", height: 40, padding: 3, borderRadius: 12, backgroundColor: c.soft }}>
        {w ? <Animated.View style={{ position: "absolute", top: 3, bottom: 3, left: 3, width: (w - 6) / 2, borderRadius: 10, backgroundColor: c.card, shadowColor: "#28140a", shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, (w - 6) / 2] }) }] }} /> : null}
        {([[false, "on campus"], [true, "off campus"]] as const).map(([v, l]) => (
          <Pressable key={l} accessibilityRole="button" accessibilityState={{ selected: offCampus === v }} onPress={() => { setOffCampus(v); tap(); }} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <T size={13.5} weight="bold" color={offCampus === v ? c.ink : c.muted2}>{l}</T>
          </Pressable>
        ))}
      </View>
      {offCampus ? (off ? (
        <>
          {off.areas.some((a) => AREA_AT[a]) ? (
            <View ref={mapBox} style={{ height: 200, borderRadius: 14, overflow: "hidden", backgroundColor: c.soft }}>
              <MapView {...({ dark: true } as object)} style={{ flex: 1 }} initialRegion={{ latitude: start[0], longitude: start[1], latitudeDelta: 0.03, longitudeDelta: 0.03 }} onRegionChangeComplete={(r: any) => nearest(r.latitude, r.longitude)}>
                {off.areas.filter((a) => AREA_AT[a]).map((a) => (
                  <Marker key={a} coordinate={{ latitude: AREA_AT[a][0], longitude: AREA_AT[a][1] }} onPress={() => { keepScroll(); setPick(a); }}>
                    <View style={{ height: 28, paddingHorizontal: 10, borderRadius: 14, justifyContent: "center", backgroundColor: area === a ? "#4E4440" : "#fffdf6", shadowColor: "#140e0a", shadowOpacity: 0.3, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}><T size={12.5} weight="black" color={area === a ? "#fffdf6" : "#4E4440"} asis>{a}</T></View>
                  </Marker>
                ))}
              </MapView>
              <View pointerEvents="none" style={{ position: "absolute", left: "50%", top: "50%", width: 10, height: 10, marginLeft: -5, marginTop: -5, borderRadius: 5, borderWidth: 2, borderColor: "#4E4440", backgroundColor: "rgba(255,253,246,0.8)" }} />
            </View>
          ) : null}
          <View style={list}>{off.areas.map((a, i) => place(a, a, null, area === a, () => setPick(a), i === off.areas.length - 1))}</View>
        </>
      ) : <T size={13} color={c.muted2}>off-campus areas aren't set up for your school yet. tell us yours at hello@rallyu.app</T>) : (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 42, paddingHorizontal: 12, borderRadius: 12, backgroundColor: c.soft }}>
            <Icon name="search" size={15} color={c.muted2} />
            <TextInput value={hallQ} onChangeText={setHallQ} placeholder="find your hall" placeholderTextColor={c.muted2} autoCapitalize="none" autoCorrect={false} style={{ flex: 1, fontSize: 15, color: c.ink, fontFamily: fonts.body, outlineStyle: "none" } as object} />
          </View>
          {shown.length ? <View style={list}>{shown.map((h, i) => place(h.id, h.name, null, hall === h.id, () => setHall(h.id), i === shown.length - 1))}</View> : null}
          {hallQ.trim() && !halls.length ? <T size={13} color={c.muted2}>no hall by that name</T> : null}
          {!hallQ.trim() && halls.length > 6 ? <T size={12} color={c.muted2}>type to find the other {halls.length - 6}</T> : null}
        </>
      )}
      <T size={12} color={c.muted2}>only people who live there see you in its group. you can switch once a month.</T>
      <Row gap={8}>
        {onCancel ? slim("cancel", onCancel, "plain") : null}
        {onRemove && mine ? slim("remove", onRemove, "danger") : null}
        {slim(busy ? "saving…" : "done", done, "main", !choice)}
      </Row>
    </View>
  );
}
