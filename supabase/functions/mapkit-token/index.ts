// mapkit-token: hands the website a short-lived Apple Maps token, signed here with Rally's private Apple key.
// The key never leaves the server. Tokens last half an hour and only work on Rally's own web addresses.
// Needs three secrets (Supabase → Edge Functions → Secrets):
//   MAPKIT_PRIVATE_KEY  the whole contents of the .p8 file from the Apple developer portal
//   MAPKIT_KEY_ID       the key's 10-character id (it is also in the .p8 file's name)
//   MAPKIT_TEAM_ID      the Apple developer team id
// Until they are set this answers "not set up" and the website keeps using its built-in map.
import { cors, json } from "../_shared/clients.ts";

const ALLOWED = [/^https:\/\/(www\.)?rallyu\.app$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/localhost(:\d+)?$/];
const b64url = (b: Uint8Array | string) => btoa(typeof b === "string" ? b : String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

let key: CryptoKey | null = null;
async function signingKey(pem: string): Promise<CryptoKey> {
  if (key) return key;
  const der = Uint8Array.from(atob(pem.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return key;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const pem = Deno.env.get("MAPKIT_PRIVATE_KEY"), kid = Deno.env.get("MAPKIT_KEY_ID"), team = Deno.env.get("MAPKIT_TEAM_ID");
  if (!pem || !kid || !team) return json({ token: null, reason: "not set up" });
  const origin = req.headers.get("origin") ?? "";
  if (!ALLOWED.some((r) => r.test(origin))) return json({ token: null, reason: "not allowed here" }, 403);
  try {
    // a still picture of the map (the strip on a task card): the address is signed here and the browser loads it as an image
    const want = req.method === "POST" ? ((await req.json().catch(() => ({}))) as { snapshot?: { lat: number; lng: number; z: number; w: number; h: number; dark?: boolean } }).snapshot : undefined;
    if (want) {
      const lat = Number(want.lat), lng = Number(want.lng), z = Math.round(Number(want.z)), w = Math.round(Number(want.w)), h = Math.round(Number(want.h));
      if (!(Math.abs(lat) <= 85 && Math.abs(lng) <= 180 && z >= 3 && z <= 20 && w >= 50 && w <= 640 && h >= 50 && h <= 640)) return json({ url: null, reason: "bad request" }, 400);
      const path = `/api/v1/snapshot?center=${lat.toFixed(5)},${lng.toFixed(5)}&z=${z}&size=${w}x${h}&scale=2&colorScheme=${want.dark === false ? "light" : "dark"}&poi=0&teamId=${team}&keyId=${kid}`;
      const sg = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await signingKey(pem), new TextEncoder().encode(path)));
      return json({ url: `https://snapshot.apple-mapkit.com${path}&signature=${b64url(sg)}` });
    }
    const now = Math.floor(Date.now() / 1000), ttl = 30 * 60;
    const head = b64url(JSON.stringify({ alg: "ES256", kid, typ: "JWT" }));
    const body = b64url(JSON.stringify({ iss: team, iat: now, exp: now + ttl, origin }));
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await signingKey(pem), new TextEncoder().encode(`${head}.${body}`)));
    return json({ token: `${head}.${body}.${b64url(sig)}`, expires: (now + ttl) * 1000 });
  } catch {
    return json({ token: null, reason: "could not sign" }, 500);
  }
});
