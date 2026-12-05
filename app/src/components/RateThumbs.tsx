// "how was it?" after an event: three geese (Rally's mascot), low to high. The mascot's own unimpressed look for meh,
// a happy squint for good, and a star-eyed honk for loved it. No sad one: nobody taps it on a friend's event, and the
// unimpressed goose says it with a wink. Each sits in its own rounded square; the one you tap fills pink and grows a little, then the answer goes off.
// The host only ever sees totals.
import { useMemo, useRef, useState } from "react";
import { PanResponder, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { tap, thump } from "@/lib/haptics";
import { T } from "./ui";
import { useColors } from "@/lib/theme";

// low to high, left to right, like any scale: the best answer sits under the right thumb
const CHOICES: [1 | 2 | 3, string][] = [[1, "meh"], [2, "good"], [3, "loved it"]];

/** One goose, Rally's mascot, drawn in the same line style as the icons. Same head and neck each time; only the eye
 *  and beak change: the mascot's own half-shut eye for meh, a happy squint for good, a star eye and an open honk for loved it. */
export function Face({ level, size = 22, color }: { level: 1 | 2 | 3; size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {/* head and neck, open at the bottom like the mascot's bust; the beak gets a light fill so it reads as a beak */}
      <Path d="M5.5 22.5V11.2C5.5 6.4 8.3 3.5 12 3.5c2.6 0 4.4 1.4 5 3.7" />
      {level === 3 ? (
        // a happy honk: the beak open
        <>
          <Path d="M16.6 15.2c-.7 2.2-1.3 4.5-1.3 7.3" />
          <Path d="M17 7.2c2.8-.1 5.5 1.2 5.6 3l-6.3.8C16.2 9.6 16.4 8.3 17 7.2z" fill={color} fillOpacity={0.16} />
          <Path d="M16.6 12.8l5 .9c-.5 1.5-2.7 2.1-5 1.5-.2-.8-.2-1.6 0-2.4z" fill={color} fillOpacity={0.16} />
        </>
      ) : (
        <>
          <Path d="M16.6 13.8c-.8 2.5-1.3 5.1-1.3 8.7" />
          <Path d="M17 7.2c3 0 5.6 2.1 5.3 4.2-.3 1.9-3.1 2.8-5.7 2.4C16 11.8 16.1 9.4 17 7.2z" fill={color} fillOpacity={0.16} />
        </>
      )}
      {level === 1 ? (
        <>
          {/* the mascot's eye: a heavy lid over a half-moon pupil, not mad, just unimpressed */}
          <Path d="M9.8 8.7h4" />
          <Path d="M10.8 8.7a1.1 1.1 0 0 0 2.2 0z" fill={color} strokeWidth={1.1} />
        </>
      ) : level === 2 ? (
        <Path d="M10.4 9.7a1.45 1.45 0 0 1 2.9 0" />
      ) : (
        <Path d="M11.80 6.60L12.42 8.25L14.18 8.33L12.80 9.42L13.27 11.12L11.80 10.15L10.33 11.12L10.80 9.42L9.42 8.33L11.18 8.25Z" fill={color} strokeWidth={0.7} />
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
              <Face level={s} size={Math.round(sz * 0.66)} color={c.ink} />
              {/* the word pops up over the goose your finger is on (and stays on the one you picked), like reactions */}
              {near || lit ? (
                <View pointerEvents="none" style={{ position: "absolute", bottom: sz + 6, left: -40, right: -40, alignItems: "center" }}>
                  <View style={{ paddingHorizontal: 9, height: 24, borderRadius: 8, backgroundColor: c.ink, justifyContent: "center" }}>
                    <T size={12} weight="bold" color={c.bg} lines={1}>{label}</T>
                  </View>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}
