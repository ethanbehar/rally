// Building blocks shared by every screen. Copy is lowercase by default; pass `asis`
// for names and titles that keep their capitals.
import { Image } from "expo-image";
import { router } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from "react-native";
import { useSafeAreaInsets, SafeAreaView } from "react-native-safe-area-context";
import { initials as initialsOf } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import { LinearGradient } from "expo-linear-gradient";
import { fonts, heroGradient, pastelFor, useColors } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";

// ---------- text ----------
type TProps = { children?: ReactNode; size?: number; weight?: "body" | "bold" | "black" | "display"; color?: string; asis?: boolean; style?: StyleProp<TextStyle>; lines?: number; center?: boolean; onPress?: () => void };
export function T({ children, size = 15, weight = "body", color, asis, style, lines, center, onPress }: TProps) {
  const c = useColors();
  const family = weight === "display" ? fonts.display : weight === "black" ? fonts.bodyBlack : weight === "bold" ? fonts.bodyBold : fonts.body;
  return (
    <Text
      onPress={onPress}
      numberOfLines={lines}
      style={[{ fontFamily: family, fontSize: size, color: color ?? c.ink, textTransform: asis ? "none" : "lowercase", textAlign: center ? "center" : undefined, lineHeight: Math.round(size * 1.35) }, style]}
    >
      {children}
    </Text>
  );
}
/** Inline name inside lowercase text. */
export const Name = ({ children, bold = true }: { children: ReactNode; bold?: boolean }) => (
  <Text style={{ textTransform: "none", fontFamily: bold ? fonts.bodyBold : fonts.body }}>{children}</Text>
);

// ---------- layout ----------
export function Screen({ children, title, back = true, right, scroll = true, pad = true }: { children: ReactNode; title?: string; back?: boolean; right?: ReactNode; scroll?: boolean; pad?: boolean }) {
  const c = useColors();
  const body = <View style={{ padding: pad ? 16 : 0, gap: 14, paddingBottom: 120 }}>{children}</View>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top"]}>
      {title !== undefined && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingVertical: 6 }}>
          {back ? <IconButton name="back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} label="Back" /> : <View style={{ width: 8 }} />}
          <T size={20} weight="display" style={{ flex: 1 }}>{title}</T>
          {right}
        </View>
      )}
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{body}</ScrollView> : <View style={{ flex: 1 }}>{children}</View>}
    </SafeAreaView>
  );
}

// ---------- motion ----------
const native = Platform.OS !== "web";

/** Fades and lifts its children in when they first appear. Stagger a list with `delay`. */
export function Appear({ children, delay = 0, from = 14, style }: { children: ReactNode; delay?: number; from?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 360, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [v, delay]);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>{children}</Animated.View>;
}

/** A pressable that sinks slightly under the finger and springs back. */
export function Bounce({ children, onPress, onLongPress, style, scale = 0.96, disabled, label }: { children: ReactNode; onPress?: () => void; onLongPress?: () => void; style?: StyleProp<ViewStyle>; scale?: number; disabled?: boolean; label?: string }) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (n: number) => Animated.spring(v, { toValue: n, useNativeDriver: native, speed: 40, bounciness: n === 1 ? 10 : 0 }).start();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} onLongPress={onLongPress} onPressIn={() => to(scale)} onPressOut={() => to(1)}>
      <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** A soft pulsing block shown while content loads. */
export function Skeleton({ height = 120, radius = 16, style }: { height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const v = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0.45, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[{ height, borderRadius: radius, backgroundColor: c.soft, opacity: v }, style]} />;
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const c = useColors();
  const s: StyleProp<ViewStyle> = [{ backgroundColor: c.card, borderRadius: 16, borderWidth: 1, borderColor: c.div, padding: 14, gap: 10 }, style];
  return onPress ? <Bounce onPress={onPress} style={s} scale={0.975}>{children}</Bounce> : <View style={s}>{children}</View>;
}

export function Row({ children, gap = 10, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap }, style]}>{children}</View>;
}

export const Divider = () => {
  const c = useColors();
  return <View style={{ height: 1, backgroundColor: c.div }} />;
};

/** System card header: bigger display text, no icon tile (matches the prototype). */
export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <Row style={{ justifyContent: "space-between" }}>
      <T size={19} weight="display">{title}</T>
      {action ? <Pressable onPress={onAction} hitSlop={8}><Row gap={2}><T size={13} weight="bold">{action}</T><Icon name="chevron" size={14} /></Row></Pressable> : null}
    </Row>
  );
}

