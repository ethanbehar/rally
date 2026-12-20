import { test } from "node:test";
import assert from "node:assert/strict";
import { closesText, costBits, groupChatText, urgency, type EventFacts } from "./eventFacts.ts";

const base: EventFacts = { price: "free", free_note: null, highlights: [], bring: null, signup: false, closes_at: null, spots_left: null };
const noon = new Date(2026, 11, 20, 12, 0).getTime();

test("the reason to answer now", () => {
  assert.equal(urgency(base), null);
  assert.equal(urgency({ ...base, spots_left: 6 }), "6 spots left");
  assert.equal(urgency({ ...base, spots_left: 1 }), "1 spot left");
  assert.equal(urgency({ ...base, spots_left: 0 }), "full · join the waitlist");
  assert.equal(urgency({ ...base, spots_left: 40 }), null);
  assert.equal(closesText(new Date(2026, 11, 20, 21, 0).toISOString(), noon), "sign up by tonight");
  assert.equal(closesText(new Date(2026, 11, 21, 9, 0).toISOString(), noon), "sign up by tomorrow");
  assert.equal(closesText(new Date(2026, 11, 19, 9, 0).toISOString(), noon), null);
  assert.equal(closesText(new Date(2027, 0, 20, 9, 0).toISOString(), noon), null);
});

test("a message that forwards as it is", () => {
  assert.deepEqual(costBits({ ...base, price: "$5", highlights: ["free pizza", "dj", "raffle"] }), ["$5", "free pizza", "dj"]);
  const msg = groupChatText({ title: "Pitch Night", when: "sat 10pm", where: "Union", going: 42 }, { ...base, price: "$5", highlights: ["free pizza"], spots_left: 6, bring: "a laptop" }, "https://rallyu.app/e/abc");
  assert.equal(msg, "Pitch Night\nsat 10pm · Union\n$5 · free pizza · 6 spots left · 42 going\nbring: a laptop\nhttps://rallyu.app/e/abc");
  assert.deepEqual(costBits({ ...base, price: "$10", pair_price: "$16", highlights: ["dj"] }), ["$10", "2 for $16", "dj"]);
  assert.equal(groupChatText({ title: "Hike", when: "sun 9am" }, null, "https://rallyu.app/e/x"), "Hike\nsun 9am\nhttps://rallyu.app/e/x");
});
