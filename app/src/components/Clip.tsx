import { useVideoPlayer, VideoView } from "expo-video";
import type { StyleProp, ViewStyle } from "react-native";

import { rad, fx } from "@/lib/theme";
/** A short video with the system's own controls. */
export function Clip({ uri, style }: { uri: string; style?: StyleProp<ViewStyle> }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = false; });
  return <VideoView player={player} style={[{ width: "100%", aspectRatio: 16 / 9, borderRadius: rad.lg, backgroundColor: fx.black }, style]} nativeControls contentFit="contain" fullscreenOptions={{ enable: true }} />;
}
