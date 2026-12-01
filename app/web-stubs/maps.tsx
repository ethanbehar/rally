// Web stand-in for react-native-maps: the live map is in the phone app.
import type { ReactNode } from "react";
import { View } from "react-native";
export default function MapView({ style }: { style?: any; children?: ReactNode; [k: string]: unknown }) {
  return <View style={[{ backgroundColor: "#3f4a5c" }, style]} />;
}
export function Marker(_p: { [k: string]: unknown }) { return null; }
export function Callout(_p: { [k: string]: unknown }) { return null; }
