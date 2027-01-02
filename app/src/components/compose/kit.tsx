import { pol, picked, cardFill } from "@/lib/frost";
import { PillSwitch } from "@/components/ui";
// Small pieces shared by the three posting forms, drawn to the prototype's sizes (its z25 hairline, x8 rows, switches).
import { createContext, useContext, useRef, type ReactNode } from "react";
import { Animated, Easing, Platform, Pressable, TextInput, View, type TextInputProps, type ViewStyle } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Button, Sheet, T, Left } from "@/components/ui";
import { pickBox, fonts, useColors, rad, fx } from "@/lib/theme";

/** Each kind of post has its own colour (task green, event pink, pin honey, post blue): the tab's icon, and every
 *  chosen thing in its form (the picked segment, chips, ticks, switches) wear it, so the four forms feel different. */
export type Tint = { bg: string; ink: string };
export const TintCtx = createContext<Tint | null>(null);
export const useTint = () => useContext(TintCtx);

/** Rows inside a form used to be split by hairlines. They are set apart by space now (Dec 24), so the sheet reads as
 *  one open page instead of slices. Kept as a component so every form spaces its rows the same. */
export function Hair({ style }: { inset?: number; style?: ViewStyle }) {
  const c = useColors();
  return <View style={[{ height: 1, marginHorizontal: 16, backgroundColor: c.div }, style]} />;
}

/** A group of rows in a form. No rule above it any more: space does the separating. */
export function FormCard({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ paddingTop: 2 }, style]}>{children}</View>;
}

/** An optional detail as one calm line: its name on the left, what it's set to and a chevron on the right. The
 *  composer's one way to show something you can open (duration, category, location, how you pay, repeats). */
export function ValueRow({ label, value, onPress, open, muted }: { label: string; value: string; onPress: () => void; /** it's open underneath: the chevron points down */ open?: boolean; /** nothing set yet: the value reads quieter */ muted?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityState={open == null ? undefined : { expanded: open }} onPress={onPress}
      style={({ pressed }) => ({ paddingHorizontal: 16, opacity: pressed ? 0.6 : 1 })}>
      {/* the hairline under each row is back (Dec 24, Ethan): it's what makes a run of these read as one list */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, borderBottomWidth: 1, borderBottomColor: c.div }}>
        <T size={15} weight="body" color={c.muted2}>{label}</T>
        <T size={15} weight="semi" color={muted ? c.muted2 : c.ink} asis lines={1} style={{ flex: 1, textAlign: "right" }}>{value}</T>
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}><Icon name="chevron" size={12} color={c.muted} /></View>
      </View>
    </Pressable>
  );
}

const ROW_TEXT = { flex: 1, minWidth: 0, height: 44, padding: 0, fontSize: 16, textAlign: "right" } as const;
/** A detail you change right on its line: a stepper, a switch. */
export function SetRow({ label, children }: { label: string; children: ReactNode }) {
  const c = useColors();
  return <View style={{ paddingHorizontal: 16 }}><View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, borderBottomWidth: 1, borderBottomColor: c.div }}><T size={15} weight="body" color={c.muted2} style={{ flex: 1 }}>{label}</T>{children}</View></View>;
}
/** A detail you type right on its line. */
export function TextRow({ label, value, onChange, ph = "add", max = 80, link }: { label: string; value: string; onChange: (t: string) => void; ph?: string; max?: number; /** an address: no capitals, no corrections */ link?: boolean }) {
  const c = useColors();
  return <View style={{ paddingHorizontal: 16 }}><View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46, borderBottomWidth: 1, borderBottomColor: c.div }}><T size={15} weight="body" color={c.muted2}>{label}</T><TextInput maxFontSizeMultiplier={1.3} accessibilityLabel={label} value={value} onChangeText={(t) => onChange(t.slice(0, max))} placeholder={ph} placeholderTextColor={c.muted2} autoCapitalize={link ? "none" : undefined} autoCorrect={!link} style={[ROW_TEXT, { fontFamily: fonts.bodySemi, color: c.ink }, Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null]} /></View></View>;
}
/** What a row opens when it's more than fits on a line: a popup, so the form under it never jumps. `off` turns the whole
 *  thing off. Nothing in the composer drops down inside the form. */
export function Pop({ open, title, sub, onClose, off, children }: { open: boolean; title: string; sub?: string; onClose: () => void; off?: { label: string; go: () => void }; children: ReactNode }) {
  const last = useRef<ReactNode>(null); if (open) last.current = children;   // kept while it slides away
  return (
    <Sheet open={open} onClose={onClose} title={title} sub={sub}>
      <View style={{ gap: 12 }}>{last.current}</View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>{off ? <View style={{ flex: 1 }}><Button kind="soft" label={off.label} onPress={() => { off.go(); onClose(); }} /></View> : null}<View style={{ flex: 1 }}><Button label="done" onPress={onClose} /></View></View>
    </Sheet>);
}

/** The text box used inside a panel: the composer's soft fill, a rectangle, no border. */
export function SoftField(props: TextInputProps) {
  const c = useColors();
  return <TextInput maxFontSizeMultiplier={1.3} placeholderTextColor={c.ph} {...props} style={[{ height: 46, borderRadius: rad.md, backgroundColor: c.soft, paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink }, Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null, props.style]} />;
}

/** The one look for a small text action beside a row ("pay instead", "add a place"). */
export function Link({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress}><T size={13.5} weight="bold" color={c.muted2}>{label}</T></Pressable>;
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
  // one chip look across the composer (Dec 24): soft beige with no border when off, espresso with cream words when picked. "dashed" (an open-ended
  // choice) gets a + instead of a dashed outline
  void tint;
  return (
    <Pressable accessibilityState={{ selected: !!on }} onPress={onPress}
      style={({ pressed }) => ({ height, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, ...pickBox(c, on), opacity: pressed ? 0.8 : 1 })}>
      {dashed && !on ? <Icon name="plus" size={11} color={c.ink} stroke={2.6} /> : null}
      <T size={13} weight="semi" color={on ? c.ink : c.muted2}>{label}</T>
    </Pressable>
  );
}

/** Segments with a card-colored indicator that slides to the picked one. */
/** The composer's switches are the app's one switch (PillSwitch): a pill that springs across and follows your finger. */
export function Slide<K extends string>({ options, value, onChange, height = 34 }: { options: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void; height?: number; pad?: number; bg?: string; sub?: Partial<Record<K, string>> }) {
  return <PillSwitch options={options} value={value} onChange={onChange} height={height} size={13} />;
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
      style={({ pressed }) => ({ height: 34, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, ...(grow ? { flexGrow: 1 } : null),
        ...pickBox(c, on), opacity: pressed ? 0.8 : 1 })}>
      {icon || dashed ? <Icon name={icon ?? "plus"} size={13} color={on ? c.ink : c.muted2} /> : null}
      <T size={13.5} weight="semi" color={on ? c.ink : c.muted2} asis>{label}</T>
    </Pressable>
  );
}
