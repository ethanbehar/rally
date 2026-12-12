import type { IconName } from "@/components/Icon";

/** A small picture for an interest, by what its name says (Dec 11). The first rule whose words appear in the name wins;
 *  anything else gets a star. Kept as a plain list so adding one is a line. */
const RULES: [RegExp, IconName][] = [
  [/lift|gym|weight|crossfit|powerlift|fitness|workout/, "dumbbell"],
  [/coffee|cafe|tea|matcha|boba/, "coffee"],
  [/gam(e|ing)|esport|chess|board game|dnd|d&d|mahjong/, "game"],
  [/cod(e|ing)|program|hack|software|startup|tech|ai\b|robot/, "code"],
  [/music|band|sing|choir|a cappella|guitar|piano|dj|concert|jazz|rap/, "music"],
  [/read|book|writ|poetry|lit/, "book"],
  [/climb|hik|ski|snowboard|mountain|outdoor|camp|backpack/, "mountain"],
  [/soccer|basketball|football|tennis|volleyball|sport|run|frisbee|baseball|hockey|golf|swim/, "ball"],
  [/art|draw|paint|design|craft|pottery|photo(?!graphy)/, "palette"],
  [/photograph|camera/, "camera"],
  [/film|movie|cinema|tv|anime/, "film"],
  [/travel|abroad|trip/, "plane"],
  [/garden|plant|nature|environment|sustainab|bird/, "leaf"],
  [/cook|bak|food|eat|restaurant/, "fork"],
  [/volunteer|service|charity/, "heart"],
];
export function interestIcon(name: string): IconName {
  const n = name.toLowerCase();
  for (const [re, icon] of RULES) if (re.test(n)) return icon;
  return "star";
}
