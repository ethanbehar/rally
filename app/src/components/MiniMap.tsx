import { Text, View } from "react-native";
import { fonts, rad, fx } from "@/lib/theme";
import { Icon } from "./Icon";
import { MapView } from "./Map";
import { Avatar, T } from "./ui";


/** A task on the map: a rounded tile like an event's, a "$" (set the same way as the letters on a default profile
 *  photo) for paid ones and a handshake for favours, with the price underneath. `count` is how many tasks share this
 *  spot (one building): a little number on the corner. */
export function MapTaskPin({ price, on, size = 50, count }: { price?: string; on?: boolean; size?: number; count?: number }) {
  const cash = !price || price.startsWith("$");
  const r = Math.round(size * 0.28);
  return (
    <View style={[{ alignItems: "center", transform: [{ scale: on ? 1.12 : 1 }] }, { transitionProperty: "transform", transitionDuration: "240ms", transitionTimingFunction: "cubic-bezier(.3,1.2,.5,1)" } as object]}>
      <View style={{ borderRadius: r, shadowColor: fx.shadowDeep, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}>
        <View style={{ width: size, height: size, borderRadius: r, overflow: "hidden", backgroundColor: cash ? fx.denim : fx.denimSoft, alignItems: "center", justifyContent: "center", borderWidth: 2.5, borderColor: on ? fx.cream : "rgba(255,255,255,0.55)", transitionProperty: "border-color", transitionDuration: "240ms" } as object}>
          {cash ? <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.displayBold, fontSize: Math.round(size * 0.46), lineHeight: Math.round(size * 0.56), color: fx.cream, includeFontPadding: false } as object}>$</Text>
            : <Icon name="handshake" size={Math.round(size * 0.5)} color={fx.denim} stroke={2} />}
        </View>
      </View>
      {count && count > 1 ? (
        <View style={{ position: "absolute", top: -6, right: -8, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: fx.ink, borderWidth: 2, borderColor: fx.cream, alignItems: "center", justifyContent: "center" }}>
          <T size={10.5} weight="black" color={fx.cream} style={{ lineHeight: 12 }}>{count}</T>
        </View>
      ) : null}
      <View style={{ marginTop: -Math.round(size * 0.18), paddingHorizontal: size < 40 ? 5 : 7, height: size < 40 ? 15 : 18, borderRadius: rad.sm, justifyContent: "center", backgroundColor: "rgba(60,50,46,0.85)" }}><T size={size < 40 ? 9.5 : 10.5} weight="bold" color={fx.cream} asis>{count && count > 1 && !on ? `${count} tasks` : cash ? price || "paid" : "favor"}</T></View>
    </View>
  );
}

export function TaskPin({ price, big }: { price?: string; big?: boolean }) {
  const cash = !price || price.startsWith("$");
  const h = big ? 30 : 26;
  return (
    <View style={{ alignItems: "center", ...({ filter: "drop-shadow(0 3px 6px rgba(20,14,10,0.38))" } as object) }}>
      <View style={{ height: h, minWidth: h, paddingHorizontal: cash ? (big ? 11 : 9) : 0, borderRadius: h / 2, backgroundColor: fx.cream, alignItems: "center", justifyContent: "center", zIndex: 1 }}>
        {cash ? <T size={big ? 14.5 : 13} weight="black" color={fx.denim} asis>{price || "$"}</T> : <Icon name="handshake" size={big ? 16 : 14} color={fx.denim} stroke={2.2} />}
      </View>
      <View style={{ width: 9, height: 9, marginTop: -5, borderRadius: 2, backgroundColor: fx.cream, transform: [{ rotate: "45deg" }] }} />
    </View>
  );
}

/** The map strip at the top of a task card. */
import { CAMPUS_AT as CAMPUS } from "@/lib/places";

export function MapWindow({ near, at, big, price, who, strip = 92 }: { strip?: number; place?: string; kind?: string; label?: string | null; to?: string | null; near?: { name: string; path: string | null }[]; at?: { lat: number; lng: number } | null; big?: boolean; price?: string; who?: { name: string; path: string | null } }) {
  // always the real night map, the same one the full map draws, centred on the task's spot (or on campus when the
  // task doesn't say where). the marker is the same paid-task marker the full map uses.
  const mapH = big ? 600 : 132;   // big: the map runs under the whole card (the frosted card sits on it)
  const spot = at ?? CAMPUS;
  // where the marker's point sits in the strip that shows above the card
  const PIN_X = 46, TILE = 34, tipY = Math.round(strip / 2);
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: fx.slate, overflow: "hidden" }}>
      {/* the map is drawn oversized and slid across so that its centre (the task's spot) lands under the marker */}
      <View style={big ? { position: "absolute", top: 0, left: 0, right: 0, height: mapH } : { position: "absolute", top: tipY - 300, height: 600, width: "200%", right: -PIN_X }}>
        <MapView {...({ dark: true } as object)} style={{ flex: 1 }} scrollEnabled={false} zoomEnabled={false} pitchEnabled={false} rotateEnabled={false} region={{ latitude: spot.lat, longitude: spot.lng, latitudeDelta: at ? 0.005 : 0.009, longitudeDelta: at ? 0.005 : 0.009 }} />
      </View>
      {/* tap for the full map: just the expand arrows, no label or pill */}
      <View style={{ position: "absolute", right: 12, top: 12, ...({ filter: "drop-shadow(0 1px 3px rgba(20,14,10,0.7))" } as object) }}>
        <Icon name="expand" size={big ? 18 : 16} color={fx.cream} stroke={2.6} />
      </View>
      {big ? (
        /* happening soon: who's asking, sitting on the spot with a pin beside them */
        <View style={{ position: "absolute", left: "50%", top: 80, marginLeft: 10 }}>
          <View style={{ position: "absolute", left: 40, top: 30, width: 36, height: 36, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomLeftRadius: 18, borderBottomRightRadius: 3, backgroundColor: fx.roseDusk, transform: [{ rotate: "45deg" }] }} />
          <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: fx.cream, alignItems: "center", justifyContent: "center", shadowColor: fx.shadowDeep, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }}>
            <Avatar name={who?.name ?? "?"} path={who?.path ?? null} size={44} />
          </View>
        </View>
      ) : (
        /* the price is the marker: one small pill off to the left, its point on the task's spot. (where it is, in
           words, is already on the card underneath) */
        <View style={{ position: "absolute", left: PIN_X - 40, width: 80, top: tipY - TILE / 2, alignItems: "center" }}><MapTaskPin price={price} size={TILE} /></View>
      )}
      {near?.length ? (
        <View style={{ position: "absolute", left: 10, top: 10, height: 26, paddingLeft: 3, paddingRight: 9, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.9)", flexDirection: "row", alignItems: "center", gap: 5 }}>
          <View style={{ flexDirection: "row" }}>{near.slice(0, 3).map((f, i) => <View key={i} style={{ marginLeft: i ? -7 : 0, borderRadius: rad.md, borderWidth: 1.5, borderColor: fx.cream }}><Avatar name={f.name} path={f.path} size={19} /></View>)}</View>
          <T size={11.5} weight="bold" color={fx.ink}>{near.length === 1 ? near[0].name.split(" ")[0] + " is nearby" : `${near.length} friends nearby`}</T>
        </View>
      ) : null}
    </View>
  );
}
