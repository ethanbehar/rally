import { Image } from "expo-image";
import { View } from "react-native";
import { useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { MapView } from "./Map";
import { Avatar, T } from "./ui";

const MAP = require("../../assets/campusmap.jpg");
const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h; };

/** The campus map behind a task card, as in the prototype: a window onto the campus map picture, a rose pin
 *  with the kind of task beside it, and a "map" chip. Which part of campus shows comes from the place name,
 *  so the same place always shows the same view. */
export function MapWindow({ place, kind, label, to, near, at, big }: { place: string; kind?: "pickup" | "service" | string; label?: string | null; to?: string | null; near?: { name: string; path: string | null }[]; at?: { lat: number; lng: number } | null; big?: boolean }) {
  const c = useColors();
  const h = hash(place || "campus");
  const x = 60 + ((h * 37) % 360), y = 700 + ((h * 53) % 500);
  // with a real spot the card shows the same night map the full map does, centred on it; the pin sits at that centre
  const mapH = big ? 300 : 132;
  const pin = at ? 50 : 30 + (h % 40);   // percent from the left
  const py = at ? mapH / 2 - 36 : 30;     // top of the pin
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#3f4a5c", overflow: "hidden" }}>
      {at ? (
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: mapH }}>
          <MapView {...({ dark: true } as object)} style={{ flex: 1 }} scrollEnabled={false} zoomEnabled={false} pitchEnabled={false} rotateEnabled={false} region={{ latitude: at.lat, longitude: at.lng, latitudeDelta: 0.005, longitudeDelta: 0.005 }} />
        </View>
      ) : <Image source={MAP} style={{ position: "absolute", width: 820, height: 1783, left: -x, top: -y }} contentFit="cover" />}
      <View style={{ position: "absolute", right: 10, top: 10, flexDirection: "row", alignItems: "center", gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: "rgba(255,253,246,0.9)", shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }}>
        <Icon name="map" size={12} color="#4E4440" stroke={2.4} /><T size={12} weight="bold" color="#4E4440">map</T>
      </View>
      <View style={{ position: "absolute", left: `${pin}%`, top: py - 8, marginLeft: -62, width: 46, height: 46, borderRadius: 23, backgroundColor: "#fffdf6", alignItems: "center", justifyContent: "center", transform: [{ rotate: "-10deg" }], shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }}>
        <Icon name={kind === "pickup" ? "box" : "tool"} size={22} color="#4E4440" />
      </View>
      <View style={{ position: "absolute", left: `${pin}%`, top: py, marginLeft: -15, width: 30, height: 30, borderTopLeftRadius: 15, borderTopRightRadius: 15, borderBottomRightRadius: 15, borderBottomLeftRadius: 0, backgroundColor: c.rose ?? "#c8878b", transform: [{ rotate: "-45deg" }], shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }} />
      {/* what's there: the place by the pin, where a pickup is headed, and friends who are close by */}
      {label ? (
        <View style={{ position: "absolute", left: `${pin}%`, top: py + 4, marginLeft: 22, maxWidth: 170, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: "rgba(30,20,15,0.62)", justifyContent: "center" }}>
          <T size={12} weight="bold" color="#fffdf6" asis lines={1}>{label}{to ? "  →  " + to : ""}</T>
        </View>
      ) : null}
      {near?.length ? (
        <View style={{ position: "absolute", left: 10, top: 10, height: 26, paddingLeft: 3, paddingRight: 9, borderRadius: 13, backgroundColor: "rgba(255,253,246,0.9)", flexDirection: "row", alignItems: "center", gap: 5 }}>
          <View style={{ flexDirection: "row" }}>{near.slice(0, 3).map((f, i) => <View key={i} style={{ marginLeft: i ? -7 : 0, borderRadius: 11, borderWidth: 1.5, borderColor: "#fffdf6" }}><Avatar name={f.name} path={f.path} size={19} /></View>)}</View>
          <T size={11.5} weight="bold" color="#4E4440">{near.length === 1 ? near[0].name.split(" ")[0] + " is nearby" : `${near.length} friends nearby`}</T>
        </View>
      ) : null}
    </View>
  );
}
