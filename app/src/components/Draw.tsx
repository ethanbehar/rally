// Drawing with a finger, and showing a drawing. A drawing is its strokes (colour, width, points on a 0–1000
// square), so it's small, sharp at any size, and the same component draws it on a phone and in a browser.
import { useRef, useState } from "react";
import { Platform, Pressable, View, type GestureResponderEvent } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { Icon, type IconName } from "@/components/Icon";
import { Row, T } from "@/components/ui";
import type { Stroke } from "@/lib/api";
import { useColors, rad } from "@/lib/theme";

/** What you can draw with: the app's ink, its soft colours a shade deeper so they show on cream, and the goose's beak. */
export const INKS = ["#4E4440", "#C4614F", "#E0A23A", "#6699a4", "#7FA06C", "#C2737B", "#fffdf6"];
/** Ready-made marks for people who'd rather not draw: an icon on a soft tile. */
export const STICKERS: IconName[] = ["star", "heart", "smile", "thumb", "fist", "handshake", "cap", "globe", "camera", "megaphone", "compass", "home"];
export const TILES = ["#D5E3E8", "#DCE5D2", "#F8E3C2", "#ffd5d8", "#F3B9A6", "#EBD7C3"];

const d = (p: number[]) => {
  if (p.length < 2) return "";
  if (p.length === 2) return `M${p[0]} ${p[1]} l0.1 0`;   // a tap is a dot
  let s = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) s += ` Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  return s + ` L${p[p.length - 2]} ${p[p.length - 1]}`;
};

/** A drawing or a sticker, at any size. */
export function DrawView({ strokes, sticker, color, size, plain }: { strokes?: Stroke[] | null; sticker?: string | null; color?: string | null; size: number; /** no tile behind a sticker */ plain?: boolean }) {
  const c = useColors();
  if (sticker) return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), backgroundColor: plain ? "transparent" : color ?? c.butter, borderWidth: plain ? 0 : Math.max(1, size / 28), borderColor: "#6B5048", alignItems: "center", justifyContent: "center" }}>
      <Icon name={(STICKERS as string[]).includes(sticker) ? (sticker as IconName) : "star"} size={Math.round(size * 0.52)} color="#4E4440" stroke={2.4} />
    </View>
  );
  return (
    <Svg width={size} height={size} viewBox="0 0 1000 1000">
      {(strokes ?? []).map((s, i) => <Path key={i} d={d(s.p)} stroke={s.c} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
    </Svg>
  );
}

/** The pad: pick a colour and a brush, draw, undo. Hands back the strokes whenever they change. */
export function DrawPad({ size, value, onChange, hint }: { size: number; value: Stroke[]; onChange: (s: Stroke[]) => void; hint?: string }) {
  const c = useColors();
  const [ink, setInk] = useState(INKS[0]);
  const [thick, setThick] = useState(false);
  const box = useRef<View>(null);
  const at = useRef({ x: 0, y: 0 });
  const live = useRef<Stroke | null>(null);
  const [, redraw] = useState(0);
  const pt = (e: GestureResponderEvent) => {
    const n = e.nativeEvent as any;
    const px = (n.touches?.[0]?.pageX ?? n.pageX) as number, py = (n.touches?.[0]?.pageY ?? n.pageY) as number;
    const k = 1000 / size;
    return [Math.round(Math.max(0, Math.min(1000, (px - at.current.x) * k))), Math.round(Math.max(0, Math.min(1000, (py - at.current.y) * k)))];
  };
  const begin = (e: GestureResponderEvent) => {
    const first = pt(e);
    // where the pad sits on the page, so a finger's place on screen becomes a place on the pad
    box.current?.measureInWindow((x, y) => { at.current = { x, y }; if (live.current && live.current.p.length === 2) { live.current.p = pt(e); } });
    live.current = { c: ink, w: thick ? 46 : 20, p: first };
    redraw((n) => n + 1);
  };
  const move = (e: GestureResponderEvent) => {
    const s = live.current; if (!s) return;
    const [x, y] = pt(e), n = s.p.length;
    if (Math.abs(x - s.p[n - 2]) + Math.abs(y - s.p[n - 1]) < 6) return;   // skip points that barely moved
    if (n < 1200) s.p.push(x, y);
    redraw((k) => k + 1);
  };
  const end = () => { const s = live.current; live.current = null; if (s && value.length < 300) onChange([...value, s]); redraw((n) => n + 1); };
  const shown = live.current ? [...value, live.current] : value;
  return (
    <View style={{ gap: 12, alignItems: "center" }}>
      <View ref={box} onLayout={() => box.current?.measureInWindow((x, y) => { at.current = { x, y }; })}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
        onResponderGrant={begin} onResponderMove={move} onResponderRelease={end} onResponderTerminate={end}
        // the page's own sideways swipes leave a touch that starts here alone (stopping the touch itself would also
        // stop the pad from hearing it)
        {...(Platform.OS === "web" ? ({ dataSet: { noswipe: "1" } } as object) : {})}
        style={[{ width: size, height: size, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, overflow: "hidden" }, Platform.OS === "web" ? ({ touchAction: "none", userSelect: "none", cursor: "crosshair" } as object) : null]}>
        <View pointerEvents="none"><DrawView strokes={shown} size={size} /></View>
        {!shown.length && hint ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center", padding: 30 }}><T size={15} color={c.ph} center>{hint}</T></View> : null}
      </View>
      <Row gap={8} style={{ width: size, justifyContent: "space-between" }}>
        <Row gap={5}>
          {INKS.map((k) => (
            <Pressable key={k} accessibilityLabel={`Colour ${k}`} accessibilityState={{ selected: ink === k }} hitSlop={4} onPress={() => setInk(k)}
              style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: k, borderWidth: ink === k ? 3 : 1, borderColor: ink === k ? c.ink : c.edge }} />
          ))}
        </Row>
        <Row gap={5}>
          <Pressable accessibilityLabel={thick ? "Thick brush" : "Thin brush"} hitSlop={4} onPress={() => setThick(!thick)} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft })}>
            <Svg width={22} height={22} viewBox="0 0 22 22"><Circle cx={11} cy={11} r={thick ? 8 : 3.5} fill={c.ink} /></Svg>
          </Pressable>
          <Pressable accessibilityLabel="Undo" disabled={!value.length} hitSlop={4} onPress={() => onChange(value.slice(0, -1))} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft, opacity: value.length ? 1 : 0.4 })}>
            <Icon name="reply" size={17} color={c.ink} />
          </Pressable>
          <Pressable accessibilityLabel="Clear" disabled={!value.length} hitSlop={4} onPress={() => onChange([])} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft, opacity: value.length ? 1 : 0.4 })}>
            <Icon name="trash" size={16} color={c.ink} />
          </Pressable>
        </Row>
      </Row>
    </View>
  );
}

/** Pick a ready-made mark and its colour. */
export function StickerPick({ sticker, color, onChange }: { sticker: string; color: string; onChange: (sticker: string, color: string) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
        {STICKERS.map((s) => (
          <Pressable key={s} accessibilityLabel={`Sticker ${s}`} accessibilityState={{ selected: sticker === s }} onPress={() => onChange(s, color)}
            style={{ padding: 3, borderRadius: 16, borderWidth: 2, borderColor: sticker === s ? c.ink : "transparent" }}>
            <DrawView sticker={s} color={color} size={48} />
          </Pressable>
        ))}
      </View>
      <Row gap={8} style={{ justifyContent: "center" }}>
        {TILES.map((k) => <Pressable key={k} accessibilityLabel={`Colour ${k}`} accessibilityState={{ selected: color === k }} hitSlop={4} onPress={() => onChange(sticker, k)} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: k, borderWidth: color === k ? 3 : 1, borderColor: color === k ? c.ink : c.edge }} />)}
      </Row>
    </View>
  );
}
