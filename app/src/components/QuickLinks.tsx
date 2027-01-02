// The fast way to put your links on a page: press the place, type your name there, done. Used where things are added to a
// page and inside the socials card.
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { BRAND } from "@/lib/brandIcons";
import { fonts, rad, useColors } from "@/lib/theme";

/** the mark of a place, or a globe for any other site */
export function NetMark({ net, size = 18, color }: { net: string; size?: number; color: string }) {
  return BRAND[net] ? <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={BRAND[net]} fill={color} /></Svg> : <Icon name={net === "email" ? "mail" : net === "website" ? "globe" : "link"} size={size + 1} color={color} />;
}
/** [place, what it's called, what to type, what goes in front of a bare name (none: it has to be a link)] */
const NETS: [string, string, string, string?][] = [
  ["instagram", "instagram", "@yourname", "https://instagram.com/"], ["tiktok", "tiktok", "@yourname", "https://tiktok.com/@"], ["discord", "discord", "invite link or code", "https://discord.gg/"], ["website", "website", "yoursite.com", "https://"],
  ["youtube", "youtube", "@yourchannel", "https://youtube.com/@"], ["spotify", "spotify", "paste the link"], ["groupme", "groupme", "paste the invite link"], ["linkedin", "linkedin", "paste the link"],
  ["soundcloud", "soundcloud", "yourname", "https://soundcloud.com/"], ["x", "x", "@yourname", "https://x.com/"], ["facebook", "facebook", "yourpage", "https://facebook.com/"], ["email", "email", "you@school.edu"],
];
const made = (net: string, pre: string | undefined, typed: string) => {
  const v = typed.trim(); if (!v) return null;
  if (net === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
  if (/^https?:\/\/\S+\.\S+$/i.test(v)) return v;
  if (net === "website") return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v) ? "https://" + v : null;
  if (/^(www\.)?[\w-]+\.(com|gg|me|be|link)\/\S+$/i.test(v)) return "https://" + v;
  return pre && /^@?[\w.-]+$/.test(v) ? pre + v.replace(/^@/, "") : null;
};
/** All of them behind one tile, like a folder: four show on it, and pressing it opens the rest. */
export function LinkFolder({ onAdd }: { onAdd: (link: string, net: string) => void }) {
  const c = useColors(), [open, setOpen] = useState(false);
  return (
    <View style={{ borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Socials: your other places" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={(st) => ({ minHeight: 72, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, backgroundColor: (st as { hovered?: boolean }).hovered || st.pressed ? c.press : "transparent" })}>
        <View style={{ width: 48, height: 48, borderRadius: rad.sm, backgroundColor: c.soft, flexDirection: "row", flexWrap: "wrap", padding: 5 }}>{NETS.slice(0, 4).map(([k]) => <View key={k} style={{ width: "50%", height: "50%", alignItems: "center", justifyContent: "center" }}><NetMark net={k} size={13} color={c.ink} /></View>)}</View>
        <T size={15.5} weight="bold" style={{ flex: 1 }}>socials</T><T size={13.5} color={c.muted2}>{NETS.length}</T><View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={12} color={c.muted2} /></View>
      </Pressable>
      {open ? <View style={{ padding: 12, paddingTop: 4 }}><QuickLinks onAdd={onAdd} /></View> : null}
    </View>);
}
export function QuickLinks({ onAdd, title }: { onAdd: (link: string, net: string) => void; title?: string }) {
  const c = useColors(), [on, setOn] = useState<string | null>(null), [v, setV] = useState(""), n = NETS.find((x) => x[0] === on), link = n ? made(n[0], n[3], v) : null;
  const add = () => { if (!n || !link) return; onAdd(link, n[1]); setOn(null); setV(""); };
  return (
    <View style={{ gap: 10 }}>
      {title ? <T size={14} weight="bold" color={c.muted2}>{title}</T> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 10 }}>
        {NETS.map(([k, label]) => (
          <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: on === k }} accessibilityLabel={`Add ${label}`} onPress={() => { setOn(on === k ? null : k); setV(""); }} style={{ width: "25%", alignItems: "center", gap: 5 }}>
            {(s) => <><View style={{ width: 46, height: 46, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: on === k ? c.ink : s.pressed || (s as { hovered?: boolean }).hovered ? c.edge : c.soft }}><NetMark net={k} size={20} color={on === k ? c.bg : c.ink} /></View><T size={12} weight="semi" lines={1}>{label}</T></>}
          </Pressable>))}
      </View>
      {n ? <View style={{ flexDirection: "row", gap: 8 }}>
        <TextInput key={n[0]} autoFocus value={v} onChangeText={setV} onSubmitEditing={add} placeholder={n[2]} placeholderTextColor={c.ph} autoCapitalize="none" autoCorrect={false} accessibilityLabel={`Your ${n[1]}`} keyboardType={n[0] === "email" ? "email-address" : "default"} style={{ flex: 1, minWidth: 0, height: 44, paddingHorizontal: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, backgroundColor: c.card, color: c.ink, fontSize: 16, fontFamily: fonts.body, outlineStyle: "none" } as object} />
        <Pressable accessibilityRole="button" accessibilityLabel={`Add this ${n[1]}`} disabled={!link} onPress={add} style={{ height: 44, paddingHorizontal: 16, borderRadius: rad.md, justifyContent: "center", backgroundColor: c.ink, opacity: link ? 1 : 0.35 }}><T size={14.5} weight="bold" color={c.bg}>add</T></Pressable>
      </View> : null}
    </View>);
}
