// An org in the campus list: its banner as the top of the card with its logo and name on it, then one line about it,
// how big it is, and which of your friends are in.
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, View } from "react-native";
import { fx, rad, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { OrgBanner } from "./OrgBanner";
import { Avatar, Faces, Row, T } from "./ui";

type Friend = { id: string; full_name: string; avatar_path: string | null };
const FILL = { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 } as const;

export function OrgListCard({ org, friends = [], mine }: { org: any; friends?: Friend[]; mine?: boolean }) {
  const c = useColors();
  const n = Number(org.members?.[0]?.count ?? 0);
  const first = (f: Friend) => f.full_name.split(" ")[0];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={org.name} onPress={() => router.push(`/org/${org.id}`)} style={({ pressed }) => ({ borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: pressed ? 0.92 : 1 })}>
      <View style={{ height: 92 }}>
        <OrgBanner org={org} banner={org.page?.banner_path} />
        <LinearGradient colors={["rgba(20,14,10,0)", "rgba(20,14,10,0.62)"]} locations={[0.2, 1]} style={FILL} />
        <Row gap={10} style={{ position: "absolute", left: 12, right: 12, bottom: 10 }}>
          <View style={{ borderRadius: 11, borderWidth: 2, borderColor: fx.cream }}><Avatar name={org.name} path={org.logo_path} id={org.id} size={38} square bg={org.color} /></View>
          <T size={18} weight="display" color={fx.cream} asis lines={1} style={{ flex: 1 }}>{org.name}</T>
          {mine ? <View style={{ height: 24, paddingHorizontal: 9, borderRadius: rad.sm, backgroundColor: "rgba(245,232,208,0.95)", justifyContent: "center" }}><T size={11.5} weight="black" color={fx.ink}>you're in</T></View> : null}
        </Row>
      </View>
      <View style={{ paddingHorizontal: 12, paddingTop: 9, paddingBottom: 11, gap: 7 }}>
        {org.tagline ? <T size={14} asis lines={1}>{org.tagline}</T> : null}
        <Row gap={8}>
          {friends.length ? <Faces names={friends.slice(0, 3).map((f) => f.full_name)} paths={friends.slice(0, 3).map((f) => f.avatar_path)} size={22} /> : null}
          <T size={12.5} color={c.muted2} asis lines={1} style={{ flex: 1 }}>
            {friends.length ? <T size={12.5} weight="bold" asis>{first(friends[0])}{friends.length > 1 ? ` + ${friends.length - 1} ${friends.length === 2 ? "friend" : "friends"}` : ""} </T> : null}
            {friends.length ? `${friends.length > 1 ? "are" : "is"} in · ` : ""}{n} {n === 1 ? "member" : "members"}{org.category ? ` · ${org.category}` : ""}
          </T>
          <Icon name="chevron" size={13} color={c.muted} />
        </Row>
      </View>
    </Pressable>
  );
}
