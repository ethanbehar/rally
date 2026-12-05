// The community's name at the top of home (a school, or a town): the same for every community. Anyone who belongs
// to more than one gets a slim chevron to switch (today that's rally's team; later it could be anyone). Looking at
// one as rally's team, not as a member, shows a small "admin" tag up on the photo, beside "rally" (AdminTag), so it
// never crowds the name.
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Row, T } from "@/components/ui";
import { useColors } from "@/lib/theme";

export function AdminTag() {
  const c = useColors();
  return (
    <View accessibilityLabel="Admin view" style={{ height: 20, paddingHorizontal: 8, borderRadius: 10, justifyContent: "center", backgroundColor: "rgba(255,253,246,0.88)", flexShrink: 0, shadowColor: "#28140a", shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 1 } }}>
      <T size={10.5} weight="black" color={c.ink} style={{ lineHeight: 13 }}>admin</T>
    </View>
  );
}

export function CommunityTitle({ icon, name, canSwitch, admin, onPress, label }: { icon: IconName; name: string; canSwitch?: boolean; admin?: boolean; onPress?: () => void; label?: string }) {
  const c = useColors();
  // a little smaller for a long name; never cut off (the school's name is the point of the page)
  const size = name.length <= 5 ? 26 : name.length <= 8 ? 22 : name.length <= 12 ? 19 : 17;
  return (
    <Row gap={7} style={{ height: 40, flexShrink: 0 }}>
      <View style={{ flexShrink: 0 }}><Icon name={icon} size={icon === "home" ? 22 : 24} color={c.ink} /></View>
      <Pressable accessibilityRole={canSwitch ? "button" : undefined} accessibilityLabel={canSwitch ? label ?? `${name}, switch community` : undefined} disabled={!canSwitch} onPress={onPress} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <T size={size} weight="display" asis>{name}</T>
        {canSwitch ? <View style={{ transform: [{ rotate: "90deg" }], flexShrink: 0 }}><Icon name="chevron" size={11} color={c.muted} stroke={2.6} /></View> : null}
      </Pressable>
    </Row>
  );
}
