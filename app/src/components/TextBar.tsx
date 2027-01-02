// A small bar over the words you're typing in on a page: their color, side, size and weight. It goes by what has the cursor,
// so it's the same for the name on the header and for any words in a block, and it never takes the cursor away.
import { createElement, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import type { TextLook } from "@/lib/api";
import { PICKS } from "@/lib/vibes";
import { rad, useColors } from "@/lib/theme";

/** `id`: what has the cursor, from data-fmt: "name" or "line" on the header, or "<block>/<which words>" */
export function TextBar({ look, inks, onChange }: { look: (id: string) => TextLook; /** the page's own colors, first */ inks: string[]; onChange: (id: string, x: TextLook) => void }) {
  const c = useColors(), [at, setAt] = useState<{ id: string; x: number; y: number } | null>(null), [open, setOpen] = useState(false), el = useRef<HTMLElement | null>(null), bar = useRef<HTMLElement | null>(null);
  useEffect(() => {
    let raf = 0;
    const put = () => { const e = el.current; if (!e || !e.isConnected) { setAt(null); return; } const r = e.getBoundingClientRect(), box = e.closest("[data-canvas]")?.getBoundingClientRect(); if (!box || r.bottom < box.top + 20 || r.top > box.bottom - 20) { setAt(null); return; }
      const w = 290, x = Math.max(box.left + 8, Math.min(r.left + r.width / 2 - w / 2, box.right - w - 8)), y = r.top - 50 < box.top + 6 ? Math.min(r.bottom + 8, box.bottom - 50) : r.top - 50; setAt({ id: e.dataset.fmt!, x, y }); };
    const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(put); };
    const inn = (e: FocusEvent) => { const t = (e.target as HTMLElement).closest<HTMLElement>("[data-canvas] [data-fmt]"); if (t) { if (t !== el.current) setOpen(false); el.current = t; setTimeout(put, 30); } else if (!bar.current?.contains(e.target as Node)) { el.current = null; setAt(null); } };
    const out = () => setTimeout(() => { const a = document.activeElement; if (a && (a === el.current || bar.current?.contains(a))) return; el.current = null; setAt(null); setOpen(false); }, 80);
    document.addEventListener("focusin", inn); document.addEventListener("focusout", out); window.addEventListener("scroll", soon, true); window.addEventListener("resize", soon); document.addEventListener("input", soon);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("focusin", inn); document.removeEventListener("focusout", out); window.removeEventListener("scroll", soon, true); window.removeEventListener("resize", soon); document.removeEventListener("input", soon); };
  }, []);
  if (!at || typeof document === "undefined") return null;
  const now = look(at.id), set = (x: TextLook) => onChange(at.id, { ...now, ...x }), sizes = [0.8, 1, 1.25, 1.55], n = sizes.reduce((a, b, i) => (Math.abs(b - (now.size ?? 1)) < Math.abs(sizes[a] - (now.size ?? 1)) ? i : a), 0);
  const keep = { onMouseDown: (e: { preventDefault: () => void; target: unknown }) => { if ((e.target as HTMLElement).tagName !== "INPUT") e.preventDefault(); } } as object;
  const btn = (label: string, kids: React.ReactNode, go: () => void, on?: boolean, off?: boolean) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on, disabled: !!off }} disabled={off} {...({ title: label } as object)} onPress={go} style={(st) => ({ width: 34, height: 32, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", opacity: off ? 0.3 : 1, backgroundColor: on ? c.soft : st.pressed || (st as { hovered?: boolean }).hovered ? c.press : "transparent" })}>{kids}</Pressable>;
  const lines = (side: "left" | "center" | "right") => <View style={{ width: 16, gap: 3, alignItems: side === "left" ? "flex-start" : side === "right" ? "flex-end" : "center" }}>{[16, 10, 14].map((w, i) => <View key={i} style={{ width: w, height: 2, borderRadius: 1, backgroundColor: c.ink }} />)}</View>;
  const side = now.align ?? "auto", rule = <View style={{ width: 1, height: 20, marginHorizontal: 3, backgroundColor: c.div }} />;
  const dot = (x: string) => <Pressable key={x} accessibilityRole="radio" accessibilityState={{ checked: now.color === x }} accessibilityLabel={`Color ${x}`} onPress={() => set({ color: now.color === x ? undefined : x })} style={{ padding: 2, borderRadius: 15, borderWidth: 2, borderColor: now.color === x ? c.ink : "transparent" }}><View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: c.edge, backgroundColor: x }} /></Pressable>;
  const card = { backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, borderRadius: rad.md, boxShadow: "0 6px 20px rgba(30,20,15,0.18)" } as const;
  return createPortal(
    <View ref={bar as never} {...keep} style={{ position: "fixed", left: at.x, top: at.y, zIndex: 9998 } as object}>
      <View accessibilityRole="toolbar" style={{ ...card, height: 42, flexDirection: "row", alignItems: "center", paddingHorizontal: 5 } as object}>
        {btn("Color", <View style={{ alignItems: "center", gap: 2 }}><T size={14} weight="bold" asis style={{ lineHeight: 15 }}>A</T><View style={{ width: 16, height: 4, borderRadius: 2, borderWidth: 1, borderColor: c.edge, backgroundColor: now.color ?? inks[0] }} /></View>, () => setOpen(!open), open)}{rule}
        {(["left", "center", "right"] as const).map((k) => btn(`To the ${k}`.replace("To the center", "In the middle"), lines(k), () => set({ align: side === k ? undefined : k }), side === k))}{rule}
        {btn("Smaller", <T size={12} weight="bold" asis>A-</T>, () => set({ size: sizes[n - 1] }), false, n === 0)}{btn("Bigger", <T size={15} weight="bold" asis>A+</T>, () => set({ size: sizes[n + 1] }), false, n === sizes.length - 1)}{rule}
        {at.id === "name" || at.id === "line" ? null : btn("Bold", <T size={15} weight="black" asis>B</T>, () => set({ bold: now.bold ? undefined : true }), !!now.bold)}
        {at.id === "line" ? null : btn("All capitals", <T size={12.5} weight="bold" asis>AA</T>, () => set({ upper: now.upper ? undefined : true }), !!now.upper)}
      </View>
      {open ? <View style={{ ...card, marginTop: 6, width: 232, padding: 8, flexDirection: "row", flexWrap: "wrap" } as object}>{[...new Set([...inks, "#FFFFFF", ...PICKS])].map(dot)}
        <View style={{ padding: 2, margin: 2 }}><View style={{ width: 20, height: 20, borderRadius: 10, overflow: "hidden", backgroundImage: "conic-gradient(#E4572E,#E9A21F,#5B9A3A,#1C7C8C,#2F6BD8,#8A3FD4,#D63384,#E4572E)" } as object}>{createElement("input", { type: "color", value: now.color ?? "#c8102e", "aria-label": "Any color", onChange: (e: { target: { value: string } }) => set({ color: e.target.value }), style: { position: "absolute", inset: -8, width: 40, height: 40, opacity: 0, cursor: "pointer" } })}</View></View>
        {now.color ? <Pressable accessibilityRole="button" accessibilityLabel="Back to the page's own color" onPress={() => set({ color: undefined })} style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={12} color={c.muted2} /></Pressable> : null}</View> : null}
    </View>, document.body);
}
