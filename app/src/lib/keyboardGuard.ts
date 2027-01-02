// Keeps whatever you're typing in above the keyboard, everywhere, on a phone's web app.
// The keyboard there covers the bottom of the page without resizing it, so a box low on the screen (or in a popup
// pinned to the bottom) ends up underneath. Whenever a text box takes focus, or the keyboard moves while one has
// it, this scrolls the nearest scrolling area just enough to bring the box into the part of the screen you can
// still see. If that area has nothing left to scroll, it's given room at the bottom for as long as the keyboard is up.
import { Platform } from "react-native";

let installed = false;
const padded = new Map<HTMLElement, string>();
// how tall the keyboard was last time (it's the same from one time to the next), so a box can be moved clear of it
// before it opens instead of after
const KB_KEY = "rally.kbHeight";
let kbGuess = 0;
const guessKb = () => kbGuess || Number((() => { try { return localStorage.getItem(KB_KEY); } catch { return null; } })()) || Math.round(window.innerHeight * 0.42);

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

/** how much of the top is taken by buttons floating over the page (the page editor says so) */
const over0 = (el: HTMLElement) => Number(el.closest<HTMLElement>("[data-clear]")?.dataset.clear) || 8;
/** Move a box up into the space the keyboard will leave, in one step, before the keyboard is there. */
function clear(el: HTMLElement, kb: number, smooth: boolean) {
  const r = el.getBoundingClientRect();
  const bottom = window.innerHeight - kb - 18, top = over0(el);
  const over = r.bottom - bottom;
  if (over <= 0 && r.top >= top) return;
  const s = scrollerOf(el);
  if (!s) return;
  if (over > 0) {
    const room = s.scrollHeight - s.clientHeight - s.scrollTop;
    if (room < over + 24) { if (!padded.has(s)) padded.set(s, s.style.paddingBottom); s.style.paddingBottom = `${Math.round(kb + 40)}px`; }
    s.scrollBy({ top: over + 24, behavior: smooth ? "smooth" : "auto" });
  } else s.scrollBy({ top: r.top - top - 24, behavior: smooth ? "smooth" : "auto" });
}

function reveal() {
  const v = window.visualViewport; if (!v) return;
  const el = document.activeElement;
  const kb = window.innerHeight - v.height;
  if (!isField(el) || kb < 120) { if (kb < 120) { release(); settle(); } return; }
  // a page that fits itself to the keyboard (a chat) says so and is left alone
  if (el.closest("[data-keyboard='own']")) return;
  if (Math.abs(kb - kbGuess) > 20) { kbGuess = kb; try { localStorage.setItem(KB_KEY, String(kb)); } catch {} }
  // iOS slid the whole page up to show the box: put the page back and move the box within its own scrolling area
  // instead, in one step. that slide, and then us sliding it back in a few smooth steps, was the jumpy open
  if (window.scrollY > 0 && !document.documentElement.classList.contains("site")) { window.scrollTo(0, 0); clear(el, kb, false); return; }
  const r = el.getBoundingClientRect();
  const top = v.offsetTop + over0(el), bottom = v.offsetTop + v.height - 18;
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
  // tapping a box: move it to where it'll sit above the keyboard first, then focus it without letting iOS scroll the
  // page, so the keyboard simply comes up under a box that's already in the right place
  // only a tap counts: a finger that moved was scrolling the page, and lifting it shouldn't open the keyboard
  let down: { x: number; y: number } | null = null;
  document.addEventListener("touchstart", (e) => { const p = e.touches[0]; down = p ? { x: p.clientX, y: p.clientY } : null; }, { capture: true, passive: true });
  document.addEventListener("touchend", (e) => {
    const p = e.changedTouches[0];
    if (!down || !p || Math.abs(p.clientX - down.x) > 10 || Math.abs(p.clientY - down.y) > 10 || e.touches.length) return;
    const el = e.target as HTMLElement | null;
    if (!el || !isField(el) || el.isContentEditable || document.activeElement === el) return;
    if ((el as HTMLInputElement).disabled || (el as HTMLInputElement).readOnly) return;
    if (el.closest("[data-keyboard='own']") || document.documentElement.classList.contains("site")) return;
    const r = el.getBoundingClientRect();
    if (r.bottom <= window.innerHeight - guessKb() - 18 && r.top >= over0(el)) return;   // already clear: let the tap be a tap
    e.preventDefault();
    clear(el, guessKb(), false);
    el.focus({ preventScroll: true });
    // the tap would have put the caret where the finger was; at the end is the next best thing
    const t = el as HTMLInputElement;
    try { const n = t.value?.length ?? 0; t.setSelectionRange?.(n, n); } catch {}
  }, { capture: true, passive: false });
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
