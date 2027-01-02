// One of a few or of many: the same small dropdown as everywhere else.
import { View } from "react-native";
import { PickButton } from "@/components/PickButton";

export function Chips<K extends string>({ options, value, onChange }: { options: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void }) {
  return <View style={{ flexDirection: "row" }}><PickButton label="pick one" options={options} value={value} onChange={onChange} /></View>;
}
