import { pol } from "@/lib/frost";
// Small pieces shared by the three posting forms, drawn to the prototype's sizes (its z25 hairline, x8 rows, switches).
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, TextInput, View, type ViewStyle } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { T, Left } from "@/components/ui";
import { fonts, useColors, rad, fx } from "@/lib/theme";

/** Each kind of post has its own colour (task green, event pink, pin honey, post blue): the tab's icon, and every
 *  chosen thing in its form (the picked segment, chips, ticks, switches) wear it, so the four forms feel different. */
export type Tint = { bg: string; ink: string };
export const TintCtx = createContext<Tint | null>(null);
export const useTint = () => useContext(TintCtx);
export const tintFor = (c: ReturnType<typeof useColors>, kind: string): Tint =>
  kind === "task" ? { bg: c.sage, ink: c.sageInk } : kind === "event" ? { bg: c.pink, ink: c.pinkInk } : kind === "pin" ? { bg: c.butter, ink: c.butterInk } : { bg: c.blue, ink: c.blueInk };

/** The hairline between rows inside a card. */
export function Hair({ inset = 16, style }: { inset?: number; style?: ViewStyle }) {
  const c = useColors();
  return <View style={[{ height: 1, marginHorizontal: inset, backgroundColor: c.div }, style]} />;
}

/** The white rounded card every form is built on. */
export function FormCard({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const c = useColors();
  return <View style={[{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }, style]}>{children}</View>;
}

/** A 44×26 switch, the prototype's, with the knob sliding across. */
export function Toggle({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  const c = useColors();
  const tint = useTint();
  const x = useRef(new Animated.Value(on ? 1 : 0)).current;
  Animated.timing(x, { toValue: on ? 1 : 0, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={{ width: 44, height: 26, borderRadius: 13, backgroundColor: on ? tint?.ink ?? c.ink : c.edge }}>
      <Animated.View style={{ position: "absolute", top: 3, left: x.interpolate({ inputRange: [0, 1], outputRange: [3, 21] }), width: 20, height: 20, borderRadius: 10, backgroundColor: fx.cream }} />
    </Pressable>
  );
}

/** − n + in a soft pill. */
export function Stepper({ value, onMinus, onPlus, minusOff, plusOff, width = 34, label }: { value: string; onMinus: () => void; onPlus: () => void; minusOff?: boolean; plusOff?: boolean; width?: number; label: string }) {
  const c = useColors();
  const b = { width: 32, height: 32, borderRadius: rad.sm, alignItems: "center", justifyContent: "center" } as const;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, padding: 3, borderRadius: rad.md, backgroundColor: c.soft }}>
      <Pressable accessibilityLabel={`Fewer ${label}`} onPress={onMinus} style={[b, { opacity: minusOff ? 0.35 : 1 }]}><T size={18} weight="semi">−</T></Pressable>
      <T size={15} weight="semi" center style={{ minWidth: width }}>{value}</T>
      <Pressable accessibilityLabel={`More ${label}`} onPress={onPlus} style={[b, { opacity: plusOff ? 0.35 : 1 }]}><T size={18} weight="semi">+</T></Pressable>
    </View>
  );
}

/** The two little up/down keys beside a price. */
export function UpDown({ onUp, onDown }: { onUp: () => void; onDown: () => void }) {
  const c = useColors();
  const k = { width: 28, height: 20, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" } as const;
  return (
    <View style={{ gap: 4 }}>
      <Pressable accessibilityLabel="More" onPress={onUp} hitSlop={4} style={k}><View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={11} color={c.ink} stroke={2.6} /></View></Pressable>
      <Pressable accessibilityLabel="Less" onPress={onDown} hitSlop={4} style={k}><View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={11} color={c.ink} stroke={2.6} /></View></Pressable>
    </View>
  );
}

/** A row's name with a plain outline icon in front, muted, so every question in the forms starts the same way. */
export function Label({ icon, children, style }: { icon: IconName; children: ReactNode; style?: ViewStyle }) {
  const c = useColors();
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 10 }, style]}>
      <Icon name={icon} size={16} color={c.muted2} />
      <T size={16} weight="body" color={c.muted2}>{children}</T>
    </View>
  );
}

/** A chip that toggles; outlined in ink on a soft fill when on (light, like the rest of the forms). */
export function Chip({ label, on, onPress, tint, dashed, height = 34 }: { label: string; on?: boolean; onPress: () => void; tint?: string; dashed?: boolean; height?: number }) {
  const c = useColors();
  const t = useTint();
  const bg = on ? tint ?? t?.bg ?? c.soft : "transparent";
  return (
    <Pressable accessibilityState={{ selected: !!on }} onPress={onPress}
      style={{ height, paddingHorizontal: 12, borderRadius: tint || dashed ? 999 : 9, justifyContent: "center", borderWidth: on && tint ? 0 : 1.5, borderStyle: dashed ? "dashed" : "solid", borderColor: on ? (tint ? "transparent" : t?.ink ?? c.ink) : dashed ? c.grey2 : c.edge, backgroundColor: bg }}>
      <T size={13} weight={on ? "semi" : "body"} color={dashed && !on ? c.tanInk : on && !tint && t ? t.ink : c.ink}>{label}</T>
    </Pressable>
  );
}

