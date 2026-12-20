import { View } from "react-native";
import { useColors } from "@/lib/theme";
import { T } from "./ui";

/** Shows details written with the composer's tools: **bold**, ==highlight==, and lines starting with "- " as bullets. */
export function Rich({ text, size = 15 }: { text: string; size?: number }) {
  const c = useColors();
  const inline = (line: string) => line.split(/(\*\*[^*]+\*\*|==[^=]+==)/g).filter(Boolean).map((part, i) =>
    part.startsWith("**") ? <T key={i} size={size} weight="bold" asis>{part.slice(2, -2)}</T>
      : part.startsWith("==") ? <T key={i} size={size} asis style={{ backgroundColor: c.tan }}>{part.slice(2, -2)}</T>
        : part);
  return (
    <View style={{ gap: 3 }}>
      {text.split("\n").map((line, i) => /^[-•]\s+/.test(line)
        ? <View key={i} style={{ flexDirection: "row", gap: 8 }}><T size={size}>•</T><T size={size} asis style={{ flex: 1 }}>{inline(line.replace(/^[-•]\s+/, ""))}</T></View>
        : <T key={i} size={size} asis>{inline(line)}</T>)}
    </View>
  );
}
