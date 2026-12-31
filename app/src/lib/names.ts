// Names. Across the app a person you aren't friends with shows as "Maya R."; friends, and you yourself, show in
// full. On a big campus a full name next to a face is more than a stranger needs, and a first name with an initial
// is still enough to tell two Mayas apart.
//
// It's done in one place: every answer from the server passes through here on its way in, and any person in it
// who isn't you or a friend has their name shortened before the rest of the app sees it. (The server still sends
// the full name. Making it never leave the server is a later, deeper change.)
const KEY = "rally.friendIds";
let friends = new Set<string>();
try { if (typeof localStorage !== "undefined") friends = new Set(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { /* start empty */ }

let lastTok = "", meId = "";
function me(auth: string | null | undefined): string {
  const tok = (auth || "").replace(/^Bearer\s+/i, "");
  if (tok === lastTok) return meId;
  lastTok = tok; meId = "";
  try { const p = tok.split(".")[1]; if (p) meId = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/"))).sub ?? ""; } catch { /* not a user token */ }
  return meId;
}

export const shortName = (n: string) => { const p = n.trim().split(/\s+/).filter(Boolean); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0].toUpperCase()}` : n; };

function walk(v: unknown, mine: string): void {
  if (Array.isArray(v)) { for (const x of v) walk(x, mine); return; }
  if (!v || typeof v !== "object") return;
  const o = v as Record<string, unknown>;
  // a stage or band name is meant to be seen whole ("The Quad Cats", not "The C")
  if (typeof o.full_name === "string" && o.stage !== true) {
    const id = (typeof o.id === "string" && o.id) || (typeof o.user_id === "string" && o.user_id) || "";
    if (!(id && (id === mine || friends.has(id)))) o.full_name = shortName(o.full_name);
  }
  for (const k in o) { const c = o[k]; if (c && typeof c === "object") walk(c, mine); }
}

/** A complete list of my friendships (the friends list, or every row with its status) says who is a friend. */
function learnFriends(rows: unknown, mine: string) {
  if (!Array.isArray(rows) || !mine) return;
  if (!rows.every((r) => r && typeof r === "object" && "requester_id" in r && "addressee_id" in r)) return;
  const next = new Set<string>(rows.filter((r: any) => r.status === undefined || r.status === "accepted").map((r: any) => (r.requester_id === mine ? r.addressee_id : r.requester_id)));
  friends = next;
  try { localStorage.setItem(KEY, JSON.stringify([...next])); } catch { /* fine */ }
}

/** A `fetch` for the server client that shortens strangers' names in whatever comes back. */
export const namesFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  try {
    const url = typeof input === "string" ? input : (input as Request).url ?? String(input);
    if (!url.includes("/rest/v1/") || url.includes("/rpc/admin_") || !res.ok) return res;
    if (!(res.headers.get("content-type") || "").includes("json")) return res;
    const headers = new Headers((init?.headers as HeadersInit) ?? (typeof input !== "string" ? (input as Request).headers : undefined));
    const mine = me(headers.get("authorization"));
    if (!mine) return res;                                   // signed out: public pages carry no people
    const text = await res.text();
    const again = () => new Response(text, { status: res.status, statusText: res.statusText, headers: res.headers });
    try {
      // the two reads that list all my friendships: accepted ones only, or every row with its status
      const q = decodeURIComponent(url.split("?")[1] ?? "");
      const isFriendships = /\/rest\/v1\/friendships\?/.test(url) && (init?.method ?? "GET") === "GET" && !/(requester_id|addressee_id)=eq\./.test(q)
        && (/select=requester_id,\s*addressee_id(&|$)/.test(q) && /status=eq\.accepted/.test(q) || /select=requester_id,\s*addressee_id,\s*status(&|$)/.test(q));
      if (!isFriendships && !text.includes('"full_name"')) return again();
      const data = JSON.parse(text);
      if (isFriendships) learnFriends(data, mine);
      walk(data, mine);
      return new Response(JSON.stringify(data), { status: res.status, statusText: res.statusText, headers: res.headers });
    } catch { return again(); }
  } catch { return res; }
};
