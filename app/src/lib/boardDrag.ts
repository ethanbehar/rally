// Picking something up and putting it down somewhere else, between columns or up and down one. A mouse lifts it as soon as it moves; a finger
// holds for a moment first, so scrolling still works. Mark the columns data-dcol, the things data-dcard, and (when only part of one can be
// held) that part data-dgrip. Buttons and boxes inside still work as themselves.
import { useRef } from "react";

/** something's being carried: nothing else on the page should take this for a swipe */
export const carrying = { on: false };

export function useBoardDrag(onDrop: (card: string, col: string, at: number, order: string[]) => void, o?: { /** only from its data-dgrip */ grip?: boolean }) {
  const drop = useRef(onDrop); drop.current = onDrop;
  const down = (e: { nativeEvent: unknown }) => {
    const ev = e.nativeEvent as PointerEvent, hit = ev.target as HTMLElement | null;
    if (typeof document === "undefined" || !hit || (ev.pointerType === "mouse" && ev.button !== 0) || hit.closest("input,textarea,[contenteditable=true],[data-nodrag]") || (o?.grip && !hit.closest("[data-dgrip]"))) return;
    const card = hit.closest<HTMLElement>("[data-dcard]"), board = card?.closest<HTMLElement>("[data-dboard]"); if (!card || !board) return;
    const touch = ev.pointerType !== "mouse", x0 = ev.clientX, y0 = ev.clientY; let x = x0, y = y0, on = false, raf = 0, ghost: HTMLElement | null = null, gap: HTMLElement | null = null, left = 0, top = 0;
    const scrolls = (el: HTMLElement | null, way: "x" | "y") => { for (let n = el; n; n = n.parentElement) { const s = getComputedStyle(n); if (way === "y" ? n.scrollHeight > n.clientHeight + 4 && /auto|scroll/.test(s.overflowY) : n.scrollWidth > n.clientWidth + 4 && /auto|scroll/.test(s.overflowX)) return n; } return null; };
    const sy = scrolls(board, "y"), sx = scrolls(card, "x");
    const lift = () => {
      on = true; carrying.on = true; const r = card.getBoundingClientRect(); left = r.left; top = r.top;
      ghost = card.cloneNode(true) as HTMLElement; ghost.removeAttribute("data-dcard");
      // where the page's own colours and letters reach it
      Object.assign(ghost.style, { position: "fixed", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, margin: "0", zIndex: "10000", pointerEvents: "none", boxShadow: "0 16px 40px rgba(40,24,14,.24)", borderRadius: getComputedStyle(card).borderRadius, transition: "rotate 140ms", rotate: "1.2deg" });
      document.body.appendChild(ghost);
      gap = document.createElement("div"); Object.assign(gap.style, { height: `${r.height}px`, flexShrink: "0", borderRadius: "14px", background: "rgba(120,90,60,.1)" });
      card.parentElement!.insertBefore(gap, card); card.style.display = "none"; document.body.style.userSelect = "none"; document.body.style.cursor = "grabbing";
      if (touch) navigator.vibrate?.(8);
      const tick = () => { if (!on) return; const b = sy?.getBoundingClientRect(), a = sx?.getBoundingClientRect(); if (b && sy) { if (y < b.top + 70) sy.scrollBy(0, -9); else if (y > b.bottom - 70) sy.scrollBy(0, 9); } if (a && sx) { if (x < a.left + 44) sx.scrollBy(-9, 0); else if (x > a.right - 44) sx.scrollBy(9, 0); } put(); raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    };
    const put = () => {
      if (!ghost || !gap) return; ghost.style.left = `${left + x - x0}px`; ghost.style.top = `${top + y - y0}px`;
      // the column under the pointer, or the nearest one
      const cols = Array.from(board.querySelectorAll<HTMLElement>("[data-dcol]")); let best: HTMLElement | null = null, far = 1e9;
      for (const k of cols) { const r = k.getBoundingClientRect(), dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0, dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0, d = dx * 3 + dy; if (d < far) { far = d; best = k; } }
      if (!best) return; const rest = Array.from(best.querySelectorAll<HTMLElement>("[data-dcard]")).filter((n) => n !== card), next = rest.find((n) => { const r = n.getBoundingClientRect(); return y < r.top + r.height / 2; });
      const home = next?.parentElement ?? rest[rest.length - 1]?.parentElement ?? best.querySelector<HTMLElement>("[data-dlist]") ?? best, before = next ?? (rest.length ? rest[rest.length - 1].nextSibling : home.firstChild);
      if (gap.parentElement !== home || (gap.nextSibling !== before && before !== gap)) home.insertBefore(gap, before);
    };
    const move = (m: PointerEvent) => { if (m.pointerId !== ev.pointerId) return; x = m.clientX; y = m.clientY; if (on) { m.preventDefault(); return; } const gone = Math.hypot(x - x0, y - y0); if (touch) { if (gone > 9) end(false); } else if (gone > 5) lift(); };
    const still = (t: TouchEvent) => { if (on && t.cancelable) { t.preventDefault(); t.stopPropagation(); } };
    const end = (ok: boolean) => {
      clearTimeout(hold); cancelAnimationFrame(raf); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", no); document.removeEventListener("touchmove", still, true); window.removeEventListener("keydown", key, true);
      if (!on) return; on = false; setTimeout(() => { carrying.on = false; }, 80); const col = gap?.closest<HTMLElement>("[data-dcol]"), order = col && gap ? Array.from(col.querySelectorAll<HTMLElement>("[data-dcard]")).filter((n) => n !== card) : [];
      let at = 0; if (gap) for (const n of order) if (gap.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_PRECEDING) at++;
      ghost?.remove(); gap?.remove(); card.style.display = ""; document.body.style.userSelect = ""; document.body.style.cursor = "";
      // letting go isn't also a press on whatever's there
      const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); }; window.addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", eat, true), 60);
      if (ok && col) { const ids = order.map((n) => n.dataset.dcard!); ids.splice(at, 0, card.dataset.dcard!); drop.current(card.dataset.dcard!, col.dataset.dcol!, at, ids); }
    };
    const up = (m: PointerEvent) => { if (m.pointerId === ev.pointerId) end(true); }, no = () => end(false), key = (k: KeyboardEvent) => { if (k.key === "Escape" && on) { k.stopPropagation(); end(false); } };
    const hold = touch ? setTimeout(lift, 260) : undefined;
    window.addEventListener("pointermove", move, { passive: false }); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", no); document.addEventListener("touchmove", still, { capture: true, passive: false }); window.addEventListener("keydown", key, true);
  };
  return { onPointerDown: down, dataSet: { dboard: "1" } } as object;
}
