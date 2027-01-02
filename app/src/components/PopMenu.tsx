// A small menu that opens right where you clicked, for a mouse. A phone gets the lifted one (LiftMenu). It turns to stay
// inside the window, and a click anywhere else or escape puts it away.
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Platform, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import type { LiftItem } from "@/components/LiftMenu";
import { T } from "@/components/ui";
import { rad, useColors } from "@/lib/theme";

const W = 224, ROW = 38;
export function PopMenu({ at, onClose, items, top }: { at: { x: number; y: number } | null; onClose: () => void; items: LiftItem[]; /** a row above the list (reactions) */ top?: ReactNode }) {
  const c = useColors();
  useEffect(() => {
    if (!at || Platform.OS !== "web") return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [at, onClose]);
  if (!at || Platform.OS !== "web") return null;
  const h = (top ? 46 : 0) + items.length * ROW + 12;
  const left = Math.max(8, Math.min(at.x, window.innerWidth - W - 8)), y = at.y + h + 12 > window.innerHeight ? Math.max(8, at.y - h - 8) : at.y + 8;
  return createPortal(
    <View style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 9999 } as object}>
      <Pressable accessibilityLabel="Close menu" onPress={onClose} {...({ onContextMenu: (e: { preventDefault: () => void }) => { e.preventDefault(); onClose(); } } as object)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, cursor: "auto" }} />
      <View accessibilityRole="menu" style={{ position: "absolute", left, top: y, minWidth: top && !items.length ? 0 : W, padding: 5, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, ...({ boxShadow: "0 8px 28px rgba(30,20,15,0.18)" } as object) }}>
        {top}
        {items.map((it) => (
          <Pressable key={it.label} accessibilityRole="menuitem" onPress={() => { onClose(); it.onPress(); }} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 11, height: ROW, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
            {it.icon ? <Icon name={it.icon} size={16} color={it.danger ? c.danger : c.ink} /> : null}
            <T size={14.5} weight="semi" asis color={it.danger ? c.danger : c.ink} style={{ flex: 1 }}>{it.label}</T>{it.right ? <T size={13} weight="bold" asis color={c.muted2}>{it.right}</T> : null}
          </Pressable>
        ))}
      </View>
    </View>, document.body);
}
