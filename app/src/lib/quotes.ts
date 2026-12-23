import { seasonLine } from "./duck";
// What the duck says on empty pages and at the end of the feed: the plain fact, then a one-to-three-word shrug (see
// lib/duck.ts). One line each, short enough to fit on a phone. A seasonal line (finals week, move-in) takes over. The app picks one a day per spot, so a page doesn't change its line while you look at it.
export const quotes = [
  // the originals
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
  // Ethan's, Dec 11
  "wondered why the loaf was flying at me. then it hit me.",
  "thought it was just a crumb. then the whole loaf hit me.",
  "stared at the incoming sourdough. then it hit me.",
  "questioned why the bread was getting bigger. then it hit me.",
  "watched a rogue baguette approach. then it hit me.",
  "tried to figure out why the toast was so close. then it hit me.",
  "saw a loaf hurtling toward the pond. then it hit me.",
  "assumed the crumbs were safe. then the loaf hit me.",
  "you scrolled too far. stop.",
  "i am a duck. what do you want from me.",
  "do not perceive me.",
  "migrated. bye.",
  "too cold to swim.",
  "just staring at a rock.",
  "interesting. anyway.",
  "not reading all that. quack.",
  "you again.",
  "we are not doing this today.",
  "i forgot how to fly. walking now.",
  "if i could fly, i would be in europe.",
  "saw a fish. ruined my whole mood.",
  "the silence is loud.",
  "bam. why.",
  "bam. what happened.",
  "ok. what did you do.",
  "you're the only one here. but it's okay. i'm here too.",
  "welcome welcome.",
  "get this bread.",   // shown with the duck eating toast
  // more in the same voice
  "that's the bottom. there's no secret level.",
  "nothing left. i checked twice.",
  "end of the feed. the pond is that way.",
  "you've seen it all. congrats, i guess.",
  "still scrolling. bold.",
  "there's no more. i'm not hiding any.",
  "this is the floor. stand up.",
  "out of posts. not out of bread.",
  "the feed ends. the bread does not.",
  "i'd say go outside but it's probably cold.",
  "touch grass. i'm literally standing in it.",
  "the pond doesn't have wifi. just saying.",
  "i have one braincell and it's on break.",
  "i was going to say something. forgot.",
  "thinking about bread. as usual.",
  "you've been here a while. me too.",
  "quack. that's the whole thought.",
  "i'm not mad. i'm a duck.",
  "be honest. you're avoiding homework.",
  "your assignment misses you.",
  "the library is open. probably.",
  "drink some water. i'm surrounded by it.",
  "your friends are out there. somewhere.",
  "nothing new. which is new.",
  "refresh all you want. it's still me.",
  "the end. roll credits.",
  "no more feed. only pond.",
  "sitting here. judging softly.",
  "i've been staring at this rock for an hour. good rock.",
  "if you see bread, tell me.",
  "i don't do mornings. or afternoons.",
  "floating. not thinking.",
  "my legs are short but my patience is shorter.",
  "you look like you need a nap. same.",
  "a goose looked at me funny. we're done.",
  "the geese are planning something.",
  "never trust a goose.",
  "it's giving pond.",
  "i waddled here for this?",
  "brb. bread.",
  "out of content. full of bread.",
  "nothing to see. go see something.",
  "you made it to the end. no prize.",
  "plot twist: there's nothing here.",
  "this is where the feed ends and the pond begins.",
  "that's a wrap. a bread wrap.",
  "go text someone. not me. i don't have hands.",
  "i can't text back. no thumbs.",
  "someone's having fun right now. could be you.",
  "the best plan is the one you actually go to.",
  "go to the thing. report back.",
  "say yes to one thing today. i won't.",
  "it's never too late to get snacks.",
  "free pizza waits for no one.",
  "every club meeting has snacks if you believe.",
  "i'd join a club but they won't take ducks.",
  "eight hours of sleep. heard of it?",
  "3am thoughts are not real thoughts.",
  "you have a lot of tabs open. i can tell.",
  "it's fine. everything's fine. quack.",
  "low battery. me, not your phone.",
  "currently: unbothered.",
  "mood: damp.",
  "status: floating.",
  "i'm busy doing nothing. it's a lot.",
  "come back later. i'll still be here. sadly.",
  "you've reached the end of the internet. campus edition.",
  // the end of the feed: that's all there is, so go be somewhere. said sideways, never as an ad (Dec 20)
  "that's everything. the outside is still loading, though.",
  "nothing left down here. i checked.",
  "you scrolled to the bottom. the pond is that way.",
  "end of the line. grass is free, i hear.",
  "that's the whole feed. weather's doing something, probably.",
  "i ran out of things to show you. awkward.",
  "the rest is happening somewhere that isn't here.",
  "all caught up. your thumb can rest.",
  "nothing more. i'd go for a walk but i waddle.",
  "this is the bottom. it's nicer up there. outside, i mean.",
  "you've seen it all. someone out there has snacks.",
  "feed's empty. the quad isn't.",
  "that's it. i'm closing my eyes now. you do you.",
  "no more posts. plenty more campus.",
  "done scrolling? the sun did a whole thing today.",
  "you beat the feed. the prize is leaving.",
  "bottom of the page. top of the afternoon.",
  "nothing new. go make something worth posting.",
  "that was all of it. somebody's probably looking for a fourth.",
  "the feed ends. the day doesn't.",
  "i've got nothing else. the door works, last i checked.",
  "you're caught up. i'm going to go stand in a puddle.",
  "end of feed. touch something that isn't glass.",
  "that's every post. real life has no refresh button. try it anyway.",

  // Ethan's (Dec 23)
  "i clap when the plane lands",
];
/** Late at night (11pm to 5am) the end of the feed says one of these instead. */
export const nightQuotes = [
  "you reached the bottom. go to sleep.",
  "it's late. the pond is closed.",
  "even the geese are asleep.",
  "your 8am is watching you.",
  "nothing good happens on a feed at 2am.",
  "close the app. i'm tired.",
  "lights out. quack quietly.",
];

