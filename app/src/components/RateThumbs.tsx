// "how was it?" after an event: three geese (Rally's mascot), low to high. The mascot's own unimpressed look for meh,
// a happy squint for good, and a star-eyed honk for loved it. No sad one: nobody taps it on a friend's event, and the
// unimpressed goose says it with a wink. No buttons around them, just the geese; the one under your finger or the one you pick turns into the mascot and grows a little, then the answer goes off.
// The host only ever sees totals.
import { useMemo, useRef, useState } from "react";
import { PanResponder, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { tap, thump } from "@/lib/haptics";
import { T } from "./ui";
import { useColors, rad, fx } from "@/lib/theme";

// low to high, left to right, like any scale: the best answer sits under the right thumb
const CHOICES: [1 | 2 | 3, string][] = [[1, "meh"], [2, "good"], [3, "loved it"]];

/** One goose, Rally's mascot, as a solid little bust (Discord's "how'd the call go?" faces, in geese): soft grey at
 *  rest with the face cut out of it; picked (or under your finger), it becomes the mascot itself, a white goose with
 *  a brown outline and an orange beak. Only the eye and beak change: the mascot's own half-shut eye for meh, a happy
 *  squint for good, a star eye, an open honk and two sparkles for loved it. */
export function Face({ level, size = 22, lit, tone }: { level: 1 | 2 | 3; size?: number; lit?: boolean; tone?: string; color?: string }) {
  const c = useColors();
  const head = lit ? fx.white : tone ?? c.grey1;
  const beak = lit ? "#E8A24A" : tone ? tone : "#C9B4A6";
  const line = lit ? c.muted2 : undefined;
  const feat = lit ? c.muted2 : c.bg;
  const spark = line ?? head;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={{ overflow: "visible" }}>
      <Path d="M11.4 2.6a7.4 7.4 0 0 1 7.3 8.6c-.3 1.6-1 2.8-1.9 3.6-.5 2.1-.5 4.3 0 6.6-3.5 1.2-7 1.2-10.5 0 .3-2.2.3-4.2 0-6.1A7.4 7.4 0 0 1 11.4 2.6z" fill={head} stroke={line} strokeWidth={line ? 0.9 : 0} />
      {level === 3 ? (
        <>
          <Path d="M17.2 7.4c3-.1 5.6 1.2 5.7 3l-6 .9c.4-1.3.4-2.6.3-3.9z" fill={beak} />
          <Path d="M16.6 12.6l5.3.4c-.4 1.7-2.8 2.4-5.6 1.9.2-.8.3-1.5.3-2.3z" fill={beak} />
          <Path d="M10.90 7.00L11.49 8.59L13.18 8.66L11.85 9.71L12.31 11.34L10.90 10.40L9.49 11.34L9.95 9.71L8.62 8.66L10.31 8.59Z" fill={feat} />
          <Path d="M21.40 1.70L21.72 3.08L23.10 3.40L21.72 3.72L21.40 5.10L21.08 3.72L19.70 3.40L21.08 3.08Z" fill={spark} />
          <Path d="M2.60 4.10L2.83 4.97L3.70 5.20L2.83 5.43L2.60 6.30L2.37 5.43L1.50 5.20L2.37 4.97Z" fill={spark} />
        </>
      ) : (
        <>
          <Path d="M17.2 7.6c3 .1 5.4 1.9 5.3 3.7-.1 1.7-2.8 2.5-5.7 2.1.9-1.9 1-3.9.4-5.8z" fill={beak} />
          {level === 1 ? (
            <>
              <Path d="M8.9 9h4" stroke={feat} strokeWidth={1.5} strokeLinecap="round" />
              <Path d="M9.8 9a1.1 1.1 0 0 0 2.2 0z" fill={feat} />
            </>
          ) : <Path d="M9.5 10a1.45 1.45 0 0 1 2.9 0" stroke={feat} strokeWidth={1.5} strokeLinecap="round" fill="none" />}
        </>
      )}
    </Svg>
  );
}

// the middle answer is the usual one, so it's the biggest target; the two ends sit a size down
const SIZE = { 1: 54, 2: 66, 3: 54 } as const;
const GAP = 18;

/** Tap a face, or hold and slide across them: whichever is under your finger lights up, and letting go picks it. */
export function RateThumbs({ onRate, small }: { onRate: (s: 1 | 2 | 3) => void; /** three little ducks at the end of a slim card */ small?: boolean }) {
  const c = useColors();
  const [on, setOn] = useState<0 | 1 | 2 | 3>(0);
  const [hover, setHover] = useState<0 | 1 | 2 | 3>(0);
  const row = useRef<import("react").ComponentRef<typeof View>>(null);
  const left = useRef(0);
  const hov = useRef<0 | 1 | 2 | 3>(0);
  const done = useRef(false);
  const S = small ? { 1: 28, 2: 34, 3: 28 } as const : SIZE, G = small ? 6 : GAP;
  const width = S[1] + S[2] + S[3] + G * 2;
  // which face is under a point along the row (anything past an end counts as that end)
  const at = (x: number): 1 | 2 | 3 => (x < S[1] + G / 2 ? 1 : x < S[1] + G + S[2] + G / 2 ? 2 : 3);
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
      <View ref={row} {...pan.panHandlers} style={{ width, height: S[2] + (small ? 2 : 6), flexDirection: "row", alignItems: "center", gap: G }}>
        {CHOICES.map(([s, label]) => {
          const lit = on === s, near = !on && hover === s;
          const sz = S[s];
          return (
            <View key={label} accessible accessibilityRole="button" accessibilityLabel={label} onAccessibilityTap={() => pick(s)}
              style={{ width: sz, height: sz, alignItems: "center", justifyContent: "center", opacity: on && !lit ? 0.4 : 1, transform: [{ scale: lit ? 1.08 : near ? 1.12 : 1 }] }}>
              <Face level={s} size={sz} lit={lit || near} />
              {/* the word pops up over the duck your finger is on (and stays on the one you picked), like reactions */}
              {(near || lit) && !small ? (
                <View pointerEvents="none" style={{ position: "absolute", bottom: sz + 6, left: -40, right: -40, alignItems: "center" }}>
                  <View style={{ paddingHorizontal: 9, height: 24, borderRadius: rad.sm, backgroundColor: c.ink, justifyContent: "center" }}>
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
