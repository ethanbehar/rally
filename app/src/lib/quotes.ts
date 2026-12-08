import { seasonLine } from "./duck";
// What the duck says on empty pages and at the end of the feed: the plain fact, then a one-to-three-word shrug (see
// lib/duck.ts). One line each, short enough to fit on a phone. A seasonal line (finals week, move-in) takes over. The app picks one a day per spot, so a page doesn't change its line while you look at it.
export const quotes = [
  "that's everything. go outside.",
  "all caught up. impressive.",
  "the group chat won't plan itself. just saying.",
  "free food exists somewhere. probably.",
  "one plan beats ten ideas. allegedly.",
  "you could go to the thing. or not.",
  "nobody regrets going. mostly.",
  "say hi first. no pressure.",
  "someone saved you a seat. maybe.",
  "it's quiet out there. suspiciously.",
];

// The list an admin saved in the app replaces the built-in one as soon as it loads.
let live: string[] | null = null;
export function setQuotes(list: string[] | null | undefined) { live = list && list.length ? list : null; }

/** One line for today, steady for a given spot. */
export function quoteFor(spot: string): string {
  const d = new Date();
  let h = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate();
  for (let i = 0; i < spot.length; i++) h = (h * 31 + spot.charCodeAt(i)) >>> 0;
  const season = seasonLine(d);
  if (season) return season;
  const list = live ?? quotes;
  return list[h % list.length];
}
