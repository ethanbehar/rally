import { test } from "node:test";
import assert from "node:assert/strict";
import { formKey, itemsText, nowIndex, parseItems, parsePoll, parseSchedule, parseTime, pollText, scheduleText } from "./eventSpace.ts";

test("times the way people type them", () => {
  assert.equal(parseTime("7pm"), "19:00");
  assert.equal(parseTime("7:30 PM"), "19:30");
  assert.equal(parseTime("12am"), "00:00");
  assert.equal(parseTime("noon"), "12:00");
  assert.equal(parseTime("19:15"), "19:15");
  assert.equal(parseTime("DJ Sam"), null);
  assert.equal(parseTime("25:00"), null);
});

test("a schedule typed as lines", () => {
  const rows = parseSchedule("9pm · headliner · main stage\n7pm DJ Sam\n\nnot a time line\n8:30pm | open mic");
  assert.deepEqual(rows, [{ at: "19:00", what: "DJ Sam" }, { at: "20:30", what: "open mic" }, { at: "21:00", what: "headliner", where: "main stage" }]);
  assert.equal(scheduleText(rows), "7pm · DJ Sam\n8:30pm · open mic\n9pm · headliner · main stage");
  assert.deepEqual(parseSchedule(scheduleText(rows)), rows);
});

test("what's on now", () => {
  const rows = parseSchedule("7pm a\n8pm b\n9pm c");
  const day = new Date(2026, 11, 20, 18, 0);
  assert.equal(nowIndex(rows, day, new Date(2026, 11, 20, 18, 30)), -1);
  assert.equal(nowIndex(rows, day, new Date(2026, 11, 20, 20, 15)), 1);
  assert.equal(nowIndex(rows, day, new Date(2026, 11, 21, 20, 15)), -1);
});

test("links, checklists and contacts", () => {
  assert.deepEqual(parseItems("survey | https://forms.gle/x\nwww.rpi.edu\nno link here", "links"), [{ label: "survey", url: "https://forms.gle/x" }, { label: "rpi.edu", url: "https://www.rpi.edu" }]);
  assert.deepEqual(parseItems("waiver | https://x.co/w\nbring your id", "checklist"), [{ label: "waiver", url: "https://x.co/w" }, { label: "bring your id" }]);
  assert.deepEqual(parseItems("Maya R · trip lead · 518-555-0101\nski patrol | 802 555 0199", "contacts"), [{ label: "Maya R", role: "trip lead", phone: "518-555-0101" }, { label: "ski patrol", phone: "802 555 0199" }]);
  assert.equal(itemsText([{ label: "Maya R", role: "trip lead", phone: "518-555-0101" }]), "Maya R · trip lead · 518-555-0101");
});

test("yearly forms and polls", () => {
  assert.deepEqual(parseItems("emergency contact form | https://x.co/e | yearly\ntrip waiver | https://x.co/w", "checklist"), [{ label: "emergency contact form", url: "https://x.co/e", keep: true }, { label: "trip waiver", url: "https://x.co/w" }]);
  assert.equal(formKey("  Emergency  Contact Form "), "emergency contact form");
  assert.equal(itemsText([{ label: "season waiver", keep: true }]), "season waiver · yearly");
  const p = parsePoll("best act so far?\n- DJ Sam\nthe headliner\n\nopen mic");
  assert.deepEqual(p, { question: "best act so far?", options: ["DJ Sam", "the headliner", "open mic"] });
  assert.equal(pollText(p.question, p.options), "best act so far?\nDJ Sam\nthe headliner\nopen mic");
});
