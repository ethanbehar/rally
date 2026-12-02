// The details box on the web: a real rich-text field, so bold shows bold and bullets show as bullets while you type.
// What's saved is the same plain marks the rest of the app reads: **bold** and "- " lines.
import { useEffect, useRef } from "react";
import { useColors } from "@/lib/theme";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const bold = (s: string) => esc(s).split("**").map((p, i) => (i % 2 ? `<b>${p}</b>` : p)).join("");
function toHtml(md: string) {
  const out: string[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { out.push(`<ul>${list.map((l) => `<li>${bold(l)}</li>`).join("")}</ul>`); list = []; } };
  for (const line of md.split("\n")) {
    if (line.startsWith("- ") || line.startsWith("• ")) list.push(line.slice(2));
    else { flush(); out.push(`<div>${bold(line) || "<br>"}</div>`); }
  }
  flush();
  return md ? out.join("") : "";
}
function toMd(el: HTMLElement): string {
  const lines: string[] = [];
  let cur = "";
  const push = () => { lines.push(cur); cur = ""; };
  const walk = (n: Node, inB: boolean) => {
    if (n.nodeType === 3) { cur += (n.textContent ?? "").replace(/ /g, " "); return; }
    if (!(n instanceof HTMLElement)) return;
    const tag = n.tagName;
    if (tag === "BR") { push(); return; }
    if (tag === "UL" || tag === "OL") { if (cur) push(); n.childNodes.forEach((ch) => walk(ch, inB)); return; }
    if (tag === "LI") { if (cur) push(); cur = "- "; n.childNodes.forEach((ch) => walk(ch, inB)); push(); return; }
    const isB = !inB && (tag === "B" || tag === "STRONG" || (n.style && Number(n.style.fontWeight) >= 600));
    const block = tag === "DIV" || tag === "P";
    if (block && cur) push();
    if (isB) cur += "**";
    n.childNodes.forEach((ch) => walk(ch, inB || isB));
    if (isB) cur += "**";
    if (block) push();
  };
  el.childNodes.forEach((ch) => walk(ch, false));
  if (cur) push();
  return lines.join("\n").replace(/\*\*\*\*/g, "").replace(/\n+$/, "").slice(0, 1000);
}

// where the cursor was in each box, so tapping a button (which takes focus) can put it back first
const ranges = new Map<string, Range>();
const keep = (id: string) => { const sel = window.getSelection(); const el = document.getElementById(id); if (sel && sel.rangeCount && el && el.contains(sel.anchorNode)) ranges.set(id, sel.getRangeAt(0).cloneRange()); };
function restore(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.focus();
  const r = ranges.get(id);
  const sel = window.getSelection();
  if (r && sel) { sel.removeAllRanges(); sel.addRange(r); }
  else if (sel) { const end = document.createRange(); end.selectNodeContents(el); end.collapse(false); sel.removeAllRanges(); sel.addRange(end); }
}

export function RichEditor({ value, onChange, placeholder, id, minHeight = 46 }: { value: string; onChange: (v: string) => void; placeholder: string; id: string; minHeight?: number }) {
  const c = useColors();
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  // only push the value into the box when it changed from outside (a draft being restored), never while typing
  useEffect(() => {
    if (!ref.current || value === last.current) return;
    ref.current.innerHTML = toHtml(value);
    last.current = value;
  }, [value]);
  return (
    <>
      <style>{`[data-rich="${id}"]:empty:before{content:attr(data-ph);color:${c.ph};pointer-events:none}[data-rich="${id}"] ul{margin:2px 0;padding-left:22px}[data-rich="${id}"] b{font-family:Figtree_700Bold,Figtree,sans-serif;font-weight:700}`}</style>
      <div ref={ref} id={id} data-rich={id} data-ph={placeholder} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Details"
        onKeyUp={() => keep(id)} onMouseUp={() => keep(id)} onBlur={() => keep(id)} onTouchEnd={() => setTimeout(() => keep(id), 0)}
        onInput={() => { keep(id); if (!ref.current) return; if (!ref.current.textContent?.trim() && !ref.current.querySelector("li")) ref.current.innerHTML = ""; const md = toMd(ref.current); last.current = md; onChange(md); }}
        style={{ outline: "none", color: c.ink, fontSize: 16, lineHeight: 1.45, minHeight, whiteSpace: "pre-wrap", overflowWrap: "anywhere", padding: "0 16px 12px", fontFamily: "Figtree_500Medium, Figtree, system-ui, sans-serif", WebkitUserSelect: "text", userSelect: "text", cursor: "text" }} />
    </>
  );
}

/** Bold and bullet buttons that act on the box with this id, keeping the keyboard up. */
export function richBold(id: string) { restore(id); document.execCommand("bold"); document.getElementById(id)?.dispatchEvent(new Event("input", { bubbles: true })); }
export function richList(id: string) { restore(id); document.execCommand("insertUnorderedList"); document.getElementById(id)?.dispatchEvent(new Event("input", { bubbles: true })); }
