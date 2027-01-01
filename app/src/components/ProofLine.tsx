// What someone gave to show a club is theirs, for whoever checks it. Links and @handles open.
import { Linking, View } from "react-native";
import { T } from "@/components/ui";
import { useColors } from "@/lib/theme";

const href = (w: string) => {
  const x = w.replace(/[),.;]+$/, "");
  if (/^https?:\/\//i.test(x)) return x;
  if (/^@[A-Za-z0-9._]{2,30}$/.test(x)) return `https://instagram.com/${x.slice(1)}`;
  return /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|org|edu|net|io|app|club|co|me|ee)(\/\S*)?$/i.test(x) ? `https://${x}` : null;
};
export function ProofLine({ who, proof }: { who?: string; proof: string }) {
  const c = useColors();
  return (
    <View style={{ gap: 2 }}>
      {who ? <T size={13} weight="bold" asis>{who}</T> : null}
      <T size={14} asis style={{ lineHeight: 20 }}>{proof.split(/(\s+)/).map((w, i) => { const to = href(w); return to ? <T key={i} size={14} weight="bold" color={c.roseInk} asis onPress={() => void Linking.openURL(to)}>{w}</T> : w; })}</T>
    </View>
  );
}
