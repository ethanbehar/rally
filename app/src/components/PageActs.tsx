// The line of buttons at the top of a page somebody made: a club's or a creator's. It's rally's own, in rally's colours and letters,
// the same on every page whatever that page looks like, so joining, following and messaging are always in the same place.
import { Pressable, View } from "react-native";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { T } from "@/components/ui";
import { Plain } from "@/components/Vibe";
import { useWide } from "@/lib/wide";

/** the first is the one to press (dark), the rest are cream. with no words it's just its icon */
export function Act({ icon, label, text: said, brief, main, off, on, onPress }: { icon?: IconName; label?: string; text?: string; main?: boolean; off?: boolean; /** already doing it (following) */ on?: boolean; /** just its icon on a phone, so the line stays one line */ brief?: boolean; onPress?: () => void }) {
  const wide = useWide(), h = wide ? 38 : 40, text = brief && !wide ? undefined : said, ink = main ? "#FFFDF6" : "#2B1C14";
  return <Pressable accessibilityRole="button" accessibilityLabel={label ?? said} accessibilityState={{ disabled: !!off, selected: on }} disabled={off} {...({ dataSet: { round: "1" }, title: text ? undefined : (label ?? said)?.toLowerCase() } as object)} onPress={onPress}
    style={(st) => ({ height: h, borderRadius: 12, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "center", ...(text ? { paddingHorizontal: 16, minWidth: main ? 96 : undefined } : { width: h }), backgroundColor: main ? "#2B1C14" : "#FFFDF6", borderWidth: 1, borderColor: main ? "rgba(255,253,246,0.3)" : "rgba(78,58,46,0.14)", shadowColor: "#1B1208", shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, opacity: st.pressed || (st as { hovered?: boolean }).hovered ? 0.88 : 1, transform: [{ scale: st.pressed ? 0.97 : 1 }], transitionProperty: "transform, opacity", transitionDuration: "120ms" }) as never}>
    {icon ? <Icon name={icon} size={text ? 15 : 18} color={ink} stroke={icon === "check" ? 2.6 : undefined} /> : null}{text ? <T size={14.5} weight="bold" color={off ? (main ? "rgba(255,253,246,0.6)" : "rgba(43,28,20,0.5)") : ink} lines={1}>{text}</T> : null}
  </Pressable>;
}
export function ActRow({ align = "left", children }: { align?: "left" | "center" | "right"; children: ReactNode }) {
  return <Plain><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, maxWidth: "100%", justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start" }}>{children}</View></Plain>;
}
/** what a visitor will have, on a page that's still being made */
export function SampleActs({ kind, align }: { kind: "org" | "creator" | "booking"; align?: "left" | "center" | "right" }) {
  return <ActRow align={align}>{kind === "org" ? <><Act main text="join" /><Act icon="bell" text="follow" /><Act icon="dm" label="Message" /></> : <><Act main text="message" /><Act icon="plus" text="follow" /></>}<Act icon="share" label="Share" /></ActRow>;
}
