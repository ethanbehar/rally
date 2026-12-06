// The sheet that comes up when you hold something in social (a channel, the board, an event, a category, the org
// itself), laid out like Discord's: what you held at the top with its picture, then rounded cards of actions,
// grouped by what they do. Every hold menu in social uses this, so they all look and behave the same.
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useColors, rad } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { Row, Sheet, T } from "./ui";

export type HoldItem = { label: string; icon: IconName; onPress: () => void; danger?: boolean; right?: string; keepOpen?: boolean };

export function HoldSheet({ open, onClose, pic, title, sub, groups, children }: {
  open: boolean; onClose: () => void; pic?: ReactNode; title: string; sub?: string;
  /** cards of actions, top to bottom; empty ones are skipped */
  groups: HoldItem[][];
  /** something else to show instead of the actions (a rename box, a picker) */
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <Sheet open={open} onClose={onClose}>
      <Row gap={12} style={{ paddingBottom: 2 }}>
        {pic}
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={20} weight="display" asis lines={1}>{title}</T>
          {sub ? <T size={13} color={c.muted2} asis lines={1}>{sub}</T> : null}
        </View>
      </Row>
      {children ?? groups.filter((g) => g.length).map((g, gi) => (
        <View key={gi} style={{ borderRadius: rad.lg, backgroundColor: c.card, overflow: "hidden" }}>
          {g.map((it, i) => (
            <Pressable key={it.label} accessibilityRole="button" onPress={() => { if (!it.keepOpen) onClose(); setTimeout(it.onPress, it.keepOpen ? 0 : 200); }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52, paddingHorizontal: 16, backgroundColor: pressed ? c.press : "transparent" })}>
              <Icon name={it.icon} size={18} color={it.danger ? c.danger : c.ink} />
              <View style={{ flex: 1, alignSelf: "stretch", flexDirection: "row", alignItems: "center", borderTopWidth: i ? 1 : 0, borderTopColor: c.div, marginRight: -16, paddingRight: 16 }}>
                <T size={15.5} weight="semi" asis color={it.danger ? c.danger : c.ink} style={{ flex: 1 }}>{it.label}</T>
                {it.right ? <T size={13.5} color={c.muted2} asis>{it.right}</T> : null}
              </View>
            </Pressable>
          ))}
        </View>
      ))}
    </Sheet>
  );
}
