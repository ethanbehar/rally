// Any color there is, in rally's own look. It lies over a dot (or whatever holds it) and opens beside it: a square for how strong and
// how bright, a line for which color, and its code. The browser's own one looks different on every computer.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Platform, Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { fonts, rad, useColors } from "@/lib/theme";

type HSV = [number, number, number];
const toHsv = (x: string): HSV => {
  const n = parseInt(x.slice(1, 7), 16) || 0, r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, hi = Math.max(r, g, b), d = hi - Math.min(r, g, b);
  return [!d ? 0 : (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60, hi ? d / hi : 0, hi];
};
const toHex = ([h, s, v]: HSV) => "#" + [5, 3, 1].map((n) => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, "0"); }).join("");
const W = 244, IN = W - 24, H = 150, clip = (n: number) => Math.max(0, Math.min(1, n));
type Dropper = new () => { open: () => Promise<{ sRGBHex: string }> };

export function ColorWell({ value, label, onChange }: { value: string; label: string; onChange: (x: string) => void }) {
  const c = useColors(), [at, setAt] = useState<{ x: number; y: number } | null>(null), [hsv, setHsv] = useState<HSV>([0, 0, 0]), [code, setCode] = useState("");
  const dot = useRef<HTMLElement | null>(null), raf = useRef(0), send = useRef(onChange); send.current = onChange;
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => { if (!at) return; const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); setAt(null); } }; window.addEventListener("keydown", key, true); return () => window.removeEventListener("keydown", key, true); }, [at]);
  if (Platform.OS !== "web") return null;
  const open = () => {
    const r = dot.current?.getBoundingClientRect(); if (!r) return; const tall = H + 104;
    setHsv(toHsv(value)); setCode(value.slice(0, 7).toLowerCase());
    setAt({ x: Math.max(8, Math.min(r.left, window.innerWidth - W - 8)), y: r.bottom + 8 + tall < window.innerHeight ? r.bottom + 8 : Math.max(8, r.top - tall - 8) });
  };
  const put = (x: HSV) => { setHsv(x); const h = toHex(x); setCode(h); cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => send.current(h)); };
  const typed = (t: string) => { setCode(t); const x = t.trim().replace(/^#?/, "#"); if (/^#[0-9a-f]{6}$/i.test(x)) { setHsv(toHsv(x)); send.current(x.toLowerCase()); } };
  // it follows the finger until it's let go, even off the edge
  const drag = (go: (x: number, y: number) => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => { const el = e.currentTarget, r = el.getBoundingClientRect(), to = (a: { clientX: number; clientY: number }) => go(clip((a.clientX - r.left) / r.width), clip((a.clientY - r.top) / r.height)); el.setPointerCapture(e.pointerId); to(e); el.onpointermove = to; el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; }; },
  }) as object;
  const [h, s, v] = hsv, hue = toHex([h, 1, 1]), now = toHex(hsv), knob = { position: "absolute", width: 20, height: 20, marginLeft: -10, marginTop: -10, borderRadius: 10, borderWidth: 3, borderColor: "#FFFFFF", boxShadow: "0 1px 5px rgba(20,12,8,0.4)" } as object;
  const Drop = (window as unknown as { EyeDropper?: Dropper }).EyeDropper, still = (e: { stopPropagation: () => void }) => e.stopPropagation();
  const arrows = (step: (x: number, y: number) => void) => ({ tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => { const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key]; if (d) { e.preventDefault(); step(...d); } } }) as object;
  return <>
    <Pressable ref={dot as never} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: !!at }} onPress={open} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
    {at ? createPortal(
      <View {...({ dataSet: { sidepanel: "1" } } as object)} onTouchStart={still} onTouchMove={still} onTouchEnd={still} style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 10000 } as object}>
        <Pressable accessibilityLabel="Close colors" onPress={() => setAt(null)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, cursor: "auto" } as object} />
        <View {...({ dataSet: { rise: "1" } } as object)} style={{ position: "absolute", left: at.x, top: at.y, width: W, padding: 12, gap: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, boxShadow: "0 10px 32px rgba(30,20,15,0.2)" } as object}>
          <View accessibilityLabel={`${label}: how strong and bright`} {...drag((x, y) => put([h, x, 1 - y]))} {...arrows((x, y) => put([h, clip(s + x * 0.02), clip(v + y * 0.02)]))} style={{ height: H, borderRadius: rad.md, cursor: "pointer", touchAction: "none", backgroundColor: hue, backgroundImage: "linear-gradient(rgba(0,0,0,0),#000),linear-gradient(90deg,#FFF,rgba(255,255,255,0))" } as object}>
            <View pointerEvents="none" style={[knob, { left: s * IN, top: (1 - v) * H, backgroundColor: now } as object]} />
          </View>
          <View accessibilityLabel={`${label}: which color`} {...drag((x) => put([Math.min(359.9, x * 360), s, v]))} {...arrows((x) => put([(h + x * 4 + 360) % 360, s, v]))} style={{ height: 14, borderRadius: 7, cursor: "pointer", touchAction: "none", backgroundImage: "linear-gradient(90deg,#F00,#FF0,#0F0,#0FF,#00F,#F0F,#F00)" } as object}>
            <View pointerEvents="none" style={[knob, { left: (h / 360) * IN, top: 7, backgroundColor: hue } as object]} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ width: 36, height: 36, borderRadius: rad.sm, backgroundColor: now, borderWidth: 1, borderColor: "rgba(40,30,24,0.14)" }} />
            <TextInput value={code} onChangeText={typed} accessibilityLabel={`${label}, as a code`} autoCapitalize="none" autoCorrect={false} maxLength={7} style={{ flex: 1, minWidth: 0, height: 36, borderRadius: rad.sm, paddingHorizontal: 10, fontSize: 16, fontFamily: fonts.body, color: c.ink, backgroundColor: c.soft, outlineStyle: "none" } as object} />
            {Drop ? <Pressable accessibilityRole="button" accessibilityLabel="Pick a color off the screen" onPress={() => { void new Drop().open().then((x) => put(toHsv(x.sRGBHex)), () => {}); }} style={(st) => ({ width: 36, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.press : c.soft })}><Icon name="dropper" size={16} color={c.ink} /></Pressable> : null}
          </View>
        </View>
      </View>, document.body) : null}
  </>;
}
