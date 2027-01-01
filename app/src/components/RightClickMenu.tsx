import { useEffect, useSyncExternalStore } from "react";
import { Platform, Pressable, View } from "react-native";
import { router } from "expo-router";
import { Icon } from "./Icon";
import { T, useToast } from "./ui";
import { installRightClick, menu } from "@/lib/rightClick";
import { fx, rad, useColors } from "@/lib/theme";

/** The small menu a right click opens (lib/rightClick.ts). */
export function RightClickMenu() {
  const c = useColors(), toast = useToast();
  const now = useSyncExternalStore((f) => { menu.subs.add(f); return () => { menu.subs.delete(f); }; }, () => menu.now, () => null);
  useEffect(() => installRightClick(() => [
    { label: "go back", icon: "back", go: () => window.history.back() },
    { label: "post something", icon: "plus", go: () => router.push("/compose" as never) },
    { label: "copy link to this page", icon: "link", go: () => { navigator.clipboard?.writeText(location.href).then(() => toast("link copied"), () => {}); } },
    { label: "refresh", icon: "redo", go: () => location.reload() },
    { label: "settings", icon: "gear", go: () => router.push("/settings" as never) },
  ]), []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!now || Platform.OS !== "web") return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") menu.set(null); }, off = () => menu.set(null);
    window.addEventListener("keydown", key); window.addEventListener("wheel", off, { passive: true }); window.addEventListener("blur", off);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("wheel", off); window.removeEventListener("blur", off); };
  }, [now]);
  if (!now || Platform.OS !== "web") return null;
  const H = now.items.length * 40 + 12, W = 232, x = Math.min(now.x, window.innerWidth - W - 10), y = Math.min(now.y, window.innerHeight - H - 10);
  return (
    <View style={{ position: "fixed" as "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 20000 }}>
      <Pressable accessibilityLabel="Close the menu" onPress={() => menu.set(null)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, cursor: "auto" } as object} />
      <View accessibilityRole="menu" style={{ position: "absolute", left: x, top: Math.max(8, y), width: W, padding: 6, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, shadowColor: fx.shadow, shadowOpacity: 0.22, shadowRadius: 26, shadowOffset: { width: 0, height: 10 } }}>
        {now.items.map((i) => (
          <Pressable key={i.label} accessibilityRole="menuitem" disabled={i.off} onPress={() => { menu.set(null); i.go(); }} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 11, height: 40, paddingHorizontal: 10, borderRadius: rad.sm, opacity: i.off ? 0.4 : 1, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
            <Icon name={i.icon} size={16} color={i.danger ? c.danger : c.ink} /><T size={14.5} weight="semi" color={i.danger ? c.danger : c.ink}>{i.label}</T>
          </Pressable>))}
      </View>
    </View>);
}
