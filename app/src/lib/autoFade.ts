// Nothing pops (web). Anything that shows up on a page that's already on screen (a menu's choices, a details panel,
// a row that was just added, an error line) eases in with a short fade, without each screen having to ask for it.
// It watches the page for new elements and fades in small arrivals. It stays out of the way of everything bigger:
// a whole screen or list arriving (many things at once), a page change, and anything that animates itself.
// Opacity only, so it never fights a transform something already has. Rows that move use <Flip>; this is for things
// that appear. Mark a subtree data-nofade to opt out. (Dec 20, docs/DESIGN.md §15)
import { Platform } from "react-native";

let started = false;
export function startAutoFade() {
  if (started || Platform.OS !== "web" || typeof document === "undefined" || typeof MutationObserver === "undefined") return;
  started = true;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  let quietUntil = Date.now() + 1500;                       // the first paint is not an arrival
  const hush = (ms = 450) => { quietUntil = Math.max(quietUntil, Date.now() + ms); };
  // a page change draws a whole screen: leave it to the page's own slide
  for (const k of ["pushState", "replaceState"] as const) {
    const orig = history[k];
    history[k] = function (this: History, ...a: Parameters<History["pushState"]>) { hush(); return orig.apply(this, a); } as History["pushState"];
  }
  window.addEventListener("popstate", () => hush());
  window.addEventListener("scroll", () => hush(120), { capture: true, passive: true });   // rows arriving as you scroll
  new MutationObserver((batch) => {
    if (Date.now() < quietUntil) return;
    const added: HTMLElement[] = [];
    for (const m of batch) for (const n of Array.from(m.addedNodes)) if (n instanceof HTMLElement && n.tagName === "DIV") added.push(n);
    if (!added.length || added.length > 4) return;          // a lot at once is a screen or a list, not an arrival
    for (const el of added) {
      if (el.closest("[data-nofade]") || el.getAnimations?.().length) continue;
      const r = el.getBoundingClientRect();
      if (r.height < 20 || r.width < 40 || r.height > window.innerHeight * 0.85) continue;   // specks and whole pages
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 170, easing: "ease-out" });
    }
  }).observe(document.body, { childList: true, subtree: true });
}
