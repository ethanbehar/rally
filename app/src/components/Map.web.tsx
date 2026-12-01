// The map on the website: OpenStreetMap tiles drawn with Leaflet (loaded on demand), with the same
// MapView / Marker shape the phone app gets from Apple Maps, so screens don't care which they're on.
import { createContext, forwardRef, useContext, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { View } from "react-native";

type Region = { latitude: number; longitude: number; latitudeDelta?: number; longitudeDelta?: number };
type Ctx = { L: any; map: any } | null;
const MapCtx = createContext<Ctx>(null);

let loading: Promise<any> | null = null;
function loadLeaflet(): Promise<any> {
  const w = window as any;
  if (w.L) return Promise.resolve(w.L);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet"; css.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css";
    document.head.appendChild(css);
    const js = document.createElement("script");
    js.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";
    js.onload = () => resolve(w.L); js.onerror = reject;
    document.head.appendChild(js);
  });
  return loading;
}
const zoomFor = (r: Region) => Math.max(3, Math.min(19, Math.round(Math.log2(360 / (r.longitudeDelta || 0.012))) + 1));

export const MapView = forwardRef(function MapView(
  { style, children, initialRegion, region, scrollEnabled, zoomEnabled }: { style?: any; children?: ReactNode; initialRegion?: Region; region?: Region; scrollEnabled?: boolean; zoomEnabled?: boolean; [k: string]: unknown },
  ref,
) {
  const host = useRef<HTMLDivElement | null>(null);
  const [ctx, setCtx] = useState<Ctx>(null);
  const start = region ?? initialRegion ?? { latitude: 42.7302, longitude: -73.6788, longitudeDelta: 0.012 };

  useEffect(() => {
    let dead = false, map: any = null;
    loadLeaflet().then((L) => {
      if (dead || !host.current) return;
      const still = scrollEnabled === false;
      map = L.map(host.current, { zoomControl: false, dragging: !still, touchZoom: zoomEnabled !== false, scrollWheelZoom: zoomEnabled !== false, doubleClickZoom: zoomEnabled !== false, boxZoom: false, keyboard: !still })
        .setView([start.latitude, start.longitude], zoomFor(start));
      // OpenStreetMap's own tiles: no key needed. Fine at launch size; a busy site should move to a paid tile host.
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
      setCtx({ L, map });
    }).catch(() => {});
    return () => { dead = true; if (map) map.remove(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // follow a controlled region (the pin composer recenters on your spot)
  useEffect(() => { if (ctx && region) ctx.map.setView([region.latitude, region.longitude], zoomFor(region)); }, [ctx, region?.latitude, region?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    animateToRegion: (r: Region) => ctx?.map.flyTo([r.latitude, r.longitude], zoomFor(r), { duration: 0.6 }),
  }), [ctx]);

  return (
    <View style={[{ backgroundColor: "#e8e4dc", overflow: "hidden" }, style]}>
      <div ref={host} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 0 }} />
      <MapCtx.Provider value={ctx}>{ctx ? children : null}</MapCtx.Provider>
    </View>
  );
});

export function Marker({ coordinate, onPress, children }: { coordinate: { latitude: number; longitude: number }; onPress?: () => void; children?: ReactNode; [k: string]: unknown }) {
  const ctx = useContext(MapCtx);
  const [el] = useState(() => document.createElement("div"));
  const press = useRef<(() => void) | undefined>(onPress);
  press.current = onPress;
  useEffect(() => {
    if (!ctx) return;
    const icon = ctx.L.divIcon({ html: el, className: "", iconSize: [0, 0] });
    const mk = ctx.L.marker([coordinate.latitude, coordinate.longitude], { icon, keyboard: false }).addTo(ctx.map);
    mk.on("click", () => press.current?.());
    return () => { mk.remove(); };
  }, [ctx, el, coordinate.latitude, coordinate.longitude]);
  return createPortal(
    <div style={{ position: "absolute", transform: "translate(-50%, -50%)", cursor: onPress ? "pointer" : "default", display: "flex" }}>
      {children ?? <div style={{ width: 18, height: 18, borderRadius: 9, background: "#c8878b", border: "3px solid #fffdf6", boxShadow: "0 2px 6px rgba(40,20,10,.3)" }} />}
    </div>,
    el,
  );
}
export function Callout(_p: { [k: string]: unknown; children?: ReactNode }) { return null; }
