// What someone gave to show a club is theirs, for whoever checks it. Links and @handles open.
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Linking, Pressable, View } from "react-native";
import { T } from "@/components/ui";
import { signedUrl } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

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
/** the screenshot they sent, from the private folder only the team can open. tap it to see it full size */
export function ProofShot({ path, height = 220 }: { path: string; height?: number }) {
  const c = useColors(), u = useQuery({ queryKey: ["proofShot", path], queryFn: () => signedUrl(path, "verify"), staleTime: 50 * 60e3 }).data;
  return <Pressable accessibilityRole="button" accessibilityLabel="Open the screenshot" disabled={!u} onPress={() => u && void Linking.openURL(u)} style={{ height, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft }}>{u ? <Image source={{ uri: u }} style={{ flex: 1 }} contentFit="contain" /> : null}</Pressable>;
}
