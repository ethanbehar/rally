// Every tap gives a small sign that it landed (Dec 20). A quick tap lifts the finger before the pressed style has had
// a frame to show, so a button looked dead unless you held it. One listener for the whole web app: on a real tap (not
// a scroll, which never fires a click) the thing you tapped dips and comes back in a fifth of a second. Nothing waits
// for it: whatever the tap opens, opens at once. It uses the css `scale` property so it never fights a transform the
// element already has. Opt out with data-nopop.
export function startPressPop() {
  if (typeof document === "undefined") return;
  const still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still) return;
  document.addEventListener("click", (e) => {
    const from = e.target as HTMLElement | null;
    const el = from?.closest?.('[role="button"],[role="link"],[role="tab"],[role="checkbox"],[role="switch"],[role="menuitem"],[tabindex="0"],button,a') as HTMLElement | null;
    if (!el || el.closest("[data-nopop]") || el.matches("input,textarea,[contenteditable]")) return;
    const r = el.getBoundingClientRect();
    if (!r.width || r.height > window.innerHeight * 0.7) return;   // a whole-page layer (a sheet's backdrop) isn't a button
    // small things dip a little more than big cards, so both read as about the same nudge
    const big = r.width > 220 || r.height > 90;
    try { el.animate([{ scale: "1" }, { scale: big ? "0.985" : "0.94", offset: 0.35 }, { scale: "1" }], { duration: 200, easing: "ease-out" }); } catch { /* an old browser: no dip */ }
  }, { capture: true, passive: true });
}
