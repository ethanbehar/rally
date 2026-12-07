// The map on the website. With an Apple Maps token (EXPO_PUBLIC_MAPKIT_TOKEN) it's Apple's map via
// MapKit JS; without one it falls back to OpenStreetMap tiles drawn with Leaflet. Either way it has the same
// MapView / Marker shape the phone app gets from Apple Maps, so screens don't care which they're on.
import { createContext, forwardRef, useContext, useEffect, useImperativeHandle, useRef, useState, type ReactNode, useMemo } from "react";
import { createPortal } from "react-dom";
import { View } from "react-native";

import { fx } from "@/lib/theme";
type Region = { latitude: number; longitude: number; latitudeDelta?: number; longitudeDelta?: number };
type Ctx = { L?: any; mk?: any; map?: any; still?: boolean; host?: any; at?: any; z?: number } | null;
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
// Apple Maps tokens: a fixed one from the site's settings if there is one, otherwise short-lived ones signed by
// our own server (the mapkit-token function). No token at all means Apple Maps isn't set up; use the built-in map.
let held: { t: string; exp: number } | null = null, noApple = false, asking: Promise<string | null> | null = null;
function appleToken(): Promise<string | null> {
  if (APPLE_TOKEN) return Promise.resolve(APPLE_TOKEN);
  if (noApple) return Promise.resolve(null);
  if (held && held.exp - Date.now() > 90_000) return Promise.resolve(held.t);
  if (asking) return asking;
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL, anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !anon) { noApple = true; return Promise.resolve(null); }
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 4000);
  asking = fetch(`${base}/functions/v1/mapkit-token`, { method: "POST", signal: ctl.signal, headers: { apikey: anon, Authorization: `Bearer ${anon}`, "Content-Type": "application/json" }, body: "{}" })
    .then((r) => r.json()).then((d: { token?: string | null; expires?: number }) => {
      if (d?.token) { held = { t: d.token, exp: d.expires ?? Date.now() + 25 * 60_000 }; return d.token; }
      noApple = true; return null;
    }).catch(() => { noApple = true; return null; }).finally(() => { clearTimeout(timer); asking = null; });
  return asking;
}
// Still pictures of Apple's map, for the small previews. A feed can hold dozens of them and a phone only allows a
// handful of live maps at once, so a preview is one image, not a map. The server signs each picture's address.
const snaps = new Map<string, Promise<string | null>>();
function appleSnapshot(lat: number, lng: number, z: number, w: number, h: number, dark: boolean): Promise<string | null> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)},${z},${w},${h},${dark ? 1 : 0}`;
  const had = snaps.get(key); if (had) return had;
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL, anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const p = fetch(`${base}/functions/v1/mapkit-token`, { method: "POST", headers: { apikey: anon!, Authorization: `Bearer ${anon}`, "Content-Type": "application/json" }, body: JSON.stringify({ snapshot: { lat, lng, z, w, h, dark } }) })
    .then((r) => r.json()).then((d: { url?: string | null }) => d?.url ?? null).catch(() => null);
  snaps.set(key, p);
  return p;
}
/** Where a coordinate lands in a still picture centred on `c` at zoom `z`, in pixels from its middle. */
function offsetPx(c: { latitude: number; longitude: number }, z: number, at: { latitude: number; longitude: number }) {
  const world = 256 * Math.pow(2, z), y = (la: number) => Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360));
  return { x: ((at.longitude - c.longitude) / 360) * world, y: -((y(at.latitude) - y(c.latitude)) / (2 * Math.PI)) * world };
}
let appleLoading: Promise<any> | null = null;
/** Apple Maps in the browser (MapKit JS). Resolves only when there is a token to run it with. */
function loadApple(): Promise<any> {
  const w = window as any;
  if (w.mapkit?.Map) return Promise.resolve(w.mapkit);
  if (appleLoading) return appleLoading;
  appleLoading = appleToken().then((first) => {
    if (!first) throw new Error("no apple maps token");
    return new Promise((resolve, reject) => {
      const js = document.createElement("script");
      js.src = "https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js"; js.crossOrigin = "anonymous";
      js.onload = () => { try { w.mapkit.init({ authorizationCallback: (done: (t: string) => void) => { appleToken().then((t) => done(t ?? first)); } }); resolve(w.mapkit); } catch (e) { reject(e); } };
      js.onerror = reject;
      document.head.appendChild(js);
    });
  });
  appleLoading.catch(() => { appleLoading = null; });
  return appleLoading;
}
const zoomFor = (r: Region) => Math.max(3, Math.min(19, Math.round(Math.log2(360 / (r.longitudeDelta || 0.012))) + 1));

export const MapView = forwardRef(function MapView(
  { style, children, initialRegion, region, scrollEnabled, zoomEnabled, dark, onRegionChangeComplete, onRegionChange, onMapReady, keepTo, mapPadding }: { mapPadding?: { top?: number; right?: number; bottom?: number; left?: number }; keepTo?: { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number } | null; style?: any; children?: ReactNode; initialRegion?: Region; region?: Region; scrollEnabled?: boolean; zoomEnabled?: boolean; dark?: boolean; onRegionChange?: (r: Region) => void; onRegionChangeComplete?: (r: Region) => void; onMapReady?: () => void; [k: string]: unknown },
  ref,
) {
  const host = useRef<HTMLDivElement | null>(null);
  const cb = useRef<{ move?: (r: Region) => void; moving?: (r: Region) => void; ready?: () => void }>({});
  cb.current = { move: onRegionChangeComplete, moving: onRegionChange, ready: onMapReady };
  const [ctx, setCtx] = useState<Ctx>(null);
  const start = region ?? initialRegion ?? { latitude: 42.7302, longitude: -73.6788, longitudeDelta: 0.012 };

  const now = useRef(start); now.current = region ?? start;
  useEffect(() => {
    let dead = false, map: any = null, ro: ResizeObserver | null = null;
    // a map nobody can move is a preview: with Apple Maps set up it's a still picture (see appleSnapshot)
    const preview = scrollEnabled === false && zoomEnabled === false;
    const apple = preview ? appleToken().then((t) => {
      if (!t || dead || !host.current) return !!t;
      setCtx({ still: true, host: host.current });
      setTimeout(() => cb.current.ready?.(), 50);
      return true;
    }) : loadApple().then((mk) => {
      if (dead || !host.current) return true;
      const span = start.longitudeDelta || 0.012;
      map = new mk.Map(host.current, {
        region: new mk.CoordinateRegion(new mk.Coordinate(start.latitude, start.longitude), new mk.CoordinateSpan(start.latitudeDelta || span, span)),
        showsCompass: mk.FeatureVisibility.Hidden, showsZoomControl: false, showsMapTypeControl: false,
        isScrollEnabled: scrollEnabled !== false, isZoomEnabled: zoomEnabled !== false, isRotationEnabled: false,
        showsPointsOfInterest: true, showsUserLocationControl: false,
        ...(dark ? { colorScheme: mk.Map.ColorSchemes.Dark } : {}),
      });
      map.__apple = true;
      // the friends map is about people and places you put there, not every shop: leave Apple's own pins off it,
      // and keep Apple's logo clear of the sheet at the bottom
      try { if (dark) map.pointOfInterestFilter = mk.PointOfInterestFilter.excludingAllCategories; } catch { /* older MapKit */ }
      try { if (mapPadding) map.padding = new mk.Padding(mapPadding.top ?? 0, mapPadding.right ?? 0, mapPadding.bottom ?? 0, mapPadding.left ?? 0); } catch { /* older MapKit */ }
      // Apple only says when a move starts and ends, so while one is under way the middle is read a few times a second
      let tick: ReturnType<typeof setInterval> | null = null;
      const stopTick = () => { if (tick) { clearInterval(tick); tick = null; } };
      map.addEventListener("region-change-start", () => { stopTick(); if (!cb.current.moving) return; tick = setInterval(() => { if (dead) return stopTick(); const r = map.region; cb.current.moving?.({ latitude: r.center.latitude, longitude: r.center.longitude, latitudeDelta: r.span.latitudeDelta, longitudeDelta: r.span.longitudeDelta }); }, 90); });
      map.addEventListener("region-change-end", stopTick);
      map.addEventListener("region-change-end", () => { const r = map.region; cb.current.move?.({ latitude: r.center.latitude, longitude: r.center.longitude, latitudeDelta: r.span.latitudeDelta, longitudeDelta: r.span.longitudeDelta }); });
      setTimeout(() => cb.current.ready?.(), 350);
      setCtx({ mk, map });
      return true;
    }).catch(() => false);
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
            // the tile is laid over itself before the tint: that deepens buildings and parks against the ground and roads,
            // so they read as shapes instead of melting into one slate
            const u = `url(https://tile.openstreetmap.org/${coords.z}/${coords.x}/${coords.y}.png)`;
            d.style.cssText = `background-image:${u},${u},${u};background-size:cover;background-color:#6f7ea8;background-blend-mode:multiply,multiply,multiply`;
            return d;
          },
        });
        new Night({ maxZoom: 19, attribution: credit }).addTo(map);
        const at = host.current?.querySelector(".leaflet-control-attribution") as HTMLElement | null;
        if (at) { at.style.background = "rgba(40,46,60,0.6)"; at.style.color = "#cfd6e4"; at.style.fontSize = "9px"; }
      } else L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: credit }).addTo(map);
      // OpenStreetMap's licence needs its credit on the map; it doesn't need Leaflet's. kept small and quiet in the corner
      try { map.attributionControl.setPrefix(false); } catch { /* older leaflet */ }
      const credEl = host.current?.querySelector(".leaflet-control-attribution") as HTMLElement | null;
      if (credEl) { credEl.style.background = "transparent"; credEl.style.fontSize = "8px"; credEl.style.opacity = "0.55"; credEl.style.padding = "0 4px"; credEl.style.lineHeight = "12px"; }
      // tell the screen when the map has settled somewhere new, and when it's first drawn
      // a map drawn while its page was hidden or half laid out (a card in the feed while another screen is open)
      // only fills part of its box. whenever the box changes size, measure again; a preview also recentres on its spot.
      if (typeof ResizeObserver !== "undefined") {
        let last = "";
        ro = new ResizeObserver(() => {
          const el = host.current; if (!el || !map) return;
          const k = el.clientWidth + "x" + el.clientHeight; if (k === last || !el.clientWidth || !el.clientHeight) return; last = k;
          try { map.invalidateSize({ animate: false }); if (still) { const r = now.current; map.setView([r.latitude, r.longitude], zoomFor(r), { animate: false }); } } catch { /* the map is going away */ }
        });
        ro.observe(host.current);
      }
      let lastMove = 0;
      map.on("move", () => { if (!cb.current.moving || Date.now() - lastMove < 90) return; lastMove = Date.now(); const cc = map.getCenter(), b = map.getBounds(); cb.current.moving({ latitude: cc.lat, longitude: cc.lng, latitudeDelta: b.getNorth() - b.getSouth(), longitudeDelta: b.getEast() - b.getWest() }); });
      map.on("moveend", () => { const cc = map.getCenter(), b = map.getBounds(); cb.current.move?.({ latitude: cc.lat, longitude: cc.lng, latitudeDelta: b.getNorth() - b.getSouth(), longitudeDelta: b.getEast() - b.getWest() }); });
      setTimeout(() => cb.current.ready?.(), 350);
      setCtx({ L, map });
    }).catch(() => { cb.current.ready?.(); });
    return () => { dead = true; ro?.disconnect(); if (map) (map.__apple ? map.destroy() : map.remove()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // the still picture follows the region it's given (the pin composer recentres on your spot)
  const centre = region ?? start;
  const [snap, setSnap] = useState<{ url: string; z: number; lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (!ctx?.still || !host.current) return;
    let off = false;
    const w = Math.min(640, Math.max(50, Math.round(host.current.clientWidth || 390))), h = Math.min(640, Math.max(50, Math.round(host.current.clientHeight || 140)));
    const z = zoomFor(centre as Region);
    appleSnapshot(centre.latitude, centre.longitude, z, w, h, !!dark).then((url) => { if (!off && url) setSnap({ url, z, lat: centre.latitude, lng: centre.longitude }); });
    return () => { off = true; };
  }, [ctx, centre.latitude, centre.longitude, centre.longitudeDelta, dark]); // eslint-disable-line react-hooks/exhaustive-deps

  // follow a controlled region (the pin composer recenters on your spot)
  useEffect(() => {
    if (!ctx || !region || ctx.still) return;
    if (ctx.mk) ctx.map.setCenterAnimated(new ctx.mk.Coordinate(region.latitude, region.longitude), true);
    else ctx.map.setView([region.latitude, region.longitude], zoomFor(region));
  }, [ctx, region?.latitude, region?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  // keep the map to an area (the campus and the town around it); lifting it lets you go see a friend who is away
  useEffect(() => {
    if (!ctx || ctx.still) return;
    if (ctx.mk) {
      try {
        ctx.map.cameraBoundary = keepTo ? new ctx.mk.CoordinateRegion(new ctx.mk.Coordinate(keepTo.latitude, keepTo.longitude), new ctx.mk.CoordinateSpan(keepTo.latitudeDelta, keepTo.longitudeDelta)) : null;
        ctx.map.cameraZoomRange = new ctx.mk.CameraZoomRange(120, keepTo ? 14000 : 6000000);
      } catch { /* older MapKit: the map simply isn't fenced in */ }
      return;
    }
    if (keepTo) {
      const b = ctx.L.latLngBounds([keepTo.latitude - keepTo.latitudeDelta / 2, keepTo.longitude - keepTo.longitudeDelta / 2], [keepTo.latitude + keepTo.latitudeDelta / 2, keepTo.longitude + keepTo.longitudeDelta / 2]);
      ctx.map.setMaxBounds(b); ctx.map.options.maxBoundsViscosity = 0.85; ctx.map.setMinZoom(Math.max(3, ctx.map.getBoundsZoom(b, true)));
    } else { ctx.map.setMaxBounds(null); ctx.map.setMinZoom(3); }
  }, [ctx, keepTo?.latitude, keepTo?.longitude, keepTo?.latitudeDelta, keepTo?.longitudeDelta]); // eslint-disable-line react-hooks/exhaustive-deps

  const provided = useMemo<Ctx>(() => (ctx?.still ? { ...ctx, at: snap ? { latitude: snap.lat, longitude: snap.lng } : { latitude: centre.latitude, longitude: centre.longitude }, z: snap?.z ?? zoomFor(centre as Region) } : ctx),
    [ctx, snap?.lat, snap?.lng, snap?.z, centre.latitude, centre.longitude, centre.longitudeDelta]); // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(ref, () => ({
    fitToCoordinates: (pts: { latitude: number; longitude: number }[]) => {
      if (!ctx || !pts.length || ctx.still) return;
      const la = pts.map((p) => p.latitude), lo = pts.map((p) => p.longitude);
      if (ctx.mk) ctx.map.setRegionAnimated(new ctx.mk.CoordinateRegion(new ctx.mk.Coordinate((Math.max(...la) + Math.min(...la)) / 2, (Math.max(...lo) + Math.min(...lo)) / 2), new ctx.mk.CoordinateSpan((Math.max(...la) - Math.min(...la)) * 1.5 + 0.004, (Math.max(...lo) - Math.min(...lo)) * 1.5 + 0.004)), true);
      else ctx.map.flyToBounds([[Math.min(...la), Math.min(...lo)], [Math.max(...la), Math.max(...lo)]], { padding: [60, 120], duration: 0.7, maxZoom: 17 });
    },
    animateToRegion: (r: Region) => (ctx?.still ? undefined : ctx?.mk ? ctx.map.setRegionAnimated(new ctx.mk.CoordinateRegion(new ctx.mk.Coordinate(r.latitude, r.longitude), new ctx.mk.CoordinateSpan(r.latitudeDelta || r.longitudeDelta || 0.008, r.longitudeDelta || 0.008)), true) : ctx?.map.flyTo([r.latitude, r.longitude], zoomFor(r), { duration: 0.6 })),
  }), [ctx]);

  return (
    <View style={[{ backgroundColor: dark ? fx.slate : "#e8e4dc", overflow: "hidden" }, style]}>
      <div ref={host} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 0 }}>
        {ctx?.still && snap ? <img src={snap.url} alt="" draggable={false} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null}
      </div>
      <MapCtx.Provider value={provided}>{ctx ? children : null}</MapCtx.Provider>
    </View>
  );
});

