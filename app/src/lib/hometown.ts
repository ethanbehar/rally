// Where you're from, shown as an area rather than the exact town: a small town gives away too much, so
// "Latham, NY" shows as "albany area · ny". A big city shows as itself ("boston · ma"). Somewhere far from
// any city shows the state. Only the area is saved; the town you typed never leaves your phone.

type Metro = [name: string, st: string, lat: number, lng: number];
// metro areas people say they're "from near", with a rough centre
const METROS: Metro[] = [
  ["new york", "ny", 40.71, -74.0], ["boston", "ma", 42.36, -71.06], ["philadelphia", "pa", 39.95, -75.16], ["washington dc", "dc", 38.9, -77.04],
  ["baltimore", "md", 39.29, -76.61], ["pittsburgh", "pa", 40.44, -80.0], ["albany", "ny", 42.65, -73.75], ["buffalo", "ny", 42.89, -78.88],
  ["rochester", "ny", 43.16, -77.61], ["syracuse", "ny", 43.05, -76.15], ["hartford", "ct", 41.76, -72.68], ["new haven", "ct", 41.31, -72.92],
  ["providence", "ri", 41.82, -71.41], ["worcester", "ma", 42.26, -71.8], ["springfield", "ma", 42.1, -72.59], ["portland", "me", 43.66, -70.26],
  ["burlington", "vt", 44.48, -73.21], ["manchester", "nh", 42.99, -71.46], ["trenton", "nj", 40.22, -74.76], ["allentown", "pa", 40.6, -75.49],
  ["harrisburg", "pa", 40.27, -76.88], ["scranton", "pa", 41.41, -75.66], ["wilmington", "de", 39.74, -75.55], ["richmond", "va", 37.54, -77.44],
  ["norfolk", "va", 36.85, -76.29], ["raleigh", "nc", 35.78, -78.64], ["charlotte", "nc", 35.23, -80.84], ["atlanta", "ga", 33.75, -84.39],
  ["miami", "fl", 25.76, -80.19], ["orlando", "fl", 28.54, -81.38], ["tampa", "fl", 27.95, -82.46], ["jacksonville", "fl", 30.33, -81.66],
  ["nashville", "tn", 36.16, -86.78], ["memphis", "tn", 35.15, -90.05], ["charleston", "sc", 32.78, -79.93], ["columbia", "sc", 34.0, -81.03],
  ["birmingham", "al", 33.52, -86.8], ["new orleans", "la", 29.95, -90.07], ["louisville", "ky", 38.25, -85.76], ["lexington", "ky", 38.04, -84.5],
  ["cleveland", "oh", 41.5, -81.69], ["columbus", "oh", 39.96, -83.0], ["cincinnati", "oh", 39.1, -84.51], ["detroit", "mi", 42.33, -83.05],
  ["grand rapids", "mi", 42.96, -85.67], ["chicago", "il", 41.88, -87.63], ["indianapolis", "in", 39.77, -86.16], ["milwaukee", "wi", 43.04, -87.91],
  ["madison", "wi", 43.07, -89.4], ["minneapolis", "mn", 44.98, -93.27], ["st. louis", "mo", 38.63, -90.2], ["kansas city", "mo", 39.1, -94.58],
  ["omaha", "ne", 41.26, -95.93], ["des moines", "ia", 41.59, -93.62], ["dallas", "tx", 32.78, -96.8], ["houston", "tx", 29.76, -95.37],
  ["austin", "tx", 30.27, -97.74], ["san antonio", "tx", 29.42, -98.49], ["oklahoma city", "ok", 35.47, -97.52], ["tulsa", "ok", 36.15, -95.99],
  ["denver", "co", 39.74, -104.99], ["salt lake city", "ut", 40.76, -111.89], ["phoenix", "az", 33.45, -112.07], ["tucson", "az", 32.22, -110.97],
  ["albuquerque", "nm", 35.08, -106.65], ["las vegas", "nv", 36.17, -115.14], ["los angeles", "ca", 34.05, -118.24], ["san diego", "ca", 32.72, -117.16],
  ["san francisco", "ca", 37.77, -122.42], ["san jose", "ca", 37.34, -121.89], ["sacramento", "ca", 38.58, -121.49], ["fresno", "ca", 36.74, -119.79],
  ["portland", "or", 45.52, -122.68], ["seattle", "wa", 47.61, -122.33], ["spokane", "wa", 47.66, -117.43], ["boise", "id", 43.62, -116.2],
  ["honolulu", "hi", 21.31, -157.86], ["anchorage", "ak", 61.22, -149.9], ["ithaca", "ny", 42.44, -76.5], ["binghamton", "ny", 42.1, -75.92],
  ["utica", "ny", 43.1, -75.23], ["poughkeepsie", "ny", 41.7, -73.92], ["glens falls", "ny", 43.31, -73.64], ["plattsburgh", "ny", 44.7, -73.45],
];
// the core cities big enough that saying the city itself doesn't single anyone out
const BIG = new Set(["new york", "boston", "philadelphia", "washington dc", "baltimore", "pittsburgh", "chicago", "los angeles", "san francisco", "san diego",
  "san jose", "seattle", "portland", "denver", "dallas", "houston", "austin", "san antonio", "atlanta", "miami", "orlando", "tampa", "nashville",
  "charlotte", "detroit", "minneapolis", "phoenix", "las vegas", "columbus", "cleveland", "cincinnati", "indianapolis", "milwaukee", "st. louis",
  "kansas city", "new orleans", "salt lake city", "sacramento", "raleigh", "richmond", "buffalo", "honolulu", "jacksonville", "memphis", "louisville"]);
