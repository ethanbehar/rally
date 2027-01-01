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

/** The strips behind a phone browser's bars take the page's own colour: whatever full-width band is at the top of the
 *  screen right now (the coloured wall, then paper once you've scrolled past it). They were kraft tan everywhere, which
 *  showed as a tan block over a cream page (Dec 31). */
const clear = (c: string) => c === "transparent" || /,\s*0\)$/.test(c);
function paintBar() {
  const root = document.documentElement;
  if (!root.classList.contains("site")) return;
  const wide = window.innerWidth * 0.95;
  // pinned and floating things are narrower than the page, so only the page's own bands count
  for (const top of document.elementsFromPoint(window.innerWidth / 2, 2)) {
    for (let el: Element | null = top; el && el !== document.body; el = el.parentElement) {
      if ((el as HTMLElement).offsetWidth < wide) continue;
      const col = getComputedStyle(el).backgroundColor;
      if (clear(col)) continue;
      if (root.style.getPropertyValue("--bar") !== col) { root.style.setProperty("--bar", col); document.querySelector('meta[name="theme-color"]')?.setAttribute("content", col); }
      return;
    }
  }
}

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
    const meta = document.querySelector('meta[name="theme-color"]'), was = meta?.getAttribute("content") ?? "";
    let due = 0; const bar = () => { if (!due) due = requestAnimationFrame(() => { due = 0; if (live) paintBar(); }); };
    bar(); const settle = [150, 700, 1800].map((ms) => setTimeout(bar, ms));   // pages that load their content after opening
    window.addEventListener("scroll", bar, { passive: true });
    const t = setTimeout(() => window.addEventListener("scroll", seen, { passive: true }), 80);
    const leave = () => { live = false; };
    document.addEventListener("click", seen, true); window.addEventListener("popstate", leave, true);
    return () => { live = false; clearTimeout(t); settle.forEach(clearTimeout); cancelAnimationFrame(due); window.removeEventListener("scroll", bar); if (meta) meta.setAttribute("content", was); cancelAnimationFrame(raf); window.removeEventListener("scroll", seen); document.removeEventListener("click", seen, true); window.removeEventListener("popstate", leave, true); on = Math.max(0, on - 1); set(); };
  }, []));
}
