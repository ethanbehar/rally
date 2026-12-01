// Keeps what the app last showed on the device, so reopening it shows that straight away while it checks for
// anything new, instead of starting from blank. (A home-screen web app is restarted by the phone every time it's
// been closed for a bit; this is what makes that restart feel like picking up where you left off.)
import AsyncStorage from "@react-native-async-storage/async-storage";
import { dehydrate, hydrate, type QueryClient } from "@tanstack/react-query";
import { supabase } from "./supabase";

const KEY = "rally.cache.v1";
const DAY = 864e5;

export function persistCache(qc: QueryClient) {
  if (typeof window === "undefined") return;   // not while the static pages are being built
  // once the first screen is up, not before: restoring earlier can disagree with the prebuilt page and make it redraw
  setTimeout(() => {
    AsyncStorage.getItem(KEY).then((raw) => {
      if (!raw) return;
      try { const saved = JSON.parse(raw); if (Date.now() - saved.at < DAY) hydrate(qc, saved.state); } catch { /* a bad save is ignored */ }
    }).catch(() => {});
  }, 50);
  let timer: ReturnType<typeof setTimeout> | null = null;
  qc.getQueryCache().subscribe(() => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      try {
        const state = dehydrate(qc, { shouldDehydrateQuery: (q) => q.state.status === "success" });
        const out = JSON.stringify({ at: Date.now(), state });
        if (out.length < 1_500_000) AsyncStorage.setItem(KEY, out).catch(() => {});
      } catch { /* nothing to save */ }
    }, 3000);
  });
  // signing out wipes it, so the next person on this device never sees someone else's feed
  supabase.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") { qc.clear(); if (timer) { clearTimeout(timer); timer = null; } AsyncStorage.removeItem(KEY).catch(() => {}); } });
}
