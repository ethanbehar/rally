// Moving the things inside a card: rows, photos, people, quotes, whatever it holds. Press one and drag (on a phone, hold it first). It
// comes along with the pointer, the others make room, and the place it will land is lit up. It works off the marks the words and
// pictures already carry (data-nth, data-shot), so a new kind of card gets it for nothing.
const markOf = (x: Element) => { const d = (x as HTMLElement).dataset; return d.shot ?? d.nth; };
type Item = { n: number; el: HTMLElement };
/** each thing in the card, as the biggest box that holds only it */
function itemsIn(card: HTMLElement): Item[] {
  const marks = Array.from(card.querySelectorAll<HTMLElement>("[data-nth],[data-shot]")), seen = new Map<number, HTMLElement>();
  for (const m of marks) { const n = Number(markOf(m)); if (!Number.isInteger(n) || n < 0 || seen.has(n)) continue;
    let el = m; while (el.parentElement && el.parentElement !== card && !marks.some((x) => markOf(x) !== markOf(m) && el.parentElement!.contains(x))) el = el.parentElement; seen.set(n, el); }
  return seen.size < 2 ? [] : [...seen].sort((a, b) => a[0] - b[0]).map(([n, el]) => ({ n, el }));
}
/** the lit place: a soft box the size of what's moving */
export function slotBox(like: HTMLElement, ink: string): HTMLElement {
  const s = document.createElement("div"); s.setAttribute("aria-hidden", "true");
  s.style.cssText = `position:absolute;pointer-events:none;box-sizing:border-box;border:2px dashed ${ink};border-radius:${Math.max(6, parseFloat(getComputedStyle(like).borderTopLeftRadius) || 0)}px;z-index:0;opacity:0;transition:opacity 120ms,top 150ms cubic-bezier(.2,.8,.3,1),left 150ms cubic-bezier(.2,.8,.3,1),width 150ms,height 150ms`;
  const fill = document.createElement("div"); fill.style.cssText = `position:absolute;inset:0;background:${ink};opacity:.14;border-radius:inherit`; s.appendChild(fill);
  requestAnimationFrame(() => { s.style.opacity = ".75"; }); return s;
}
const EASE = "transform 160ms cubic-bezier(.2,.8,.3,1)";
/** true if it was one of the card's things that was pressed: it's looking after the press from here */
export function dragItem(ev: PointerEvent, card: HTMLElement, ink: string, opts: { begun: () => void; drop: (order: number[]) => void }): boolean {
  const t = ev.target as HTMLElement, touch = ev.pointerType !== "mouse"; if (ev.button || t.closest("input,[role=button][aria-label^=Remove],[data-toolpill]")) return false;
  const box = t.closest<HTMLElement>("[contenteditable=true],textarea"); if (box && box === document.activeElement) return false;   // the cursor's in it: this is picking words
  const list = itemsIn(card), me = list.find((x) => x.el.contains(t)); if (!me) return false;
  const host = me.el.parentElement!, st = getComputedStyle(host), flows = /flex/.test(st.display) && list.every((x) => x.el.parentElement === host) && !list.some((x) => getComputedStyle(x.el).position === "absolute");
  const x0 = ev.clientX, y0 = ev.clientY; let x = x0, y = y0, on = false, over = false, raf = 0, hold: ReturnType<typeof setTimeout> | undefined, slot: HTMLElement | null = null, aim = me;
  let order = list.slice(), start = { x: 0, y: 0, w: 0, h: 0 }; const kids = Array.from(host.children) as HTMLElement[];
  let scroller: HTMLElement | null = card; while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
  // and the row, when they sit in one that moves sideways
  let along: HTMLElement | null = host; while (along && along !== card && !(along.scrollWidth > along.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(along).overflowX))) along = along.parentElement; if (along === card) along = null;
  const rel = (el: Element) => { const a = el.getBoundingClientRect(), b = host.getBoundingClientRect(); return { x: a.left - b.left + host.scrollLeft, y: a.top - b.top + host.scrollTop, w: a.width, h: a.height }; };
  const base = new Map<Item, ReturnType<typeof rel>>();
  /** the boxes as laid out now, and everything but the one that's moving slides there from wherever it was */
  const lay = () => {
    const was = new Map(list.map((i) => [i, rel(i.el)])); let k = 0;
    kids.forEach((el, n) => { el.style.order = String(list.some((i) => i.el === el) ? -1 : n); });
    const spots = kids.flatMap((el, n) => (list.some((i) => i.el === el) ? [n] : [])); for (const i of order) i.el.style.order = String(spots[k++]);
    for (const i of list) { i.el.style.transition = "none"; i.el.style.transform = ""; } for (const i of list) base.set(i, rel(i.el));
    for (const i of list) if (i !== me) { const a = was.get(i)!, b = base.get(i)!; i.el.style.transform = `translate(${a.x - b.x}px,${a.y - b.y}px)`; }
    void host.offsetWidth; for (const i of list) if (i !== me) { i.el.style.transition = EASE; i.el.style.transform = ""; }
    light(me);
  };
  const light = (i: Item) => { if (!slot) return; const r = flows ? base.get(me)! : rel(i.el), h = flows ? host : i.el.parentElement!; if (slot.parentElement !== h) h.appendChild(slot);
    const q = flows ? r : { x: i.el.offsetLeft, y: i.el.offsetTop, w: i.el.offsetWidth, h: i.el.offsetHeight }; Object.assign(slot.style, { left: `${q.x}px`, top: `${q.y}px`, width: `${q.w}px`, height: `${q.h}px`, zIndex: flows ? "0" : "40" }); };
  const begin = () => {
    on = true; opts.begun(); (document.activeElement as HTMLElement | null)?.blur?.(); getSelection()?.removeAllRanges();
    document.body.style.userSelect = "none"; document.body.style.setProperty("-webkit-user-select", "none"); document.body.style.cursor = "grabbing"; card.style.setProperty("-webkit-user-select", "none");
    start = rel(me.el); slot = slotBox(me.el, ink); host.appendChild(slot); me.el.style.zIndex = "30"; me.el.style.opacity = "0.92"; me.el.style.pointerEvents = "none"; me.el.style.filter = "drop-shadow(0 10px 18px rgba(20,12,8,.28))";
    if (flows) lay(); else { base.set(me, start); light(me); } follow(); raf = requestAnimationFrame(tick);
  };
  const follow = () => {
    const h = host.getBoundingClientRect(), b = base.get(me)!, at = { x: start.x + (x - x0) + (left0 - h.left), y: start.y + (y - y0) + (top0 - h.top) };
    me.el.style.transition = "none"; me.el.style.transform = `translate(${at.x - b.x}px,${at.y - b.y}px)`;
    if (!flows) { const hit = list.find((i) => { const r = i.el.getBoundingClientRect(); return i !== me && x > r.left && x < r.right && y > r.top && y < r.bottom; }) ?? me; if (hit !== aim) { aim = hit; light(hit); } return; }
    const cx = at.x + b.w / 2, cy = at.y + b.h / 2, now = order.indexOf(me); let to = now;
    for (const i of order) { if (i === me) continue; const r = base.get(i)!, k = order.indexOf(i), inside = cx > r.x && cx < r.x + r.w && cy > r.y && cy < r.y + r.h; if (!inside) continue;
      const row = Math.abs(r.y - b.y) < Math.min(r.h, b.h) / 2, c = row ? cx : cy, mid = row ? r.x + r.w / 2 : r.y + r.h / 2; if (k > now ? c > mid : c < mid) to = k; }
    const all = order.filter((i) => i !== me).map((i) => base.get(i)!); if (cy < Math.min(...all.map((r) => r.y))) { if (b.y > Math.min(...all.map((r) => r.y))) to = 0; } else if (cy > Math.max(...all.map((r) => r.y + r.h))) to = order.length - 1;
    if (to !== now) { order = order.filter((i) => i !== me); order.splice(to, 0, me); lay(); follow(); }
  };
  const { top: top0, left: left0 } = host.getBoundingClientRect();
  const tick = () => { if (!on) return; const b = scroller?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight }, push = y < b.top + 80 ? -1 : y > b.bottom - 80 ? 1 : 0; if (push) { scroller?.scrollBy(0, push * 9); follow(); } const s = along?.getBoundingClientRect(), side = !s ? 0 : x < s.left + 50 ? -1 : x > s.right - 50 ? 1 : 0; if (side) { along!.scrollBy(side * 8, 0); follow(); } raf = requestAnimationFrame(tick); };
  const move = (e: PointerEvent) => { x = e.clientX; y = e.clientY; if (!on) { const far = Math.hypot(x - x0, y - y0); if (touch) { if (far > 9) end(); return; } if (far < 7) return; begin(); } e.preventDefault(); getSelection()?.removeAllRanges(); follow(); };
  const still = (e: TouchEvent) => { if (on) { e.preventDefault(); e.stopPropagation(); } };
  const clean = () => { slot?.remove(); kids.forEach((el) => { el.style.order = ""; }); for (const i of list) for (const k of ["transition", "transform", "zIndex", "opacity", "pointerEvents", "filter"] as const) i.el.style[k] = ""; };
  const end = () => {
    if (over) return; over = true; clearTimeout(hold); cancelAnimationFrame(raf); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", off); document.removeEventListener("touchmove", still, true);
    if (!on) return; on = false; for (const k of ["user-select", "-webkit-user-select", "cursor"]) document.body.style.removeProperty(k); card.style.removeProperty("-webkit-user-select");
    if (!flows) { const ns = list.filter((i) => i !== me); if (aim !== me) ns.splice(list.indexOf(aim), 0, me); order = aim === me ? list : ns; }
    me.el.style.transition = EASE; me.el.style.transform = ""; slot!.style.opacity = "0";
    // it settles, and only then is the card really in that order
    setTimeout(() => { const moved = order.some((i, k) => i !== list[k]); if (moved) opts.drop(order.map((i) => i.n)); clean(); }, flows ? 165 : 60);
  };
  // the phone took the touch back, to scroll
  const off = () => { order = list.slice(); aim = me; end(); };
  window.addEventListener("pointermove", move, { passive: false }); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", off);
  if (touch) { document.addEventListener("touchmove", still, { capture: true, passive: false }); hold = setTimeout(() => { if (!over) begin(); }, 280); }
  return true;
}
/** the same list with the things at those places put in a new order; anything that isn't on show stays where it is */
export const reordered = <X,>(all: X[], order: number[]): X[] => { const spots = [...order].sort((a, b) => a - b), out = [...all]; spots.forEach((s, k) => { out[s] = all[order[k]]; }); return out; };
