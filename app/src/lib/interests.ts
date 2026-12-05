// What people can say they're into, and the words that give an event away as one of them. The feed uses these to
// bring matching events up a little sooner (it never hides anything). The feed's first-week "what are you into?"
// card picks from the broader TASTES words, which match the same way.
export const INTEREST_GROUPS: [string, string[]][] = [
  ["sports & fitness", ["running", "lifting", "climbing", "hiking", "skiing", "soccer", "basketball", "hockey", "dance"]],
  ["making things", ["music", "film", "art", "photography", "theater", "cooking"]],
  ["school & tech", ["coding", "robotics", "research", "startups", "reading"]],
  ["hanging out", ["gaming", "board games", "coffee", "volunteering", "greek life", "free food"]],
];
export const INTERESTS = INTEREST_GROUPS.flatMap(([, xs]) => xs);

const WORDS: Record<string, string[]> = {
  running: ["run", "5k", "marathon", "track"], lifting: ["lift", "gym", "weights", "powerlifting"], climbing: ["climb", "boulder"],
  hiking: ["hike", "trail", "outdoor"], skiing: ["ski", "snowboard"], soccer: ["soccer", "futbol"], basketball: ["basketball", "hoops"],
  hockey: ["hockey"], dance: ["dance", "salsa", "swing"], music: ["music", "concert", "band", "jam", "a cappella", "dj", "open mic"],
  film: ["film", "movie", "screening", "cinema"], art: ["art", "paint", "draw", "craft", "gallery"], photography: ["photo"],
  theater: ["theater", "theatre", "play", "improv", "musical"], cooking: ["cook", "bake", "recipe", "potluck"],
  coding: ["code", "coding", "hack", "programming", "software"], robotics: ["robot"], research: ["research", "lab", "seminar", "talk"],
  startups: ["startup", "entrepreneur", "pitch", "founder", "venture"], reading: ["book", "reading", "writing", "poetry"],
  gaming: ["game", "gaming", "esports", "smash", "mario kart"], "board games": ["board game", "chess", "trivia", "catan"],
  coffee: ["coffee", "cafe"], volunteering: ["volunteer", "service", "donate", "charity"], "greek life": ["greek", "fraternity", "sorority", "rush"],
  "free food": ["free food", "pizza", "food", "snacks", "bbq", "dinner"],
  // the first-week card's words
  outdoors: ["hike", "outdoor", "trail", "camping", "ski"], "sports & fitness": ["game", "match", "run", "gym", "tournament", "sport"],
  "music & shows": ["music", "concert", "show", "band", "open mic"], "arts & making": ["art", "craft", "paint", "make", "film", "photo"],
  games: ["game", "esports", "board game", "trivia"], "tech & hackathons": ["hack", "code", "tech", "robot"],
  "career & startups": ["career", "startup", "pitch", "resume", "recruit", "networking"], "talks & workshops": ["talk", "workshop", "seminar", "lecture", "panel"],
  culture: ["culture", "cultural", "heritage", "international"],
};
const ORG_CAT: Record<string, string[]> = { sports: ["sports & fitness", "running", "soccer", "basketball", "hockey"], arts: ["art", "arts & making", "music", "theater"], service: ["volunteering"], greek: ["greek life"] };

/** Which of your interests an event's words (and its org's kind) point at. */
export function matchInterests(mine: string[], text: string, orgCategory?: string | null): string[] {
  const t = ` ${text.toLowerCase()} `;
  return mine.filter((i) => (WORDS[i] ?? [i]).some((w) => t.includes(w)) || (orgCategory && ORG_CAT[orgCategory]?.includes(i)));
}
/** The interests your activity points at (from the kinds of org you join and events you save). */
export function fromActivity(categories: { name: string; score: number }[]): string[] {
  const out: string[] = [];
  for (const k of categories) for (const i of (ORG_CAT[k.name] ?? (INTERESTS.includes(k.name) ? [k.name] : []))) if (INTERESTS.includes(i) && !out.includes(i)) out.push(i);
  return out;
}
/** Interests a search points at: by name ("lift") or by a word that gives one away ("gym", "boulder"). */
export function searchInterests(q: string): string[] {
  const t = q.trim().toLowerCase(); if (t.length < 2) return [];
  return INTERESTS.filter((i) => i.includes(t) || (WORDS[i] ?? []).some((w) => w.startsWith(t) || t.startsWith(w)));
}
