import { pol } from "@/lib/frost";
// "open your mail" on the sign-in screen: one tap to the mail app you use, so you can grab the code and come back.
// The first time it offers what your school's mail runs on (the server works that out for any school) and lets
// you pick another; after that it remembers.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ActionList, Button, Sheet, T } from "@/components/ui";
import { useColors, rad } from "@/lib/theme";
import * as api from "@/lib/api";

type App = "apple" | "gmail" | "outlook";
const NAME: Record<App, string> = { apple: "apple mail", gmail: "gmail", outlook: "outlook" };
const KEY = "rally.mailapp";

/** Which kind of device this is, as far as opening a mail app goes. */
function device(): "ios" | "android" | "mac" | "desktop" {
  if (Platform.OS === "ios" || Platform.OS === "android") return Platform.OS;
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof document !== "undefined" && "ontouchend" in document)) return "ios";
  if (/Android/.test(ua)) return "android";
  return /Macintosh/.test(ua) ? "mac" : "desktop";
}
/** The link that opens that app here: the app itself on a phone, the mail website on a computer. */
function target(app: App, d: ReturnType<typeof device>): string {
  if (d === "ios") return { apple: "message://", gmail: "googlegmail://", outlook: "ms-outlook://" }[app];
  if (d === "android") return {
    apple: "intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.APP_EMAIL;end",
    gmail: "intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.google.android.gm;end",
    outlook: "intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.microsoft.office.outlook;end",
  }[app];
  if (app === "apple") return "message://";
  return app === "gmail" ? "https://mail.google.com/mail/u/0/#search/rally+code" : "https://outlook.office.com/mail/";
}
/** Before the server has answered: the obvious personal domains, otherwise the device's own mail app. */
function guess(email: string, d: ReturnType<typeof device>): App {
  const dom = email.split("@")[1]?.toLowerCase() ?? "";
  if (/^(outlook|hotmail|live|msn)\./.test(dom)) return "outlook";
  if (/^(gmail|googlemail)\.com$/.test(dom)) return "gmail";
  return d === "ios" || d === "mac" ? "apple" : "gmail";
}

export function MailButton({ email, slim }: { email: string; slim?: boolean }) {
  const d = device();
  const [app, setApp] = useState<App>(() => guess(email, d));
  const [pick, setPick] = useState(false);
  // your own earlier choice wins. otherwise ask the server what this school's mail runs on (it works that out from
  // the school's public mail records, for any school), and until it answers show the device's own mail app.
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(KEY).then(async (v) => {
      if (v === "apple" || v === "gmail" || v === "outlook") { if (live) setApp(v); return; }
      if (live) setApp(guess(email, d));
      const p = await api.mailProvider(email);
      if (live && p) setApp(p);
    }).catch(() => {});
    return () => { live = false; };
  }, [email]);   // eslint-disable-line react-hooks/exhaustive-deps
  const c = useColors();
  const open = (a: App) => {
    const url = target(a, d);
    if (Platform.OS !== "web") { Linking.openURL(url).catch(() => setPick(true)); return; }
    // an app link replaces nothing on screen, so it can use this window; a mail website opens beside rally
    if (/^https:/.test(url)) window.open(url, "_blank", "noopener"); else window.location.href = url;
  };
  const choose = (a: App) => { setApp(a); setPick(false); AsyncStorage.setItem(KEY, a).catch(() => {}); open(a); };
  const options: App[] = d === "desktop" ? ["gmail", "outlook"] : ["apple", "gmail", "outlook"];
  const main = options.includes(app) ? app : options[0];
  // slim: one pill split in two. the wide part opens your mail app; the small arrow picks a different one
  if (slim) return (
    <View style={{ flexDirection: "row", height: 46, borderRadius: rad.md, borderWidth: 1.5, borderColor: c.ink, backgroundColor: c.soft, overflow: "hidden" }}>
      <Pressable accessibilityRole="button" onPress={() => open(main)} style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: pressed ? c.line : "transparent" })}>
        <T size={14.5} weight="bold">open {NAME[main]}</T>
        <Icon name="external" size={14} color={c.ink} stroke={2.2} />
      </Pressable>
      <View style={{ width: 1, backgroundColor: c.ink, opacity: 0.25, marginVertical: 9 }} />
      <Pressable accessibilityRole="button" accessibilityLabel="Use another mail app" onPress={() => setPick(true)} style={({ pressed }) => ({ width: 42, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.line : "transparent" })}>
        <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={13} color={c.ink} stroke={2.6} /></View>
      </Pressable>
      <Sheet open={pick} onClose={() => setPick(false)} title="where's your school mail?" sub="we'll remember it for next time">
        <ActionList items={options.map((a) => ({ label: NAME[a] + (d === "android" && a === "apple" ? " · your phone's mail app" : ""), onPress: () => choose(a) }))} />
      </Sheet>
    </View>
  );
  return (
    <View style={{ gap: 8 }}>
      {/* a way out to your mail, not the next step: outlined in brown on a light fill, so solid brown stays "continue" */}
      <Pressable accessibilityRole="button" onPress={() => open(main)} style={({ pressed }) => ({ height: 52, borderRadius: rad.md, borderWidth: 1.5, borderColor: c.ink, ...pol(c, pressed ? c.line : c.soft), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 })}>
        <T size={16} weight="bold">open {NAME[main]}</T>
        <Icon name="external" size={15} color={c.ink} stroke={2.2} />
      </Pressable>
      <Button kind="soft" label="another mail app" onPress={() => setPick(true)} />
      <Sheet open={pick} onClose={() => setPick(false)} title="where's your school mail?" sub="we'll remember it for next time">
        <ActionList items={options.map((a) => ({ label: NAME[a] + (d === "android" && a === "apple" ? " · your phone's mail app" : ""), onPress: () => choose(a) }))} />
      </Sheet>
    </View>
  );
}
