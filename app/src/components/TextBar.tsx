// A small bar over the words you're typing in on a page. It goes by what has the cursor, so it's the same for the name on the
// header and any words in a block. With some of the words picked out it changes only those; with none, the whole box.
// Lettering, color and effects open in the panel at the left; size and side are little popups on the bar.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { pickedIn } from "@/components/Runs";
import { InkPick, SidePanel, Slide } from "@/components/SidePanel";
import { T } from "@/components/ui";
import { useFace } from "@/components/Vibe";
import type { TextLook } from "@/lib/api";
import { flushWords, fontOf, FX, TEX, paintAll, paintPart, runsOf, step, wordCss } from "@/lib/textLook";
import { BODY_FONTS, TITLE_FONTS } from "@/lib/vibes";
import { rad, useColors } from "@/lib/theme";

type Open = "" | "color" | "font" | "fx" | "size" | "side";
const PANELS: Open[] = ["color", "font", "fx"];
/** `id`: what has the cursor, from data-fmt: "name" or "line" on the header, or "<block>/<which words>/<which one>" */
export function TextBar({ look, inks, onChange }: { look: (id: string) => TextLook; /** the page's own colors, first */ inks: string[]; onChange: (id: string, x: TextLook) => void }) {
  const c = useColors(), [at, setAt] = useState<{ id: string; x: number; y: number } | null>(null), [open, setOpen] = useState<Open>(""), [sel, setSel] = useState<[number, number] | null>(null), el = useRef<HTMLElement | null>(null), bar = useRef<HTMLElement | null>(null);
  useFace(...(open === "font" ? [...TITLE_FONTS.map((f) => f.letters.display), ...BODY_FONTS.map((f) => f.body ?? "")] : [""]));
  const W = 424;
  useEffect(() => {
    let raf = 0; const ours = (n: Node | null) => !!n && (!!bar.current?.contains(n) || !!(n as HTMLElement).closest?.("[data-sidepanel]"));
    const shut = () => { el.current = null; setAt(null); setOpen(""); setSel(null); document.querySelector("[data-canvas]")?.removeAttribute("data-texting"); };
    const put = () => { const e = el.current; if (!e) return; if (!e.isConnected) { shut(); return; } const r = e.getBoundingClientRect(), box = e.closest("[data-canvas]")?.getBoundingClientRect(); if (!box) return;
      const x = Math.max(box.left + 8, Math.min(r.left + r.width / 2 - W / 2, box.right - W - 8)), y = Math.max(box.top + 6, Math.min(r.top - 52 < box.top + 6 ? r.bottom + 10 : r.top - 52, box.bottom - 52)); setAt({ id: e.dataset.fmt!, x, y }); };
    const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(put); };
    const inn = (e: FocusEvent) => { const t = (e.target as HTMLElement).closest<HTMLElement>("[data-canvas] [data-fmt]"); if (t) { if (t !== el.current) { setSel(null); setOpen((o) => (o === "size" || o === "side" ? "" : o)); } el.current = t; t.closest("[data-canvas]")?.setAttribute("data-texting", "1"); setTimeout(put, 20); } };
    // it stays while you're in its panel, and goes when you press anything else
    const down = (e: PointerEvent) => { const t = e.target as HTMLElement; if (!el.current || ours(t) || el.current.contains(t)) return; if (t.closest("[data-canvas] [data-fmt]")) return; shut(); };
    const out = () => setTimeout(() => { const a = document.activeElement; if (!el.current || !a || a === document.body || a === el.current || ours(a)) return; if (!(a as HTMLElement).closest("[data-canvas] [data-fmt]")) shut(); }, 80);
    const picked = () => { const e = el.current; if (!e || document.activeElement !== e) return; const p = pickedIn(e); if (p) setSel(p[1] > p[0] ? p : null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && el.current) { e.stopImmediatePropagation(); el.current.blur(); shut(); } };
    document.addEventListener("focusin", inn); document.addEventListener("focusout", out); document.addEventListener("pointerdown", down, true); document.addEventListener("selectionchange", picked); window.addEventListener("keydown", esc, true); window.addEventListener("scroll", soon, true); window.addEventListener("resize", soon); document.addEventListener("input", soon);
    return () => { cancelAnimationFrame(raf); shut(); document.removeEventListener("focusin", inn); document.removeEventListener("focusout", out); document.removeEventListener("pointerdown", down, true); document.removeEventListener("selectionchange", picked); window.removeEventListener("keydown", esc, true); window.removeEventListener("scroll", soon, true); window.removeEventListener("resize", soon); document.removeEventListener("input", soon); };
  }, []);
  const all = at ? look(at.id) : {}, words = el.current?.textContent ?? "", under = sel ? runsOf(words, all.parts).find((r) => r.from + r.text.length > sel[0])?.look : undefined, now: TextLook = sel ? { ...all, ...under, parts: undefined } : all;
  const lookRef = useRef(look); lookRef.current = look; const changeRef = useRef(onChange); changeRef.current = onChange;
  const set = (x: TextLook, k: string) => { const id = at?.id; if (!id) return; const part = sel, go = () => { step.k = `look:${id}:${k}`; const had = lookRef.current(id), txt = el.current?.textContent ?? words; changeRef.current(id, part && !("align" in x) ? { ...had, parts: paintPart(txt, had.parts, part[0], part[1], x) } : paintAll(had, x)); step.k = ""; }; if (flushWords()) setTimeout(go, 50); else go(); };
  const flip = (k: "bold" | "italic" | "under" | "strike" | "upper") => set({ [k]: now[k] ? undefined : true }, k), flipRef = useRef(flip); flipRef.current = flip;
  useEffect(() => { const on = (e: Event) => { const k = (e as CustomEvent<string>).detail; flipRef.current(k === "b" ? "bold" : k === "i" ? "italic" : "under"); }; window.addEventListener("rally-fmt", on); return () => window.removeEventListener("rally-fmt", on); }, []);
  // the page moves under it when something changes size
  useEffect(() => { const t = setTimeout(() => window.dispatchEvent(new Event("resize")), 60); return () => clearTimeout(t); }, [JSON.stringify(all)]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!at || typeof document === "undefined") return null;
  const keep = { onMouseDown: (e: { preventDefault: () => void; target: unknown }) => { if ((e.target as HTMLElement).tagName !== "INPUT") e.preventDefault(); } } as object, to = (k: Open) => setOpen(open === k ? "" : k);
  const btn = (label: string, kids: ReactNode, go: () => void, on?: boolean, w = 32) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }} {...({ title: label.toLowerCase() } as object)} onPress={go} style={(st) => ({ minWidth: w, height: 32, paddingHorizontal: w > 32 ? 9 : 0, borderRadius: rad.sm, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.edge : st.pressed || (st as { hovered?: boolean }).hovered ? c.press : "transparent" })}>{kids}</Pressable>;
  const lines = (side: "left" | "center" | "right") => <View style={{ width: 16, gap: 3, alignItems: side === "left" ? "flex-start" : side === "right" ? "flex-end" : "center" }}>{[16, 10, 14].map((w, i) => <View key={i} style={{ width: w, height: 2, borderRadius: 1, backgroundColor: c.ink }} />)}</View>;
  const side = now.align ?? (at.id.includes("/") ? "left" : ((typeof getComputedStyle !== "undefined" && el.current ? getComputedStyle(el.current).textAlign : "center") as "center")), rule = <View style={{ width: 1, height: 20, marginHorizontal: 4, backgroundColor: c.div }} />;
  const card = { backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, borderRadius: rad.md, boxShadow: "0 6px 20px rgba(30,20,15,0.18)" } as const, size = Math.round((now.size ?? 1) * 100), face = [...TITLE_FONTS.map((f) => [f.key, f.name] as const), ...BODY_FONTS.map((f) => ["b:" + f.key, f.name] as const)].find((f) => f[0] === now.font)?.[1] ?? "font";
  const letter = (k: string, label: string, style: object) => <T size={15} weight="bold" asis style={style as never}>{label}</T>;
  const fontRow = (key: string | undefined, name: string, family?: string, up?: boolean) => <Pressable key={key ?? "own"} accessibilityRole="radio" accessibilityState={{ checked: now.font === key }} onPress={() => set({ font: key }, "font")} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 50, marginHorizontal: -10, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: now.font === key ? c.edge : (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><T size={22} asis lines={1} style={{ flex: 1, fontFamily: family, lineHeight: 34, textTransform: up ? "uppercase" : "none" }}>{(sel ? words.slice(sel[0], sel[1]) : words).slice(0, 24) || "your words"}</T><T size={12.5} color={c.muted2}>{name}</T></Pressable>;
  return <>
    {createPortal(
      <View ref={bar as never} {...keep} {...({ dataSet: { textbar: "1" } } as object)} style={{ position: "fixed", left: at.x, top: at.y, zIndex: 9998 } as object}>
        <View accessibilityRole="toolbar" style={{ ...card, height: 42, flexDirection: "row", alignItems: "center", gap: 1, paddingHorizontal: 5 } as object}>
          {btn("Font", <><T size={13.5} weight="bold" asis lines={1} style={{ maxWidth: 76 }}>{face}</T><View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={9} color={c.muted2} stroke={2.6} /></View></>, () => to("font"), open === "font", 64)}
          {btn("Size", <><T size={13.5} weight="bold">{size}</T><View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={9} color={c.muted2} stroke={2.6} /></View></>, () => to("size"), open === "size", 54)}{rule}
          {btn("Color", <View style={{ alignItems: "center", gap: 2 }}><T size={14} weight="bold" asis style={{ lineHeight: 15 }}>A</T><View style={{ width: 16, height: 4, borderRadius: 2, borderWidth: 1, borderColor: c.edge, backgroundColor: now.color ?? inks[0] }} /></View>, () => to("color"), open === "color")}
          {btn("Bold", letter("b", "B", { fontWeight: "900" }), () => flip("bold"), !!now.bold)}{btn("Italic", letter("i", "I", { fontStyle: "italic" }), () => flip("italic"), !!now.italic)}{btn("Underline", letter("u", "U", { textDecorationLine: "underline" }), () => flip("under"), !!now.under)}{btn("Crossed out", letter("s", "S", { textDecorationLine: "line-through" }), () => flip("strike"), !!now.strike)}{btn("All capitals", <T size={12.5} weight="bold" asis>AA</T>, () => flip("upper"), !!now.upper)}{rule}
          {btn("Which side", lines(side === "right" ? "right" : side === "center" ? "center" : "left"), () => to("side"), open === "side")}
          {btn("Effects", <T size={13.5} weight="bold">effects</T>, () => to("fx"), open === "fx" || !!now.fx || !!now.back || !!now.tex, 60)}
        </View>
        {open === "size" ? <View style={{ ...card, position: "absolute", top: 48, left: 40, width: 220, paddingHorizontal: 14, paddingVertical: 10 } as object}><Slide label="size" value={size} min={40} max={300} step={5} say={(n) => `${n}%`} onChange={(n) => set({ size: n === 100 ? undefined : n / 100 }, "size")} /></View>
          : open === "side" ? <View style={{ ...card, position: "absolute", top: 48, right: 40, flexDirection: "row", padding: 4, gap: 2 } as object}>{(["left", "center", "right"] as const).map((k) => btn(k === "center" ? "In the middle" : `To the ${k}`, lines(k), () => { set({ align: k }, "align"); setOpen(""); }, side === k))}</View> : null}
      </View>, document.body)}
    {PANELS.includes(open) ? <SidePanel title={open === "color" ? "text color" : open === "font" ? "font" : "text effects"} onClose={() => setOpen("")}>
      {open === "color" ? <InkPick key={at.id} value={now.color} own={inks[0]} page={inks} onChange={(x) => set({ color: x }, "color")} />
        : open === "font" ? <View style={{ gap: 2 }}>{fontRow(undefined, "the theme's")}{TITLE_FONTS.map((f) => fontRow(f.key, f.name, f.letters.display, f.letters.upper))}{BODY_FONTS.map((f) => fontRow("b:" + f.key, f.name, fontOf("b:" + f.key)?.family))}</View>
          : <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{([[undefined, "none"], ...FX] as [TextLook["fx"], string][]).map(([k, name]) => { const on = now.fx === k; return <Pressable key={name} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={name} onPress={() => set({ fx: k, ...(k ? null : { fxBy: undefined, fxColor: undefined }) }, "fx")} style={{ width: "30.6%", gap: 5 }}><View style={{ height: 62, borderRadius: rad.md, borderWidth: 2, borderColor: on ? c.ink : c.div, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}><T size={30} weight="display" asis color={k === "outline" ? "#FFFFFF" : c.ink} style={{ lineHeight: 38, ...wordCss({ fx: k }) } as never}>Aa</T></View><T size={12.5} weight={on ? "bold" : "semi"} center>{name}</T></Pressable>; })}</View>
            {now.fx ? <><Slide label="how much" value={Math.round((now.fxBy ?? 0.5) * 100)} min={0} max={100} step={5} say={(n) => `${n}%`} onChange={(n) => set({ fxBy: n / 100 }, "fxBy")} />{now.fx === "hollow" ? null : <View style={{ gap: 12 }}><T size={15} weight="bold">{now.fx === "outline" ? "outline color" : now.fx === "glow" ? "glow color" : "shadow color"}</T><InkPick key={"f" + at.id} value={now.fxColor} own="#1A120C" page={inks} onChange={(x) => set({ fxColor: x }, "fxColor")} /></View>}</> : null}
            <View style={{ gap: 12, paddingTop: 18, borderTopWidth: 1, borderTopColor: c.div }}><T size={15} weight="bold">texture</T><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{([[undefined, "none"], ...TEX] as [TextLook["tex"], string][]).map(([k, name]) => { const on = now.tex === k; return <Pressable key={name} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${name} texture`} onPress={() => set({ tex: k }, "tex")} style={{ width: "30.6%", gap: 5 }}><View style={{ height: 62, borderRadius: rad.md, borderWidth: 2, borderColor: on ? c.ink : c.div, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}><T size={34} weight="display" asis color={now.color ?? "#C8102E"} style={{ lineHeight: 42, ...wordCss({ tex: k }) } as never}>Aa</T></View><T size={12.5} weight={on ? "bold" : "semi"} center>{name}</T></Pressable>; })}</View></View>
            <View style={{ gap: 12, paddingTop: 18, borderTopWidth: 1, borderTopColor: c.div }}><Pressable accessibilityRole="switch" accessibilityState={{ checked: !!now.back }} onPress={() => set({ back: now.back ? undefined : "#F6E39A" }, "back")} style={{ flexDirection: "row", alignItems: "center", minHeight: 34 }}><T size={15} weight="bold" style={{ flex: 1 }}>highlight</T><View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4, backgroundColor: now.back ?? c.soft }}><T size={14} weight="bold" color={now.back ? "#1A120C" : c.muted2}>{now.back ? "on" : "off"}</T></View></Pressable>{now.back ? <InkPick key={"h" + at.id} value={now.back} page={inks} onChange={(x) => set({ back: x }, "backColor")} /> : null}</View>
          </>}
    </SidePanel> : null}
  </>;
}
