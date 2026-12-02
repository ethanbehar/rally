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
    const now = Math.floor(Date.now() / 1000), ttl = 30 * 60;
    const head = b64url(JSON.stringify({ alg: "ES256", kid, typ: "JWT" }));
    const body = b64url(JSON.stringify({ iss: team, iat: now, exp: now + ttl, origin }));
    const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await signingKey(pem), new TextEncoder().encode(`${head}.${body}`)));
    return json({ token: `${head}.${body}.${b64url(sig)}`, expires: (now + ttl) * 1000 });
  } catch {
    return json({ token: null, reason: "could not sign" }, 500);
  }
});
