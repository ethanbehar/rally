// The shape of a share overlay, shared by the browser drawing code, its native fallback and the screens.
export type OverlayLook = "low" | "big" | "sticker";
export type OverlaySpec = {
  /** the small line: "i hiked", "people came to", "this month" */
  kicker: string;
  /** the big line: the place, the event, "5 events, 2 quests" */
  title: string;
  /** a big number shown on its own (62 people) */
  n?: string | null;
  /** one quiet line under the title: "hosted by entrepreneurship society" */
  sub?: string | null;
  /** up to three small pairs under the title: ["quest 4", "of 12 at rpi"] */
  stats?: [string, string][];
};
export const LOOKS: [OverlayLook, string][] = [["low", "words low"], ["big", "big number"], ["sticker", "sticker"]];

