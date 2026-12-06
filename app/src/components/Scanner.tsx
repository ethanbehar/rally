import { View } from "react-native";
import { T } from "@/components/ui";
import { useColors, rad } from "@/lib/theme";

/** On a phone build the camera app already reads rally codes; the in-app scanner is the web app's. */
export function Scanner(_: { on: boolean; onLink: (path: string) => void }) {
  const c = useColors();
  return <View style={{ padding: 18, borderRadius: rad.lg, backgroundColor: c.soft }}><T size={14} color={c.muted2} center>point your phone's camera at a rally code and tap the link it shows</T></View>;
}