// The lines an admin saved in the app join the built-in ones as soon as they load.
let live: string[] | null = null;
export function setQuotes(list: string[] | null | undefined) { live = list && list.length ? list : null; }

// A new line every time a page shows one, never one of the last few you saw. It stays put for a couple of minutes
// per spot, so a page doesn't change its line while you look at it (a re-render isn't a new visit).
const held = new Map<string, { line: string; at: number }>();
// what you've seen lately is kept on the phone, so closing the app doesn't start the same lines over (Dec 20: it only
// lived in memory, so each open could repeat yesterday's line)
const store = typeof localStorage !== "undefined" ? localStorage : null;
const load = (): string[] => { try { const v = JSON.parse(store?.getItem("rally.quotesSeen") ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } };
const recent: string[] = load();
function pick(list: readonly string[]): string {
  const fresh = list.filter((l) => !recent.includes(l));
  const from = fresh.length ? fresh : list;
  const line = from[Math.floor(Math.random() * from.length)];
  // nothing repeats until you've been through most of them
  recent.push(line); while (recent.length > Math.floor(list.length * 0.8)) recent.shift();
  try { store?.setItem("rally.quotesSeen", JSON.stringify(recent)); } catch { /* private mode: it just repeats sooner */ }
  return line;
}

/** A line for this spot: fresh each visit, steady while you look. A seasonal line (finals week, move-in) comes up
 *  now and then, not every time. */
export function quoteFor(spot: string): string {
  const now = Date.now(), h = held.get(spot);
  if (h && now - h.at < 2 * 60_000) return h.line;
  const d = new Date(), hr = d.getHours();
  const season = seasonLine(d);
  // a seasonal line (finals week) shows once in its week at most, never over and over
  const wk = `${d.getFullYear()}-${Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / (7 * 864e5))}`;
  let seasonOk = false;
  try { seasonOk = !!season && store?.getItem("rally.seasonLine") !== wk; if (seasonOk) store?.setItem("rally.seasonLine", wk); } catch { seasonOk = false; }
  const line = season && seasonOk ? season
    : (hr >= 23 || hr < 5) && spot.startsWith("caught") && Math.random() < 0.5 ? pick(nightQuotes)
    : pick(live ? [...quotes, ...live] : quotes);
  held.set(spot, { line, at: now });
  return line;
}
