import { Platform } from "react-native";

/** rally's own scroll bar for lists marked `data-bars` (the org strip, the chat list, a chat): a 2px beige hair along the
 *  list's right edge that shows only while the list is moving and fades out after. One element is shared by every
 *  list. It sits on top of the page, so it takes no room. Web only; call once at start-up. */
export function thinBars() {
  if (Platform.OS !== "web" || typeof document === "undefined" || (window as unknown as { __thinBars?: boolean }).__thinBars) return;
  (window as unknown as { __thinBars?: boolean }).__thinBars = true;
  const bar = document.createElement("div");
  bar.setAttribute("aria-hidden", "true");
  bar.style.cssText = "position:fixed;width:2px;border-radius:1px;background:rgba(160,140,115,.28);opacity:0;transition:opacity .35s;pointer-events:none;z-index:50;top:0;left:0";
  const mount = () => document.body && document.body.appendChild(bar);
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
  let hide: ReturnType<typeof setTimeout> | undefined;
  document.addEventListener("scroll", (e) => {
    const el = e.target as HTMLElement | null;
    if (!el || !el.getAttribute || el.getAttribute("data-bars") == null) return;
    const room = el.scrollHeight - el.clientHeight;
    if (room < 8) return;
    const r = el.getBoundingClientRect();
    const h = Math.max(24, (el.clientHeight / el.scrollHeight) * r.height);
    const y = r.top + (el.scrollTop / room) * (r.height - h);
    bar.style.height = `${h}px`;
    bar.style.transform = `translate(${Math.round(r.right - 3)}px, ${Math.round(Math.min(Math.max(y, r.top), r.bottom - h))}px)`;
    bar.style.opacity = "1";
    clearTimeout(hide);
    hide = setTimeout(() => { bar.style.opacity = "0"; }, 700);
  }, { capture: true, passive: true });
}
