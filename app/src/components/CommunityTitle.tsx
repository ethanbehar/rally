// The community's name at the top of home (a school, or a town): the same for every community. Anyone who belongs
// to more than one gets a slim chevron to switch (today that's rally's team; later it could be anyone). Looking at
// one as rally's team, not as a member, adds a small "admin" tag in the app's pink-to-blue.
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Row, T } from "@/components/ui";
import { useColors } from "@/lib/theme";

export function AdminTag() {
  const c = useColors();
  return (
    <View accessibilityLabel="Admin view" style={{ height: 18, paddingHorizontal: 6, borderRadius: 6, overflow: "hidden", justifyContent: "center", borderWidth: 1, borderColor: "rgba(78,68,64,0.08)", flexShrink: 0 }}>
      <LinearGradient colors={[c.pink, c.blue]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
      <T size={10} weight="black" color={c.ink} style={{ lineHeight: 12 }}>admin</T>
    </View>
  );
}

export function CommunityTitle({ icon, name, canSwitch, admin, onPress, label }: { icon: IconName; name: string; canSwitch?: boolean; admin?: boolean; onPress?: () => void; label?: string }) {
  const c = useColors();
  // a little smaller for a long name, never squeezing the icon or the tag
  const size = name.length <= 5 ? 26 : name.length <= 8 ? 22 : 19;
  return (
    <Row gap={7} style={{ height: 40, flexShrink: 1, minWidth: 0 }}>
      <View style={{ flexShrink: 0 }}><Icon name={icon} size={icon === "home" ? 22 : 24} color={c.ink} /></View>
      <Pressable accessibilityRole={canSwitch ? "button" : undefined} accessibilityLabel={canSwitch ? label ?? `${name}, switch community` : undefined} disabled={!canSwitch} onPress={onPress} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 }}>
        <T size={size} weight="display" asis lines={1} style={{ flexShrink: 1 }}>{name}</T>
        {canSwitch ? <View style={{ transform: [{ rotate: "90deg" }], flexShrink: 0 }}><Icon name="chevron" size={11} color={c.muted} stroke={2.6} /></View> : null}
        {admin ? <AdminTag /> : null}
      </Pressable>
    </Row>
  );
}
