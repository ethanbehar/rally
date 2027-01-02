// What comes up when you hold something in social (a channel, the board, an event, a category, the org itself).
// Since Dec 20 it's the lifted menu (LiftMenu), the same as holding a post on home or a chat: the thing you held
// rises to the middle with its actions in one list under it. When the menu needs typing (a rename box, a picker,
// passed as children) it's a small sheet instead. Every hold menu in social uses this, so they all behave the same.
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useColors, rad } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { LiftMenu } from "./LiftMenu";
import { Row, Sheet, T } from "./ui";

export type HoldItem = { label: string; icon: IconName; onPress: () => void; danger?: boolean; right?: string; keepOpen?: boolean };

export function HoldSheet({ open, onClose, pic, mark, title, sub, groups, children }: {
  /** a small sign in front of the words (a channel's #) */ mark?: ReactNode;
  open: boolean; onClose: () => void; pic?: ReactNode; title: string; sub?: string;
  /** cards of actions, top to bottom; empty ones are skipped */
  groups: HoldItem[][];
  /** something else to show instead of the actions (a rename box, a picker) */
  children?: ReactNode;
}) {
  const c = useColors();
  const gs = groups.filter((g) => g.length);
  if (!children) {
    return (
      // words (a category, a channel, the board) lift as the words you held, and nothing else. only things with a picture of their own bring it
      <LiftMenu open={open} onClose={onClose} snug={!pic}
        preview={!pic ? <View style={{ flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 15, paddingVertical: 11, backgroundColor: c.card }}>{mark}<T size={18} weight="bold" asis lines={2} style={{ flexShrink: 1 }}>{title}</T></View> : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, backgroundColor: c.card }}>
            {pic}
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={17} weight="bold" asis lines={1}>{title}</T>
              {sub ? <T size={13} color={c.muted2} asis lines={1}>{sub}</T> : null}
            </View>
          </View>
        )}
        items={gs[0] ?? []} more={gs.slice(1).flat()} />
    );
  }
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
