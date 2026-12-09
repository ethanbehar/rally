// The first time you put something up that others will see (a post, a task, an event, a pin, a wall drawing), a
// short heads-up before it goes: a real student mod looks at things, what's not ok (drawn counts too), and what
// happens if you push it. Two buttons: go back and change it, or got it. Shown once; after that, never again.
// Call `await rulesOk()` before sending: true to go ahead, false if they went back.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, View } from "react-native";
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

const LINES: [IconName, string, string][] = [
  ["eye", "a real person checks it", "a student mod at your school looks at what goes up, and anything people report."],
  ["close", "what's not ok", "nudity or sexual stuff (a drawn one counts, even as a joke), hate, going after someone, anything illegal or dangerous."],
  ["flag", "what happens", "it comes down. keep at it and you lose your account, and your spot in this community, for good."],
];

export function RulesCheck() {
  const c = useColors();
  const [done, setDone] = useState<((ok: boolean) => void) | null>(null);
  useEffect(() => { ask = (d) => setDone(() => d); return () => { ask = null; }; }, []);
  if (!done) return null;
  const close = (ok: boolean) => { done(ok); setDone(null); };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => close(false)}>
      <View style={{ flex: 1, backgroundColor: "rgba(40,28,22,0.45)", alignItems: "center", justifyContent: "center", padding: 22 }}>
        <View style={{ width: "100%", maxWidth: 380, borderRadius: rad.xl, backgroundColor: c.bg, padding: 20, gap: 16 }}>
          <View style={{ gap: 4 }}>
            <T size={22} weight="display">before it goes up</T>
            <T size={14} color={c.muted2}>quick one, only the first time. the duck has seen things.</T>
          </View>
          <View style={{ gap: 12 }}>
            {LINES.map(([icon, head, body]) => (
              <View key={head} style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={15} color={c.ink} /></View>
                <View style={{ flex: 1, gap: 1 }}>
                  <T size={14.5} weight="bold">{head}</T>
                  <T size={13.5} color={c.muted2}>{body}</T>
                </View>
              </View>
            ))}
          </View>
          <T size={13} color={c.muted2}>if you'd be fine with your whole school seeing it next to your name, you're good. <T size={13} weight="bold" color={c.ink} onPress={() => { close(false); router.push("/terms"); }}>the full rules</T></T>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable accessibilityRole="button" onPress={() => close(false)} style={({ pressed }) => ({ flex: 1, height: 46, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft })}>
              <T size={15} weight="bold">go back</T>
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
