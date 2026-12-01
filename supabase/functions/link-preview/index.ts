// link-preview: reads the title, description and image a web page publishes about itself, so a link
// pasted in a chat can show as a small card. Only signed-in students can call it.
import { callerId, cors, fail, json, safe } from "../_shared/clients.ts";

// never fetch addresses inside a private network, whatever the link says
const PRIVATE = /^(localhost$|.*\.(local|internal|lan)$|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?(::1|fc|fd|fe80))/i;
const pick = (html: string, keys: string[]) => {
  for (const k of keys) {
    const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']+)["']`, "i"))
      ?? html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${k}["']`, "i"));
    if (m) return m[1];
  }
  return null;
};
const clean = (s: string | null, n: number) => s ? s.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim().slice(0, n) : null;

Deno.serve(safe(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await callerId(req))) return fail("sign in first", 401);
  const { url } = await req.json().catch(() => ({ url: "" }));
  let u: URL;
  try { u = new URL(String(url)); } catch { return fail("not a link"); }
  if (u.protocol !== "https:" || PRIVATE.test(u.hostname) || /^[\d.]+$/.test(u.hostname) || u.port) return json({ ok: false });
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 4000);
  try {
    const res = await fetch(u.toString(), { signal: ctl.signal, redirect: "follow", headers: { "User-Agent": "RallyLinkPreview/1.0 (+https://rallyu.app)", Accept: "text/html" } });
    const final = new URL(res.url);
    if (!res.ok || final.protocol !== "https:" || PRIVATE.test(final.hostname) || !(res.headers.get("content-type") ?? "").includes("text/html")) return json({ ok: false });
    // the tags we need are in the head; don't pull a whole large page
    const reader = res.body!.getReader();
    let html = "";
    const dec = new TextDecoder();
    while (html.length < 200_000) { const { done, value } = await reader.read(); if (done) break; html += dec.decode(value, { stream: true }); if (html.includes("</head>")) break; }
    reader.cancel().catch(() => {});
    const title = clean(pick(html, ["og:title", "twitter:title"]) ?? html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? null, 140);
    if (!title) return json({ ok: false });
    let image = pick(html, ["og:image", "twitter:image"]);
    try { image = image ? new URL(image, final).toString() : null; if (image && !image.startsWith("https:")) image = null; } catch { image = null; }
    return json({ ok: true, title, description: clean(pick(html, ["og:description", "description", "twitter:description"]), 200), image, site: clean(pick(html, ["og:site_name"]), 40) ?? final.hostname.replace(/^www\./, "") });
  } catch { return json({ ok: false }); } finally { clearTimeout(timer); }
}));
