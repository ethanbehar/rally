// The public website pages scroll the whole document (so a phone's browser bars tuck away), while the app keeps one
// fixed screen. Which mode applies is a class on <html>, set only while a website page is the one on screen.
//
// (It used to be decided by "is there a website page anywhere in the document". But the app keeps earlier pages
// mounted underneath the current one, so after signing in from the front page that page was still there, the whole
// app was switched into website mode, and the front page showed through on top of the app.)
import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";

let on = 0;
let moved = false;   // the page you landed on keeps the place the browser gave it
const set = () => { if (typeof document !== "undefined") document.documentElement.classList.toggle("site", on > 0); };

/** Called once when the app starts: the page as it arrived from the server may have been marked as a website page
 *  (the front page's HTML is the public one for everybody), but a signed-in person gets the app drawn in its place.
 *  From here on the class follows what is actually on screen. */
export const syncSiteScroll = () => set();

/** Call from a website page: document scrolling is on while this page is focused. A page you open starts at its top;
 *  a page you come back to is where you left it. */
export function useSiteScroll() {
  const y = useRef<number | null>(null);
  useFocusEffect(useCallback(() => {
    on += 1; set();
    if (typeof window === "undefined" || !window.addEventListener) return () => { on = Math.max(0, on - 1); };
    const to = y.current ?? (moved ? 0 : null); moved = true;
    const go = () => { if (to != null && !location.hash) window.scrollTo({ top: to, behavior: "instant" }); };
    go(); const raf = requestAnimationFrame(go);
    // the browser moves to the top as pages swap, so remember the last place seen while this one was showing
    let live = true; const seen = () => { if (live) y.current = window.scrollY; };
    const t = setTimeout(() => window.addEventListener("scroll", seen, { passive: true }), 80);
    const leave = () => { live = false; };
    document.addEventListener("click", seen, true); window.addEventListener("popstate", leave, true);
    return () => { live = false; clearTimeout(t); cancelAnimationFrame(raf); window.removeEventListener("scroll", seen); document.removeEventListener("click", seen, true); window.removeEventListener("popstate", leave, true); on = Math.max(0, on - 1); set(); };
  }, []));
}
