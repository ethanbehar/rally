// Link previews. Messages, Instagram, Discord and the rest don't run the app when they look at a rally link;
// they read the page's title, description and picture straight from the HTML. This answers them (and only them:
// people are sent to the real page) with those filled in for the event or org the link is for.
const SB = process.env.EXPO_PUBLIC_SUPABASE_URL, KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const SITE = "https://" + (process.env.EXPO_PUBLIC_DOMAIN || "rallyu.app");
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const img = (p) => (!p ? SITE + "/site/og.jpg" : /^https?:/.test(p) ? p : `${SB}/storage/v1/object/public/media/${p}`);
const rpc = async (fn, body) => {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return r.ok ? r.json() : null;
};
const whenText = (iso, tz) => {
  try { return new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: tz || "America/New_York" }).replace(":00", ""); } catch { return ""; }
};
const closesText = (iso, tz) => {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0 || ms > 7 * 864e5) return null;
  const d = (x) => new Date(x).toLocaleDateString("en-US", { timeZone: tz || "America/New_York" });
  if (d(iso) === d(Date.now())) return "sign up today";
  if (d(iso) === d(Date.now() + 864e5)) return "sign up by tomorrow";
  return "sign up by " + new Date(iso).toLocaleDateString("en-US", { weekday: "short", timeZone: tz || "America/New_York" }).toLowerCase();
};

module.exports = async (req, res) => {
  const kind = String(req.query.kind || "e"), id = String(req.query.id || "").slice(0, 80);
  let title = "rally", desc = "your campus, all in one place", image = SITE + "/site/og.jpg", body = "", ld = null;
  try {
    if (kind === "e") {
      const e = ((await rpc("public_event_by", { k: id })) || [])[0];
      if (e) {
        title = e.title;
        // a link shared by a person says so: people decide on who's asking as much as on what it is (the page itself
        // already greets them with "<name> invited you"). ?s=<their share code> is on links copied from the app
        const sc = String(req.query.s || "").slice(0, 40);
        if (sc && sc !== "qr") { const w = await rpc("sharer", { code: sc }).catch(() => null); if (w && w.first) title = `${w.first} invited you · ${e.title}`; }
        // the preview answers what the group chat would ask (when, where, how much, what's free) and gives a reason to
        // answer now (few spots, sign-ups closing), so nobody has to open the link to decide. same wording as
        // src/lib/eventFacts.ts
        const f = (await rpc("public_event_facts", { k: id })) || {};
        const left = f.spots_left === 0 ? "full · waitlist open" : f.spots_left != null && f.spots_left <= 10 ? `${f.spots_left} spot${f.spots_left === 1 ? "" : "s"} left` : closesText(f.closes_at);
        desc = [whenText(e.starts_at), e.location_name, f.price, f.pair_price ? "2 for " + f.pair_price : null, ...(f.highlights || []).slice(0, 2), left, e.going_count > 2 ? `${e.going_count} going` : null,
          !f.price && !(f.highlights || []).length && !left && e.host_name ? "hosted by " + e.host_name : null].filter(Boolean).join(" · ");
        image = img(e.cover_path);
        // a real page for search engines: what, when, where and who, and the event marked up so it can show as one
        const when = whenText(e.starts_at);
        body = `<main><h1>${esc(e.title)}</h1><p>${esc(when)}${e.location_name ? " · " + esc(e.location_name) : ""}${e.school ? " · " + esc(e.school) : ""}</p>`
          + `${e.host_name ? `<p>hosted by ${esc(e.host_name)}</p>` : ""}${e.description ? `<p>${esc(e.description).replace(/\n/g, "<br>")}</p>` : ""}`
          + `${e.going_count > 2 ? `<p>${e.going_count} going</p>` : ""}<p><a href="${esc(SITE)}/e/${esc(id)}">see it on rally</a></p></main>`;
        ld = { "@context": "https://schema.org", "@type": "Event", name: e.title, startDate: e.starts_at, ...(e.ends_at ? { endDate: e.ends_at } : {}),
          eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          location: { "@type": "Place", name: e.location_name || e.school || "campus", address: [e.location_name, e.school].filter(Boolean).join(", ") || "campus" },
          image: [image], description: e.description || desc, ...(e.host_name ? { organizer: { "@type": "Organization", name: e.host_name } } : {}),
          url: `${SITE}/e/${id}` };
      }
    } else if (kind === "o") {
      const o = await rpc("public_org_by", { k: id });
      if (o && o.name) { title = `${o.name}${o.school ? " at " + o.school : ""}`; desc = o.tagline || o.about || (o.members ? `${o.members} members on rally` : desc); image = img(o.banner_path || o.logo_path); const s = o.share || {}; if (s.title) title = s.title; if (s.desc) desc = s.desc; if (s.image) image = img(s.image); }
    } else if (kind === "c") {
      const p = await rpc("creator_page", { handle: id });
      if (p && p.full_name) { const s = (p.page && p.page.share) || {}; title = s.title || p.full_name; desc = s.desc || p.proof || p.bio || [p.kind, p.school].filter(Boolean).join(" · "); image = img(s.image || (p.page && p.page.banner_path)); }
    } else if (kind === "v") {
      const v = await rpc("public_vote_by", { k: id });
      if (v && v.question) { title = v.question; desc = `a vote at ${v.event}${v.school ? " · " + v.school : ""}`; }
    }
  } catch { /* the plain rally card */ }
  const url = `${SITE}/${kind}/${encodeURIComponent(id)}`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
  res.status(200).send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(title)} · rally</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:site_name" content="rally"><meta property="og:type" content="website">
<meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(image)}">
${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>` : ""}
</head><body>${body || `<a href="${esc(url)}">${esc(title)}</a>`}</body></html>`);
};
