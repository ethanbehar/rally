// The first time you put something up that others will see (a post, a task, an event, a pin, a wall drawing), a
// short heads-up before it goes, in three one-line bullets with the duck on top: a student mod looks, what's not ok
// (drawn counts too), what happens. "see the rules" shows the community rules in the card; the full terms open in
// the browser. Two buttons: go back and change it, or got it. Shown once; after that, never again.
// Call `await rulesOk()` before sending: true to go ahead, false if they went back.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { polished } from "@/lib/frost";
import { useEffect, useState } from "react";
import { Image, Modal, Pressable, View } from "react-native";
import { openOutside } from "@/lib/outside";
import { Icon, type IconName } from "@/components/Icon";
import { T } from "@/components/ui";
import { track } from "@/lib/track";
import { useColors, rad } from "@/lib/theme";

const KEY = "rally.rules.ok.v1";
let agreed: boolean | null = null;
let ask: ((done: (ok: boolean) => void) => void) | null = null;

export async function rulesOk(): Promise<boolean> {
  if (agreed === null) { try { agreed = (await AsyncStorage.getItem(KEY)) === "1"; } catch { agreed = false; } }
  if (agreed || !ask) return true;
  return new Promise((res) => ask!((ok) => {
    if (ok) { agreed = true; AsyncStorage.setItem(KEY, "1").catch(() => {}); }
    track("rules_check", { ok });
    res(ok);
  }));
}

// short enough to read at a glance: one line each
const LINES: [IconName, string][] = [
  ["eye", "a student mod sees what goes up"],
  ["close", "no nudity, hate, bullying or anything illegal (drawings count)"],
  ["flag", "break the rules and it comes down. keep at it and you're out"],
];
// the community rules, in the app: what people actually need. the full terms open in the browser
const RULES: string[] = [
  "be yourself: real name, your own photo",
  "be decent. no bullying, threats or hate",
  "nothing sexual, including drawings and jokes",
  "nothing illegal or dangerous",
  "don't post other people's private stuff",
  "no spam or selling things you shouldn't",
  "tasks: do what you said, pay what you said",
];

export function RulesCheck() {
  const c = useColors();
  const [done, setDone] = useState<((ok: boolean) => void) | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => { ask = (d) => setDone(() => d); return () => { ask = null; }; }, []);
  if (!done) return null;
  const close = (ok: boolean) => { done(ok); setDone(null); setAll(false); };
  const dot = (t: string, icon?: IconName) => (
    <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      {icon ? <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={14} color={c.ink} /></View>
        : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.roseInk, marginHorizontal: 4 }} />}
      <T size={14.5} weight={icon ? "bold" : "body"} style={{ flex: 1 }}>{t}</T>
    </View>
  );
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => close(false)}>
      <View style={{ flex: 1, backgroundColor: "rgba(40,28,22,0.45)", alignItems: "center", justifyContent: "center", padding: 22 }}>
        {/* the duck, peeking up from behind the card (the card covers the bottom of it) */}
        <Image source={require("../../assets/duck/awake.png")} accessibilityIgnoresInvertColors style={{ width: 120, height: 120, marginBottom: -34 }} resizeMode="contain" />
        <View style={{ width: "100%", maxWidth: 360, borderRadius: rad.xl, backgroundColor: c.bg, paddingHorizontal: 20, paddingBottom: 20, paddingTop: 22, gap: 16 }}>
          <View style={{ alignItems: "center", gap: 2 }}>
            <T size={22} weight="display">{all ? "the rules" : "quick heads up"}</T>
            <T size={13.5} color={c.muted2}>{all ? "the short version" : "only the first time. the duck has seen things."}</T>
          </View>
          <View style={{ gap: all ? 9 : 11 }}>{all ? RULES.map((r) => dot(r)) : LINES.map(([icon, t]) => dot(t, icon))}</View>
          {all ? (
            <T size={13} weight="bold" color={c.muted2} center onPress={() => openOutside("/terms")} style={{ textDecorationLine: "underline" }}>full terms, in your browser</T>
          ) : (
            <T size={13} weight="bold" color={c.muted2} center onPress={() => setAll(true)} style={{ textDecorationLine: "underline" }}>see the rules</T>
          )}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable accessibilityRole="button" onPress={() => (all ? setAll(false) : close(false))} style={({ pressed }) => ({ flex: 1, height: 46, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
              <T size={15} weight="bold">{all ? "back" : "go back"}</T>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => close(true)} style={({ pressed }) => ({ flex: 1.3, height: 46, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: c.ink, opacity: pressed ? 0.88 : 1 })}>
              <T size={15} weight="bold" color={c.bg}>got it, post it</T>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
