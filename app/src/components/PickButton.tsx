// One small button that says what's chosen and opens the rest: which school, how many days. For a choice that changes what
// a list is about but isn't the page's main switch, so it doesn't need a whole row of its own.
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { PopMenu } from "@/components/PopMenu";
import { ActionList, Sheet, T } from "@/components/ui";
import { rad, useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

type Box = { measureInWindow: (f: (x: number, y: number, w: number, h: number) => void) => void };
export function PickButton<K extends string>({ label, icon, options, value, onChange }: { /** what it picks: "school" */ label: string; icon?: IconName; options: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void }) {
  const c = useColors(), wide = useWide(), ref = useRef<Box | null>(null), [at, setAt] = useState<{ x: number; y: number } | null>(null), [open, setOpen] = useState(false);
  if (options.length < 2) return null;
  const items = options.map(([k, l]) => ({ label: l, right: k === value ? "✓" : undefined, onPress: () => onChange(k) }));
  return (
    <>
      <Pressable ref={ref as never} accessibilityRole="button" accessibilityLabel={`${label}: ${options.find((o) => o[0] === value)?.[1] ?? "pick one"}. Change`} onPress={() => { if (wide && ref.current) ref.current.measureInWindow((x, y, _w, h) => setAt({ x, y: y + h - 2 })); else setOpen(true); }}
        style={(s) => ({ flexDirection: "row", alignItems: "center", gap: 7, height: 36, paddingLeft: 11, paddingRight: 10, borderRadius: rad.sm, borderWidth: 1, borderColor: c.div, backgroundColor: s.pressed || at || (s as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
        {icon ? <Icon name={icon} size={14} color={c.muted2} /> : null}
        <T size={13.5} weight="bold" asis lines={1} style={{ maxWidth: 170 }}>{options.find((o) => o[0] === value)?.[1] ?? label}</T>
        <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} stroke={2.6} /></View>
      </Pressable>
      <PopMenu at={at} onClose={() => setAt(null)} items={items} />
      <Sheet open={open} onClose={() => setOpen(false)} title={label}><ActionList items={items.map((i) => ({ ...i, onPress: () => { setOpen(false); i.onPress(); } }))} /></Sheet>
    </>);
}
