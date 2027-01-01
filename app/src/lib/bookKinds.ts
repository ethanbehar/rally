// The kinds of people you can book, and what each one's page asks for. One page for all of them; campus shows the
// makers by their work (talent) and everyday help as a quick list (services).
import { CREATOR_KINDS, type CreatorKind } from "@/lib/api/creators";

export const HELP: Partial<Record<CreatorKind, string>> = { tutor: "tutoring", hair: "hair", tech: "tech", moving: "moving", fitness: "fitness", food: "food" };   // kind → its services category
export const isHelp = (k: string) => k in HELP;
export const MAKER_KINDS = CREATOR_KINDS.filter(([k]) => !isHelp(k));
export const HELP_KINDS = CREATOR_KINDS.filter(([k]) => isHelp(k));
export const plays = (k: string) => k === "dj" || k === "band";
/** people who show what they make rather than sell it by the hour: no price or calendar unless they add one */
export const shows = (k: string) => plays(k) || k === "artist";
export const nameLabel = (k: string) => (k === "band" ? "band name" : k === "dj" ? "stage name" : "name");

/** the quick line that says they're good, in the shape that fits what they do */
export const PROOF_PH: Record<CreatorKind, string> = {
  dj: "played for 2,500+ people", band: "40 shows, two sold out", photographer: "shot 60+ events", videographer: "1M+ views on my edits", designer: "designed for 12 clubs", artist: "sold 80+ pieces",
  tutor: "helped 30 students pass calc", hair: "200+ cuts", tech: "fixed 50+ laptops", moving: "moved 40 dorm rooms", fitness: "coached 25 people", food: "fed 300+ people", other: "one line that says you're good",
};
/** what they're good for: tap the ones that fit */
export const DOES: Partial<Record<CreatorKind, string[]>> = {
  dj: ["formals", "greek events", "bar nights", "festivals", "club events", "private parties"], band: ["bar nights", "festivals", "club events", "formals", "private parties"],
  photographer: ["events", "headshots", "grad photos", "sports", "formals"], videographer: ["events", "recaps", "reels", "sports", "music videos"],
};
