import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { APP_LINKS } from "@/lib/appLinks";
import { rad, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { T } from "./ui";

const KEY = "rally.getapp.off";
const DUCK = require("../../assets/duck/plain.png");

/** The link for this phone, or "" when there's nothing to offer: no store link yet, not a phone, or already running
 *  from the home screen. */
function linkForThisPhone() {
  if (typeof navigator === "undefined" || typeof window === "undefined") return "";
  const ua = navigator.userAgent || "";
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  if (standalone) return "";
  if (/iPhone|iPad|iPod/i.test(ua)) return APP_LINKS.ios;
  if (/Android/i.test(ua)) return APP_LINKS.android;
  return "";
}

/** "get the app", on the website and the web app, on phones only. The site stays fully usable: this is a small card
 *  at the bottom, with the reason to bother (reminders), one button and a way to close it for two weeks.
 *  It draws nothing until a store link is set in lib/appLinks.ts. */
export function GetAppBanner({ raised }: { /** sit above the tab bar */ raised?: boolean }) {
  const c = useColors();
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = linkForThisPhone(); if (!u) return;
    try { const off = Number(localStorage.getItem(KEY) || 0); if (off && Date.now() - off < 14 * 86400e3) return; } catch { /* private mode: just show it */ }
    setUrl(u);
  }, []);
  if (!url) return null;
  const close = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* fine */ } setUrl(""); };
  return (
    <View pointerEvents="box-none" style={{ position: "fixed" as "absolute", left: 0, right: 0, bottom: raised ? 84 : 12, zIndex: 40, alignItems: "center", paddingHorizontal: 12 }}>
      <View style={{ width: "100%", maxWidth: 520, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingLeft: 12, paddingRight: 6, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, shadowColor: "#3A2A1C", shadowOpacity: 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }}>
        <Image source={DUCK} style={{ width: 34, height: 34 }} contentFit="contain" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={14.5} weight="black">get the rally app</T>
          <T size={12.5} color={c.muted2} lines={1}>so you get event reminders</T>
        </View>
        <Pressable accessibilityRole="link" accessibilityLabel="Get the rally app" onPress={() => { window.location.href = url; }} style={({ pressed }) => ({ height: 36, paddingHorizontal: 16, borderRadius: rad.md, backgroundColor: c.ink, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
          <T size={14} weight="black" color={c.bg}>get</T>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Not now" hitSlop={6} onPress={close} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={13} color={c.muted2} /></Pressable>
      </View>
    </View>
  );
}