export function Marker({ coordinate, onPress, children, zIndex }: { coordinate: { latitude: number; longitude: number }; onPress?: () => void; children?: ReactNode; /** higher sits on top of the markers around it */ zIndex?: number; [k: string]: unknown }) {
  const ctx = useContext(MapCtx);
  const [el] = useState(() => document.createElement("div"));
  const press = useRef<(() => void) | undefined>(onPress);
  press.current = onPress;
  // the marker is made once; when the person moves it is slid to the new spot rather than rebuilt
  const made = useRef<{ mk?: any; an?: any; wrap?: HTMLElement } | null>(null);
  useEffect(() => {
    if (!ctx) return;
    if (ctx.still) {
      // on a still picture the marker is simply placed where its coordinate falls
      el.style.cssText = "position:absolute;left:50%;top:50%;width:0;height:0;z-index:2";
      if (onPress) el.addEventListener("click", () => press.current?.());
      ctx.host.appendChild(el);
      made.current = {};
      return () => { made.current = null; el.remove(); };
    }
    if (ctx.mk) {
      const wrap = document.createElement("div");
      wrap.style.cssText = "width:0;height:0;position:relative";
      wrap.appendChild(el);
      wrap.addEventListener("click", () => press.current?.());
      const an = new ctx.mk.Annotation(new ctx.mk.Coordinate(coordinate.latitude, coordinate.longitude), () => wrap, { anchorOffset: new DOMPoint(0, 0) });
      ctx.map.addAnnotation(an);
      made.current = { an, wrap };
      return () => { made.current = null; ctx.map.removeAnnotation(an); };
    }
    const icon = ctx.L.divIcon({ html: el, className: "", iconSize: [0, 0] });
    const mk = ctx.L.marker([coordinate.latitude, coordinate.longitude], { icon, keyboard: false }).addTo(ctx.map);
    mk.on("click", () => press.current?.());
    made.current = { mk };
    return () => { made.current = null; mk.remove(); };
  }, [ctx, el]);   // eslint-disable-line react-hooks/exhaustive-deps
  // stacking: the one in focus goes above everything near it
  useEffect(() => {
    const m = made.current;
    const z = zIndex ?? 0;
    if (!m) return;
    if (m.mk) m.mk.setZIndexOffset(z * 1000);
    else if (m.wrap) { m.wrap.style.zIndex = String(z); const holder = m.wrap.parentElement; if (holder) holder.style.zIndex = String(z); }
    else el.style.zIndex = String(2 + z);
  }, [ctx, zIndex, el]);
  useEffect(() => {
    const m = made.current;
    if (!m || !ctx) return;
    if (ctx.still) { const o = offsetPx(ctx.at, ctx.z ?? 15, coordinate); el.style.transform = `translate(${o.x}px, ${o.y}px)`; return; }
    if (m.mk) m.mk.setLatLng([coordinate.latitude, coordinate.longitude]);
    else if (m.an && ctx.mk) m.an.coordinate = new ctx.mk.Coordinate(coordinate.latitude, coordinate.longitude);
  }, [ctx, coordinate.latitude, coordinate.longitude]);
  return createPortal(
    <div style={{ position: "absolute", transform: "translate(-50%, -50%)", cursor: onPress ? "pointer" : "default", display: "flex" }}>
      {children ?? <div style={{ width: 18, height: 18, borderRadius: 9, background: fx.rose, border: "3px solid #fffdf6", boxShadow: "0 2px 6px rgba(40,20,10,.3)" }} />}
    </div>,
    el,
  );
}
export function Callout(_p: { [k: string]: unknown; children?: ReactNode }) { return null; }