// places inside a big city that people say by name
const BOROUGHS = new Set(["brooklyn", "queens", "manhattan", "the bronx", "bronx", "staten island"]);

const STATES: Record<string, string> = {
  alabama: "al", alaska: "ak", arizona: "az", arkansas: "ar", california: "ca", colorado: "co", connecticut: "ct", delaware: "de", florida: "fl",
  georgia: "ga", hawaii: "hi", idaho: "id", illinois: "il", indiana: "in", iowa: "ia", kansas: "ks", kentucky: "ky", louisiana: "la", maine: "me",
  maryland: "md", massachusetts: "ma", michigan: "mi", minnesota: "mn", mississippi: "ms", missouri: "mo", montana: "mt", nebraska: "ne", nevada: "nv",
  "new hampshire": "nh", "new jersey": "nj", "new mexico": "nm", "new york": "ny", "north carolina": "nc", "north dakota": "nd", ohio: "oh",
  oklahoma: "ok", oregon: "or", pennsylvania: "pa", "rhode island": "ri", "south carolina": "sc", "south dakota": "sd", tennessee: "tn", texas: "tx",
  utah: "ut", vermont: "vt", virginia: "va", washington: "wa", "west virginia": "wv", wisconsin: "wi", wyoming: "wy", "district of columbia": "dc",
};

const miles = (a: number, b: number, c: number, d: number) => {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2;
  return 7918 * Math.asin(Math.sqrt(h));
};

export type Town = { name: string; state: string | null; country: string; cc: string; lat: number; lng: number };

/** What we show (and save) for a town. */
export function areaFor(t: Town): string {
  const name = t.name.toLowerCase();
  if (t.cc !== "us") {
    // abroad: big cities by name, otherwise just the country
    return (t.state && t.state.toLowerCase() === name) || /^(london|paris|toronto|montreal|vancouver|seoul|tokyo|beijing|shanghai|mumbai|delhi|bangalore|singapore|hong kong|dubai|sydney|melbourne|mexico city|são paulo|berlin|madrid|rome|istanbul|lagos|cairo|taipei|manila|bogotá|lima|dublin|amsterdam)$/i.test(t.name)
      ? `${name} · ${t.country.toLowerCase()}` : t.country.toLowerCase();
  }
  const st = STATES[(t.state ?? "").toLowerCase()] ?? "";
  if (BOROUGHS.has(name)) return `${name} · ny`;
  let best: Metro | null = null, dist = 1e9;
  for (const m of METROS) { const d = miles(t.lat, t.lng, m[2], m[3]); if (d < dist) { dist = d; best = m; } }
  if (best && dist < 12 && BIG.has(best[0]) && (name === best[0] || name.startsWith(best[0].split(" ")[0]))) return `${best[0]} · ${best[1]}`;
  if (best && dist < 55) return `${best[0]} area · ${best[1]}`;
  if (st === "ny") return "upstate ny";
  return (t.state ?? "").toLowerCase() || t.country.toLowerCase();
}

/** Towns matching what you've typed, from an open map search. */
export async function searchTowns(q: string, signal?: AbortSignal): Promise<Town[]> {
  if (q.trim().length < 2) return [];
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q.trim())}&limit=8&lang=en&layer=city&layer=locality&layer=district`;
  try {
    const r = await fetch(url, { signal });
    const j = await r.json();
    const seen = new Set<string>();
    return ((j.features ?? []) as any[]).map((f) => ({
      name: f.properties.name as string, state: (f.properties.state as string) ?? null, country: (f.properties.country as string) ?? "",
      cc: String(f.properties.countrycode ?? "").toLowerCase(), lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
    })).filter((t) => { const k = `${t.name}|${t.state}|${t.cc}`; if (seen.has(k) || !t.name) return false; seen.add(k); return true; }).slice(0, 5);
  } catch { return []; }
}
