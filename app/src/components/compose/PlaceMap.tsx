// Placing a spot the way a ride app does: the pin stays in the middle and you drag the map under it.
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { MapView } from "@/components/Map";
import { T } from "@/components/ui";
import { useColors, rad, fx } from "@/lib/theme";

export type Spot = { lat: number; lng: number };

/** `start` is where the map opens (changing it re-centres the map). `onMove` gets the spot under the pin each time
 *  the map comes to rest. */
export function PlaceMap({ start, onMove, color, label, height = 150 }: { start: Spot; onMove: (s: Spot) => void; color?: string; label?: string; height?: number }) {
  const c = useColors();
  const born = useRef(Date.now());
  // the map holds still until you ask to move the pin, so scrolling the page past it never drags it by accident
  const [free, setFree] = useState(false);
  return (
    <View {...(free ? ({ dataSet: { noscroll: "1" } } as object) : {})} style={{ height, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.map }}>
      <MapView key={`${start.lat.toFixed(5)},${start.lng.toFixed(5)}`} {...({ dark: true } as object)} style={{ flex: 1 }} zoomEnabled
        initialRegion={{ latitude: start.lat, longitude: start.lng, latitudeDelta: 0.004, longitudeDelta: 0.004 }}
        onRegionChangeComplete={(r) => { if (Date.now() - born.current > 600) onMove({ lat: r.latitude, lng: r.longitude }); }} />
      {/* the pin: its tip sits exactly on the middle of the map */}
      <View pointerEvents="none" style={{ position: "absolute", left: "50%", top: "50%", marginLeft: -19, marginTop: -45, alignItems: "center" }}>
        <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: color ?? c.pink, alignItems: "center", justifyContent: "center", shadowColor: "#1e1612", shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } }}><Icon name="pin" size={16} color={fx.ink} /></View>
        <View style={{ width: 3, height: 7, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, backgroundColor: fx.cream }} />
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: 10, bottom: 10, right: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        {label ? <View style={{ flexShrink: 1, height: 26, paddingLeft: 8, paddingRight: 10, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.94)", flexDirection: "row", alignItems: "center", gap: 5 }}><Icon name="pin" size={12} color={fx.ink} /><T size={12} weight="semi" color={fx.ink} asis lines={1}>{label}</T></View> : <View />}
        <View style={{ flex: 1 }} />
      </View>
      {/* locked: a clear sheet over the map takes the touches, and the page scrolls as if the map were a picture */}
      {free ? null : <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />}
      <Pressable accessibilityRole="button" accessibilityLabel={free ? "Done moving the pin" : "Move the pin"} onPress={() => setFree(!free)} hitSlop={6}
        style={{ position: "absolute", right: 10, bottom: 10, height: 30, paddingHorizontal: 11, borderRadius: rad.sm, backgroundColor: free ? fx.cream : "rgba(30,20,15,0.72)", flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name={free ? "check" : "expand"} size={12} color={free ? fx.ink : fx.cream} stroke={2.4} />
        <T size={12} weight="semi" color={free ? fx.ink : fx.cream}>{free ? "done · drag the map" : "move the pin"}</T>
      </Pressable>
    </View>
  );
}
