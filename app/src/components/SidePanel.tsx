// What a button on the page's bars opens when there's a lot to choose from (colors, lettering, effects): it takes over the
// panel at the left, so nothing covers the page while you try things. Small things stay in a little popup on the bar.
import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { isDark } from "@/lib/isDark";
import { shaded } from "@/lib/shade";
import { PICKS } from "@/lib/vibes";
import { fonts, rad, useColors } from "@/lib/theme";

/** the panel at the left of the editor, when there is one */
export const SideHost = createContext<HTMLElement | null>(null);
export function SidePanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const c = useColors(), host = useContext(SideHost); if (!host) return null;
  // pressing a choice leaves the words you picked out picked out
  const keep = { onMouseDown: (e: { preventDefault: () => void; target: unknown }) => { if (!/INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) e.preventDefault(); } } as object;
  return createPortal(
    <View {...({ dataSet: { sidepanel: "1" } } as object)} {...keep} style={{ position: "absolute", top: 0, left: 72, right: 0, bottom: 0, zIndex: 20, backgroundColor: isDark(c.bg) ? shaded(c, "panel").bg : "#FAFAF9" }}>
      <View style={{ height: 54, flexDirection: "row", alignItems: "center", paddingLeft: 20, paddingRight: 10 }}><T size={18} weight="display" style={{ flex: 1 }}>{title}</T><Pressable accessibilityRole="button" accessibilityLabel={`Close ${title}`} onPress={onClose} style={(st) => ({ width: 36, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><Icon name="close" size={15} color={c.ink} /></Pressable></View>
      <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 60, gap: 22 }}>{children}</ScrollView>
    </View>, host);
}
/** a line you drag along. it says where it is at the right */
export function Slide({ label, value, min, max, step = 1, say, onChange }: { label: string; value: number; min: number; max: number; step?: number; say?: (n: number) => string; onChange: (n: number) => void }) {
  const c = useColors();
  return <View style={{ gap: 4 }}>
    <View style={{ flexDirection: "row", alignItems: "center" }}><T size={14} weight="semi" style={{ flex: 1 }}>{label}</T><T size={13.5} color={c.muted2}>{say ? say(value) : String(value)}</T></View>
    {createElement("input", { type: "range", "aria-label": label, min, max, step, value, onChange: (e: { target: { value: string } }) => onChange(Number(e.target.value)), style: { width: "100%", height: 24, margin: 0, accentColor: c.ink, cursor: "pointer" } })}
  </View>;
}
const NEUTRAL = ["#FFFFFF", "#FAF4EA", "#D9D3CC", "#8C8580", "#4E3A2E", "#000000"], SOFT = ["#F4B8C4", "#F7CFA8", "#F6E39A", "#C4DDB0", "#A9D8D3", "#AFCDF2", "#C9BDF0", "#E8C1E0"];
/** "blue", "#00c4cc" or "rgb(…)" as a color, if it is one */
const colorOf = (t: string) => { const x = t.trim().toLowerCase(), y = /^[0-9a-f]{3}([0-9a-f]{3})?$/.test(x) ? "#" + x : x; if (!y || typeof CSS === "undefined" || !CSS.supports("color", y) || /^(inherit|initial|unset|currentcolor|transparent|revert.*)$/.test(y)) return null; const p = document.createElement("canvas").getContext("2d")!; p.fillStyle = y; const v = String(p.fillStyle); return /^#[0-9a-f]{6}$/.test(v) ? v : null; };
/** Any color there is, and how see-through. */
export function InkPick({ value, page, own, onChange }: { value?: string; /** the ones already on the page */ page: string[]; /** what it is with none picked */ own?: string; onChange: (x: string | undefined) => void }) {
  const c = useColors(), [q, setQ] = useState(""), base = (value ?? own ?? "#1A120C").slice(0, 7), full = value?.length === 9 ? Math.round((parseInt(value.slice(7), 16) / 255) * 100) : 100, hit = colorOf(q);
  useEffect(() => { if (hit) put(hit); }, [hit]);   // eslint-disable-line react-hooks/exhaustive-deps
  const put = (h: string, by = full) => onChange(by >= 100 ? h : h + Math.round(by * 2.55).toString(16).padStart(2, "0"));
  const dot = (h: string, where: string) => { const on = value?.slice(0, 7).toLowerCase() === h.toLowerCase(); return <Pressable key={where + h} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Color ${h}`} onPress={() => put(h)} style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: on ? c.ink : "transparent", padding: 2 }}><View style={{ flex: 1, borderRadius: 17, borderWidth: 1, borderColor: "rgba(40,30,24,0.14)", backgroundColor: h }} /></Pressable>; };
  const Drop = (typeof window === "undefined" ? undefined : (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper);
  const wrap = { flexDirection: "row", flexWrap: "wrap", gap: 4, marginHorizontal: -4 } as const;
  return <View style={{ gap: 20 }}>
    <View style={{ height: 42, borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, backgroundColor: c.card, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 12 }}><Icon name="search" size={15} color={c.muted2} /><TextInput value={q} onChangeText={setQ} placeholder={'"blue" or "#00c4cc"'} placeholderTextColor={c.ph} autoCapitalize="none" autoCorrect={false} accessibilityLabel="A color by name or number" style={{ flex: 1, minWidth: 0, height: 40, fontSize: 15, fontFamily: fonts.body, color: c.ink, outlineStyle: "none" } as object} /></View>
    <View style={wrap}>
      <View style={{ width: 38, height: 38, padding: 4 }}><View style={{ flex: 1, borderRadius: 17, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundImage: "conic-gradient(#E4572E,#E9A21F,#5B9A3A,#1C7C8C,#2F6BD8,#8A3FD4,#D63384,#E4572E)" } as object}><View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: "#FFF", alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={9} color="#1A120C" stroke={3} /></View>{createElement("input", { type: "color", value: base, "aria-label": "Any color", onChange: (e: { target: { value: string } }) => put(e.target.value), style: { position: "absolute", inset: -8, width: 60, height: 60, opacity: 0, cursor: "pointer" } })}</View></View>
      {Drop ? <Pressable accessibilityRole="button" accessibilityLabel="Pick a color off the screen" onPress={() => { void new Drop().open().then((x) => put(x.sRGBHex.slice(0, 7)), () => {}); }} style={{ width: 38, height: 38, padding: 4 }}><View style={{ flex: 1, borderRadius: 17, borderWidth: 1, borderColor: c.edge, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}><Icon name="dropper" size={15} color={c.ink} /></View></Pressable> : null}
      {value ? <Pressable accessibilityRole="button" accessibilityLabel="None of its own" onPress={() => { setQ(""); onChange(undefined); }} style={{ width: 38, height: 38, padding: 4 }}><View style={{ flex: 1, borderRadius: 17, borderWidth: 1, borderColor: c.edge, backgroundColor: c.card, overflow: "hidden", alignItems: "center", justifyContent: "center" }}><View style={{ width: 2, height: 40, backgroundColor: c.alert, transform: [{ rotate: "45deg" }] }} /></View></Pressable> : null}
    </View>
    <View style={{ gap: 6 }}><T size={13.5} weight="bold" color={c.muted2}>on this page</T><View style={wrap}>{[...new Set(page.map((h) => h.slice(0, 7).toUpperCase()))].map((h) => dot(h, "p"))}</View></View>
    <View style={{ gap: 6 }}><T size={13.5} weight="bold" color={c.muted2}>colors</T><View style={wrap}>{[...PICKS, ...SOFT, ...NEUTRAL].map((h) => dot(h, "c"))}</View></View>
    <Slide label="see-through" value={100 - full} min={0} max={95} step={5} say={(n) => `${n}%`} onChange={(n) => put(base, 100 - n)} />
  </View>;
}
