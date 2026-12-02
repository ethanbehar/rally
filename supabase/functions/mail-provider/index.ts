// mail-provider: tells the sign-in screen whether an address's mail runs on Gmail or Outlook, so it can offer the
// right "open your mail" button for any school. It reads the domain's public mail records: where mail is delivered,
// who is allowed to send for it, and (for Microsoft) the address Outlook uses to find its settings. The answer is
// kept per domain, so each school is only looked up once. Some schools sit behind a mail filtering service that
// hides the answer; for those it says it can't tell and the screen asks instead.
import { admin, cors, json, safe } from "../_shared/clients.ts";

type Provider = "gmail" | "outlook" | null;
const GOOGLE = /(^|\.)(google|googlemail)\.com\.?$/i;
const MICROSOFT = /(^|\.)(outlook|office365|microsoft)\.com\.?$/i;

async function dns(name: string, type: string): Promise<string[]> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 2500);
  try {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, { signal: ctl.signal, headers: { accept: "application/dns-json" } });
    if (!r.ok) return [];
    const d = await r.json();
    return ((d.Answer ?? []) as { data: string }[]).map((a) => String(a.data));
  } catch { return []; } finally { clearTimeout(timer); }
}

export async function lookup(domain: string): Promise<Provider> {
  const [mx, txt, auto] = await Promise.all([dns(domain, "MX"), dns(domain, "TXT"), dns("autodiscover." + domain, "CNAME")]);
  // 1. where the mail is delivered
  const hosts = mx.map((m) => m.split(/\s+/).pop() ?? "");
  if (hosts.some((h) => GOOGLE.test(h))) return "gmail";
  if (hosts.some((h) => MICROSOFT.test(h))) return "outlook";
  // 2. behind a gateway: who the domain lets send mail for it. only trusted when it names one of the two, not both
  const spf = txt.filter((t) => /v=spf1/i.test(t)).join(" ");
  const g = /include:_spf\.google\.com/i.test(spf), m = /include:spf\.protection\.outlook\.com/i.test(spf);
  if (g !== m) return g ? "gmail" : "outlook";
  // 3. microsoft schools point this name at outlook so the app can set itself up
  if (auto.some((a) => MICROSOFT.test(a))) return "outlook";
  return null;
}

Deno.serve(safe(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const body = await req.json().catch(() => ({}));
  const domain = String(body.domain ?? "").trim().toLowerCase();
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain) || domain.length > 120) return json({ provider: null });
  const db = admin();
  const saved = await db.from("mail_domains").select("provider, by_hand, checked_at").eq("domain", domain).maybeSingle();
  const row = saved.data as { provider: Provider; by_hand: boolean; checked_at: string } | null;
  // a known answer stands; "couldn't tell" is tried again after a month in case the school's records changed
  if (row && (row.provider || row.by_hand || Date.now() - new Date(row.checked_at).getTime() < 30 * 864e5)) return json({ provider: row.provider });
  const provider = await lookup(domain);
  await db.from("mail_domains").upsert({ domain, provider, checked_at: new Date().toISOString() });
  return json({ provider });
}));
