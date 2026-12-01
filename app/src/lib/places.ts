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
  if (!name) return null;
  const hit = SPOTS.find(([re]) => re.test(name));
  return hit ? { lat: hit[1], lng: hit[2] } : null;
}
/** Give something a spot from its place name when it was posted without one. */
export function placed<T extends { lat?: number | null; lng?: number | null }>(x: T, ...names: (string | null | undefined)[]): T {
  if (x.lat && x.lng) return x;
  for (const n of names) { const s = spotFor(n); if (s) return { ...x, ...s }; }
  return x;
}
