import { test } from "node:test";
import assert from "node:assert/strict";
import { when, initials, clubInitials, proofLine, clock, finds, nameAmong } from "./format.ts";

test("when() reads like the app", () => {
  const now = new Date(2026, 10, 30, 12, 0);
  assert.equal(when(new Date(2026, 10, 30, 21, 0).toISOString(), now), "tonight 9pm");
  assert.equal(when(new Date(2026, 10, 30, 13, 30).toISOString(), now), "today 1:30pm");
  assert.equal(when(new Date(2026, 11, 1, 10, 0).toISOString(), now), "tmrw 10am");
  assert.equal(when(new Date(2026, 11, 4, 20, 0).toISOString(), now), "fri, dec 4 · 8pm");
  assert.equal(when(new Date(2026, 11, 12, 9, 0).toISOString(), now), "sat, dec 12 · 9am");
  assert.equal(clock(new Date(2026, 0, 1, 0, 5)), "12:05am");
});

test("a club goes by all its letters", () => {
  for (const [n, want] of [["African Students Association", "ASA"], ["Union Programs and Activities Committee", "UPAC"], ["RPI TV", "RPITV"], ["WRPI", "WRPI"], ["Women's Club Basketball (WCBB)", "WCBB"], ["Chess Club", "CC"], ["Climbing", "CL"], ["American Society of Heating, Refrigerating and Air-Conditioning Engineers", "ASHR"]]) assert.equal(clubInitials(n), want);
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

test("finds() matches the way people search", () => {
  assert.equal(finds("ski", "Ski & Snowboard Club"), true);
  assert.equal(finds("club ski", "Ski & Snowboard Club"), true);
  assert.equal(finds("upac", "Union Programs & Activities Committee"), true);
  assert.equal(finds("sotw", "Students of the World"), true);
  assert.equal(finds("cafe", "Café Society"), true);
  assert.equal(finds("outdoors", "Touch Grass Collective", "get outdoors more"), true);
  assert.equal(finds("ski chess", "Ski & Snowboard Club"), false);
  assert.equal(finds("  ", "anything"), true);
});

test("nameAmong() adds a last initial only on a clash", () => {
  const maya = { id: "1", full_name: "Maya Kim" };
  assert.equal(nameAmong(maya, [maya, { id: "2", full_name: "Sam Lopez" }]), "Maya");
  assert.equal(nameAmong(maya, [maya, { id: "2", full_name: "Maya Lopez" }]), "Maya K.");
  assert.equal(nameAmong(maya, [maya, { id: "2", full_name: "Maya Kane" }]), "Maya Kim");
});
