// "how was it?" after an event: three faces, low to high. An unimpressed meh (half-shut eyes, flat mouth), a plain
// smile (good), and star eyes with a big grin (loved it). No sad face: nobody taps it on a friend's event, and the
// unimpressed one says it with a wink. Each sits in its own rounded square; the one you tap fills pink and grows a little, then the answer goes off.
// The host only ever sees totals.
import { useMemo, useRef, useState } from "react";
import { PanResponder, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { tap, thump } from "@/lib/haptics";
import { useColors } from "@/lib/theme";

// low to high, left to right, like any scale: the best answer sits under the right thumb
const CHOICES: [1 | 2 | 3, string][] = [[1, "meh"], [2, "good"], [3, "loved it"]];

/** One face, drawn in the same line style as the rest of the icons. */
export function Face({ level, size = 22, color }: { level: 1 | 2 | 3; size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={2.5} y={2.5} width={19} height={19} rx={6} />
      {level === 1 ? (
        <>
          {/* heavy lids over half-moon eyes: not mad, just unimpressed */}
          <Path d="M6.6 9.4h4M13.4 9.4h4" />
          <Path d="M7.4 9.4a1.3 1.3 0 0 0 2.6 0zM14 9.4a1.3 1.3 0 0 0 2.6 0z" fill={color} strokeWidth={1.2} />
          <Path d="M9 15.6h6" />
        </>
      ) : level === 2 ? (
        <>
          <Circle cx={9} cy={9.8} r={1.15} fill={color} stroke="none" />
          <Circle cx={15} cy={9.8} r={1.15} fill={color} stroke="none" />
          <Path d="M8.6 14.3a4 4 0 0 0 6.8 0" />
        </>
      ) : (
        <>
          <Path d="M8.70 7.20L9.35 8.81L11.08 8.93L9.75 10.04L10.17 11.72L8.70 10.80L7.23 11.72L7.65 10.04L6.32 8.93L8.05 8.81ZM15.30 7.20L15.95 8.81L17.68 8.93L16.35 10.04L16.77 11.72L15.30 10.80L13.83 11.72L14.25 10.04L12.92 8.93L14.65 8.81Z" fill={color} strokeWidth={0.8} />
          <Path d="M7.6 13.6h8.8a4.4 4.4 0 0 1-8.8 0z" fill={color} strokeWidth={1.4} />
        </>
      )}
    </Svg>
  );
}

// the middle answer is the usual one, so it's the biggest target; the two ends sit a size down
const SIZE = { 1: 50, 2: 62, 3: 50 } as const;
const GAP = 12;

/** Tap a face, or hold and slide across them: whichever is under your finger lights up, and letting go picks it. */
export function RateThumbs({ onRate }: { onRate: (s: 1 | 2 | 3) => void }) {
  const c = useColors();
  const [on, setOn] = useState<0 | 1 | 2 | 3>(0);
  const [hover, setHover] = useState<0 | 1 | 2 | 3>(0);
  const row = useRef<View>(null);
  const left = useRef(0);
  const hov = useRef<0 | 1 | 2 | 3>(0);
  const done = useRef(false);
  const width = SIZE[1] + SIZE[2] + SIZE[3] + GAP * 2;
  // which face is under a point along the row (anything past an end counts as that end)
  const at = (x: number): 1 | 2 | 3 => (x < SIZE[1] + GAP / 2 ? 1 : x < SIZE[1] + GAP + SIZE[2] + GAP / 2 ? 2 : 3);
  const over = (pageX: number) => { const n = at(pageX - left.current); if (n !== hov.current) { hov.current = n; setHover(n); tap(); } };
  const pick = (s: 1 | 2 | 3) => { if (done.current) return; done.current = true; setHover(0); setOn(s); thump(); setTimeout(() => onRate(s), 380); };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !done.current,
    onMoveShouldSetPanResponder: () => !done.current,
    // a mostly-up-and-down drag is someone scrolling the feed: let it go
    onPanResponderTerminationRequest: (_e, g) => Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
    onPanResponderGrant: (e) => {
      const x = e.nativeEvent.pageX;
      row.current?.measureInWindow((wx) => { left.current = wx; over(x); });
    },
    onPanResponderMove: (e) => over(e.nativeEvent.pageX),
    onPanResponderRelease: () => { const s = hov.current; hov.current = 0; if (s) pick(s); else setHover(0); },
    onPanResponderTerminate: () => { hov.current = 0; setHover(0); },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ alignItems: "center" }}>
      <View ref={row} {...pan.panHandlers} style={{ width, height: SIZE[2] + 6, flexDirection: "row", alignItems: "center", gap: GAP }}>
        {CHOICES.map(([s, label]) => {
          const lit = on === s, near = !on && hover === s;
          const sz = SIZE[s];
          return (
            <View key={label} accessible accessibilityRole="button" accessibilityLabel={label} onAccessibilityTap={() => pick(s)}
              style={{ width: sz, height: sz, borderRadius: sz * 0.29, borderWidth: 1, borderColor: lit || near ? c.pink : c.line, backgroundColor: lit ? c.pink : near ? c.soft : c.card, alignItems: "center", justifyContent: "center", opacity: on && !lit ? 0.45 : 1, transform: [{ scale: lit ? 1.06 : near ? 1.1 : 1 }] }}>
              <Face level={s} size={Math.round(sz * 0.52)} color={c.ink} />
            </View>
          );
        })}
      </View>
    </View>
  );
}
