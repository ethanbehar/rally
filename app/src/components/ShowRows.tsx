// A creator's coming shows, one row each, on their public page and in their settings. Tapping one opens the event.
import { Image } from "expo-image";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import type { CreatorShow } from "@/lib/api";
import { when } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

export function ShowRows({ shows, empty }: { shows: CreatorShow[]; empty: string }) {
  const c = useColors();
  if (!shows.length) return <T size={14} color={c.muted2}>{empty}</T>;
  return (
    <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
      {shows.map((s, i) => (
        <Pressable key={s.id} accessibilityRole="button" onPress={() => router.push(`/event/${s.id}` as never)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.8 : 1 })}>
          <View style={{ width: 48, height: 48, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
            {s.cover_path ? <Image source={{ uri: publicUrl("media", s.cover_path)! }} style={{ width: 48, height: 48 }} contentFit="cover" /> : <Icon name="cal" size={18} color={c.ink} />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={15} weight="bold" asis lines={1}>{s.title}</T>
            <T size={12.5} color={c.muted2} asis lines={1}>{when(s.starts_at)}{s.location_name ? ` · ${s.location_name}` : ""}</T>
          </View>
          <Icon name="chevron" size={13} color={c.muted} />
        </Pressable>
      ))}
    </View>
  );
}
