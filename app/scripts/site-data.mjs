// Before the website is built: fetch every school and listed club, so each gets its own prebuilt page (good for
// search), and write the sitemap and robots.txt. If the fetch fails, the build still goes ahead with what's saved.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL || "https://fvxtnzuaihvntkzqzkko.supabase.co";
const KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_ydGPvQjL7scFF7nfoS2OuA_77e3mOOz";
const OUT = new URL("../src/generated/site.json", import.meta.url);
const SITE = "https://rallyu.app";

let schools = [];
try {
  const r = await fetch(`${URL_}/rest/v1/rpc/public_site_index`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: "{}" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  schools = await r.json();
  writeFileSync(OUT, JSON.stringify(schools));
  console.log(`site data: ${schools.length} schools, ${schools.reduce((a, s) => a + s.clubs.length, 0)} clubs`);
} catch (e) {
  console.log(`site data: couldn't fetch (${e.message}), using the saved copy`);
  schools = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : [];
}

const today = new Date().toISOString().slice(0, 10);
const pages = ["/", "/features", "/for-orgs", "/for-businesses", "/visit", "/schools", "/clubs", "/join", "/safety", "/about", "/contact", "/support", "/privacy", "/terms"];
for (const s of schools) {
  const k = s.short.toLowerCase().replace(/[^a-z0-9]+/g, "");   // no spaces in links (matches schoolKey)
  pages.push(`/clubs/${k}`, `/clubs/${k}/greek-life`);
  for (const c of s.clubs) pages.push(`/clubs/${k}/${c.slug}`);
}
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod></url>`).join("\n")}\n</urlset>\n`;
writeFileSync(new URL("../public/sitemap.xml", import.meta.url), xml);
writeFileSync(new URL("../public/robots.txt", import.meta.url), `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /settings\nDisallow: /chat/\nDisallow: /compose\nSitemap: ${SITE}/sitemap.xml\nSitemap: ${SITE}/sitemap-events.xml\n`);
console.log(`sitemap: ${pages.length} pages`);
