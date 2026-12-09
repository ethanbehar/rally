// rallyu.app/<school>/<handle> (a club's short link) and /<school>/<handle>/e/<code> (one of its events), answered
// on the server with a redirect, so nobody sees a loading screen while the app starts up just to look the club up.
// The query string (?s= who shared it, &from=ig) goes along. Signed-in people are sent on into the app by the page.
const SB = process.env.EXPO_PUBLIC_SUPABASE_URL, KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const key = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");

module.exports = async (req, res) => {
  const school = key(req.query.school), handle = String(req.query.handle || "").toLowerCase().slice(0, 40), code = String(req.query.code || "").slice(0, 40);
  const qs = new URLSearchParams(Object.entries(req.query).filter(([k]) => !["school", "handle", "code"].includes(k)).map(([k, v]) => [k, String(v)])).toString();
  const go = (to) => { res.setHeader("Cache-Control", "public, max-age=60"); res.writeHead(302, { Location: to + (qs ? (to.includes("?") ? "&" : "?") + qs : "") }); res.end(); };
  if (code) return go(`/e/${encodeURIComponent(code)}`);
  try {
    const r = await fetch(`${SB}/rest/v1/rpc/resolve_handle`, { method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ short: school, h: handle }) });
    const c = r.ok ? await r.json() : null;
    if (c && c.slug) return go(`/clubs/${key(c.school)}/${encodeURIComponent(c.slug)}?via=short`);
  } catch { /* fall through */ }
  return go(school ? `/clubs/${school}` : "/");
};
