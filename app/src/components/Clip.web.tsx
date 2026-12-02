import { View, type StyleProp, type ViewStyle } from "react-native";

/** A short video with the browser's own controls. */
export function Clip({ uri, style }: { uri: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ width: "100%", aspectRatio: 16 / 9, borderRadius: 16, overflow: "hidden", backgroundColor: "#000" }, style]}>
      <video src={uri + "#t=0.1"} controls playsInline preload="metadata" style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
    </View>
  );
}
