// Keeps what the app last showed on the device, so reopening it shows that straight away while it checks for
// anything new, instead of starting from blank. (A home-screen web app is restarted by the phone every time it's
// been closed for a bit; this is what makes that restart feel like picking up where you left off.)
import AsyncStorage from "@react-native-async-storage/async-storage";
import { dehydrate, hydrate, type QueryClient } from "@tanstack/react-query";
import { AppState, Platform } from "react-native";
import { supabase } from "./supabase";

// the saved copy outlives deploys (we ship several a day, and a fresh copy each time meant opening to a blank app).
// bump this only when a change to what's saved would break the screens reading it; a crash also clears it.
const CACHE_VERSION = 3;
const KEY = `rally.cache.v${CACHE_VERSION}`;
/** Forget the saved copy, after a crash and just before the page reloads. Nothing is saved again until then: leaving the
 *  page used to write the copy that broke it straight back (Dec 31). */
let stopped = false;
export function clearCache() {
  if (Platform.OS === "web") stopped = true;
  try { if (typeof localStorage !== "undefined") for (const k of Object.keys(localStorage)) if (k.startsWith("rally.cache.")) localStorage.removeItem(k); } catch { /* storage blocked */ }
  AsyncStorage.getAllKeys().then((ks) => AsyncStorage.multiRemove(ks.filter((k) => k.startsWith("rally.cache.")))).catch(() => {});
}
const DAY = 864e5;

// things that are big, private to a moment, or cheap to fetch again are not worth the space
const SKIP = new Set(["usage", "hasPhone", "myInterests", "signed", "friendLocations", "mod", "queue"]);
const LIMIT = 1_200_000;   // phones give a web app about 5 MB of storage in all; stay well inside it

function pack(qc: QueryClient): string | null {
  const state = dehydrate(qc, { shouldDehydrateQuery: (q) => q.state.status === "success" && !SKIP.has(String(q.queryKey[0])) });
  // if it's too much, keep what the first screens need and drop the heaviest of the rest
  const sized = state.queries.map((q) => ({ q, n: JSON.stringify(q).length })).sort((a, b) => a.n - b.n);
  let total = 0;
  const keep = [];
  for (const s of sized) { if (total + s.n > LIMIT) break; total += s.n; keep.push(s.q); }
  return keep.length ? JSON.stringify({ at: Date.now(), state: { ...state, queries: keep } }) : null;
}

function apply(qc: QueryClient, raw: string | null) {
  if (!raw) return;
  try { const saved = JSON.parse(raw); if (Date.now() - saved.at < 7 * DAY) hydrate(qc, saved.state); } catch { /* a bad save is ignored */ }
}

let restored = false;
/** Put back what was on screen last time. Called once the first screen has mounted, before it paints:
 *  restoring any earlier can disagree with the prebuilt page and make it redraw. */
export function restoreCache(qc: QueryClient) {
  if (restored || typeof window === "undefined") return;
  restored = true;
  // drop copies saved by older versions of the app
  try { if (typeof localStorage !== "undefined") for (const k of Object.keys(localStorage)) if (k.startsWith("rally.cache.") && k !== KEY) localStorage.removeItem(k); } catch { /* storage blocked */ }
  // in a browser the saved copy can be read on the spot, so the last feed is there for the very first paint
  try { if (typeof localStorage !== "undefined" && Platform.OS === "web") { apply(qc, localStorage.getItem(KEY)); return; } } catch { /* fall through */ }
  AsyncStorage.getItem(KEY).then((raw) => apply(qc, raw)).catch(() => {});
}

export function persistCache(qc: QueryClient) {
  if (typeof window === "undefined") return;   // not while the static pages are being built
  let timer: ReturnType<typeof setTimeout> | null = null;
  const save = () => { if (stopped) return; try { const out = pack(qc); if (out) AsyncStorage.setItem(KEY, out).catch(() => {}); } catch { /* nothing to save */ } };
  qc.getQueryCache().subscribe(() => {
    if (!restored || timer) return;   // never overwrite the saved copy before it has been read back
    timer = setTimeout(() => { timer = null; save(); }, 2500);
  });
  // leaving the app is the moment that matters most: save right then
  AppState.addEventListener("change", (st) => { if (st !== "active" && restored) save(); });
  if (Platform.OS === "web") window.addEventListener("pagehide", () => { if (restored) save(); });
  // signing out wipes it, so the next person on this device never sees someone else's feed
  supabase.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") { qc.clear(); if (timer) { clearTimeout(timer); timer = null; } AsyncStorage.removeItem(KEY).catch(() => {}); } });
}
