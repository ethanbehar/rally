import { Icon } from "@/components/Icon";
import { Pressable, View } from "react-native";
import { useColors, rad } from "@/lib/theme";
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

/** The three buttons above a details box: bold, bullet list, highlight. Each adds its marks at the end. */
export function RichBar({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const c = useColors();
  const add = (kind: "bold" | "list" | "mark") => {
    const nl = value && !value.endsWith("\n") ? "\n" : "";
    onChange(kind === "bold" ? value + (value && !/\s$/.test(value) ? " " : "") + "**bold text**" : kind === "mark" ? value + (value && !/\s$/.test(value) ? " " : "") + "==key detail==" : value + nl + "- ");
  };
  const btn = { width: 30, height: 30, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, alignItems: "center" as const, justifyContent: "center" as const };
  return (
    <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 12, paddingBottom: 10 }}>
      <Pressable accessibilityLabel="Bold" onPress={() => add("bold")} style={btn}><T size={14} weight="black" asis>B</T></Pressable>
      <Pressable accessibilityLabel="Bulleted list" onPress={() => add("list")} style={btn}><Icon name="list" size={15} color={c.ink} /></Pressable>
    </View>
  );
}
