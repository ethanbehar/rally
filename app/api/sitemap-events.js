// The upcoming events' own pages, for search engines only (robots.txt points them here). Built fresh every hour.
const SB = process.env.EXPO_PUBLIC_SUPABASE_URL, KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const SITE = "https://" + (process.env.EXPO_PUBLIC_DOMAIN || "rallyu.app");
module.exports = async (_req, res) => {
  let rows = [];
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/public_event_sitemap`, { method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: "{}" });
    if (r.ok) rows = await r.json();
  } catch { /* an empty list */ }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.map((x) => `  <url><loc>${SITE}/e/${encodeURIComponent(x.k)}</loc><lastmod>${String(x.at).slice(0, 10)}</lastmod></url>`).join("\n")}\n</urlset>\n`;
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(xml);
};
