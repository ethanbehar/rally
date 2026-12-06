// The details box on phones: a plain multiline field. The bold and bullet buttons add the marks the app reads.
import { TextInput } from "react-native";
import { fonts, useColors } from "@/lib/theme";

const boxes = new Map<string, { get: () => string; set: (v: string) => void }>();

export function RichEditor({ value, onChange, placeholder, id, minHeight = 46 }: { value: string; onChange: (v: string) => void; placeholder: string; id: string; minHeight?: number }) {
  const c = useColors();
  boxes.set(id, { get: () => value, set: onChange });
  return (
    <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Details" value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={c.ph} multiline maxLength={1000}
      style={{ minHeight, paddingHorizontal: 16, paddingBottom: 12, paddingTop: 0, fontSize: 16, lineHeight: 23, fontFamily: fonts.body, color: c.ink, textAlignVertical: "top" }} />
  );
}
export function richBold(id: string) { const b = boxes.get(id); if (!b) return; const v = b.get(); b.set(v + (v && !/\s$/.test(v) ? " " : "") + "**bold**"); }
export function richList(id: string) { const b = boxes.get(id); if (!b) return; const v = b.get(); b.set(v + (v && !v.endsWith("\n") ? "\n" : "") + "- "); }
