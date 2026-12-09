import { test } from "node:test";
import assert from "node:assert/strict";
import { segments, doerView, posterView, dollars, STEPS } from "./taskFlow.ts";

test("step bar tracks a pickup from claim to paid", () => {
  const s0 = segments("pickup", "claimed", 0).map((s) => s.state);
  assert.deepEqual(s0, ["done", "now", "todo", "todo", "todo"]);
  assert.deepEqual(segments("pickup", "proof", 3).map((s) => s.state), ["done", "done", "done", "now", "todo"]);
  assert.deepEqual(segments("pickup", "review", 3).map((s) => s.state), ["done", "done", "done", "done", "now"]);
  assert.deepEqual(segments("pickup", "completed", 3).map((s) => s.state), ["done", "done", "done", "done", "done"]);
});

test("doer sees the next action", () => {
  assert.equal(doerView("pickup", "claimed", 0, "Ava", "$8").button, "i picked it up");
  assert.equal(doerView("pickup", "claimed", 1, "Ava", "$8").button, "i'm on my way");
  assert.equal(doerView("service", "claimed", 0, "Ava", "$8").button, "start task");
  assert.equal(doerView("service", "proof", 2, "Ava", "$8").button, "submit for review");
  assert.equal(doerView("service", "review", 2, "Ava", "$8").button, null);
  assert.match(doerView("service", "completed", 2, "Ava", "$8").status, /\+\$8/);
});

test("poster is asked to pay only at review", () => {
  assert.equal(posterView("pickup", "claimed", 1, "Ava", "$8").button, null);
  assert.equal(posterView("pickup", "review", 3, "Ava", "$8").button, "confirm & pay $8");
  assert.equal(posterView("pickup", "review", 3, "Ava", "$8").needs, true);
});

test("steps match the database", () => {
  assert.equal(STEPS.pickup.length, 4);
  assert.equal(STEPS.service.length, 3);
  assert.equal(dollars(800), "$8");
  assert.equal(dollars(1250), "$12.50");
});

test("bigTask: soon, close, open and not yours", async () => {
  const { bigTask } = await import("./taskFlow.ts");
  const now = Date.UTC(2026, 11, 9, 18, 0);
  const here = { lat: 42.7299, lng: -73.6766 };
  const base = { status: "open", due_at: null, when_hint: null, created_at: new Date(now - 20 * 60000).toISOString(), lat: 42.7301, lng: -73.6768, location_name: "Union", from_name: null, poster_id: "p" };
  assert.equal(bigTask(base, "me", here, now)?.label, "now · nearby");
  assert.equal(bigTask({ ...base, created_at: new Date(now - 4 * 3600e3).toISOString() }, "me", here, now), null); // "now" for 3 hours only
  assert.equal(bigTask({ ...base, due_at: new Date(now + 40 * 60000).toISOString() }, "me", here, now)?.label, "in 40 min · nearby");
  assert.equal(bigTask({ ...base, due_at: new Date(now + 5 * 3600e3).toISOString() }, "me", here, now), null);
  assert.equal(bigTask({ ...base, due_at: new Date(now - 45 * 60000).toISOString() }, "me", here, now), null);
  assert.equal(bigTask({ ...base, when_hint: "tonight" }, "me", here, now), null);
  assert.equal(bigTask(base, "p", here, now), null); // yours
  assert.equal(bigTask({ ...base, status: "claimed" }, "me", here, now), null);
  assert.equal(bigTask({ ...base, lat: 42.76, lng: -73.6766 }, "me", here, now), null); // a 40 minute walk
  assert.equal(bigTask({ ...base, lat: 42.7350, lng: -73.6766 }, "me", here, now)?.label, "now · 7 min walk");
  assert.equal(bigTask({ ...base, location_name: null, lat: null, lng: null }, "me", here, now), null); // from anywhere
  assert.equal(bigTask(base, "me", null, now)?.label, "now"); // don't know where you are
});
