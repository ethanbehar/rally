// Words with looks of their own, drawn, and the box you type them in. Only on the web, where the editor and the pages are.
import { createElement, useLayoutEffect, useRef, type ReactNode } from "react";
import { Platform, StyleSheet, type StyleProp, type TextStyle } from "react-native";
import type { TextLook } from "@/lib/api";
import { useFace } from "@/components/Vibe";
import { fontOf, isPlain, moveParts, onWords, runsOf, wordCss } from "@/lib/textLook";

const css = (look: TextLook | undefined, text: string) => { const all = onWords(look); return runsOf(text, look?.parts).map((r) => ({ text: r.text, style: { ...wordCss(all), ...wordCss(r.look, true), ...(all.fx && !r.look.fx ? null : {}) } })); };
/** brings in any lettering a look asks for */
export const useLooks = (...l: (TextLook | undefined)[]) => useFace(...["", ...l.flatMap((x) => [fontOf(x?.font)?.family ?? "", ...(x?.parts ?? []).map((p) => fontOf(p[2].font)?.family ?? "")])].filter((x, i) => x || !i));
/** the words, for inside a T */
export const runs = (text: string, look?: TextLook): ReactNode => (Platform.OS !== "web" || isPlain(look) || (!look?.parts?.length && !Object.keys(onWords(look)).length) ? text : css(look, text).map((r, i) => createElement("span", { key: i, style: r.style }, r.text)));

/** how far into the words something is */
const along = (el: HTMLElement, node: Node, off: number) => { const r = document.createRange(); r.selectNodeContents(el); try { r.setEnd(node, off); } catch { return 0; } return r.toString().length; };
export const pickedIn = (el: HTMLElement): [number, number] | null => { const s = document.getSelection(); if (!s?.rangeCount || !s.anchorNode || !s.focusNode || !el.contains(s.anchorNode) || !el.contains(s.focusNode)) return null; const r = s.getRangeAt(0); return [along(el, r.startContainer, r.startOffset), along(el, r.endContainer, r.endOffset)]; };
export const pick = (el: HTMLElement, a: number, b: number) => {
  const spot = (n: number): [Node, number] => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let left = n, last: Node | null = null; for (let t = w.nextNode(); t; t = w.nextNode()) { const len = t.textContent!.length; if (left <= len) return [t, left]; left -= len; last = t; } return last ? [last, last.textContent!.length] : [el, 0]; };
  const s = document.getSelection(); if (!s) return; const r = document.createRange(), x = spot(a), y = spot(b); r.setStart(x[0], x[1]); r.setEnd(y[0], y[1]); s.removeAllRanges(); s.addRange(r);
};
/** A box you type in that shows every look as you go. `from` is the words the parts were measured on, when what's typed is ahead of it. */
export function RichBox({ value, look, from, onChange, onFocus, onBlur, max, oneLine, ph, label, style, data }: { value: string; look?: TextLook; from?: string; onChange: (t: string) => void; onFocus?: () => void; onBlur?: () => void; max?: number; oneLine?: boolean; ph?: string; label: string; style?: StyleProp<TextStyle>; data: Record<string, string> }) {
  const el = useRef<HTMLDivElement | null>(null), sig = useRef(""), busy = useRef(false), caret = useRef<[number, number] | null>(null);
  const mine = { ...look, parts: moveParts(from ?? value, value, look?.parts) }, want = css(mine, value), key = JSON.stringify(want.map((r) => r.style)) + "|" + value;
  useLayoutEffect(() => {
    const e = el.current; if (!e || busy.current || sig.current === key) return;
    const keep = caret.current ?? (document.activeElement === e ? pickedIn(e) : null); caret.current = null; sig.current = key;
    e.replaceChildren(...want.map((r) => { const s = document.createElement("span"); s.textContent = r.text; for (const [k, v] of Object.entries(r.style)) (s.style as unknown as Record<string, string>)[k] = String(v); return s; }));
    if (value.endsWith("\n")) e.appendChild(document.createElement("br"));   // or the last empty line can't be seen
    if (keep && document.activeElement === e) pick(e, Math.min(keep[0], value.length), Math.min(keep[1], value.length));
  });
  const put = (t: string, at: number) => { const x = (oneLine ? t.replace(/\s*\n\s*/g, " ") : t).slice(0, max ?? 1e6); caret.current = [Math.min(at, x.length), Math.min(at, x.length)]; sig.current = ""; onChange(x); if (x === value) requestAnimationFrame(() => { const e = el.current; if (e && e.textContent !== value) { sig.current = ""; e.textContent = value; } }); };
  const read = () => { const e = el.current; if (!e) return; const t = (e.textContent ?? "").replace(/\u00a0/g, " "), at = pickedIn(e)?.[1] ?? t.length; put(t, at); };
  const drop = (t: string) => { const e = el.current; if (!e) return; const [a, b] = pickedIn(e) ?? [value.length, value.length]; put(value.slice(0, a) + t + value.slice(b), a + t.length); };
  const flat = StyleSheet.flatten(style) as Record<string, unknown>, s: Record<string, unknown> = { outline: "none", whiteSpace: "pre-wrap", overflowWrap: "break-word", cursor: "text", userSelect: "text", WebkitUserSelect: "text", boxSizing: "border-box" };
  for (const [k, v] of Object.entries(flat)) { if (k === "lineHeight" && typeof v === "number") s.lineHeight = `${v}px`; else if (k === "paddingHorizontal") { s.paddingLeft = v; s.paddingRight = v; } else if (k === "paddingVertical") { s.paddingTop = v; s.paddingBottom = v; } else if (k === "marginHorizontal") { s.marginLeft = v; s.marginRight = v; } else if (k === "marginVertical") { s.marginTop = v; s.marginBottom = v; } else if (!/^textShadow(Color|Offset|Radius)$|^outlineStyle$/.test(k)) s[k] = v; }
  return createElement("div", {
    ref: el, contentEditable: "true", suppressContentEditableWarning: true, role: "textbox", "aria-label": label, "aria-multiline": !oneLine, spellCheck: false, "data-rich": "1", "data-ph": ph ?? "", ...Object.fromEntries(Object.entries(data).map(([k, v]) => [`data-${k}`, v])), style: s, onFocus, onBlur,
    onCompositionStart: () => { busy.current = true; }, onCompositionEnd: () => { busy.current = false; read(); }, onInput: () => { if (!busy.current) read(); },
    onPaste: (e: React.ClipboardEvent) => { e.preventDefault(); drop(e.clipboardData.getData("text/plain").replace(/\r/g, "")); }, onDrop: (e: React.DragEvent) => e.preventDefault(),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); if (!oneLine && !busy.current) drop("\n"); } else if ((e.ctrlKey || e.metaKey) && "biu".includes(e.key.toLowerCase())) { e.preventDefault(); window.dispatchEvent(new CustomEvent("rally-fmt", { detail: e.key.toLowerCase() })); } },
  });
}
