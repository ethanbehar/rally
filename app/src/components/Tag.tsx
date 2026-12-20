import { polished } from "@/lib/frost";
import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Platform, View } from "react-native";
import { useColors, rad, fx } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { T } from "./ui";

/** What a tag is about decides its colour (docs/DESIGN.md §1):
 *  now      wheat: trending, live, "in 20 min", daily drop
 *  people   denim: campus, money, plans
 *  matters  oxblood: shoutouts, official, alerts, the day an event is on
 *  neutral  soft beige: plain labels
 *  glass    see-through cream: on a photo
 *  light    near-solid cream: on a photo, when it has to stand out */
export type TagTone = "now" | "people" | "matters" | "neutral" | "glass" | "light";

/** The one tag. Every small label on a card or a photo is this, so they're all the same size: 24 high, 9 across,
 *  12 px black text, a 12 px icon. Pick a `tone`; `bg`/`fg` are only for the few that switch colour with state. */
export function Tag({ children, tone = "neutral", icon, bg, fg, style }: { children: ReactNode; tone?: TagTone; icon?: IconName; bg?: string; fg?: string; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const tones: Record<TagTone, [string, string]> = {
    now: [c.wheat, c.wheatInk], people: [c.denimSoft, c.denim], matters: [c.oxbloodSoft, c.oxblood], neutral: ["transparent", c.ink],
    glass: ["rgba(255,253,246,0.2)", fx.cream], light: ["rgba(255,253,246,0.94)", c.ink],
  };
  const [b, f] = tones[tone];
  const back = bg ?? b, ink = fg ?? f;
  return (
    <View style={[{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, height: 24, paddingHorizontal: 9, borderRadius: rad.sm, backgroundColor: back },
      tone === "neutral" && !bg ? polished(c) : null,
      tone === "glass" && !bg ? ({ borderWidth: 1, borderColor: "rgba(255,253,246,0.34)", ...(Platform.OS === "web" ? { backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } : null) } as object) : null, style]}>
      {icon ? <Icon name={icon} size={12} color={ink} stroke={2.6} /> : null}
      <T size={12} weight="black" color={ink} lines={1}>{children}</T>
    </View>
  );
}
