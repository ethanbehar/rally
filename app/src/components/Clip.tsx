import { useVideoPlayer, VideoView } from "expo-video";
import type { StyleProp, ViewStyle } from "react-native";

/** A short video with the system's own controls. */
export function Clip({ uri, style }: { uri: string; style?: StyleProp<ViewStyle> }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = false; });
  return <VideoView player={player} style={[{ width: "100%", aspectRatio: 16 / 9, borderRadius: 16, backgroundColor: "#000" }, style]} nativeControls contentFit="contain" allowsFullscreen />;
}
