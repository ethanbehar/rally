// The map on the website. With an Apple Maps token (EXPO_PUBLIC_MAPKIT_TOKEN) it's Apple's map via
// MapKit JS; without one it falls back to OpenStreetMap tiles drawn with Leaflet. Either way it has the same
// MapView / Marker shape the phone app gets from Apple Maps, so screens don't care which they're on.
import { createContext, forwardRef, useContext, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { View } from "react-native";

type Region = { latitude: number; longitude: number; latitudeDelta?: number; longitudeDelta?: number };
type Ctx = { L?: any; mk?: any; map: any } | null;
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
const APPLE_TOKEN = process.env.EXPO_PUBLIC_MAPKIT_TOKEN;
let appleLoading: Promise<any> | null = null;
/** Apple Maps in the browser (MapKit JS). Only used when EXPO_PUBLIC_MAPKIT_TOKEN is set. */
function loadApple(): Promise<any> {
  const w = window as any;
  if (w.mapkit?.Map) return Promise.resolve(w.mapkit);
  if (appleLoading) return appleLoading;
  appleLoading = new Promise((resolve, reject) => {
    const js = document.createElement("script");
    js.src = "https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js"; js.crossOrigin = "anonymous";
    js.onload = () => { try { w.mapkit.init({ authorizationCallback: (done: (t: string) => void) => done(APPLE_TOKEN!) }); resolve(w.mapkit); } catch (e) { reject(e); } };
    js.onerror = reject;
    document.head.appendChild(js);
  });
  return appleLoading;
}
const zoomFor = (r: Region) => Math.max(3, Math.min(19, Math.round(Math.log2(360 / (r.longitudeDelta || 0.012))) + 1));

export const MapView = forwardRef(function MapView(
  { style, children, initialRegion, region, scrollEnabled, zoomEnabled, dark }: { style?: any; children?: ReactNode; initialRegion?: Region; region?: Region; scrollEnabled?: boolean; zoomEnabled?: boolean; dark?: boolean; [k: string]: unknown },
  ref,
) {
  const host = useRef<HTMLDivElement | null>(null);
  const [ctx, setCtx] = useState<Ctx>(null);
  const start = region ?? initialRegion ?? { latitude: 42.7302, longitude: -73.6788, longitudeDelta: 0.012 };

  useEffect(() => {
    let dead = false, map: any = null;
    const apple = APPLE_TOKEN ? loadApple().then((mk) => {
      if (dead || !host.current) return true;
      const span = start.longitudeDelta || 0.012;
      map = new mk.Map(host.current, {
        region: new mk.CoordinateRegion(new mk.Coordinate(start.latitude, start.longitude), new mk.CoordinateSpan(start.latitudeDelta || span, span)),
        showsCompass: mk.FeatureVisibility.Hidden, showsZoomControl: false, showsMapTypeControl: false,
        isScrollEnabled: scrollEnabled !== false, isZoomEnabled: zoomEnabled !== false, isRotationEnabled: false,
      });
      map.__apple = true;
      setCtx({ mk, map });
      return true;
    }).catch(() => false) : Promise.resolve(false);
    apple.then((ok) => ok ? null : loadLeaflet()).then((L) => {
      if (!L) return;
      if (dead || !host.current) return;
      const still = scrollEnabled === false;
      map = L.map(host.current, { zoomControl: false, dragging: !still, touchZoom: zoomEnabled !== false, scrollWheelZoom: zoomEnabled !== false, doubleClickZoom: zoomEnabled !== false, boxZoom: false, keyboard: !still })
        .setView([start.latitude, start.longitude], zoomFor(start));
      // OpenStreetMap's own tiles: no key needed. Fine at launch size; a busy site should move to a paid tile host.
      const credit = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
      if (dark) {
        // the friends map wears the prototype's night look. each tile is drawn as a background and multiplied
        // with slate blue, which turns the ground slate, parks dark teal and water navy. (a plain colour blend
        // is used because it behaves the same in every browser, including the iphone's.)
        const Night = L.GridLayer.extend({
          createTile(coords: { x: number; y: number; z: number }) {
            const d = document.createElement("div");
            d.style.cssText = `background-image:url(https://tile.openstreetmap.org/${coords.z}/${coords.x}/${coords.y}.png);background-size:cover;background-color:#46506c;background-blend-mode:multiply`;
            return d;
          },
        });
        new Night({ maxZoom: 19, attribution: credit }).addTo(map);
        const at = host.current?.querySelector(".leaflet-control-attribution") as HTMLElement | null;
        if (at) { at.style.background = "rgba(40,46,60,0.6)"; at.style.color = "#cfd6e4"; at.style.fontSize = "9px"; }
      } else L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: credit }).addTo(map);
      setCtx({ L, map });
    }).catch(() => {});
    return () => { dead = true; if (map) (map.__apple ? map.destroy() : map.remove()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // follow a controlled region (the pin composer recenters on your spot)
  useEffect(() => {
    if (!ctx || !region) return;
    if (ctx.mk) ctx.map.setCenterAnimated(new ctx.mk.Coordinate(region.latitude, region.longitude), true);
    else ctx.map.setView([region.latitude, region.longitude], zoomFor(region));
  }, [ctx, region?.latitude, region?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    animateToRegion: (r: Region) => (ctx?.mk ? ctx.map.setCenterAnimated(new ctx.mk.Coordinate(r.latitude, r.longitude), true) : ctx?.map.flyTo([r.latitude, r.longitude], zoomFor(r), { duration: 0.6 })),
  }), [ctx]);

  return (
    <View style={[{ backgroundColor: dark ? "#3f4a5c" : "#e8e4dc", overflow: "hidden" }, style]}>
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
  // the marker is made once; when the person moves it is slid to the new spot rather than rebuilt
  const made = useRef<{ mk?: any; an?: any } | null>(null);
  useEffect(() => {
    if (!ctx) return;
    if (ctx.mk) {
      const wrap = document.createElement("div");
      wrap.style.cssText = "width:0;height:0;position:relative";
      wrap.appendChild(el);
      wrap.addEventListener("click", () => press.current?.());
      const an = new ctx.mk.Annotation(new ctx.mk.Coordinate(coordinate.latitude, coordinate.longitude), () => wrap, { anchorOffset: new DOMPoint(0, 0) });
      ctx.map.addAnnotation(an);
      made.current = { an };
      return () => { made.current = null; ctx.map.removeAnnotation(an); };
    }
    const icon = ctx.L.divIcon({ html: el, className: "", iconSize: [0, 0] });
    const mk = ctx.L.marker([coordinate.latitude, coordinate.longitude], { icon, keyboard: false }).addTo(ctx.map);
    mk.on("click", () => press.current?.());
    made.current = { mk };
    return () => { made.current = null; mk.remove(); };
  }, [ctx, el]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = made.current;
    if (!m || !ctx) return;
    if (m.mk) m.mk.setLatLng([coordinate.latitude, coordinate.longitude]);
    else if (m.an && ctx.mk) m.an.coordinate = new ctx.mk.Coordinate(coordinate.latitude, coordinate.longitude);
  }, [ctx, coordinate.latitude, coordinate.longitude]);
  return createPortal(
    <div style={{ position: "absolute", transform: "translate(-50%, -50%)", cursor: onPress ? "pointer" : "default", display: "flex" }}>
      {children ?? <div style={{ width: 18, height: 18, borderRadius: 9, background: "#c8878b", border: "3px solid #fffdf6", boxShadow: "0 2px 6px rgba(40,20,10,.3)" }} />}
    </div>,
    el,
  );
}
export function Callout(_p: { [k: string]: unknown; children?: ReactNode }) { return null; }
