// "open your mail" on the sign-in screen: one tap to the mail app you use, so you can grab the code and come back.
// The first time it guesses from your address (RPI mail is Outlook, NYU mail is Gmail) and lets you pick another;
// after that it remembers.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, View } from "react-native";
import { ActionList, Button, Sheet, T } from "@/components/ui";
import { useColors } from "@/lib/theme";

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
function guess(email: string, d: ReturnType<typeof device>): App {
  const dom = email.split("@")[1]?.toLowerCase() ?? "";
  if (/(^|\.)rpi\.edu$|outlook\.|hotmail\.|live\./.test(dom)) return "outlook";
  if (/(^|\.)nyu\.edu$|gmail\.com$|googlemail\.com$/.test(dom)) return "gmail";
  return d === "ios" || d === "mac" ? "apple" : "gmail";
}

export function MailButton({ email }: { email: string }) {
  const c = useColors();
  const d = device();
  const [app, setApp] = useState<App>(() => guess(email, d));
  const [pick, setPick] = useState(false);
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => { if (v === "apple" || v === "gmail" || v === "outlook") setApp(v); else setApp(guess(email, d)); }).catch(() => {}); }, [email]);   // eslint-disable-line react-hooks/exhaustive-deps
  const open = (a: App) => {
    const url = target(a, d);
    if (Platform.OS !== "web") { Linking.openURL(url).catch(() => setPick(true)); return; }
    // an app link replaces nothing on screen, so it can use this window; a mail website opens beside rally
    if (/^https:/.test(url)) window.open(url, "_blank", "noopener"); else window.location.href = url;
  };
  const choose = (a: App) => { setApp(a); setPick(false); AsyncStorage.setItem(KEY, a).catch(() => {}); open(a); };
  const options: App[] = d === "desktop" ? ["gmail", "outlook"] : ["apple", "gmail", "outlook"];
  return (
    <View style={{ gap: 6 }}>
      <Button kind="soft" label={`open ${NAME[options.includes(app) ? app : options[0]]}`} onPress={() => open(options.includes(app) ? app : options[0])} />
      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setPick(true)} style={{ alignSelf: "center" }}><T size={12.5} weight="bold" color={c.muted2}>i use a different mail app</T></Pressable>
      <Sheet open={pick} onClose={() => setPick(false)} title="where's your school mail?" sub="we'll remember it for next time">
        <ActionList items={options.map((a) => ({ label: NAME[a] + (d === "android" && a === "apple" ? " · your phone's mail app" : ""), onPress: () => choose(a) }))} />
      </Sheet>
    </View>
  );
}
