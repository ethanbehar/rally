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
} as const;
export type Pose = keyof typeof POSES;

/** The lines, by where they show. A list means one is picked for the day (steady while you look at it). */
export const LINES = {
  emptyFeed: ["nothing here yet. same."],
  noEventsTonight: ["nothing tonight. finally.", "no plans. love that for us."],
  loading: ["loading. no rush.", "one sec. or five."],
  error: ["something broke. wasn't me.", "that didn't work. relatable."],
  emptyChat: ["no messages yet. peaceful.", "it's quiet. suspiciously."],
  noResults: ["nothing found. i tried. barely."],
  noneGoing: ["0 going. be the first. or don't."],
  going: ["you're going. proud of you. kind of."],
  saved: ["saved. now actually go."],
  joinedClub: ["you joined a club. growth."],
  emptyBio: ["no bio. mysterious."],
  notificationsOff: ["notifications off. respect."],
  leaving: ["leaving? same."],
  caughtUp: ["that's everything. go outside.", "all caught up. impressive."],
} as const;
export type Spot = keyof typeof LINES;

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

/** One line for today, steady for a given spot. */
export function lineFor(spot: Spot | readonly string[] | string, key = typeof spot === "string" ? spot : "x"): string {
  const list: readonly string[] = typeof spot === "string" ? ((LINES as Record<string, readonly string[]>)[spot] ?? [spot]) : spot;
  const d = new Date();
  let h = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate();
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return list[h % list.length];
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
  ["maybe", "see you there. maybe.", require("../../assets/stickers/duck-maybe.png")],
  ["cool", "wow. cool.", require("../../assets/stickers/duck-cool.png")],
  ["coming", "who's coming?", require("../../assets/stickers/duck-coming.png")],
  ["food", "free food??", require("../../assets/stickers/duck-food.png")],
] as const;
export const duckSticker = (body?: string | null) => { const k = body?.match(/^\[\[duck:([a-z0-9]{1,12})\]\]$/)?.[1]; return k ? DUCK_STICKERS.find((s) => s[0] === k) ?? null : null; };
