// A small pill at the top of the app while photos are going into an album, wherever you are. Tap it for the album.
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAlbumQueue } from "@/lib/albumQueue";
import { useColors } from "@/lib/theme";
import { T } from "./ui";

export function AlbumUploadBar() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const q = useAlbumQueue();
  if (!q.total || !q.albumId) return null;
  const pct = Math.round(((q.done + q.failed) / Math.max(1, q.total)) * 100);
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: insets.top + 6, alignItems: "center", zIndex: 50 }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Adding photos, ${pct} percent. Open the album`} onPress={() => router.push(`/album/${q.albumId}` as never)} style={{ height: 30, minWidth: 170, borderRadius: 15, overflow: "hidden", backgroundColor: c.ink, justifyContent: "center", paddingHorizontal: 12 }}>
        <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: c.roseFill }} />
        <T size={12.5} weight="bold" color={c.bg} center>{q.running ? `adding photos · ${Math.min(q.done + 1, q.total)} of ${q.total}` : q.failed ? `${q.done} added · ${q.failed} didn't go up` : `${q.done} photos added`}</T>
      </Pressable>
    </View>
  );
}
