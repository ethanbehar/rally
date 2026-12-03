// The public website pages scroll the whole document (so a phone's browser bars tuck away), while the app keeps one
// fixed screen. Which mode applies is a class on <html>, set only while a website page is the one on screen.
//
// (It used to be decided by "is there a website page anywhere in the document". But the app keeps earlier pages
// mounted underneath the current one, so after signing in from the front page that page was still there, the whole
// app was switched into website mode, and the front page showed through on top of the app.)
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";

let on = 0;
const set = () => { if (typeof document !== "undefined") document.documentElement.classList.toggle("site", on > 0); };

/** Call from a website page: document scrolling is on while this page is focused. */
export function useSiteScroll() {
  useFocusEffect(useCallback(() => { on += 1; set(); return () => { on = Math.max(0, on - 1); set(); }; }, []));
}
