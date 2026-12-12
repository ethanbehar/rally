// The duck's voice and its poses. Rally's mascot is a white duck: deadpan, low-energy, unbothered, a little judgy,
// quietly knows everything on campus. It can't be bothered, which is why it found everything for you.
//
// How it talks: the plain fact, then a one-to-three-word reaction where it relates, shrugs or quietly judges.
// "nothing here yet. same." All lowercase, short, dry. Never hype, never emoji, never mean. Talks straight to "you".
//
// The pictures in assets/duck and assets/stickers are PLACEHOLDERS made from the current duck, which came from a stock
// graphic and can't be trademarked. The real duck must be drawn from scratch. Replace each file with the new art of
// the same name and size (square, transparent) and nothing in the code needs to change.

export const POSES = {
  plain: require("../../assets/duck/plain.png"),
  away: require("../../assets/duck/away.png"),          // turned slightly away
  flat: require("../../assets/duck/flat.png"),          // lying flat: an empty feed
  bed: require("../../assets/duck/bed.png"),            // in bed: nothing on tonight
  waddle1: require("../../assets/duck/waddle-1.png"),   // a slow waddle, two frames: loading
  waddle2: require("../../assets/duck/waddle-2.png"),
  facedown: require("../../assets/duck/facedown.png"),  // something broke
  peek: require("../../assets/duck/peek.png"),          // an empty chat
  shrug: require("../../assets/duck/shrug.png"),        // nothing found
  party: require("../../assets/duck/party.png"),        // a tiny party hat, still unimpressed: you're going
  scarf: require("../../assets/duck/scarf.png"),        // a tiny scarf: you joined a club
  hoodie: require("../../assets/duck/hoodie.png"),
  finals: require("../../assets/duck/finals.png"),
  awake: require("../../assets/duck/awake.png"),        // free food: the one time it has energy
  toast: require("../../assets/duck/toast.png"),        // eating toast: a first time ("toasting" you), and "get this bread"
} as const;
export type Pose = keyof typeof POSES;

/** The lines, by where they show. A list means one is picked for the day (steady while you look at it). */
export const LINES = {
  emptyFeed: ["nothing here yet. same.", "empty. like my bread bag.", "nothing yet. be the first. or don't.", "it's quiet. suspiciously.", "the silence is loud."],
  noEventsTonight: ["nothing tonight. finally.", "no plans. love that for us.", "a night in. respect.", "nothing on. just staring at a rock."],
  loading: ["loading. no rush.", "one sec. or five.", "loading. hold on.", "waddling. it takes a second.", "getting there. slowly."],
  error: ["something broke. wasn't me.", "that didn't work. relatable.", "something broke. typical.", "it crashed. act surprised.", "something went wrong. not my problem.", "error. i blame the geese.", "hold on. i am asking chageepeetee for help.", "try again later. maybe."],
  emptyChat: ["no messages yet. peaceful.", "it's quiet. suspiciously.", "say something. or do not.", "you're the only one here. but it's okay. i'm here too.", "the silence is loud."],
  noResults: ["nothing found. i tried. barely.", "nothing. i looked under every rock.", "no luck. try other words."],
  noneGoing: ["0 going. be the first. or don't.", "nobody yet. trendsetter opportunity."],
  going: ["you're going. proud of you. kind of.", "going. look at you, leaving the house.", "you're in. don't flake."],
  saved: ["saved. now actually go.", "saved. future you can deal with it."],
  joinedClub: ["you joined a club. growth.", "welcome welcome.", "a club. look at you."],
  emptyBio: ["no bio. mysterious.", "no bio. do not perceive them.", "no bio yet. still loading, probably.", "no bio. let their vibe speak.",
    "no bio. ask them in person.", "no bio. a person of few words. zero, actually.", "no bio. keeping you guessing.", "no bio. lore unknown.",
    "no bio. the duck knows nothing either.", "no bio. too busy living it.", "no bio. off touching grass.", "no bio. an enigma on campus.",
    "no bio. the plot is still being written.", "no bio. find out at the next event."],
  notificationsOff: ["notifications off. respect."],
  leaving: ["leaving? same.", "migrated. bye.", "bye. bring bread next time."],
  caughtUp: ["that's everything. go outside.", "all caught up. impressive.", "you scrolled too far. stop.", "that's the bottom. there's no secret level."],
} as const;
export type Spot = keyof typeof LINES;

