// The small icon at the start of a channel row, in one place (Dec 22). The chat rows, the board row and the class
// space's rows each drew their own (different colours and line weights), so a selected board didn't look like a
// selected channel. Every channel row uses this, whatever the icon.
import { View } from "react-native";
import { useColors } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";

export function ChanIcon({ name, on }: { name: IconName; /** selected, or has something new */ on?: boolean }) {
  const c = useColors();
  return <View style={{ width: 20, alignItems: "center" }}><Icon name={name} size={16} stroke={2} color={on ? c.muted2 : c.muted} /></View>;
}
