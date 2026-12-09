import { useVideoPlayer, VideoView } from "expo-video";
import { View } from "react-native";

/** A video as a moving picture: muted, looping, filling its box. */
export function LoopVideo({ uri }: { uri: string; poster?: string | null }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; p.muted = true; p.play(); });
  return <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" }}><VideoView player={player} style={{ flex: 1 }} contentFit="cover" nativeControls={false} /></View>;
}
