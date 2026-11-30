import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import type { Database } from "./database.types";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient<Database>(url, anon, {
  auth: {
    storage: Platform.OS === "web" ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === "web",
  },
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
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/** Short-lived URL for private files (chat photos, task proof). */
export async function signedUrl(path: string, bucket: "chat" | "verify" = "chat"): Promise<string | null> {
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

/** Upload a local image (from the camera or library) under <bucket>/<user id>/... and return its path. */
export async function uploadImage(bucket: "avatars" | "media" | "chat" | "verify", localUri: string, folder = ""): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("sign in first");
  const ext = (localUri.split(".").pop() || "jpg").split("?")[0].toLowerCase();
  const path = `${u.user.id}/${folder ? folder + "/" : ""}${Date.now()}.${ext === "png" ? "png" : "jpg"}`;
  const body = await (await fetch(localUri)).arrayBuffer();
  const { error } = await supabase.storage.from(bucket).upload(path, body, {
    contentType: ext === "png" ? "image/png" : "image/jpeg",
    upsert: false,
  });
  if (error) throw error;
  return path;
}

/** Turn an error from Supabase into the short sentence shown to the user.
 *  Database functions raise plain lowercase sentences ("add a first and last name"). */
export function friendlyError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  return m.replace(/^verification required:\s*/, "").split("\n")[0];
}
