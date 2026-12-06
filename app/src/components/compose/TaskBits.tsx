// The task form's own controls: the "how long" wheel and the "you pay" amount you can type, step, or pull.
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, Pressable, TextInput, View } from "react-native";
import { T } from "@/components/ui";
import { UpDown } from "@/components/compose/kit";
import { useColors } from "@/lib/theme";

const NO_SCROLL = { dataSet: { noscroll: "1" } } as object;
export const DURS: [number | null, string][] = [[15, "15m"], [30, "30m"], [60, "1h"], [120, "2h"], [180, "3h"], [240, "½ day"], [480, "all day"]];   // an ongoing job (weekly dog walks, a semester of tutoring) is a different thing from a task and isn't offered here
const W = 58;

/** A strip of durations under a fixed center mark: drag it sideways or tap one, and it snaps. */
export function DurWheel({ value, onChange }: { value: number | null; onChange: (m: number | null) => void }) {
  const c = useColors();
  const idx = Math.max(0, DURS.findIndex((d) => d[0] === value));
  const tx = useRef(new Animated.Value(-(idx * W + W / 2))).current;
  const base = useRef(0);
  const moved = useRef(false);
  const cur = useRef(idx);
  cur.current = idx;
  useEffect(() => { Animated.spring(tx, { toValue: -(idx * W + W / 2), useNativeDriver: false, speed: 16, bounciness: 6 }).start(); }, [idx, tx]);
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { base.current = -(cur.current * W + W / 2); moved.current = true; },
    onPanResponderMove: (_, g) => {
      const min = -((DURS.length - 1) * W + W / 2), max = -W / 2;
      let v = base.current + g.dx;
      if (v > max) v = max + (v - max) * 0.3;
      if (v < min) v = min + (v - min) * 0.3;
      tx.setValue(v);
      const i = Math.max(0, Math.min(DURS.length - 1, Math.round((-v - W / 2) / W)));
      if (i !== cur.current) { cur.current = i; onChange(DURS[i][0]); }
    },
    onPanResponderRelease: () => { Animated.spring(tx, { toValue: -(cur.current * W + W / 2), useNativeDriver: false, speed: 16, bounciness: 6 }).start(); setTimeout(() => { moved.current = false; }, 250); },
  }), [onChange, tx]);
  return (
    <View {...pan.panHandlers} {...NO_SCROLL} accessibilityRole="adjustable" accessibilityLabel={`How long, ${DURS[idx][1]}`} style={{ width: 176, height: 44, overflow: "hidden" }}>
      <Animated.View style={{ position: "absolute", top: 0, left: 88, height: 44, flexDirection: "row", transform: [{ translateX: tx }] }}>
        {DURS.map(([m, label], i) => {
          const on = i === idx;
          const d = Math.abs(i - idx);
          return (
            <Pressable key={label} onPress={() => { if (!moved.current) onChange(m); }} style={{ width: W, height: 44, alignItems: "center", justifyContent: "center", paddingBottom: 6, opacity: d === 0 ? 1 : d === 1 ? 0.75 : 0.3 }}>
              <T size={15} weight="bold" lines={1}>{label}</T>
              <View style={{ position: "absolute", bottom: 5, height: 4, width: on ? 16 : 4, borderRadius: 2, backgroundColor: on ? c.muted2 : c.line }} />
            </Pressable>
          );
        })}
      </Animated.View>
    </View>
  );
}

/** "$15" you can type into, step with the keys, or drag up and down. Pull it far down to give something else instead. */
export function PayAmount({ dollars, onDollars, onOther, min = 5, max = 500 }: { dollars: number; onDollars: (n: number) => void; onOther: () => void; min?: number; max?: number }) {
  const c = useColors();
  const [hint, setHint] = useState("");
  const y = useRef(new Animated.Value(0)).current;
  const start = useRef(dollars);
  const now = useRef(dollars);
  now.current = dollars;
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { start.current = now.current; },
    onPanResponderMove: (_, g) => {
      const n = Math.max(min, Math.min(max, start.current + Math.round(-g.dy / 9)));
      if (n !== now.current) onDollars(n);
      // past the bottom of the range, it stretches and offers the other kind of reward
      const over = n === min ? Math.max(0, g.dy - (start.current - min) * 9) / 9 : 0;
      y.setValue(over > 0 ? Math.min(18, Math.pow(over * 9, 0.7)) : 0);
      setHint(over > 4 ? (over > 9 ? "let go · give something else" : "keep pulling for something else") : "");
    },
    onPanResponderRelease: (_, g) => {
      const over = Math.max(0, g.dy - (start.current - min) * 9) / 9;
      Animated.spring(y, { toValue: 0, useNativeDriver: false, speed: 18, bounciness: 10 }).start();
      setHint("");
      if (now.current === min && over > 9) onOther();
    },
  }), [min, max, onDollars, onOther, y]);
  const txt = String(dollars);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Animated.View {...pan.panHandlers} {...NO_SCROLL} style={{ alignItems: "flex-end", transform: [{ translateY: y }] }}>
        <View style={{ flexDirection: "row", alignItems: "baseline" }}>
          <T size={30} weight="display" color={c.money}>$</T>
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Amount in dollars" value={txt} keyboardType="number-pad" selectTextOnFocus maxLength={3}
            onChangeText={(v) => { const n = Number(v.replace(/\D/g, "")); onDollars(Math.min(max, n || 0)); }}
            onBlur={() => { if (dollars < min) onDollars(min); }}
            style={{ width: Math.max(1, txt.length) * 19 + 4, fontSize: 30, fontFamily: "Outfit_700Bold", color: c.money, padding: 0 }} />
        </View>
        {hint ? <T size={11} weight="bold" color={c.roseInk} style={{ position: "absolute", right: 0, bottom: -16, width: 220, textAlign: "right" }}>{hint}</T> : null}
      </Animated.View>
      <UpDown onUp={() => onDollars(Math.min(max, dollars + 5))} onDown={() => onDollars(Math.max(min, dollars - 5))} />
    </View>
  );
}
