// A 3D version of campus somebody made, opened full screen without leaving rally: a slim bar with the way out, whose work
// it is, and their site in the rest of the window.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { createPortal } from "react-dom";
import { createElement, useEffect, useRef, useState } from "react";
import { Linking, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Empty, Loading, Screen, T } from "@/components/ui";
import * as api from "@/lib/api";
import { fx } from "@/lib/theme";

export default function Sim() {
  const insets = useSafeAreaInsets();
  const q = useQuery({ queryKey: ["campusSim"], queryFn: api.campusSim, staleTime: 600_000 });
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [up, setUp] = useState(false);
  const url = q.data?.url, close = () => (router.canGoBack() ? router.back() : router.replace("/campus"));
  // the phone app has no web view: its own in-app browser does the same job
  useEffect(() => { if (url && Platform.OS !== "web") void Linking.openURL(url).finally(close); }, [url]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (q.isLoading) return <Screen title="explore campus"><Loading /></Screen>;
  if (!url) return <Screen title="explore campus"><Empty title="nothing to explore here yet" /></Screen>;
  const btn = (label: string, go: () => void, kids: React.ReactNode) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={go} style={(st) => ({ height: 36, minWidth: 36, paddingHorizontal: 10, borderRadius: 18, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "center", backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? "rgba(255,250,240,0.2)" : "rgba(255,250,240,0.1)" })}>{kids}</Pressable>;
  const whole = (
    <View style={{ position: Platform.OS === "web" ? ("fixed" as "absolute") : "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 20000, backgroundColor: "#1E1611" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: insets.top + 6, paddingBottom: 6, paddingHorizontal: 10 }}>
        {btn("Back to rally", close, <><Icon name="close" size={13} color={fx.cream} stroke={2.6} /><T size={14} weight="bold" color={fx.cream}>back to rally</T></>)}
        <View style={{ flex: 1, minWidth: 0 }}><T size={14} weight="bold" color={fx.cream} asis lines={1} center>RPI Simulator</T><T size={12} color="rgba(255,250,240,0.7)" asis lines={1} center>made by u/guic3</T></View>
        {btn("Open it in your browser", () => { Linking.openURL(url).catch(() => {}); }, <Icon name="external" size={15} color={fx.cream} />)}
      </View>
      <View style={{ flex: 1 }}>
        {up ? null : <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}><T size={15} color={fx.cream}>building campus…</T></View>}
        {/* the keys go to the game as soon as it's there, without a click first */}
        {Platform.OS === "web" ? createElement("iframe", { ref: frame, src: url, title: "RPI Simulator", allow: "fullscreen; autoplay; gamepad; accelerometer; gyroscope", allowFullScreen: true, referrerPolicy: "origin", onLoad: () => { setUp(true); frame.current?.focus(); }, style: { flex: 1, width: "100%", height: "100%", border: 0, position: "relative" } }) : null}
      </View>
    </View>
  );
  // over everything, the strip of pages included
  return Platform.OS === "web" && typeof document !== "undefined" ? createPortal(whole, document.body) : whole;
}
