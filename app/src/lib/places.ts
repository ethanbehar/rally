// Rough spots for well-known RPI buildings, so a task or event that only names a place still lands near it on
// the map. These are approximate (good to a building or so); anything posted with a real location uses that instead.
const SPOTS: [RegExp, number, number][] = [
  [/union|rathskeller|mcneil/i, 42.73, -73.6766],
  [/folsom|library/i, 42.7295, -73.6826],
  [/dcc|darrin/i, 42.7292, -73.679],
  [/empac/i, 42.7288, -73.6839],
  [/mueller/i, 42.7289, -73.6769],
  [/jec|jonsson eng/i, 42.7296, -73.6802],
  [/sage/i, 42.7308, -73.6817],
  [/west hall/i, 42.7318, -73.6832],
  [/commons/i, 42.7285, -73.6747],
  [/barh/i, 42.7312, -73.6713],
  [/quad/i, 42.7306, -73.6777],
  [/houston|field house/i, 42.7323, -73.6694],
  [/'?86 field/i, 42.7302, -73.6785],
];
export function spotFor(name?: string | null): { lat: number; lng: number } | null {
  if (!name || !atRpi()) return null;
  const hit = SPOTS.find(([re]) => re.test(name));
  return hit ? { lat: hit[1], lng: hit[2] } : null;
}
/** Give something a spot from its place name when it was posted without one. */
export function placed<T extends { lat?: number | null; lng?: number | null }>(x: T, ...names: (string | null | undefined)[]): T {
  if (x.lat && x.lng) return x;
  for (const n of names) { const s = spotFor(n); if (s) return { ...x, ...s }; }
  return x;
}

// Named spots and streets, for saying roughly where a moving dot is ("near the Union", "near 15th st") without
// asking a maps service every second. Approximate: buildings to a building or so, streets as a few points along them.
const NEAR_SPOTS: [string, number, number][] = [
  ["the Union", 42.73, -73.6766], ["Folsom", 42.7295, -73.6826], ["DCC", 42.7292, -73.679], ["EMPAC", 42.7288, -73.6839],
  ["the gym", 42.7289, -73.6769], ["JEC", 42.7296, -73.6802], ["Sage", 42.7308, -73.6817], ["West Hall", 42.7318, -73.6832],
  ["Commons", 42.7285, -73.6747], ["BARH", 42.7312, -73.6713], ["the Quad", 42.7306, -73.6777],
];
const STREETS: [string, number, number][] = [
  ["15th st", 42.7335, -73.6723], ["15th st", 42.7305, -73.6726], ["15th st", 42.7276, -73.6729], ["15th st", 42.7365, -73.672],
  ["Peoples ave", 42.7336, -73.677], ["Peoples ave", 42.7336, -73.681], ["Burdett ave", 42.7325, -73.669], ["Burdett ave", 42.7285, -73.6688],
  ["Hoosick st", 42.7389, -73.676], ["Hoosick st", 42.7389, -73.682], ["Hoosick st", 42.7389, -73.67],
  ["Congress st", 42.7265, -73.685], ["Congress st", 42.7262, -73.679], ["Sage ave", 42.7298, -73.6845], ["8th st", 42.7315, -73.6855],
  ["Tibbits ave", 42.7248, -73.6715], ["Pawling ave", 42.7215, -73.67], ["College ave", 42.7272, -73.6835],
];
const metres = (a: number, b: number, c: number, d: number) => Math.hypot((a - c) * 111000, (b - d) * 81500);
const RPI = { lat: 42.7302, lng: -73.6788 };
export type CampusArea = { name: string; lat: number; lng: number; span?: number };
/** Where the school you're looking at is, how far in its map opens, and its named areas. Starts as RPI and is set
 *  from the school itself as soon as that's known (see useCampus), so nothing about another school lands in Troy. */
export const CAMPUS_AT: { lat: number; lng: number; span: number; areas: CampusArea[] } = { ...RPI, span: 0.008, areas: [] };
export function setCampus(s: { lat?: number | null; lng?: number | null; map_span?: number | null; areas?: CampusArea[] | null } | null | undefined) {
  if (!s?.lat || !s?.lng) return;
  CAMPUS_AT.lat = s.lat; CAMPUS_AT.lng = s.lng; CAMPUS_AT.span = Number(s.map_span) || 0.008;
  CAMPUS_AT.areas = Array.isArray(s.areas) ? s.areas.filter((a) => a && a.lat && a.lng && a.name) : [];
}
/** The building names below are RPI's. At any other school a place name is not looked up here. */
const atRpi = () => Math.hypot((CAMPUS_AT.lat - RPI.lat) * 111, (CAMPUS_AT.lng - RPI.lng) * 81.5) < 6;
/** Kilometres from the middle of campus. */
export const fromCampusKm = (lat: number, lng: number) => metres(lat, lng, CAMPUS_AT.lat, CAMPUS_AT.lng) / 1000;
/** The nearest building (within about a block) or street (within a few), or null when it's nowhere we know. */
export function nearName(lat: number, lng: number): string | null {
  let best: string | null = null, d = 130;
  for (const [n, a, b] of NEAR_SPOTS) { const m = metres(lat, lng, a, b); if (m < d) { d = m; best = n; } }
  if (best) return best;
  d = 320;
  for (const [n, a, b] of STREETS) { const m = metres(lat, lng, a, b); if (m < d) { d = m; best = n; } }
  return best;
}
