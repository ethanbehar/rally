import { View } from "react-native";
import { Icon } from "./Icon";
import { MapView } from "./Map";
import { Avatar, T } from "./ui";


/** The map strip at the top of a task card. */
const CAMPUS = { lat: 42.7302, lng: -73.6788 };

export function MapWindow({ label, to, near, at, big, price, who }: { place?: string; kind?: string; label?: string | null; to?: string | null; near?: { name: string; path: string | null }[]; at?: { lat: number; lng: number } | null; big?: boolean; price?: string; who?: { name: string; path: string | null } }) {
  // always the real night map, the same one the full map draws, centred on the task's spot (or on campus when the
  // task doesn't say where). the marker is the same paid-task marker the full map uses.
  const mapH = big ? 300 : 132;
  const spot = at ?? CAMPUS;
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#3f4a5c", overflow: "hidden" }}>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: mapH }}>
        <MapView {...({ dark: true } as object)} style={{ flex: 1 }} scrollEnabled={false} zoomEnabled={false} pitchEnabled={false} rotateEnabled={false} region={{ latitude: spot.lat, longitude: spot.lng, latitudeDelta: at ? 0.005 : 0.009, longitudeDelta: at ? 0.005 : 0.009 }} />
      </View>
      {big ? (
        <View style={{ position: "absolute", right: 12, top: 12, flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 13, borderRadius: 17, backgroundColor: "rgba(255,253,246,0.88)" }}>
          <Icon name="expand" size={13} color="#4E4440" stroke={2.4} /><T size={14} weight="bold" color="#4E4440">map</T>
        </View>
      ) : (
        <View style={{ position: "absolute", right: 10, top: 10, flexDirection: "row", alignItems: "center", gap: 5, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: "rgba(255,253,246,0.9)", shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }}>
          <Icon name="map" size={12} color="#4E4440" stroke={2.4} /><T size={12} weight="bold" color="#4E4440">map</T>
        </View>
      )}
      {big ? (
        /* happening soon: who's asking, sitting on the spot with a pin beside them */
        <View style={{ position: "absolute", left: "50%", top: mapH / 2 - 54, marginLeft: 10 }}>
          <View style={{ position: "absolute", left: 40, top: 30, width: 36, height: 36, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomLeftRadius: 18, borderBottomRightRadius: 3, backgroundColor: "#C98E8E", transform: [{ rotate: "45deg" }] }} />
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: "#fffdf6", alignItems: "center", justifyContent: "center", shadowColor: "#140e0a", shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }}>
            <Avatar name={who?.name ?? "?"} path={who?.path ?? null} size={44} />
          </View>
        </View>
      ) : (
        <>
          <View style={{ position: "absolute", left: 0, right: 0, top: mapH / 2 - 34, alignItems: "center" }}>
            <View style={{ width: 46, height: 46, borderRadius: 13, borderWidth: 3, borderColor: "#f3ece0", backgroundColor: "#f6dcae", alignItems: "center", justifyContent: "center", shadowColor: "#140e0a", shadowOpacity: 0.32, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }}><Icon name={!price || price.startsWith("$") ? "dollar" : "heart"} size={20} color="#6B4A1A" /></View>
            {price ? <View style={{ marginTop: -8, paddingHorizontal: 7, height: 18, borderRadius: 9, justifyContent: "center", backgroundColor: "#f3ece0" }}><T size={10.5} weight="bold" color="#6B4A1A">{price}</T></View> : null}
          </View>
          {label || !at ? (
            <View style={{ position: "absolute", left: "50%", top: mapH / 2 - 22, marginLeft: 32, maxWidth: 150, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: "rgba(30,20,15,0.62)", justifyContent: "center" }}>
              <T size={12} weight="bold" color="#fffdf6" asis lines={1}>{label ? label + (to ? "  →  " + to : "") : "on campus"}</T>
            </View>
          ) : null}
        </>
      )}
      {near?.length ? (
        <View style={{ position: "absolute", left: 10, top: 10, height: 26, paddingLeft: 3, paddingRight: 9, borderRadius: 13, backgroundColor: "rgba(255,253,246,0.9)", flexDirection: "row", alignItems: "center", gap: 5 }}>
          <View style={{ flexDirection: "row" }}>{near.slice(0, 3).map((f, i) => <View key={i} style={{ marginLeft: i ? -7 : 0, borderRadius: 11, borderWidth: 1.5, borderColor: "#fffdf6" }}><Avatar name={f.name} path={f.path} size={19} /></View>)}</View>
          <T size={11.5} weight="bold" color="#4E4440">{near.length === 1 ? near[0].name.split(" ")[0] + " is nearby" : `${near.length} friends nearby`}</T>
        </View>
      ) : null}
    </View>
  );
}