/** Segments with a card-colored indicator that slides to the picked one. */
export function Slide<K extends string>({ options, value, onChange, height = 34, pad = 3, bg, sub }: { options: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void; height?: number; pad?: number; bg?: string; sub?: Partial<Record<K, string>> }) {
  const c = useColors();
  const tint = useTint();
  const [w, setW] = useState(0);
  const i = Math.max(0, options.findIndex((o) => o[0] === value));
  const pos = useRef(new Animated.Value(i)).current;
  Animated.spring(pos, { toValue: i, useNativeDriver: false, speed: 18, bounciness: 9 }).start();
  const seg = w ? (w - pad * 2) / options.length : 0;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: "row", padding: pad, borderRadius: rad.md, backgroundColor: bg ?? c.soft }}>
      {seg ? <Animated.View pointerEvents="none" style={{ position: "absolute", top: pad, bottom: pad, left: pad, width: seg, borderRadius: 9, backgroundColor: tint?.bg ?? c.card, shadowColor: fx.ink, shadowOpacity: 0.16, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, transform: [{ translateX: Animated.multiply(pos, seg) }] }} /> : null}
      {options.map(([k, label]) => (
        <Pressable key={k} accessibilityState={{ selected: k === value }} onPress={() => onChange(k)} style={{ flex: 1, minWidth: 0, minHeight: height, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
          <T size={13} weight={k === value ? "semi" : "body"} color={k === value && tint ? tint.ink : c.ink} lines={1} style={{ opacity: k === value ? 1 : 0.6 }}>{label}</T>
          {sub?.[k] ? <T size={10} color={c.muted} lines={1}>{sub[k]}</T> : null}
        </Pressable>
      ))}
    </View>
  );
}

/** A label on the left (with an optional line under it) and something on the right. */
export function LineRow({ label, sub, right, onPress, minHeight = 52, style }: { label: string; sub?: string; right?: ReactNode; onPress?: () => void; minHeight?: number; style?: ViewStyle }) {
  const c = useColors();
  const inner = (
    <>
      <View style={{ flex: 1, gap: 1 }}>
        <T size={14} weight="body">{label}</T>
        {sub ? <T size={11} weight="body" color={c.muted}>{sub}</T> : null}
      </View>
      {right}
    </>
  );
  const st = [{ flexDirection: "row" as const, alignItems: "center" as const, gap: 12, minHeight, paddingLeft: 16, paddingRight: 12 }, style];
  return onPress ? <Pressable onPress={onPress} style={st}>{inner}</Pressable> : <View style={st}>{inner}</View>;
}

/** An icon, then a borderless input filling the row. */
export function IconInput({ icon, value, onChangeText, placeholder, onX, onFocus, onBlur, maxLength = 80, soft, label }: { icon: Parameters<typeof Icon>[0]["name"]; value: string; onChangeText: (v: string) => void; placeholder: string; onX?: () => void; onFocus?: () => void; onBlur?: () => void; maxLength?: number; soft?: boolean; label: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: soft ? 44 : 52, paddingLeft: soft ? 12 : 0, paddingRight: soft ? 6 : 0, borderRadius: rad.md, backgroundColor: soft ? c.soft : "transparent" }}>
      <Icon name={icon} size={16} color={c.muted2} />
      <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel={label} value={value} onChangeText={onChangeText} onFocus={onFocus} onBlur={onBlur} placeholder={placeholder} placeholderTextColor={c.ph} maxLength={maxLength} autoCorrect={false}
        style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
      <Left value={value} max={maxLength} />
      {onX ? <Pressable hitSlop={8} accessibilityLabel={`Remove ${label}`} onPress={onX} style={{ width: 28, height: 28, borderRadius: 14, ...pol(c, soft ? c.soft : c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="close" size={11} color={c.muted} stroke={2.6} /></Pressable> : null}
    </View>
  );
}

/** A section heading between the post menu's cards ("you'll pay", "when and where", "add if you need it"). */
export function SecLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 2, marginBottom: -4 }}>
      <T size={12.5} weight="black" color={c.muted} style={{ flex: 1 }}>{children}</T>
      {right}
    </View>
  );
}

/** One choice in the post menu: a rounded box with an optional icon; filled dark brown once it's picked. "dashed"
 *  is for an open-ended choice ("other"). */
export function Choice({ label, icon, on, onPress, dashed, grow }: { label: string; icon?: IconName; on?: boolean; onPress: () => void; dashed?: boolean; grow?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={({ pressed }) => ({ height: 40, paddingHorizontal: 13, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, ...(grow ? { flexGrow: 1 } : null),
        backgroundColor: on ? c.ink : pressed ? c.press : c.card, borderWidth: 1, borderStyle: dashed && !on ? "dashed" : "solid", borderColor: on ? c.ink : dashed ? c.line : c.div,
        shadowColor: c.ink, shadowOpacity: on ? 0.18 : 0, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } })}>
      {icon ? <Icon name={icon} size={14} color={on ? c.bg : dashed ? c.roseInk : c.muted} /> : null}
      <T size={14} weight="bold" color={on ? c.bg : dashed ? c.roseInk : c.ink} asis>{label}</T>
    </Pressable>
  );
}
