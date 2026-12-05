// A light tap you can feel when you press things.
// Phone app: the real haptics engine. Web app on an iPhone: Safari has no vibration API, but flipping a
// hidden switch control makes the phone tick (iOS 18+), so presses flip one. Android web: navigator.vibrate.
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

let label: HTMLLabelElement | null = null;
let ticking = false;
function webTick(strong?: boolean) {
  if (typeof document === "undefined") return;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") { navigator.vibrate(strong ? 18 : 8); return; }
    if (!label) {
      label = document.createElement("label");
      label.setAttribute("aria-hidden", "true");
      label.style.cssText = "position:fixed;left:-100px;top:-100px;width:1px;height:1px;opacity:0;pointer-events:none";
      const input = document.createElement("input");
      input.type = "checkbox"; input.setAttribute("switch", ""); input.tabIndex = -1;
      label.appendChild(input);
      document.body.appendChild(label);
    }
    const was = document.activeElement as HTMLElement | null;
    ticking = true; label.click(); if (strong) label.click(); ticking = false;
    // the click can leave the hidden switch focused, and iphones then bring up the keyboard and scroll to it
    const sw = label.firstChild as HTMLElement | null;
    // (never hand focus back to a text box: that's what brought the keyboard up)
    if (document.activeElement === sw) { sw?.blur(); if (was && was !== document.body && !/^(INPUT|TEXTAREA)$/.test(was.tagName) && !was.isContentEditable) try { was.focus({ preventScroll: true }); } catch { /* gone */ } }
  } catch { ticking = false; }
}

/** A light tick for an ordinary press. */
export function tap() {
  if (Platform.OS === "web") webTick();
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
/** A firmer one for holds, posting and other things that land. */
export function thump() {
  if (Platform.OS === "web") webTick(true);
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

/** On the web every press on a button, tab, switch or link ticks, so no screen has to ask for it. */
export function installWebHaptics() {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  const w = window as unknown as { __rlHaptics?: boolean };
  if (w.__rlHaptics) return; w.__rlHaptics = true;
  document.addEventListener("click", (e) => {
    if (ticking) return;
    const el = e.target as Element | null;
    if (el?.closest?.('[role="button"],[role="tab"],[role="switch"],[role="link"],[role="menuitem"],[tabindex="0"],button,a')) webTick();
  }, true);
  document.addEventListener("contextmenu", () => { if (!ticking) webTick(true); }, true);
}
