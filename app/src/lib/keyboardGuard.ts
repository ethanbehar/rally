// Keeps whatever you're typing in above the keyboard, everywhere, on a phone's web app.
// The keyboard there covers the bottom of the page without resizing it, so a box low on the screen (or in a popup
// pinned to the bottom) ends up underneath. Whenever a text box takes focus, or the keyboard moves while one has
// it, this scrolls the nearest scrolling area just enough to bring the box into the part of the screen you can
// still see. If that area has nothing left to scroll, it's given room at the bottom for as long as the keyboard is up.
import { Platform } from "react-native";

let installed = false;
const padded = new Map<HTMLElement, string>();

function isField(el: Element | null): el is HTMLElement {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "TEXTAREA") return true;
  if (tag === "INPUT") return !/^(checkbox|radio|button|submit|range|file|color)$/i.test((el as HTMLInputElement).type);
  return (el as HTMLElement).isContentEditable === true;
}
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement, i = 0; p && p !== document.body && i < 60; p = p.parentElement, i++) {
    const st = window.getComputedStyle(p);
    if (st.overflowY === "auto" || st.overflowY === "scroll") return p;
  }
  return null;
}
/** The keyboard is gone: put the page back where it was. iOS scrolls the whole document up to show a text box and
 *  doesn't always scroll it back (above all when the screen with the box closed while the keyboard was still up),
 *  which leaves the app shifted under the status bar, where iOS blurs it. Website pages scroll the document on
 *  purpose and are left alone. */
function settle() {
  if (window.scrollY && !document.documentElement.classList.contains("site")) window.scrollTo(0, 0);
}
function release() { padded.forEach((was, el) => { el.style.paddingBottom = was; }); padded.clear(); }

function reveal() {
  const v = window.visualViewport; if (!v) return;
  const el = document.activeElement;
  const kb = window.innerHeight - v.height;
  if (!isField(el) || kb < 120) { if (kb < 120) { release(); settle(); } return; }
  // a page that fits itself to the keyboard (a chat) says so and is left alone
  if (el.closest("[data-keyboard='own']")) return;
  const r = el.getBoundingClientRect();
  const top = v.offsetTop + 8, bottom = v.offsetTop + v.height - 18;
  const over = r.bottom - bottom;
  if (over <= 0 && r.top >= top) return;
  const s = scrollerOf(el);
  if (!s) { el.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
  if (over > 0) {
    const room = s.scrollHeight - s.clientHeight - s.scrollTop;
    if (room < over + 24) { if (!padded.has(s)) padded.set(s, s.style.paddingBottom); s.style.paddingBottom = `${Math.round(kb + 40)}px`; }
    s.scrollBy({ top: over + 24, behavior: "smooth" });
  } else {
    s.scrollBy({ top: r.top - top - 24, behavior: "smooth" });
  }
}

export function installKeyboardGuard() {
  if (installed || Platform.OS !== "web" || typeof window === "undefined" || !window.visualViewport) return;
  installed = true;
  const v = window.visualViewport;
  let t: ReturnType<typeof setTimeout> | null = null;
  // the keyboard takes a moment to finish opening, and iOS nudges the page itself along the way: look a few times
  const soon = () => { if (t) clearTimeout(t); t = setTimeout(reveal, 60); for (const ms of [220, 420, 700]) setTimeout(reveal, ms); };
  window.addEventListener("focusin", soon);
  // the app never scrolls the page itself (every screen scrolls inside), but the page is a little taller than the
  // screen so it fills behind the status bar, and a swipe can nudge it. iOS then blurs the top of the screen under the
  // status bar until something scrolls it back. so any time it moves with no keyboard up, put it straight back
  window.addEventListener("scroll", () => {
    if (!window.scrollY || document.documentElement.classList.contains("site")) return;
    if (window.innerHeight - v.height > 120) return;   // the keyboard is up: iOS is showing a text box, leave it
    window.scrollTo(0, 0);
  }, { passive: true });
  window.addEventListener("focusout", () => setTimeout(() => { if (!isField(document.activeElement)) { release(); settle(); } }, 250));
  v.addEventListener("resize", soon);
}
