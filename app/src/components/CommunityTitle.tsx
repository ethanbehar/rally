// The community's name at the top of home (a school, or a town): the same for every community. Anyone who belongs
// to more than one gets a slim chevron to switch (today that's rally's team; later it could be anyone). Looking at
// one as rally's team, not as a member, shows a small "admin" tag up on the photo, beside "rally" (AdminTag), so it
// never crowds the name.
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Row, T } from "@/components/ui";
import { useColors, fx } from "@/lib/theme";

/** The town communities' colour: a river green. */
export const TOWN_COLOR = "#4F7A5A";

/** A community's letters: RPI, NYU, RU for Rally U, TROY. */
export function communityLetters(short: string) {
  const t = short.trim();
  if (/^[A-Za-z]{1,4}$/.test(t)) return t.toUpperCase();
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length > 1) return words.slice(0, 3).map((w) => w[0]).join("").toUpperCase();
  const caps = t.replace(/[^A-Z]/g, "");
  return (caps.length >= 2 ? caps.slice(0, 3) : t.slice(0, 2)).toUpperCase();
}

/** The community's tile: its letters in its own colour, on a soft wash of that colour. */
export function CommunityBadge({ short, color, size = 38 }: { short: string; color?: string | null; size?: number }) {
  const c = useColors();
  const col = color && /^#[0-9a-f]{6}$/i.test(color) ? color : c.roseDeep;
  const letters = communityLetters(short);
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), backgroundColor: col + "24", borderWidth: 1, borderColor: col + "30", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      {(() => { const fs = Math.round(letters.length > 3 ? size * 0.27 : letters.length > 2 ? size * 0.32 : size * 0.38); return <T size={fs} weight="black" color={c.ink} asis center style={{ lineHeight: Math.round(fs * 1.15), letterSpacing: -0.3, includeFontPadding: false } as object}>{letters}</T>; })()}
    </View>
  );
}

export function AdminTag() {
  const c = useColors();
  return (
    <View accessibilityLabel="Admin view" style={{ height: 20, paddingHorizontal: 8, borderRadius: 10, justifyContent: "center", backgroundColor: "rgba(255,253,246,0.88)", flexShrink: 0, shadowColor: fx.shadow, shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 1 } }}>
      <T size={10.5} weight="black" color={c.ink} style={{ lineHeight: 13 }}>admin</T>
    </View>
  );
}

export function CommunityTitle({ icon, name, canSwitch, onPress, label }: { icon?: IconName; name: string; color?: string | null; canSwitch?: boolean; admin?: boolean; onPress?: () => void; label?: string }) {
  const c = useColors();
  // a little smaller for a long name; never cut off (the school's name is the point of the page)
  const size = name.length <= 5 ? 26 : name.length <= 8 ? 22 : name.length <= 12 ? 19 : 17;
  return (
    <Row gap={7} style={{ height: 40, flexShrink: 0 }}>
      <View style={{ flexShrink: 0 }}><Icon name={icon ?? "cap"} size={icon === "home" ? 22 : 24} color={c.ink} /></View>
      <Pressable accessibilityRole={canSwitch ? "button" : undefined} accessibilityLabel={canSwitch ? label ?? `${name}, switch community` : undefined} disabled={!canSwitch} onPress={onPress} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <T size={size} weight="display" asis>{name}</T>
        {canSwitch ? <View style={{ transform: [{ rotate: "90deg" }], flexShrink: 0 }}><Icon name="chevron" size={11} color={c.muted} stroke={2.6} /></View> : null}
      </Pressable>
    </Row>
  );
}
