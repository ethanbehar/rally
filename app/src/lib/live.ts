// Where someone on the map is right now. A location can say "left here at X, arriving there at Y";
// between the two the app draws them along the line, so friends walk across campus instead of jumping.
import { useEffect, useMemo, useState } from "react";
import { CAMPUS_AT, fromCampusKm, nearName } from "./places";

export type Loc = { user_id: string; lat: number; lng: number; place_name: string | null; updated_at: string; to_lat?: number | null; to_lng?: number | null; to_name?: string | null; left_at?: string | null; arrive_at?: string | null; heading?: string | null; [k: string]: any };

export function liveLoc<T extends Loc>(l: T, now: number): T {
  if (l.to_lat == null || l.to_lng == null || !l.arrive_at || !l.left_at) return l;
  const a = new Date(l.left_at).getTime(), b = new Date(l.arrive_at).getTime();
  const t = Math.max(0, Math.min(1, (now - a) / Math.max(1, b - a)));
  if (t >= 1) return { ...l, lat: l.to_lat, lng: l.to_lng, place_name: l.to_name ?? null, heading: null };
  // ease in and out a touch, so they don't start and stop like a slider
  const e = t < 0.1 ? t * t * 5.26 : t > 0.9 ? 1 - (1 - t) * (1 - t) * 5.26 : 0.0526 + (t - 0.1) * 1.1184;
  // while they walk we say what they're near, not where they're going: nobody told us that
  const lat = l.lat + (l.to_lat - l.lat) * e, lng = l.lng + (l.to_lng - l.lng) * e;
  return { ...l, lat, lng, place_name: null, heading: nearName(lat, lng) ?? "campus" };
}

/** The same list, with anyone who's walking placed where they are this second. Ticks only while someone is moving. */
export function useLive<T extends Loc>(locs: T[] | undefined): T[] {
  const [now, setNow] = useState(() => Date.now());
  const moving = (locs ?? []).some((l) => l.arrive_at && new Date(l.arrive_at).getTime() > now - 1500);
  useEffect(() => {
    if (!moving) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [moving]);
  return useMemo(() => (locs ?? []).map((l) => liveLoc(l, now)), [locs, now]);
}

const STREETISH = /\b(street|st|avenue|ave|road|rd|lane|drive|boulevard|blvd)\b/i;
/** "at Folsom", "near the Union" while walking, a street by its name, or "on campus" / "off campus". */
export const whereText = (l: { place_name?: string | null; heading?: string | null; lat?: number; lng?: number }) =>
  l.heading ? `near ${l.heading}`
    : l.place_name ? (STREETISH.test(l.place_name) || fromCampusKm(l.lat ?? CAMPUS_AT.lat, l.lng ?? CAMPUS_AT.lng) > 2.2 ? l.place_name : `at ${l.place_name}`)
    : l.lat != null && l.lng != null && fromCampusKm(l.lat, l.lng) > 2.2 ? "off campus" : "on campus";
