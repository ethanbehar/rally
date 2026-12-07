// What the goose says on empty pages and at the end of the feed. Swap these for your own: one line each, short
// enough to fit on a phone. The app picks one a day per spot, so a page doesn't change its line while you look at it.
export const quotes = [
  "if a goose can fly, so can you",
  "honk if you showed up today",
  "nobody ever regretted going to the thing",
  "the group chat won't plan itself",
  "one small plan beats ten big ideas",
  "go where the free food is",
  "you miss every event you don't save",
  "bring a friend. geese fly in a v for a reason",
  "today is a good day to say hi first",
  "a little chaos is how the best nights start",
  "even geese take the scenic route",
  "be the one who makes the plan",
];

// The list an admin saved in the app replaces the built-in one as soon as it loads.
let live: string[] | null = null;
export function setQuotes(list: string[] | null | undefined) { live = list && list.length ? list : null; }

/** One line for today, steady for a given spot. */
export function quoteFor(spot: string): string {
  const d = new Date();
  let h = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate();
  for (let i = 0; i < spot.length; i++) h = (h * 31 + spot.charCodeAt(i)) >>> 0;
  const list = live ?? quotes;
  return list[h % list.length];
}
