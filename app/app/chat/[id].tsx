import { Redirect, router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChatView } from "@/components/ChatView";
import { Avatar, IconButton, Loading, Row, T } from "@/components/ui";
import { useMe, useThread } from "@/hooks/data";
import { useColors } from "@/lib/theme";

export default function Chat() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const th = useThread(id);
  const me = useMe();
  if (!th.data || !me.data) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><Loading /></SafeAreaView>;
  const t = th.data;
  const people = t.members.map((m) => m.user);
  const others = people.filter((p) => p.id !== me.data!.id);
  if (t.kind === "task" && t.task_id) return <Redirect href={`/task/${t.task_id}`} />;
  const title = t.name ? (t.kind === "org_channel" ? "# " + t.name : t.name) : others.map((o) => o.full_name).join(", ");
  const dm = t.kind === "dm" ? others[0] : null;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top"]}>
      <Row style={{ paddingHorizontal: 6, paddingVertical: 8 }}>
        <IconButton name="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/social"))} />
        <Avatar name={title} path={dm?.avatar_path} size={36} square={t.kind === "org_channel"} />
        <View style={{ flex: 1 }}>
          <T size={16} weight="black" asis lines={1} onPress={() => (dm ? router.push(`/u/${dm.id}`) : t.org_id ? router.push(`/org/${t.org_id}`) : undefined)}>{title}</T>
          <T size={12} color={c.muted2}>{t.kind === "dm" ? "message" : `${people.length} people`}</T>
        </View>
      </Row>
      <ChatView threadId={t.id} people={people} placeholder={`message ${dm ? dm.full_name.split(" ")[0] : t.name ?? "the group"}`} />
    </SafeAreaView>
  );
}
