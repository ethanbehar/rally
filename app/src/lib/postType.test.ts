import { test } from "node:test";
import assert from "node:assert/strict";
import { guessType } from "./postType.ts";

test("guesses the type from the words", () => {
  assert.equal(guessType("cutting hair in my dorm, $15"), "service");
  assert.equal(guessType("selling my mini fridge $40"), "sell");
  assert.equal(guessType("anyone have a phone charger in the library?"), "ask");
  assert.equal(guessType("PSA the union closes at 6 today"), "psa");
  assert.equal(guessType("free pizza in DCC 308"), "psa");
  assert.equal(guessType("huge thanks to the dining hall staff"), "shoutout");
  assert.equal(guessType("15% off at the sub shop with a student id"), "deal");
  assert.equal(guessType("the lab is hiring a research assistant"), "opening");
  assert.equal(guessType("rpi should keep the library open 24 hours"), guessType("i like the library"));
  assert.equal(guessType("hidden gem study spot on the 4th floor"), "place");
  assert.equal(guessType(""), null);
  assert.equal(guessType("hello"), null);
});
