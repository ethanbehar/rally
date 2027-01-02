// Picking one thing from a list by typing it: a text box that drops down what matches. Takes the place of a wall of
// chips wherever someone says what they do or what kind of club it is. Words people would really type find the right one
// ("barber" finds hair), and anything we don't have a name for is "other".
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Platform, Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { boxLook, inBox, T } from "@/components/ui";
import { polished } from "@/lib/frost";
import { fonts, rad, useColors } from "@/lib/theme";

const ALSO: Record<string, string> = {
  dj: "music mixing sets parties", band: "music live acoustic singer guitar", photographer: "photos headshots portraits grad pictures", videographer: "video film editing reels",
  designer: "graphic design logos flyers ui web", artist: "painting drawing murals tattoos crafts", tutor: "tutoring teacher math calc homework help classes", hair: "barber haircuts braids nails makeup beauty",
  tech: "computer repair phone laptop website coding", moving: "movers furniture truck storage rides", fitness: "trainer personal training gym yoga coach", food: "cooking baking meals catering cookies",
};
type Spot = { x: number; y: number; w: number; up: boolean };
export function PickBox<K extends string>({ options, value, onChange, own, onOwn, placeholder = "type it", max = 40, clears }: { /** how long their own words can be */ max?: number; /** emptying it means none */ clears?: boolean; options: readonly (readonly [K, string])[]; value: K | ""; onChange: (k: K) => void; /** what they typed themselves, when it isn't one of these */ own?: string; /** anything goes: what's typed is kept as it is */ onOwn?: (t: string) => void; placeholder?: string }) {
  const c = useColors(), box = useRef<import("react").ComponentRef<typeof TextInput>>(null), wrap = useRef<{ measureInWindow: (f: (x: number, y: number, w: number, h: number) => void) => void } | null>(null);
  const [at, setAt] = useState<Spot | null>(null), [q, setQ] = useState(""), open = !!at;
  const now = own || (options.find(([k]) => k === value)?.[1] ?? ""), f = q.trim().toLowerCase();
  const hit = f && f !== now.toLowerCase() ? options.filter(([k, l]) => l.toLowerCase().includes(f) || (ALSO[k] ?? "").split(" ").some((w) => w.startsWith(f) || (f.length > 3 && f.startsWith(w)))) : options;
  const list = (hit.length || onOwn ? hit : options.filter(([k]) => k === "other")).slice(0, options.length > 14 ? 7 : 99);   // a long list shows what fits what you've typed
  const show = () => { setQ(now); wrap.current?.measureInWindow((x, y, w, h) => { const room = (typeof window === "undefined" ? 800 : window.innerHeight) - y - h, need = Math.min(options.length, options.length > 14 ? 7 : 99) * 38 + 16; setAt({ x, y: room < need && y > room ? y - 6 : y + h + 6, w, up: room < need && y > room }); }); };
  const hide = () => setAt(null), pick = (k: K) => { hide(); box.current?.blur(); if (k !== value || own) onChange(k); };
  // leaving it, or enter: one of ours if that's what it says, or else their own words
  const done = () => { const t = q.trim(), same = options.find(([, l]) => l.toLowerCase() === t.toLowerCase()); hide(); if (!t && clears && now && onOwn) { onOwn(""); return; } if (!t || t === now) return; if (same) pick(same[0]); else if (onOwn) onOwn(t.slice(0, max)); else if (list[0]) pick(list[0][0]); };
  const menu = at ? <View accessibilityRole="menu" style={{ position: "fixed", left: at.x, width: at.w, ...(at.up ? { bottom: (typeof window === "undefined" ? 800 : window.innerHeight) - at.y } : { top: at.y }), zIndex: 10001, padding: 5, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, boxShadow: "0 10px 30px rgba(30,20,15,0.16)", display: list.length ? "flex" : "none" } as object}>
    {list.map(([k, l]) => <Pressable key={k} accessibilityRole="menuitem" {...({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object)} onPress={() => pick(k)} style={(st) => ({ height: 38, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><T size={15} asis lines={1} weight={k === value && !own ? "bold" : "semi"} style={{ flex: 1 }}>{l}</T>{k === value && !own ? <Icon name="check" size={14} color={c.ink} /> : null}</Pressable>)}
  </View> : null;
  return (
    <View ref={wrap as never}>
      <TextInput {...inBox} ref={box} accessibilityRole="combobox" accessibilityState={{ expanded: open }} value={open ? q : now} placeholder={placeholder} placeholderTextColor={c.ph} selectTextOnFocus onFocus={show} onBlur={() => setTimeout(done, 120)}
        onChangeText={setQ} onSubmitEditing={() => { done(); box.current?.blur(); }} maxLength={max} autoCapitalize="none" autoCorrect={false} style={boxLook(c)} />
      {menu ? (Platform.OS === "web" ? createPortal(menu, document.body) : menu) : null}
    </View>
  );
}
