import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import type { Database } from "./database.types";
import { startTracking, track } from "./track";
import { namesFetch } from "./names";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient<Database>(url, anon, {
  auth: {
    storage: Platform.OS === "web" ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === "web",
  },
  // people you aren't friends with come through as "First L." (see names.ts)
  global: { fetch: namesFetch },
});

// usage analytics: every action the app asks the server to do is counted by name (never its contents).
// reads and background chatter are left out so the numbers show what people chose to do.
const QUIET = /^(public_|is_|has_|my_|mod_|potw_(status|pair)|track$|analytics_|mark_read$|set_my_location$|spot_counts$|org_requests$|org_attendance$|allowed_emails$|open_to_meet$|photo_of_week$|election_|event_(checked_in|rating_summary)$|live_vote_results$|sweep_)/;
const rawRpc = supabase.rpc.bind(supabase);
(supabase as { rpc: unknown }).rpc = (fn: string, args?: unknown, opts?: unknown) => {
  if (!QUIET.test(fn)) track(fn);
  return (rawRpc as (...a: unknown[]) => unknown)(fn, args, opts);
};
startTracking(async (events) => {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("signed out");
  const r = await rawRpc("track" as never, { events } as never);
  if (r.error) throw r.error;
});

// keep the session fresh only while the app is in the foreground
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (s) => {
    if (s === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Public URL for files in the public buckets (avatars, media). */
export function publicUrl(bucket: "avatars" | "media", path?: string | null): string | null {
  if (!path) return null;
  if (/^https?:/.test(path)) return path;
  if (path.startsWith("/")) return typeof window !== "undefined" ? path : "https://rallyu.app" + path;   // one that comes with the app
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/** Short-lived URL for private files (chat photos, task proof). */
export async function signedUrl(path: string, bucket: "chat" | "verify" = "chat"): Promise<string | null> {
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

/** Upload a local image (from the camera or library) under <bucket>/<user id>/... and return its path. */
/** On the web, a photo bigger than 2000 points on its long side is redrawn at 2000 as a JPEG (about 300KB instead of
 *  several MB), so albums don't cost much to keep. Anything that can't be redrawn goes up as it was. */
async function shrink(localUri: string): Promise<ArrayBuffer | null> {
  if (Platform.OS !== "web" || typeof document === "undefined") return null;
  try {
    const blob = await (await fetch(localUri)).blob();
    if (!/^image\/(jpeg|png|webp|heic|heif)/.test(blob.type) && blob.type !== "") return null;
    const bmp = await createImageBitmap(blob);
    const MAX = 2000, k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    if (k === 1 && blob.size < 900_000) return null;   // already small
    const cv = document.createElement("canvas");
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
    const out: Blob | null = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.82));
    return out ? await out.arrayBuffer() : null;
  } catch { return null; }
}

export async function uploadImage(bucket: "avatars" | "media" | "chat" | "verify", localUri: string, folder = ""): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("sign in first");
  const small = bucket === "media" || bucket === "chat" ? await shrink(localUri) : null;
  const ext = small ? "jpg" : (localUri.split(".").pop() || "jpg").split("?")[0].toLowerCase();
  const path = `${u.user.id}/${folder ? folder + "/" : ""}${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext === "png" ? "png" : "jpg"}`;   // several at once can share a millisecond
  const body = small ?? await (await fetch(localUri)).arrayBuffer();
  const { error } = await supabase.storage.from(bucket).upload(path, body, {
    contentType: ext === "png" ? "image/png" : "image/jpeg",
    upsert: false,
  });
  if (error) throw error;
  return path;
}

/** Upload a short video to the public media bucket and return its path. */
export async function uploadVideo(localUri: string, folder = "video", mime?: string | null): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("sign in first");
  const body = await (await fetch(localUri)).arrayBuffer();
  if (body.byteLength > 50 * 1024 * 1024) throw new Error("that video is too big · keep it under a minute");
  const type = mime && /^video\//.test(mime) ? mime : /\.mov(\?|$)/i.test(localUri) ? "video/quicktime" : "video/mp4";
  const ext = type === "video/quicktime" ? "mov" : type === "video/webm" ? "webm" : "mp4";
  const path = `${u.user.id}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const { error } = await supabase.storage.from("media").upload(path, body, { contentType: type, upsert: false });
  if (error) throw error;
  return path;
}

/** Turn an error from Supabase into the short sentence shown to the user.
 *  Database functions raise plain lowercase sentences ("add a first and last name"). */
export function friendlyError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  // a dropped connection or a bug in the app never shows its raw text ("TypeError: Load failed"): one plain line instead
  if ((e as { name?: string })?.name === "TypeError" || /TypeError|Load failed|Failed to fetch|NetworkError|is not a function|is not an object|Cannot read prop|undefined is not|null is not/i.test(m)) return "something went wrong. try again in a bit";
  return m.replace(/^verification required:\s*/, "").split("\n")[0];
}