// ---------- buttons ----------
type BtnProps = { label: string; onPress?: () => void; kind?: "ink" | "soft" | "outline" | "blue" | "danger"; icon?: IconName; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean };
export function Button({ label, onPress, kind = "ink", icon, loading, disabled, style, small }: BtnProps) {
  const c = useColors();
  const bg = { ink: c.ink, soft: c.soft, outline: "transparent", blue: c.blue, danger: "transparent" }[kind];
  const fg = { ink: c.bg, soft: c.ink, outline: c.ink, blue: c.ink, danger: c.danger }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={disabled || loading ? undefined : onPress}
      style={({ pressed }) => [{
        minHeight: small ? 36 : 50, paddingHorizontal: small ? 12 : 16, borderRadius: small ? 10 : 14,
        backgroundColor: disabled ? c.soft : bg, borderWidth: kind === "outline" ? 1 : 0, borderColor: c.line,
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, opacity: pressed ? 0.85 : 1,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <>
        {icon ? <Icon name={icon} size={16} color={disabled ? c.muted2 : fg} /> : null}
        <T size={small ? 13 : 15} weight="black" color={disabled ? c.muted2 : fg}>{label}</T>
      </>}
    </Pressable>
  );
}

export function IconButton({ name, onPress, label, size = 20, bg }: { name: IconName; onPress?: () => void; label: string; size?: number; bg?: string }) {
  const c = useColors();
  return (
    <Pressable accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: bg ?? "transparent", opacity: pressed ? 0.6 : 1 })}>
      <Icon name={name} size={size} color={c.ink} />
    </Pressable>
  );
}

/** Segmented control (soft track, white selected pill). */
export function Segmented<K extends string>({ options, value, onChange }: { options: [K, string][]; value: K; onChange: (k: K) => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", gap: 2, padding: 3, borderRadius: 11, backgroundColor: c.soft }}>
      {options.map(([k, label]) => (
        <Pressable key={k} onPress={() => onChange(k)} style={{ flex: 1, height: 34, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: value === k ? c.card : "transparent", shadowColor: "#4E4440", shadowOpacity: value === k ? 0.12 : 0, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }}>
          <T size={13} weight={value === k ? "black" : "bold"}>{label}</T>
        </Pressable>
      ))}
    </View>
  );
}

// ---------- tab header ----------
/** The gradient header every tab opens with. Content sits on the wash in cream text; the page
 *  below starts as a rounded sheet that overlaps it (use <HeroSheet>). */
export function Hero({ children, height = 150, photo, background }: { children?: ReactNode; height?: number; photo?: string | number | null; background?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ minHeight: height + insets.top, overflow: "hidden" }}>
      <LinearGradient colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      {photo ? <Image source={typeof photo === "string" ? { uri: photo } : photo} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={250} /> : null}
      {background ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>{background}</View> : null}
      {photo || background ? <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0.45)", "rgba(30,20,15,0.08)", "rgba(30,20,15,0.3)"]} locations={[0, 0.5, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 34 }}>{children}</View>
    </View>
  );
}
/** Campus photos that ship with the app, used until a school or person sets their own banner. */
export const BANNERS = { campus: require("../../assets/banner-campus.jpg") as number, profile: require("../../assets/banner-profile.jpg") as number };

/** The goose. */
export function Logo({ height = 44 }: { height?: number }) {
  return <Image source={require("../../assets/goose.png")} style={{ height, width: height * (400 / 388) }} contentFit="contain" />;
}
export function HeroTitle({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Logo />
      <View style={{ flex: 1 }}>
        <T size={31} weight="display" color="#FFFBF2" style={{ textShadowColor: "rgba(60,40,30,0.3)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }}>{title}</T>
        {sub ? <T size={13} weight="bold" color="#FFFBF2" style={{ opacity: 0.95, textShadowColor: "rgba(60,40,30,0.3)", textShadowRadius: 4 }}>{sub}</T> : null}
      </View>
      {right}
    </View>
  );
}
/** The cream sheet that rides up over the hero. */
export function HeroSheet({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ marginTop: -26, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg, paddingTop: 14, gap: 12 }, style]}>{children}</View>;
}

// ---------- inputs ----------
export function Field(props: TextInputProps & { label?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 6 }}>
      {props.label ? <T size={13} weight="bold" color={c.muted2}>{props.label}</T> : null}
      <TextInput
        placeholderTextColor={c.faint}
        {...props}
        style={[{ minHeight: 50, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, color: c.ink, fontSize: 16, fontFamily: fonts.body }, props.style]}
      />
    </View>
  );
}

