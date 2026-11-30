import { router } from "expo-router";
import { useEffect } from "react";
import { Pressable, View } from "react-native";
import { Empty, Loading, Screen, T } from "@/components/ui";
import { useNotifications } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { useColors } from "@/lib/theme";

export default function Notifications() {
  const c = useColors();
  const q = useNotifications();
  useEffect(() => { api.markNotificationsRead().catch(() => {}); }, []);
  return (
    <Screen title="notifications">
      {q.isLoading ? <Loading /> : !q.data?.length ? <Empty title="nothing yet" /> : (q.data as any[]).map((n) => (
        <Pressable key={n.id} onPress={() => n.link && router.push(n.link)} style={{ flexDirection: "row", gap: 12, alignItems: "center", padding: 12, borderRadius: 14, backgroundColor: n.read_at ? "transparent" : c.card }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: n.read_at ? "transparent" : c.rose }} />
          <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis>{n.title}</T>{n.body ? <T size={13} color={c.muted2} asis>{n.body}</T> : null}</View>
          <T size={11.5} color={c.faint}>{ago(n.created_at)}</T>
        </Pressable>
      ))}
    </Screen>
  );
}
