// music-search: find an album by name for the "album on repeat" on a profile, so nobody has to go copy a link.
// Spotify's catalog when SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET are set (an app token: nobody signs in to
// Spotify), otherwise Apple's public iTunes search, which needs no key. Signed-in students only.
import { callerId, cors, fail, json, safe } from "../_shared/clients.ts";

type Album = { title: string; artist: string; art: string | null; url: string; year: string | null };
let token: { v: string; until: number } | null = null;

async function spotify(q: string): Promise<Album[] | null> {
  const id = Deno.env.get("SPOTIFY_CLIENT_ID"), secret = Deno.env.get("SPOTIFY_CLIENT_SECRET");
  if (!id || !secret) return null;
  if (!token || token.until < Date.now()) {
    const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { Authorization: `Basic ${btoa(`${id}:${secret}`)}`, "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
    if (!r.ok) return null;
    const t = await r.json();
    token = { v: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 };
  }
  const r = await fetch(`https://api.spotify.com/v1/search?type=album&limit=8&q=${encodeURIComponent(q)}`, { headers: { Authorization: `Bearer ${token.v}` } });
  if (!r.ok) return null;
  const items = (await r.json()).albums?.items ?? [];
  return items.map((a: any) => ({ title: a.name, artist: (a.artists ?? []).map((x: any) => x.name).join(", "), art: a.images?.[1]?.url ?? a.images?.[0]?.url ?? null, url: a.external_urls?.spotify, year: a.release_date?.slice(0, 4) ?? null })).filter((a: Album) => a.url);
}

async function itunes(q: string): Promise<Album[]> {
  const r = await fetch(`https://itunes.apple.com/search?media=music&entity=album&limit=8&term=${encodeURIComponent(q)}`);
  if (!r.ok) return [];
  const items = (await r.json()).results ?? [];
  return items.map((a: any) => ({ title: a.collectionName, artist: a.artistName, art: a.artworkUrl100 ? String(a.artworkUrl100).replace("100x100", "300x300") : null, url: String(a.collectionViewUrl ?? "").split("?")[0], year: a.releaseDate?.slice(0, 4) ?? null })).filter((a: Album) => a.url);
}

Deno.serve(safe(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await callerId(req))) return fail("sign in first", 401);
  const { q } = await req.json().catch(() => ({ q: "" }));
  const term = String(q ?? "").trim().slice(0, 80);
  if (term.length < 2) return json({ albums: [] });
  const albums = (await spotify(term).catch(() => null)) ?? (await itunes(term).catch(() => []));
  return json({ albums, from: albums.length && albums[0].url.includes("spotify") ? "spotify" : "apple" });
}));
