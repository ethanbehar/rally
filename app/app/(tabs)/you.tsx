import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Card, IconButton, Loading, Row, Screen, T, VerifiedBadge } from "@/components/ui";
import { useBalance, useMe, useMyOrgs } from "@/hooks/data";
import { dollars } from "@/lib/taskFlow";
import { useColors } from "@/lib/theme";

export default function You() {
  const c = useColors();
  const me = useMe();
  const bal = useBalance();
  const orgs = useMyOrgs();
  if (!me.data) return <Screen><Loading /></Screen>;
  const p = me.data;
  const pills = [p.class_year ? `class of '${String(p.class_year).slice(2)}` : null, p.major, p.pronouns, p.hometown ? "from " + p.hometown : null].filter(Boolean) as string[];
  return (
    <Screen back={false} title="" right={<IconButton name="gear" label="Settings" onPress={() => router.push("/settings")} />}>
      <Row style={{ alignItems: "flex-end" }}>
        <Avatar name={p.full_name} path={p.avatar_path} size={80} />
        <View style={{ flex: 1, paddingBottom: 6 }}>
          <Row gap={5}><T size={22} weight="display" asis lines={1}>{p.full_name}</T>{p.verified ? <VerifiedBadge size={17} /> : null}</Row>
        </View>
        <Button small kind="soft" icon="eye" label="preview" onPress={() => router.push(`/u/${p.id}`)} />
      </Row>
      {pills.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{pills.map((x) => <View key={x} style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: c.line }}><T size={12.5} weight="bold" asis>{x}</T></View>)}</View> : null}
      <Row>
        <Button kind="soft" small label="edit profile" onPress={() => router.push("/settings?edit=1")} style={{ flex: 1 }} />
        <Button kind="soft" small label="share profile" onPress={() => router.push(`/u/${p.id}?share=1`)} style={{ flex: 1 }} />
      </Row>
      <Card onPress={() => router.push("/cash-out")}>
        <Row style={{ justifyContent: "space-between" }}>
          <Row gap={8} style={{ alignItems: "baseline" }}>
            <T size={28} weight="display">{dollars(bal.data ?? 0)}</T>
            <T size={13} weight="bold" color={c.muted2}>balance</T>
          </Row>
          <Icon name="chevron" color={c.muted} />
        </Row>
        {!p.verified ? <T size={12.5} color={c.muted2}>cashing out needs the verified check</T> : null}
      </Card>
      <T size={13} weight="black" color={c.muted2}>your orgs</T>
      {(orgs.data ?? []).map((m: any) => (
        <Pressable key={m.org.id} onPress={() => router.push(`/org/${m.org.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar name={m.org.name} path={m.org.logo_path} size={40} square bg={m.org.color} />
          <View style={{ flex: 1 }}><T size={15} weight="bold" asis>{m.org.name}</T><T size={12.5} color={c.muted2}>{m.title ?? m.role}</T></View>
          <Icon name="chevron" size={14} color={c.muted} />
        </Pressable>
      ))}
      {!orgs.data?.length ? <T size={14} color={c.muted2}>join orgs from campus</T> : null}
    </Screen>
  );
}
