// Picking one thing from a list by typing it: a text box that drops down what matches. Takes the place of a wall of
// chips wherever someone says what they do or what kind of club it is. Words people would really type find the right one
// ("barber" finds hair), and anything we don't have a name for is "other".
import { useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { polished } from "@/lib/frost";
import { fonts, rad, useColors } from "@/lib/theme";

const ALSO: Record<string, string> = {
  dj: "music mixing sets parties", band: "music live acoustic singer guitar", photographer: "photos headshots portraits grad pictures", videographer: "video film editing reels",
  designer: "graphic design logos flyers ui web", artist: "painting drawing murals tattoos crafts", tutor: "tutoring teacher math calc homework help classes", hair: "barber haircuts braids nails makeup beauty",
  tech: "computer repair phone laptop website coding", moving: "movers furniture truck storage rides", fitness: "trainer personal training gym yoga coach", food: "cooking baking meals catering cookies",
};
export function PickBox<K extends string>({ options, value, onChange, placeholder = "type it" }: { options: readonly (readonly [K, string])[]; value: K | ""; onChange: (k: K) => void; placeholder?: string }) {
  const c = useColors();
  const box = useRef<import("react").ComponentRef<typeof TextInput>>(null);
  const [open, setOpen] = useState(false), [q, setQ] = useState("");
  const now = options.find(([k]) => k === value)?.[1] ?? "", f = q.trim().toLowerCase();
  const hit = f ? options.filter(([k, l]) => l.toLowerCase().includes(f) || (ALSO[k] ?? "").split(" ").some((w) => w.startsWith(f) || (f.length > 3 && f.startsWith(w)))) : options;
  const list = hit.length ? hit : options.filter(([k]) => k === "other");
  const pick = (k: K) => { setOpen(false); setQ(""); box.current?.blur(); if (k !== value) onChange(k); };
  return (
    <View>
      <View style={{ height: 48, borderRadius: rad.md, flexDirection: "row", alignItems: "center", ...polished(c) }}>
        <TextInput ref={box} accessibilityRole="combobox" accessibilityState={{ expanded: open }} value={open ? q : now} placeholder={open && now ? now : placeholder} placeholderTextColor={c.ph} onFocus={() => { setQ(""); setOpen(true); }} onBlur={() => setTimeout(() => setOpen(false), 160)}
          onChangeText={setQ} onSubmitEditing={() => { if (list[0]) pick(list[0][0]); }} autoCapitalize="none" autoCorrect={false} style={{ flex: 1, minWidth: 0, height: 48, paddingHorizontal: 14, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
        <Pressable accessibilityLabel={open ? "Close the list" : "Open the list"} onPress={() => (open ? box.current?.blur() : box.current?.focus())} style={{ width: 44, height: 48, alignItems: "center", justifyContent: "center" }}><View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={12} color={c.muted2} /></View></Pressable>
      </View>
      {open ? (
        <View style={{ marginTop: 6, maxHeight: 264, overflow: "scroll", borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, paddingVertical: 4 }}>
          {list.map(([k, l], n) => (
            <Pressable key={k} accessibilityRole="menuitem" onPress={() => pick(k)} style={(st) => ({ minHeight: 42, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered || (f && !n) ? c.soft : "transparent" })}>
              <T size={15.5} asis weight={k === value ? "bold" : "body"} style={{ flex: 1 }}>{l}</T>{k === value ? <Icon name="check" size={14} color={c.ink} /> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
