// The website doesn't show live maps; the map lives in the phone app.
import type { ReactNode } from "react";
import { View } from "react-native";
export function MapView({ style, children }: { style?: any; children?: ReactNode; [k: string]: unknown }) {
  return <View style={[{ backgroundColor: "#3f4a5c" }, style]}>{null}</View>;
}
export function Marker(_p: { [k: string]: unknown; children?: ReactNode }) { return null; }
export function Callout(_p: { [k: string]: unknown; children?: ReactNode }) { return null; }
