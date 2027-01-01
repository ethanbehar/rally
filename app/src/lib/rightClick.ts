// Right-clicking, everywhere. Whatever holding something does on a phone, a right click does on a computer: the same menus,
// with nothing to wire up on each one. Things can also bring their own (`onContext`). On anything else you get a small menu
// for the page. Boxes you type in, and words you've picked out, keep the browser's own menu (paste, copy, spelling).
import { Platform } from "react-native";
import type { IconName } from "@/components/Icon";

export type MenuItem = { label: string; icon: IconName; go: () => void; danger?: boolean; off?: boolean };
type Open = { x: number; y: number; items: MenuItem[] } | null;
export const menu = { now: null as Open, subs: new Set<() => void>(), set(v: Open) { this.now = v; this.subs.forEach((f) => f()); } };
export const openMenu = (x: number, y: number, items: MenuItem[]) => menu.set({ x, y, items });

/** where the last right click was: a menu that opens because of it opens there */
export const last = { x: 0, y: 0, at: 0 };
type Fiber = { return: Fiber | null; memoizedProps: Record<string, unknown> | null };
const fiberOf = (el: Element | null): Fiber | null => { for (let n = el; n; n = n.parentElement) { const k = Object.keys(n).find((x) => x.startsWith("__reactFiber$")); if (k) return (n as unknown as Record<string, Fiber>)[k]; } return null; };
export function installRightClick(page: () => MenuItem[]) {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};
  const on = (e: MouseEvent) => {
    last.x = e.clientX; last.y = e.clientY; last.at = Date.now();
    const t = e.target as HTMLElement; if (!t || e.shiftKey || (e as PointerEvent).pointerType === "touch") return;   // shift and right click is always the browser's own
    if (t.closest("input,textarea,[contenteditable=true]") || String(document.getSelection() ?? "").trim()) return;
    e.preventDefault();
    for (let f = fiberOf(t), n = 0; f && n < 90; f = f.return, n++) {
      const p = f.memoizedProps; if (!p) continue;
      if (typeof p.onContext === "function") { (p.onContext as (x: number, y: number) => void)(e.clientX, e.clientY); return; }
      if (typeof p.onLongPress === "function" && !p.disabled) { menu.set(null); (p.onLongPress as (x: unknown) => void)({ nativeEvent: { pageX: e.pageX, pageY: e.pageY, clientX: e.clientX, clientY: e.clientY, locationX: 0, locationY: 0, touches: [] }, currentTarget: t, target: t, preventDefault() {}, stopPropagation() {} }); return; }
    }
    const img = t.closest("img") as HTMLImageElement | null, src = img?.src ?? "";
    openMenu(e.clientX, e.clientY, [...(src.startsWith("http") ? [{ label: "open picture", icon: "image" as IconName, go: () => window.open(src, "_blank", "noopener") }] : []), ...page()]);
  };
  document.addEventListener("contextmenu", on); return () => document.removeEventListener("contextmenu", on);
}
