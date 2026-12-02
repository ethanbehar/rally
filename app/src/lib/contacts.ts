// Find friends from the phone's contacts without the numbers leaving the phone:
// each number becomes a one-way hash here, and only hashes are sent.
import * as Crypto from "expo-crypto";

/** "(518) 555-1234" → "+15185551234". Numbers without a country code are treated as US. */
export function normalizePhone(raw: string): string | null {
  const plus = raw.trim().startsWith("+");
  let d = raw.replace(/\D/g, "");
  if (!plus && d.startsWith("00")) d = d.slice(2);
  else if (!plus && d.length === 10) d = "1" + d;
  if (d.length < 8 || d.length > 15) return null;
  return "+" + d;
}

export async function hashPhone(raw: string): Promise<string | null> {
  const n = normalizePhone(raw);
  return n ? Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, "rally:" + n) : null;
}

export async function hashPhones(raws: string[]): Promise<string[]> {
  const seen = new Set<string>();
  for (const r of raws) { const n = normalizePhone(r); if (n) seen.add(n); }
  const out: string[] = [];
  for (const n of Array.from(seen).slice(0, 5000)) out.push(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, "rally:" + n));
  return out;
}