// ---------- avatars ----------
/** Photo if there is one, otherwise initials on a pastel tile with the soft letter shadow. */
export function Avatar({ name, path, size = 38, square = false, uri, bg }: { name: string; path?: string | null; size?: number; square?: boolean; uri?: string | null; bg?: string }) {
  const c = useColors();
  const src = uri ?? publicUrl("avatars", path);
  const r = square ? Math.round(size * 0.28) : size / 2;
  if (src) return <Image source={{ uri: src }} style={{ width: size, height: size, borderRadius: r, backgroundColor: c.soft }} contentFit="cover" transition={150} />;
  return (
    <View style={{ width: size, height: size, borderRadius: r, backgroundColor: bg ?? pastelFor(name, c), alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1, borderColor: "rgba(78,68,64,0.06)" }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: size * 0.55, backgroundColor: "rgba(255,255,255,0.28)" }} />
      <Text style={{ fontFamily: fonts.display, fontSize: Math.round(size * 0.34), color: "#4E4440", textShadowColor: "rgba(30,22,18,0.24)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}

export function Faces({ names, paths, size = 22 }: { names: string[]; paths?: (string | null)[]; size?: number }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row" }}>
      {names.slice(0, 3).map((n, i) => (
        <View key={n + i} style={{ marginLeft: i ? -size * 0.3 : 0, borderRadius: size, borderWidth: 2, borderColor: c.card }}>
          <Avatar name={n} path={paths?.[i]} size={size} />
        </View>
      ))}
    </View>
  );
}

export function VerifiedBadge({ size = 15 }: { size?: number }) {
  return <Icon name="verified" size={size} color="#8FC1E3" fill="#8FC1E3" />;
}

// ---------- sheets ----------
export function Sheet({ open, onClose, children, title, sub }: { open: boolean; onClose: () => void; children: ReactNode; title?: string; sub?: string }) {
  const c = useColors();
  // the backdrop fades while the sheet itself springs up from the bottom
  const up = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (open) { up.setValue(0); Animated.spring(up, { toValue: 1, useNativeDriver: native, speed: 14, bounciness: 6 }).start(); }
  }, [open, up]);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(40,20,10,0.28)" }} />
        <Animated.View style={{ backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 34, gap: 14, maxHeight: "92%", transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }) }] }}>
          <View style={{ alignSelf: "center", width: 38, height: 5, borderRadius: 3, backgroundColor: c.grey1 }} />
          {title ? <View style={{ gap: 2 }}><T size={21} weight="display">{title}</T>{sub ? <T size={13} color={c.muted2}>{sub}</T> : null}</View> : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>{children}</ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A list of actions in a sheet (report reasons, menus). */
export function ActionList({ items }: { items: { label: string; icon?: IconName; onPress: () => void; danger?: boolean }[] }) {
  const c = useColors();
  return (
    <View style={{ borderRadius: 16, backgroundColor: c.card, overflow: "hidden" }}>
      {items.map((it, i) => (
        <Pressable key={it.label} onPress={it.onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 50, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.soft : "transparent" })}>
          <T size={15} weight="bold" color={it.danger ? c.danger : c.ink}>{it.label}</T>
          {it.icon ? <Icon name={it.icon} size={17} color={it.danger ? c.danger : c.muted2} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

// ---------- toast ----------
const ToastCtx = createContext<(msg: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const c = useColors();
  const [msg, setMsg] = useState("");
  const op = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const show = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(timer.current);
    Animated.timing(op, { toValue: 1, duration: 180, useNativeDriver: native }).start();
    timer.current = setTimeout(() => Animated.timing(op, { toValue: 0, duration: 220, useNativeDriver: native }).start(), 2600);
  }, [op]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 110, alignItems: "center", opacity: op, transform: [{ translateY: op.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
        <View style={{ backgroundColor: c.ink, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, maxWidth: "88%" }}>
          <T size={13.5} weight="bold" color={c.bg} center>{msg}</T>
        </View>
      </Animated.View>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function Loading() {
  return <View style={{ padding: 12, gap: 12 }}><Skeleton height={150} /><Skeleton height={84} /><Skeleton height={84} /></View>;
}
export function Empty({ title, sub }: { title: string; sub?: string }) {
  const c = useColors();
  return <View style={{ padding: 28, alignItems: "center", gap: 4 }}><T size={16} weight="bold" center>{title}</T>{sub ? <T size={13} color={c.muted2} center>{sub}</T> : null}</View>;
}
