import { test } from "node:test";
import assert from "node:assert/strict";
import { when, initials, proofLine, clock } from "./format.ts";

test("when() reads like the app", () => {
  const now = new Date(2026, 10, 30, 12, 0);
  assert.equal(when(new Date(2026, 10, 30, 21, 0).toISOString(), now), "tonight 9pm");
  assert.equal(when(new Date(2026, 10, 30, 13, 30).toISOString(), now), "today 1:30pm");
  assert.equal(when(new Date(2026, 11, 1, 10, 0).toISOString(), now), "tomorrow 10am");
  assert.equal(when(new Date(2026, 11, 4, 20, 0).toISOString(), now), "friday 8pm");
  assert.equal(when(new Date(2026, 11, 12, 9, 0).toISOString(), now), "sat, dec 12 · 9am");
  assert.equal(clock(new Date(2026, 0, 1, 0, 5)), "12:05am");
});

test("initials skip small words", () => {
  assert.equal(initials("Office of Housing"), "OH");
  assert.equal(initials("Union Programs"), "UP");
  assert.equal(initials("rally"), "RA");
});

test("proof line", () => {
  assert.equal(proofLine(["Maya Smith"], 13, "saved"), "Maya + 12 others saved");
  assert.equal(proofLine(["Maya Smith", "Jordan Lee"], 3, "going"), "Maya, Jordan + 1 other going");
  assert.equal(proofLine([], 40, "going"), "40 going");
});
