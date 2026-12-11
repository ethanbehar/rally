import { pol } from "@/lib/frost";
import { Linking, Pressable } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { useColors, rad } from "@/lib/theme";

/** "@rpi.outing", "instagram.com/rpi.outing/" or a full link → "rpi.outing". Null if it doesn't look like a handle. */
export function igHandle(input: string | null | undefined): string | null {
  let s = String(input ?? "").trim();
  if (!s) return null;
  const at = s.toLowerCase().indexOf("instagram.com/");
  if (at >= 0) s = s.slice(at + 14).split(/[/?#]/)[0];
  s = s.replace(/^@+/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : null;
}

/** A small "@handle" chip that opens their Instagram. */
export function IgChip({ handle, height = 24 }: { handle?: string | null; height?: number }) {
  const c = useColors();
  const h = igHandle(handle);
  if (!h) return null;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`Instagram, ${h}`} onPress={() => Linking.openURL(`https://instagram.com/${h}`).catch(() => {})}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height, paddingHorizontal: 9, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, ...pol(c, pressed ? c.soft : "transparent")})}>
      <Icon name="camera" size={12} color={c.muted2} />
      <T size={12.5} weight="bold" asis>@{h}</T>
    </Pressable>
  );
}

/** "linkedin.com/in/sam-okafor-12", "https://www.linkedin.com/in/sam-okafor-12/", or just "sam-okafor-12". */
export function liSlug(input: string | null | undefined): string | null {
  const t = (input ?? "").trim(); if (!t) return null;
  const m = t.match(/linkedin\.com\/in\/([A-Za-z0-9-]{3,100})/i);
  const s = m ? m[1] : t.replace(/^@/, "");
  return /^[A-Za-z0-9-]{3,100}$/.test(s) ? s : null;
}
export function LinkedInChip({ slug, height = 24 }: { slug?: string | null; height?: number }) {
  const c = useColors();
  const s = liSlug(slug);
  if (!s) return null;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel="LinkedIn" onPress={() => Linking.openURL(`https://www.linkedin.com/in/${s}`).catch(() => {})}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height, paddingHorizontal: 9, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, ...pol(c, pressed ? c.soft : "transparent")})}>
      <Icon name="idcard" size={12} color={c.muted2} />
      <T size={12.5} weight="bold">linkedin</T>
    </Pressable>
  );
}