/** The duck's little "you did it" line, only the very first time you do each thing (your first going, first save,
 *  first club). After that the button changing is all the answer you need. null when it's not the first time. */
export function firstDuck(kind: "going" | "saved" | "joinedClub"): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const k = `rally.duckFirst.${kind}`;
    if (localStorage.getItem(k)) return null;
    localStorage.setItem(k, "1");
  } catch { return null; }
  return lineFor(kind);
}
// toasting you: the duck eats a slice of toast on a first time
export const FIRST_POSE: Record<"going" | "saved" | "joinedClub", Pose> = { going: "toast", saved: "toast", joinedClub: "toast" };

/** "$20 earned. look at you." */
export const earnedLine = (dollars: string) => `${dollars} earned. look at you.`;

/** Seasonal lines that take over the duck's general spots (the end of the feed, quiet pages) for a few weeks. Dates
 *  are the usual east-coast calendar; a school's own dates can replace these later. Snow days need weather, so they
 *  only show when the team turns that line on. */
export function seasonLine(d = new Date()): string | null {
  const m = d.getMonth() + 1, day = d.getDate();
  if ((m === 12 && day >= 6 && day <= 20) || (m === 5 && day >= 1 && day <= 14)) return "finals week. we don't talk about it.";
  if ((m === 8 && day >= 20) || (m === 9 && day <= 5) || (m === 1 && day >= 12 && day <= 24)) return "new semester. same duck.";
  if (m === 3 && day >= 7 && day <= 22) return "spring break. the duck is out.";
  return null;
}
export const SNOW_DAY = "snow day. not moving.";

/** One line for a spot: a different one each visit, never the same twice in a row, but steady for a minute so a
 *  page that redraws while you look at it keeps its line. */
const lastLine = new Map<string, { line: string; at: number }>();
/** One line from the list that always comes out the same for the same `seed` (a person's id): each person gets their
 *  own, and it doesn't change every time you open their page. */
export function lineOf(spot: Spot, seed: string): string {
  const list = (LINES as Record<string, readonly string[]>)[spot] ?? [spot];
  let h = 0; for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return list[Math.abs(h) % list.length];
}
export function lineFor(spot: Spot | readonly string[] | string, key = typeof spot === "string" ? spot : "x"): string {
  const list: readonly string[] = typeof spot === "string" ? ((LINES as Record<string, readonly string[]>)[spot] ?? [spot]) : spot;
  const was = lastLine.get(key);
  if (was && Date.now() - was.at < 60_000 && list.includes(was.line)) return was.line;
  const from = list.length > 1 ? list.filter((l) => l !== was?.line) : list;
  const line = from[Math.floor(Math.random() * from.length)];
  lastLine.set(key, { line, at: Date.now() });
  return line;
}

/** The duck stickers for chats: sent as [[duck:key]], drawn from assets/stickers/duck-<key>.png (the words are in the
 *  picture). The caption here is for screen readers, notifications and older versions of the app. */
export const DUCK_STICKERS = [
  ["no", "no", require("../../assets/stickers/duck-no.png")],
  ["same", "same", require("../../assets/stickers/duck-same.png")],
  ["omw", "omw. slowly.", require("../../assets/stickers/duck-omw.png")],
  ["busy", "can't. busy.", require("../../assets/stickers/duck-busy.png")],
  ["8am", "8am. why.", require("../../assets/stickers/duck-8am.png")],
  ["finals", "finals. help.", require("../../assets/stickers/duck-finals.png")],
  ["bread", "get this bread", require("../../assets/stickers/duck-bread.png")],
  ["maybe", "see you there. maybe.", require("../../assets/stickers/duck-maybe.png")],
  ["cool", "wow. cool.", require("../../assets/stickers/duck-cool.png")],
  ["coming", "who's coming?", require("../../assets/stickers/duck-coming.png")],
  ["food", "free food??", require("../../assets/stickers/duck-food.png")],
] as const;
export const duckSticker = (body?: string | null) => { const k = body?.match(/^\[\[duck:([a-z0-9]{1,12})\]\]$/)?.[1]; return k ? DUCK_STICKERS.find((s) => s[0] === k) ?? null : null; };
