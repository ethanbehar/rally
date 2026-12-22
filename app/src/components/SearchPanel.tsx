// Tapping a search bar opens this: a full page with your recent searches and some suggestions while it's empty,
// and grouped results as you type. Each page (campus, social) brings its own suggestions and results.
import { router } from "expo-router";
import { polished } from "@/lib/frost";
import { DuckSays } from "./DuckSays";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Dimensions, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Row, T } from "@/components/ui";
import { tap } from "@/lib/haptics";
import { fonts, useColors, rad } from "@/lib/theme";

export type SearchItem = {
  key: string;
  title: string;
  sub?: string | null;
  avatar?: { name: string; path?: string | null; square?: boolean; bg?: string };
  photo?: string | null;
  icon?: IconName;
  onPress: () => void;
};
/** `faces`: a row of round photos (people) rather than a list. `chips`: small words to search for. */
export type SearchSection = { title: string; items: SearchItem[]; faces?: boolean; chips?: boolean };

export type SearchFrom = { x: number; y: number; w: number; h: number };

export function SearchPanel({ open, onClose, placeholder, store, suggest, results, initial = "", from }: {
  /** where the bar that was tapped sits on screen: the search field starts there and rises to the top, so the bar
   *  itself seems to grow into the search page (the way Maps does it) */
  from?: SearchFrom | null;
  open: boolean;
  onClose: () => void;
  placeholder: string;
  /** where this page keeps its recent searches */
  store: string;
  suggest: SearchSection[];
  results: (q: string) => SearchSection[];
  initial?: string;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState(initial);
  const [recent, setRecent] = useState<string[]>([]);
  const input = useRef<import("react").ComponentRef<typeof TextInput>>(null);
  const up = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(open);
  useEffect(() => { AsyncStorage.getItem(store).then((v) => { if (v) setRecent(JSON.parse(v)); }).catch(() => {}); }, [store]);
  useEffect(() => {
    if (open) {
      setShown(true); setQ(initial); up.setValue(0);
      Animated.timing(up, { toValue: 1, duration: from ? 340 : 260, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: false }).start();
      // the keyboard comes up with the panel
      const t = setTimeout(() => input.current?.focus(), Platform.OS === "web" ? 30 : 120);
      return () => clearTimeout(t);
    }
    Animated.timing(up, { toValue: 0, duration: from ? 240 : 180, easing: from ? Easing.bezier(0.4, 0, 0.6, 1) : Easing.in(Easing.quad), useNativeDriver: false }).start(({ finished }) => { if (finished) setShown(false); });
  }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps

  const keep = (list: string[]) => { setRecent(list); AsyncStorage.setItem(store, JSON.stringify(list)).catch(() => {}); };
  const remember = (s = q) => { const t = s.trim().toLowerCase(); if (t.length > 1) keep([t, ...recent.filter((r) => r !== t)].slice(0, 8)); };
  const pick = (it: SearchItem) => { tap(); remember(); onClose(); setTimeout(it.onPress, 60); };
  const term = q.trim();
  const found = term ? results(term).filter((s) => s.items.length) : [];

  const lead = (it: SearchItem) =>
    it.avatar ? <Avatar name={it.avatar.name} path={it.avatar.path} size={38} square={it.avatar.square} bg={it.avatar.bg} /> :
    it.photo ? <Image source={{ uri: it.photo }} style={{ width: 38, height: 38, borderRadius: rad.sm, backgroundColor: c.soft }} contentFit="cover" /> :
    <View style={{ width: 38, height: 38, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={it.icon ?? "search"} size={17} color={c.ink} /></View>;
  const row = (it: SearchItem) => (
    <Pressable key={it.key} accessibilityLabel={it.title} onPress={() => pick(it)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
      {lead(it)}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight="bold" asis lines={1}>{it.title}</T>
        {it.sub ? <T size={12.5} color={c.muted2} asis lines={1}>{it.sub}</T> : null}
      </View>
      <Icon name="chevron" size={13} color={c.muted2} stroke={2.4} />
    </Pressable>
  );
  const head = (title: string, extra?: ReactNode) => (
    <Row style={{ paddingHorizontal: 10, marginTop: 14, marginBottom: 4, justifyContent: "space-between" }}>
      <T size={13} weight="black" color={c.muted2}>{title}</T>
      {extra}
    </Row>
  );
  const section = (s: SearchSection) => (
    <View key={s.title}>
      {head(s.title)}
      {s.faces ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingHorizontal: 10, paddingVertical: 4 }}>
          {s.items.map((it) => (
            <Pressable key={it.key} accessibilityLabel={it.title} onPress={() => pick(it)} style={({ pressed }) => ({ width: 60, alignItems: "center", gap: 5, opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
              {it.avatar ? <Avatar name={it.avatar.name} path={it.avatar.path} size={54} square={it.avatar.square} bg={it.avatar.bg} /> : lead(it)}
              <T size={11.5} weight="bold" asis lines={1} center>{it.title.split(" ")[0]}</T>
            </Pressable>
          ))}
        </ScrollView>
      ) : s.chips ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: 10, paddingTop: 2 }}>
          {s.items.map((it) => (
            <Pressable key={it.key} accessibilityLabel={it.title} onPress={() => pick(it)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
              {it.icon ? <Icon name={it.icon} size={14} color={c.ink} /> : null}
              <T size={13} weight="bold" asis>{it.title}</T>
            </Pressable>
          ))}
        </View>
      ) : s.items.map(row)}
    </View>
  );

  if (!shown) return null;
  const W = Dimensions.get("window").width;
  const top = Math.max(insets.top, 10) + 6;   // where the field ends up
  const f = from && from.w > 60 ? from : null;
  // the field travels from the tapped bar to the top, taking the bar's width and height with it
  const fieldMove = f ? {
    transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [f.y - top, 0] }) }],
    marginLeft: up.interpolate({ inputRange: [0, 1], outputRange: [f.x - 12, 0] }),
    marginRight: up.interpolate({ inputRange: [0, 1], outputRange: [W - f.x - f.w - 12 - 44, 0] }),
    height: up.interpolate({ inputRange: [0, 1], outputRange: [f.h, 46] }),
  } : { height: 46 };
  const rest = f ? up.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0, 1] }) : 1;   // what's under the field arrives a beat after it sets off
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1 }} onTouchStart={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()}>
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg, opacity: f ? up.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.96, 1] }) : up }} />
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, paddingTop: Math.max(insets.top, 10) }}>
          <Animated.View style={{ flex: 1, opacity: f ? 1 : up, transform: [{ translateY: f ? 0 : up.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }}>
            <Row gap={10} style={{ paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8, zIndex: 2 }}>
              <Animated.View style={[{ flex: 1, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 13, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }, fieldMove]}>
                <Icon name="search" size={17} color={c.muted2} />
                <TextInput maxFontSizeMultiplier={1.3} ref={input} value={q} onChangeText={setQ} placeholder={placeholder} placeholderTextColor={c.ph} autoCapitalize="none" autoCorrect={false} returnKeyType="search" onSubmitEditing={() => remember()} style={{ flex: 1, minWidth: 0, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
                {q ? <Pressable accessibilityLabel="Clear" onPress={() => { setQ(""); input.current?.focus(); }} hitSlop={8} style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: c.muted2, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={11} color={c.card} stroke={3} /></Pressable> : null}
              </Animated.View>
              {/* a round x beside the field closes it */}
              <Animated.View style={{ opacity: rest }}>
                <Pressable accessibilityLabel="Cancel" onPress={onClose} hitSlop={8} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", ...(pressed ? { backgroundColor: c.press } : polished(c)) })}><Icon name="close" size={13} color={c.ink} stroke={2.6} /></Pressable>
              </Animated.View>
            </Row>
            <Animated.View style={{ flex: 1, opacity: rest, transform: [{ translateY: f ? up.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) : 0 }] }}>
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 6, paddingBottom: 40 + insets.bottom }}>
              {term ? (
                found.length ? found.map(section) : (
                  <View style={{ alignItems: "center", paddingTop: 60, gap: 6, paddingHorizontal: 30 }}>
                    <DuckSays pose="shrug" spot="noResults" />
                    <T size={15} weight="bold" center asis style={{ marginTop: 8 }}>nothing matches “{term}”</T>
                    <T size={13} color={c.muted2} center>try a shorter word, or a name</T>
                    {/* a place that should be here: straight to the post menu's list tab with the name filled in */}
                    <T size={13} weight="bold" color={c.muted2} center onPress={() => { onClose(); router.push({ pathname: "/compose", params: { kind: "list", what: "place", name: term } } as never); }} style={{ paddingVertical: 8, textDecorationLine: "underline" }}>is it a place that should be here? add it</T>
                  </View>
                )
              ) : (
                <>
                  {recent.length ? (
                    <View>
                      {head("recent", <Pressable accessibilityLabel="Clear recent searches" onPress={() => keep([])} hitSlop={8}><T size={13} weight="bold" color={c.roseInk}>clear</T></Pressable>)}
                      {/* a few small chips you can tap, not a tall list of rows (Dec 20): the last five, hold one to drop it */}
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: 8, paddingBottom: 6 }}>
                        {recent.slice(0, 5).map((r) => (
                          <Pressable key={r} accessibilityLabel={`Search ${r}`} accessibilityHint="Press and hold to remove" onPress={() => setQ(r)} onLongPress={() => keep(recent.filter((x) => x !== r))} delayLongPress={200}
                            style={({ pressed }) => ({ height: 34, maxWidth: "100%", paddingHorizontal: 12, borderRadius: 17, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c), opacity: pressed ? 0.75 : 1 })}>
                            <Icon name="clock" size={13} color={c.muted2} />
                            <T size={14} weight="semi" asis lines={1} style={{ flexShrink: 1 }}>{r}</T>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  ) : null}
                  {suggest.filter((s) => s.items.length).map(section)}
                </>
              )}
            </ScrollView>
            </Animated.View>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
