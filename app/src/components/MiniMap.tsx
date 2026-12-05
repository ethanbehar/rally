import { View } from "react-native";
import { Icon } from "./Icon";
import { MapView } from "./Map";
import { Avatar, T } from "./ui";


/** A task on a map: the price in a small cream pill with a point under it (a heart when it's a favour, not cash). */
/** A paid task (or favor) on the full map, drawn like the event pins beside it: a rounded tile with a soft shadow
 *  and a dark tag under it, here the pay instead of the time. The tile is butter with a dollar sign (or the soft pink
 *  with a heart for a favor). Selected, it lifts a little with a rose ring, like a friend's photo does. */
export function MapTaskPin({ price, on }: { price?: string; on?: boolean }) {
  const cash = !price || price.startsWith("$");
  return (
    <View style={[{ alignItems: "center", transform: [{ scale: on ? 1.12 : 1 }] }, { transitionProperty: "transform", transitionDuration: "260ms", transitionTimingFunction: "cubic-bezier(.3,1.3,.5,1)" } as object]}>
      <View style={{ borderRadius: 14, shadowColor: "#140e0a", shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}>
        <View style={{ width: 50, height: 50, borderRadius: 14, overflow: "hidden", backgroundColor: cash ? "#FFF0C4" : "#ffd5d8", alignItems: "center", justifyContent: "center", borderWidth: on ? 2.5 : 0, borderColor: "#c8878b" }}>
          <Icon name={cash ? "dollar" : "heart"} size={22} color={cash ? "#8A5A12" : "#9C3D52"} solid={!cash} stroke={2.2} />
        </View>
      </View>
      <View style={{ marginTop: -9, paddingHorizontal: 7, height: 18, borderRadius: 9, justifyContent: "center", backgroundColor: "rgba(60,50,46,0.85)" }}><T size={10.5} weight="bold" color="#fffdf6" asis>{cash ? price || "paid" : "favor"}</T></View>
    </View>
  );
}

export function TaskPin({ price, big }: { price?: string; big?: boolean }) {
  const cash = !price || price.startsWith("$");
  const h = big ? 30 : 26;
  return (
    <View style={{ alignItems: "center", ...({ filter: "drop-shadow(0 3px 6px rgba(20,14,10,0.38))" } as object) }}>
      <View style={{ height: h, minWidth: h, paddingHorizontal: cash ? (big ? 11 : 9) : 0, borderRadius: h / 2, backgroundColor: "#fffdf6", alignItems: "center", justifyContent: "center", zIndex: 1 }}>
        {cash ? <T size={big ? 14.5 : 13} weight="black" color="#4E4440" asis>{price || "$"}</T> : <Icon name="heart" size={big ? 15 : 13} color="#c8878b" solid stroke={2.4} />}
      </View>
      <View style={{ width: 9, height: 9, marginTop: -5, borderRadius: 2, backgroundColor: "#fffdf6", transform: [{ rotate: "45deg" }] }} />
    </View>
  );
}

/** The map strip at the top of a task card. */
const CAMPUS = { lat: 42.7302, lng: -73.6788 };

export function MapWindow({ near, at, big, price, who, strip = 92 }: { strip?: number; place?: string; kind?: string; label?: string | null; to?: string | null; near?: { name: string; path: string | null }[]; at?: { lat: number; lng: number } | null; big?: boolean; price?: string; who?: { name: string; path: string | null } }) {
  // always the real night map, the same one the full map draws, centred on the task's spot (or on campus when the
  // task doesn't say where). the marker is the same paid-task marker the full map uses.
  const mapH = big ? 300 : 132;
  const spot = at ?? CAMPUS;
  // where the marker's point sits in the strip that shows above the card
  const PIN_X = 46, PIN_H = 31, tipY = Math.round(strip / 2 + PIN_H / 2);
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "#3f4a5c", overflow: "hidden" }}>
      {/* the map is drawn oversized and slid across so that its centre (the task's spot) lands under the marker */}
      <View style={big ? { position: "absolute", top: 0, left: 0, right: 0, height: mapH } : { position: "absolute", top: tipY - 140, height: 280, width: "200%", right: -PIN_X }}>
        <MapView {...({ dark: true } as object)} style={{ flex: 1 }} scrollEnabled={false} zoomEnabled={false} pitchEnabled={false} rotateEnabled={false} region={{ latitude: spot.lat, longitude: spot.lng, latitudeDelta: at ? 0.005 : 0.009, longitudeDelta: at ? 0.005 : 0.009 }} />
      </View>
      {/* tap for the full map: just the expand arrows, no label or pill */}
      <View style={{ position: "absolute", right: 12, top: 12, ...({ filter: "drop-shadow(0 1px 3px rgba(20,14,10,0.7))" } as object) }}>
        <Icon name="expand" size={big ? 18 : 16} color="#fffdf6" stroke={2.6} />
      </View>
      {big ? (
        /* happening soon: who's asking, sitting on the spot with a pin beside them */
        <View style={{ position: "absolute", left: "50%", top: mapH / 2 - 54, marginLeft: 10 }}>
          <View style={{ position: "absolute", left: 40, top: 30, width: 36, height: 36, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomLeftRadius: 18, borderBottomRightRadius: 3, backgroundColor: "#C98E8E", transform: [{ rotate: "45deg" }] }} />
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: "#fffdf6", alignItems: "center", justifyContent: "center", shadowColor: "#140e0a", shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }}>
            <Avatar name={who?.name ?? "?"} path={who?.path ?? null} size={44} />
          </View>
        </View>
      ) : (
        /* the price is the marker: one small pill off to the left, its point on the task's spot. (where it is, in
           words, is already on the card underneath) */
        <View style={{ position: "absolute", left: PIN_X - 40, width: 80, top: tipY - PIN_H, alignItems: "center" }}><TaskPin price={price} /></View>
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
